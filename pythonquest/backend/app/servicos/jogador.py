"""XP, nível e sequência de dias. Tudo sai dos envios gravados, então não dá para inflar mexendo no navegador.

Regras contra "farmar" XP:
- XP só na PRIMEIRA vez que o aluno acerta um exercício. Refazer não dá XP.
- Acertar de primeira dá bônus; cada erro antes de acertar e cada dica aberta tiram um pouco.
- O mínimo é 40% do XP do exercício: errar e pedir dica nunca deixa o aluno sem nada.
- Concluir um módulo (sala) dá um bônus fixo, uma vez só."""
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import Envio
from app.modelos.tempo import agora

BONUS_PRIMEIRA = 0.5
DESCONTO_ERRO = 0.10
DESCONTO_DICA = 0.15
MINIMO = 0.4
BONUS_MODULO = 50
FUSO = timedelta(hours=-3)  # horário de Brasília (sem horário de verão desde 2019)


@dataclass
class Ganho:
    total: int = 0
    partes: list[dict] = field(default_factory=list)


def fator_de_xp_pct(erros: int, dicas: int, desconto_erro_pct: int = round(DESCONTO_ERRO * 100),
                    desconto_dica_pct: int = round(DESCONTO_DICA * 100)) -> int:
    """A conta comum da trilha e das atividades da turma, em porcentagem inteira: 100%, +50% de primeira,
    menos o desconto por erro e por dica, nunca abaixo de 40%. Só calcula; quem chama decide onde gravar."""
    fator = 100 + (round(BONUS_PRIMEIRA * 100) if erros == 0 else 0) - desconto_erro_pct * erros - desconto_dica_pct * dicas
    return max(fator, round(MINIMO * 100))


def calcular_xp(xp_base: int, tentativas: int, dicas: int, modulo_concluido: bool) -> Ganho:
    erros = max(tentativas - 1, 0)
    # mesma regra de fator_de_xp_pct (um teste garante), mas em float, como sempre foi, para o XP da trilha não mudar
    fator = 1 + (BONUS_PRIMEIRA if erros == 0 else 0) - DESCONTO_ERRO * erros - DESCONTO_DICA * dicas
    fator = max(fator, MINIMO)
    ganho = Ganho()
    ganho.partes.append({"motivo": "Exercício concluído", "xp": xp_base})
    if erros == 0:
        ganho.partes.append({"motivo": "Acertou de primeira", "xp": round(xp_base * BONUS_PRIMEIRA)})
    desconto = round(xp_base * (1 + (BONUS_PRIMEIRA if erros == 0 else 0))) - round(xp_base * fator)
    if desconto > 0:
        motivos = []
        if erros:
            motivos.append(f"{erros} erro" + ("s" if erros > 1 else ""))
        if dicas:
            motivos.append(f"{dicas} dica" + ("s" if dicas > 1 else ""))
        ganho.partes.append({"motivo": "Desconto por " + " e ".join(motivos), "xp": -desconto})
    if modulo_concluido:
        ganho.partes.append({"motivo": "Sala concluída", "xp": BONUS_MODULO})
    ganho.total = sum(p["xp"] for p in ganho.partes)
    return ganho


def xp_para_nivel(nivel: int) -> int:
    """XP acumulado para chegar ao nível: 0, 60, 180, 360, 600, 900... (cada nível pede 60 a mais que o anterior)."""
    return 30 * (nivel - 1) * nivel


def nivel_de(xp: int) -> int:
    nivel = 1
    while xp >= xp_para_nivel(nivel + 1):
        nivel += 1
    return nivel


def dia_local(momento: datetime) -> date:
    return (momento + FUSO).date()


def xp_total(sessao: Session, aluno_id: int, desde: datetime | None = None) -> int:
    consulta = select(func.coalesce(func.sum(Envio.xp_ganho), 0)).where(Envio.aluno_id == aluno_id)
    if desde is not None:
        consulta = consulta.where(Envio.criado_em >= desde)
    return int(sessao.scalar(consulta))


def sequencia(sessao: Session, aluno_id: int, hoje: date | None = None) -> dict:
    """Dias seguidos com pelo menos um acerto. Vale até ontem: quem ainda não estudou hoje não perde a sequência.

    Escudo de sequência (comprado na loja): se o aluno pula um dia, um escudo comprado antes desse dia é gasto
    e a sequência continua. O cálculo percorre o histórico do começo ao fim, então cada escudo só serve uma vez.

    Conserto de sequência (também da loja): comprado no dia D, cobre o dia D-1 que o aluno pulou sem escudo.
    A loja só deixa comprar quando a sequência quebrou ontem (veja dias_para_consertar)."""
    from app.modelos.loja import Compra  # aqui dentro para não criar import circular
    momentos = sessao.scalars(select(Envio.criado_em).where(Envio.aluno_id == aluno_id, Envio.correto)).all()
    dias = {dia_local(m) for m in momentos}
    escudos_por_dia: dict[date, int] = {}
    consertados: set[date] = set()
    for item_id, momento in sessao.execute(select(Compra.item_id, Compra.criado_em).where(
            Compra.aluno_id == aluno_id, Compra.item_id.in_(("escudo-sequencia", "recuperar-sequencia")))):
        d = dia_local(momento)
        if item_id == "recuperar-sequencia":
            consertados.add(d - timedelta(days=1))
        else:
            escudos_por_dia[d] = escudos_por_dia.get(d, 0) + 1
    hoje = hoje or dia_local(agora())
    atual = melhor = escudos = usados = 0
    inicio = min(dias | set(escudos_por_dia), default=hoje)
    dia = inicio
    while dia <= hoje:
        if dia in dias:
            atual += 1
        elif dia != hoje:  # hoje ainda não acabou: não quebra a sequência
            if dia in consertados:
                pass  # o conserto cobre o dia pulado: a sequência segue como estava
            elif atual > 0 and escudos > 0:
                escudos -= 1
                usados += 1
            else:
                atual = 0
        melhor = max(melhor, atual)
        escudos += escudos_por_dia.get(dia, 0)  # escudo comprado hoje protege a partir de amanhã
        dia += timedelta(days=1)
    return {"dias": atual, "estudou_hoje": hoje in dias, "melhor": melhor, "escudos": escudos, "escudos_usados": usados}


def dias_para_consertar(sessao: Session, aluno_id: int, hoje: date | None = None) -> int:
    """Quantos dias de sequência o Conserto devolve hoje. 0 quando não há o que consertar.

    Só conserta se o aluno pulou exatamente ontem (anteontem ele tinha sequência) e nenhum escudo cobriu."""
    hoje = hoje or dia_local(agora())
    ontem = hoje - timedelta(days=1)
    ate_ontem = sequencia(sessao, aluno_id, hoje=ontem)  # sequência que vinha até anteontem
    if ate_ontem["estudou_hoje"] or ate_ontem["dias"] == 0:
        return 0
    agora_ = sequencia(sessao, aluno_id, hoje=hoje)
    continuaria = ate_ontem["dias"] + (1 if agora_["estudou_hoje"] else 0)
    return 0 if agora_["dias"] >= continuaria else ate_ontem["dias"]


def resumo_jogador(sessao: Session, aluno_id: int) -> dict:
    xp = xp_total(sessao, aluno_id)
    nivel = nivel_de(xp)
    return {
        "xp": xp, "nivel": nivel,
        "xp_inicio_nivel": xp_para_nivel(nivel), "xp_proximo_nivel": xp_para_nivel(nivel + 1),
        "sequencia": sequencia(sessao, aluno_id),
    }

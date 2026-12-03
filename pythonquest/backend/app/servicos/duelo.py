"""Duelos ao vivo na Arena, entre colegas da mesma turma.

Como funciona:
- Na Arena, cada aluno vê os colegas de turma que estão online (abriram a Arena nos últimos ONLINE_SEGUNDOS).
- Um desafia, o outro aceita ou recusa. O convite vence em CONVITE_SEGUNDOS.
- Corrida de digitação: cada rodada mostra a MESMA linha de código Python para os dois, depois de uma contagem
  (3, 2, 1, Já!). Ganha a rodada quem digitar a linha igualzinho MAIS RÁPIDO: só ele ataca.
  Quanto mais rápido, mais dano (de ×1,5 logo no começo até ×0,75 no fim do tempo).
  Errou a linha: não ataca (aí basta o outro digitar certo para vencer a rodada). Todas as criaturas batem igual (sem bônus de tipo, espécie ou forma).
  As linhas saem das soluções dos exercícios que os dois já fizeram (e de uma lista básica, se faltar).
- A rodada fecha quando os dois respondem ou quando o tempo (SEGUNDOS_RODADA) acaba.
- Acaba quando a vida de alguém zera, ou depois de MAXIMO_RODADAS (vence quem tiver mais vida).
- Abandono: quem passa RODADAS_PARA_ABANDONO rodadas seguidas sem mandar nada perde (saiu da tela, fechou o navegador).
  Se os dois sumirem, o duelo acaba sem ninguém preso nele.
- Mudanças de estado (desafiar, aceitar, recusar, cancelar, desistir, responder) passam uma de cada vez pela
  TRAVA_ARENA. Sem ela, dois aceites no mesmo instante punham o mesmo aluno em dois duelos.

Tudo é decidido aqui no servidor. O navegador só consulta o estado a cada segundo e manda a resposta.
Quem está online fica guardado na memória do servidor: reiniciar o servidor só faz todo mundo "entrar" de novo."""
import random
import threading
from datetime import datetime, timedelta

from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modelos import Duelo, Matricula, RespostaDuelo, Usuario
from app.modelos.tempo import agora
from app.servicos.batalha import (LINHAS_BASICAS, MS_MINIMO_POR_CARACTERE, completar_com_basicas,  # noqa: F401
                                  digitou_igual, ficha_da_criatura, linhas_das_solucoes)
from app.servicos.catalogo import visual
from app.servicos.progressao import exercicios_concluidos
from app.servicos.ranking import nome_exibido
from app.servicos.turmas import turma_do_aluno

SEGUNDOS_RODADA = 20
PAUSA_SEGUNDOS = 5          # entre uma rodada e outra: a tela mostra os golpes e depois conta 3, 2, 1
CONVITE_SEGUNDOS = 60
ONLINE_SEGUNDOS = 25
MAXIMO_RODADAS = 15
FATOR_MAXIMO, FATOR_MINIMO = 1.5, 0.75   # dano de quem digita na hora / no último segundo
FATOR_RELAMPAGO = 1.3                    # daqui para cima a tela mostra o golpe como "relâmpago"
RODADAS_PARA_ABANDONO = 3
ATIVOS = ("convite", "andamento")

# O PythonQuest roda num processo só (como a trava_do_aluno): esta trava vale para o servidor inteiro.
TRAVA_ARENA = threading.Lock()

_presenca: dict[int, datetime] = {}


class DueloRecusado(ValueError):
    pass


def marcar_presenca(aluno_id: int) -> None:
    _presenca[aluno_id] = agora()


def esta_online(aluno_id: int) -> bool:
    visto = _presenca.get(aluno_id)
    return bool(visto) and agora() - visto <= timedelta(seconds=ONLINE_SEGUNDOS)


def _ms(delta: timedelta) -> int:
    return int(delta / timedelta(milliseconds=1))


def colegas(sessao: Session, aluno: Usuario) -> list[Usuario]:
    turma_atual = turma_do_aluno(sessao, aluno.id)
    ids = select(Matricula.aluno_id).where(Matricula.turma_id == (turma_atual.id if turma_atual else -1))
    return list(sessao.scalars(select(Usuario).where(Usuario.id.in_(ids), Usuario.id != aluno.id,
                                                      Usuario.papel == "aluno").order_by(Usuario.nome)))


def _expirar_convites(sessao: Session) -> None:
    limite = agora() - timedelta(seconds=CONVITE_SEGUNDOS)
    sessao.execute(update(Duelo).where(Duelo.estado == "convite", Duelo.criado_em < limite).values(estado="cancelado"))


def duelos_ativos(sessao: Session, aluno_id: int) -> list[Duelo]:
    return list(sessao.scalars(select(Duelo).where(
        Duelo.estado.in_(ATIVOS), or_(Duelo.desafiante_id == aluno_id, Duelo.desafiado_id == aluno_id))))


def _em_andamento(sessao: Session, aluno_id: int) -> Duelo | None:
    for duelo in duelos_ativos(sessao, aluno_id):
        if duelo.estado == "andamento":
            avancar(sessao, duelo)  # pode ter acabado pelo tempo enquanto ninguém olhava
            if duelo.estado == "andamento":
                return duelo
    return None


def desafiar(sessao: Session, aluno: Usuario, alvo_id: int) -> Duelo:
    _expirar_convites(sessao)
    if not aluno.criatura:
        raise DueloRecusado("Sua criatura ainda não nasceu. Termine os Fácil e Intermediário da Sala 1.")
    alvo = next((c for c in colegas(sessao, aluno) if c.id == alvo_id), None)
    if alvo is None:
        raise DueloRecusado("Você só pode desafiar colegas da sua turma.")
    if not alvo.criatura:
        raise DueloRecusado(f"A criatura de {nome_exibido(alvo)} ainda não nasceu.")
    if not esta_online(alvo.id):
        raise DueloRecusado(f"{nome_exibido(alvo)} não está na Arena agora.")
    if duelos_ativos(sessao, aluno.id):
        raise DueloRecusado("Você já tem um desafio ou duelo aberto.")
    if _em_andamento(sessao, alvo.id):
        raise DueloRecusado(f"{nome_exibido(alvo)} está no meio de um duelo.")
    duelo = Duelo(desafiante_id=aluno.id, desafiado_id=alvo.id, estado="convite", criado_em=agora())
    sessao.add(duelo)
    sessao.flush()
    return duelo


def _linhas_para_digitar(sessao: Session, a: int, b: int) -> list[str]:
    """Linhas das soluções dos exercícios que os dois já fizeram; completa com as básicas até dar o duelo todo."""
    feitos = exercicios_concluidos(sessao, a) & exercicios_concluidos(sessao, b)
    return completar_com_basicas(linhas_das_solucoes(sessao, feitos), MAXIMO_RODADAS)


def fator_velocidade(ms: int) -> float:
    """×1,5 digitando na hora, caindo até ×0,75 no último segundo da rodada."""
    fracao = min(max(ms / (SEGUNDOS_RODADA * 1000), 0.0), 1.0)
    return round(FATOR_MAXIMO - (FATOR_MAXIMO - FATOR_MINIMO) * fracao, 2)


def responder_convite(sessao: Session, aluno: Usuario, duelo: Duelo, aceitar: bool) -> None:
    _expirar_convites(sessao)
    sessao.refresh(duelo)
    if duelo.desafiado_id != aluno.id or duelo.estado != "convite":
        raise DueloRecusado("Este convite não está mais valendo.")
    if not aceitar:
        duelo.estado = "recusado"
        return
    if _em_andamento(sessao, aluno.id):
        raise DueloRecusado("Termine o seu duelo atual primeiro.")
    desafiante = sessao.get(Usuario, duelo.desafiante_id)
    ficha_a, ficha_b = ficha_da_criatura(sessao, desafiante), ficha_da_criatura(sessao, aluno)
    duelo.perguntas = _linhas_para_digitar(sessao, desafiante.id, aluno.id)
    duelo.vida_desafiante = duelo.vida_maxima_desafiante = ficha_a["vida"]
    duelo.vida_desafiado = duelo.vida_maxima_desafiado = ficha_b["vida"]
    duelo.estado = "andamento"
    duelo.rodada = 0
    duelo.rodada_desde = agora() + timedelta(seconds=PAUSA_SEGUNDOS)  # contagem regressiva antes da 1ª pergunta
    # outros convites abertos dos dois deixam de valer
    for outro in duelos_ativos(sessao, aluno.id) + duelos_ativos(sessao, desafiante.id):
        if outro.id != duelo.id and outro.estado == "convite":
            outro.estado = "cancelado"


def cancelar(sessao: Session, aluno: Usuario, duelo: Duelo) -> None:
    if duelo.desafiante_id != aluno.id or duelo.estado != "convite":
        raise DueloRecusado("Este convite não está mais valendo.")
    duelo.estado = "cancelado"


def desistir(sessao: Session, aluno: Usuario, duelo: Duelo) -> None:
    sessao.refresh(duelo)  # o estado pode ter mudado enquanto esperava a vez na trava
    avancar(sessao, duelo)
    vencedor = duelo.desafiado_id if aluno.id == duelo.desafiante_id else duelo.desafiante_id
    # só troca se ainda estiver em andamento NO BANCO: não sobrescreve um resultado que acabou de ser decidido
    trocou = sessao.execute(update(Duelo).where(Duelo.id == duelo.id, Duelo.estado == "andamento").values(
        estado="terminado", vencedor_id=vencedor,
        ultimo_resultado={**(duelo.ultimo_resultado or {}), "desistiu": aluno.id})).rowcount
    sessao.refresh(duelo)
    if not trocou:
        raise DueloRecusado("Este duelo já terminou.")


def _linha(duelo: Duelo, rodada: int | None = None) -> str:
    rodada = duelo.rodada if rodada is None else rodada
    return duelo.perguntas[rodada % len(duelo.perguntas)]


def _fechar_rodada(sessao: Session, duelo: Duelo) -> bool:
    """Fecha a rodada atual uma vez só, mesmo que os dois navegadores peçam ao mesmo tempo."""
    rodada = duelo.rodada
    trocou = sessao.execute(update(Duelo).where(Duelo.id == duelo.id, Duelo.rodada == rodada, Duelo.estado == "andamento")
                            .values(rodada=rodada + 1)).rowcount
    sessao.refresh(duelo)
    if not trocou:
        return False
    linha = _linha(duelo, rodada)
    respostas = {r.aluno_id: r for r in sessao.scalars(select(RespostaDuelo).where(
        RespostaDuelo.duelo_id == duelo.id, RespostaDuelo.rodada == rodada))}
    a, b = sessao.get(Usuario, duelo.desafiante_id), sessao.get(Usuario, duelo.desafiado_id)
    fichas = {a.id: ficha_da_criatura(sessao, a), b.id: ficha_da_criatura(sessao, b)}
    jogadores = {}
    danos = {a.id: 0, b.id: 0}
    certas = [r for r in respostas.values() if r.correta]
    mais_rapido = min(certas, key=lambda r: (r.ms, r.id)).aluno_id if certas else None  # só ele ataca
    for eu, rival in ((a, b), (b, a)):
        r = respostas.get(eu.id)
        dano, critico, velocidade = 0, False, None
        if r and r.correta:
            velocidade = fator_velocidade(r.ms)
        if r and r.correta and eu.id == mais_rapido:
            critico = velocidade >= FATOR_RELAMPAGO  # digitou muito rápido: golpe relâmpago
            dano = round(fichas[eu.id]["dano"] * velocidade)  # sem bônus de tipo, espécie ou forma: todos batem igual
            danos[rival.id] += dano
        jogadores[str(eu.id)] = {"respondeu": r is not None, "correta": bool(r and r.correta), "venceu": eu.id == mais_rapido,
                                 "ms": r.ms if r else None, "dano": dano, "critico": critico, "velocidade": velocidade}
    duelo.vida_desafiante = max(0, duelo.vida_desafiante - danos[a.id])
    duelo.vida_desafiado = max(0, duelo.vida_desafiado - danos[b.id])
    duelo.ultimo_resultado = {"rodada": rodada, "titulo": f"Rodada {rodada + 1}", "certa": linha, "explicacao": "",
                              "jogadores": jogadores}
    fim_da_rodada = min(agora(), duelo.rodada_desde + timedelta(seconds=SEGUNDOS_RODADA))
    duelo.rodada_desde = fim_da_rodada + timedelta(seconds=PAUSA_SEGUNDOS)
    sumiram = _quem_abandonou(sessao, duelo, rodada)
    if duelo.vida_desafiante == 0 or duelo.vida_desafiado == 0 or duelo.rodada >= MAXIMO_RODADAS or sumiram:
        duelo.estado = "terminado"
        if len(sumiram) == 1:  # quem ficou vence, mesmo com menos vida
            duelo.vencedor_id = b.id if sumiram[0] == a.id else a.id
            duelo.ultimo_resultado = {**duelo.ultimo_resultado, "abandonou": sumiram[0]}
        else:
            if sumiram:
                duelo.ultimo_resultado = {**duelo.ultimo_resultado, "abandonou": "ambos"}
            if duelo.vida_desafiante != duelo.vida_desafiado:
                duelo.vencedor_id = a.id if duelo.vida_desafiante > duelo.vida_desafiado else b.id
    sessao.flush()
    return True


def _quem_abandonou(sessao: Session, duelo: Duelo, rodada: int) -> list[int]:
    """Quem não mandou nenhuma resposta nas últimas RODADAS_PARA_ABANDONO rodadas (até esta, que acabou de fechar)."""
    if rodada + 1 < RODADAS_PARA_ABANDONO:
        return []
    responderam = set(sessao.scalars(select(RespostaDuelo.aluno_id).where(
        RespostaDuelo.duelo_id == duelo.id, RespostaDuelo.rodada > rodada - RODADAS_PARA_ABANDONO,
        RespostaDuelo.rodada <= rodada).group_by(RespostaDuelo.aluno_id)))
    return [i for i in (duelo.desafiante_id, duelo.desafiado_id) if i not in responderam]


def avancar(sessao: Session, duelo: Duelo) -> None:
    """Fecha as rodadas que já deviam ter fechado: alguém digitou certo (ganhou a corrida), os dois responderam
    ou o tempo acabou."""
    while duelo.estado == "andamento":
        respostas = list(sessao.scalars(select(RespostaDuelo.correta).where(
            RespostaDuelo.duelo_id == duelo.id, RespostaDuelo.rodada == duelo.rodada)))
        acabou_tempo = agora() >= duelo.rodada_desde + timedelta(seconds=SEGUNDOS_RODADA)
        if len(respostas) < 2 and not any(respostas) and not acabou_tempo:
            return
        if not _fechar_rodada(sessao, duelo):
            return


def responder(sessao: Session, aluno: Usuario, duelo: Duelo, rodada: int, resposta: str) -> None:
    sessao.refresh(duelo)  # o estado pode ter mudado enquanto esperava a vez na trava
    avancar(sessao, duelo)
    if duelo.estado != "andamento":
        raise DueloRecusado("Este duelo já terminou.")
    if rodada != duelo.rodada:
        raise DueloRecusado("O tempo desta pergunta acabou.")
    if agora() < duelo.rodada_desde:
        raise DueloRecusado("A pergunta ainda não começou.")
    linha, ms = _linha(duelo), _ms(agora() - duelo.rodada_desde)
    if ms < len(linha) * MS_MINIMO_POR_CARACTERE:
        raise DueloRecusado("Rápido demais! Digite a linha, sem colar.")
    correta = digitou_igual(resposta, linha)
    try:
        with sessao.begin_nested():
            sessao.add(RespostaDuelo(duelo_id=duelo.id, rodada=rodada, aluno_id=aluno.id, correta=correta, criado_em=agora(),
                                     ms=ms))
    except IntegrityError as erro:
        raise DueloRecusado("Você já respondeu esta pergunta.") from erro
    avancar(sessao, duelo)


def _lado(duelo: Duelo, aluno_id: int) -> tuple[int, int, int, int, int]:
    """(id do rival, minha vida, minha vida máxima, vida do rival, vida máxima do rival)"""
    if aluno_id == duelo.desafiante_id:
        return (duelo.desafiado_id, duelo.vida_desafiante, duelo.vida_maxima_desafiante,
                duelo.vida_desafiado, duelo.vida_maxima_desafiado)
    return (duelo.desafiante_id, duelo.vida_desafiado, duelo.vida_maxima_desafiado,
            duelo.vida_desafiante, duelo.vida_maxima_desafiante)


def estado_do_duelo(sessao: Session, aluno: Usuario, duelo: Duelo) -> dict:
    rival_id, vida, vida_max, vida_rival, vida_max_rival = _lado(duelo, aluno.id)
    rival = sessao.get(Usuario, rival_id)
    respostas = set(sessao.scalars(select(RespostaDuelo.aluno_id).where(
        RespostaDuelo.duelo_id == duelo.id, RespostaDuelo.rodada == duelo.rodada)))
    agora_ = agora()
    comecou = duelo.estado == "andamento" and agora_ >= duelo.rodada_desde
    resultado = None
    if duelo.ultimo_resultado and "jogadores" in duelo.ultimo_resultado:
        r = duelo.ultimo_resultado
        resultado = {"rodada": r["rodada"], "titulo": r["titulo"], "certa": r["certa"], "explicacao": r["explicacao"],
                     "eu": r["jogadores"][str(aluno.id)], "rival": r["jogadores"][str(rival_id)]}
    vencedor = None
    if duelo.estado == "terminado":
        vencedor = "empate" if duelo.vencedor_id is None else "eu" if duelo.vencedor_id == aluno.id else "rival"
    desistiu = (duelo.ultimo_resultado or {}).get("desistiu")
    abandonou = (duelo.ultimo_resultado or {}).get("abandonou")
    return {
        "id": duelo.id, "estado": duelo.estado, "rodada": duelo.rodada, "maximo_rodadas": MAXIMO_RODADAS,
        "segundos_rodada": SEGUNDOS_RODADA,
        "eu": {"nome": nome_exibido(aluno), "criatura": ficha_da_criatura(sessao, aluno) if aluno.criatura else None,
               "vida": vida, "vida_maxima": vida_max,
               "cenario": visual(aluno)["cenario"] or 1},  # cada um vê o duelo no cenário que escolheu na loja
        "rival": {"nome": nome_exibido(rival), "criatura": ficha_da_criatura(sessao, rival) if rival.criatura else None,
                  "vida": vida_rival, "vida_maxima": vida_max_rival, "online": esta_online(rival.id)},
        "pergunta": {"tipo": "digitar", "titulo": "Digite a linha", "codigo": _linha(duelo)} if comecou else None,
        "comeca_em_ms": max(0, _ms(duelo.rodada_desde - agora_)) if duelo.estado == "andamento" else 0,
        "restante_ms": max(0, _ms(duelo.rodada_desde + timedelta(seconds=SEGUNDOS_RODADA) - agora_)) if comecou else 0,
        "ja_respondi": aluno.id in respostas, "rival_respondeu": rival_id in respostas,
        "ultimo_resultado": resultado, "vencedor": vencedor,
        "desistencia": None if not desistiu else "eu" if desistiu == aluno.id else "rival",
        "abandono": None if not abandonou else "ambos" if abandonou == "ambos" else "eu" if abandonou == aluno.id else "rival",
    }


def placar(sessao: Session, aluno_id: int) -> dict:
    terminados = list(sessao.scalars(select(Duelo).where(Duelo.estado == "terminado", or_(
        Duelo.desafiante_id == aluno_id, Duelo.desafiado_id == aluno_id))))
    vitorias = sum(d.vencedor_id == aluno_id for d in terminados)
    empates = sum(d.vencedor_id is None for d in terminados)
    return {"vitorias": vitorias, "empates": empates, "derrotas": len(terminados) - vitorias - empates}


def arena(sessao: Session, aluno: Usuario) -> dict:
    marcar_presenca(aluno.id)
    _expirar_convites(sessao)
    turma = colegas(sessao, aluno)
    ocupados = set()
    for d in sessao.scalars(select(Duelo).where(Duelo.estado == "andamento")):
        avancar(sessao, d)  # fecha o que já acabou pelo tempo: ninguém fica "em um duelo" para sempre
        if d.estado == "andamento":
            ocupados.update((d.desafiante_id, d.desafiado_id))
    ativos = duelos_ativos(sessao, aluno.id)
    andamento = next((d for d in ativos if d.estado == "andamento"), None)
    enviado = next((d for d in ativos if d.estado == "convite" and d.desafiante_id == aluno.id), None)
    recebidos = [d for d in ativos if d.estado == "convite" and d.desafiado_id == aluno.id]

    def expira_ms(d: Duelo) -> int:
        return max(0, _ms(d.criado_em + timedelta(seconds=CONVITE_SEGUNDOS) - agora()))

    def ficha(u: Usuario) -> dict | None:
        if not u.criatura:
            return None
        f = ficha_da_criatura(sessao, u)
        return {"especie": f["especie"], "forma": f["forma"], "nome": f["nome"], "tipo": f["tipo"],
                "pintura": f["pintura"]}

    nomes = {u.id: nome_exibido(u) for u in turma}
    return {
        "criatura": ficha(aluno), "tem_turma": bool(turma) or turma_do_aluno(sessao, aluno.id) is not None,
        "colegas": sorted(({"id": u.id, "nome": nomes[u.id], "online": esta_online(u.id), "criatura": ficha(u),
                            "ocupado": u.id in ocupados} for u in turma), key=lambda c: (not c["online"], c["nome"])),
        "convites": [{"id": d.id, "de": nomes.get(d.desafiante_id, "Colega"), "expira_em_ms": expira_ms(d)} for d in recebidos],
        "enviado": {"id": enviado.id, "para": nomes.get(enviado.desafiado_id, "Colega"), "expira_em_ms": expira_ms(enviado)}
        if enviado else None,
        "duelo_em_andamento": andamento.id if andamento else None,
        "placar": placar(sessao, aluno.id),
        "segundos_rodada": SEGUNDOS_RODADA,
    }


def duelo_do_aluno(sessao: Session, aluno: Usuario, duelo_id: int) -> Duelo | None:
    duelo = sessao.get(Duelo, duelo_id)
    if duelo is None or aluno.id not in (duelo.desafiante_id, duelo.desafiado_id):
        return None
    return duelo

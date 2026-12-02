"""Batalha contra o treinador no fim de cada sala.

Cada turno é uma pergunta rápida tirada da própria sala (múltipla escolha, quiz de conceitos e completar a lacuna).
Acertou: a sua criatura ataca. Errou: o treinador ataca. A batalha É o desafio final da sala:
zerou a vida do treinador, o desafio final fica concluído (com XP) e a porta para a próxima sala abre.
Tudo é conferido aqui no servidor.

Bônus de dano:
- tipo: cada tipo leva vantagem sobre outro (VANTAGEM), +25%;
- rapidez: respondeu em até RAPIDO_SEGUNDOS, golpe crítico +50%;
- habilidade da criatura (uma por espécie, veja HABILIDADES)."""
import random
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import Alternativa, Batalha, Envio, Exercicio, Modulo, ProgressoExercicio, Usuario
from app.modelos.tempo import agora
from app.servicos.criatura import ESPECIES, forma_da_criatura
from app.servicos.jogador import calcular_xp, sequencia
from app.servicos.progressao import exercicios_concluidos, registrar_conclusao_do_modulo

RAPIDO_SEGUNDOS = 12
BYTES_PRIMEIRA_VITORIA = 20
TIPOS_DE_PERGUNTA = ("multipla_escolha", "conceito", "completar")

# Cada tipo vence o próximo da lista, e o último vence o primeiro:
# a eletricidade conduz na água, a água apaga o fogo, o fogo queima a planta,
# a planta cresce e cobre a sombra, e a sombra engole a luz do elétrico.
CICLO = ["Elétrico", "Água", "Fogo", "Planta", "Sombra"]
VANTAGEM = {t: CICLO[(i + 1) % len(CICLO)] for i, t in enumerate(CICLO)}

HABILIDADES = {
    "certeira": "Assert Certeiro: a partir do 2º acerto seguido, todo golpe é crítico.",
    "persistente": "While True: o primeiro erro da batalha não tira vida.",
    "exploradora": "import antigravity: +30% de dano nas perguntas de completar código.",
    "independente": "Função Anônima: +20% de dano em todos os golpes.",
    "constante": "Yield Diário: +5% de dano por dia seguido de estudo (até +30%).",
}

TREINADORES = {
    "fundamentos": {"arena": "Arena do Terminal", "nome": "Treinadora Nina", "especie": "persistente", "forma": 1,
                    "frase": "Quero ver se você entendeu mesmo print, input e as contas!"},
    "condicionais": {"arena": "Arena das Encruzilhadas", "nome": "Treinador Caio", "especie": "independente", "forma": 2,
                     "frase": "Se você acertar, avança. Senão... volta para a Sala 2!"},
    "repeticao": {"arena": "Arena do Loop", "nome": "Treinadora Laís", "especie": "constante", "forma": 2,
                  "frase": "Um laço de cada vez, sem cair em loop infinito."},
    "estruturas-de-dados": {"arena": "Arena dos Baús", "nome": "Treinador Davi", "especie": "certeira", "forma": 3,
                            "frase": "Listas e dicionários: cada coisa no seu lugar."},
    "funcoes": {"arena": "Arena das Engrenagens", "nome": "Treinadora Iara", "especie": "exploradora", "forma": 3,
                "frase": "Quem domina funções, domina o código."},
    "orientacao-a-objetos": {"arena": "Arena dos Moldes", "nome": "Mestre Otto", "especie": "certeira", "forma": 3,
                             "frase": "A última porta. Mostre tudo o que aprendeu."},
}


class BatalhaRecusada(ValueError):
    pass


def treinador_da_sala(modulo: Modulo) -> dict:
    base = TREINADORES.get(modulo.id) or {"arena": f"Arena {modulo.ordem}", "nome": "Treinador da sala", "especie": "certeira", "forma": 1,
                                          "frase": "Vamos ver o que você aprendeu nesta sala."}
    especie = ESPECIES[base["especie"]]
    return {**base, "criatura": especie["formas"][base["forma"] - 1], "tipo": especie["tipo"],
            "vida": 100 + 20 * (modulo.ordem - 1), "dano": 30 + 4 * (modulo.ordem - 1)}


def nome_da_arena(modulo: Modulo) -> str:
    """Cada sala é uma arena, com um treinador no fim."""
    return (TREINADORES.get(modulo.id) or {}).get("arena") or f"Arena {modulo.ordem}"


def _exercicios_da_sala(sessao: Session, modulo_id: str) -> list[Exercicio]:
    return list(sessao.scalars(select(Exercicio).where(Exercicio.modulo_id == modulo_id)))


def pronto_para_batalha(sessao: Session, aluno: Usuario, modulo_id: str) -> bool:
    """Liberada quando todos os Fácil e Intermediário da sala estão feitos e a criatura já nasceu (ela nasce
    justamente ao terminar os da sala 1)."""
    feitos = exercicios_concluidos(sessao, aluno.id)
    exercicios = _exercicios_da_sala(sessao, modulo_id)
    obrigatorios = [e for e in exercicios if e.dificuldade != "avancado"]
    return bool(obrigatorios) and all(e.id in feitos for e in obrigatorios) and bool(aluno.criatura)


def salas_vencidas(sessao: Session, aluno_id: int) -> set[str]:
    return set(sessao.scalars(select(Batalha.modulo_id).where(Batalha.aluno_id == aluno_id, Batalha.estado == "vencida")))


def bytes_das_batalhas(sessao: Session, aluno_id: int) -> int:
    return len(salas_vencidas(sessao, aluno_id)) * BYTES_PRIMEIRA_VITORIA


def batalha_em_andamento(sessao: Session, aluno_id: int, modulo_id: str) -> Batalha | None:
    return sessao.scalar(select(Batalha).where(Batalha.aluno_id == aluno_id, Batalha.modulo_id == modulo_id,
                                               Batalha.estado == "andamento").order_by(Batalha.id.desc()).limit(1))


def _sortear_perguntas(sessao: Session, modulo_id: str) -> list[str]:
    ids = [e.id for e in _exercicios_da_sala(sessao, modulo_id) if e.tipo in TIPOS_DE_PERGUNTA]
    if not ids:
        raise BatalhaRecusada("Esta sala ainda não tem perguntas para a batalha.")
    random.shuffle(ids)
    return ids


def ficha_da_criatura(sessao: Session, aluno: Usuario) -> dict:
    forma = forma_da_criatura(sessao, aluno.id)
    especie = ESPECIES[aluno.criatura]
    return {"especie": aluno.criatura, "forma": forma, "nome": especie["formas"][forma - 1], "tipo": especie["tipo"],
            "habilidade": especie["habilidade"], "efeito": HABILIDADES[aluno.criatura],
            "vida": 100 + 15 * (forma - 1), "dano": 26 + 6 * (forma - 1)}


def iniciar(sessao: Session, aluno: Usuario, modulo: Modulo) -> Batalha:
    if not pronto_para_batalha(sessao, aluno, modulo.id):
        raise BatalhaRecusada("Conclua os exercícios Fácil e Intermediário da sala para enfrentar o treinador.")
    andamento = batalha_em_andamento(sessao, aluno.id, modulo.id)
    if andamento:
        return andamento
    meu, treinador = ficha_da_criatura(sessao, aluno), treinador_da_sala(modulo)
    batalha = Batalha(aluno_id=aluno.id, modulo_id=modulo.id, perguntas=_sortear_perguntas(sessao, modulo.id),
                      vida_aluno=meu["vida"], vida_maxima_aluno=meu["vida"],
                      vida_treinador=treinador["vida"], vida_maxima_treinador=treinador["vida"], pergunta_desde=agora())
    sessao.add(batalha)
    sessao.flush()
    return batalha


def _exercicio_atual(sessao: Session, batalha: Batalha) -> Exercicio:
    ids = batalha.perguntas
    return sessao.get(Exercicio, ids[batalha.indice % len(ids)])


def montar_pergunta(sessao: Session, ex: Exercicio, semente: str) -> dict:
    """Monta a pergunta como múltipla escolha. No completar, as opções são os blocos da lacuna.
    Também usada nos duelos da Arena."""
    if ex.tipo == "completar":
        opcoes = list(ex.blocos)
        random.Random(semente).shuffle(opcoes)
        return {"tipo": "completar", "titulo": ex.titulo, "enunciado": "Qual opção completa a lacuna ___?",
                "codigo": ex.codigo_inicial, "opcoes": [{"id": o, "texto": o} for o in opcoes]}
    alternativas = sessao.scalars(select(Alternativa).where(Alternativa.exercicio_id == ex.id).order_by(Alternativa.ordem))
    return {"tipo": "escolha", "titulo": ex.titulo, "enunciado": ex.enunciado, "codigo": "",
            "opcoes": [{"id": str(a.id), "texto": a.texto} for a in alternativas]}


def pergunta_atual(sessao: Session, batalha: Batalha) -> dict | None:
    if batalha.estado != "andamento":
        return None
    return montar_pergunta(sessao, _exercicio_atual(sessao, batalha), f"{batalha.id}-{batalha.indice}")


def conferir(sessao: Session, ex: Exercicio, resposta: str) -> tuple[bool, str]:
    if ex.tipo == "completar":
        certo = resposta.strip() == ex.solucao.strip()
        return certo, ex.explicacao
    alternativa = sessao.scalar(select(Alternativa).where(Alternativa.exercicio_id == ex.id, Alternativa.id == int(resposta))) \
        if resposta.isascii() and resposta.isdigit() else None
    if alternativa is None:
        raise BatalhaRecusada("Escolha uma das opções.")
    return alternativa.correta, alternativa.explicacao


def responder(sessao: Session, aluno: Usuario, batalha: Batalha, resposta: str) -> dict:
    if batalha.estado != "andamento":
        raise BatalhaRecusada("Esta batalha já terminou.")
    modulo = sessao.get(Modulo, batalha.modulo_id)
    meu, treinador = ficha_da_criatura(sessao, aluno), treinador_da_sala(modulo)
    ex = _exercicio_atual(sessao, batalha)
    acertou, explicacao = conferir(sessao, ex, resposta)
    rapido = agora() - batalha.pergunta_desde <= timedelta(seconds=RAPIDO_SEGUNDOS)
    evento = {"acertou": acertou, "explicacao": explicacao, "dano_causado": 0, "dano_recebido": 0,
              "critico": False, "vantagem": False, "habilidade": None}
    if acertou:
        batalha.acertos_seguidos += 1
        fator, especie = 1.0, aluno.criatura
        if VANTAGEM.get(meu["tipo"]) == treinador["tipo"]:
            fator *= 1.25
            evento["vantagem"] = True
        critico = rapido or (especie == "certeira" and batalha.acertos_seguidos >= 2)
        if critico:
            fator *= 1.5
            evento["critico"] = True
        if especie == "certeira" and batalha.acertos_seguidos >= 2:
            evento["habilidade"] = meu["habilidade"]
        if especie == "exploradora" and ex.tipo == "completar":
            fator *= 1.3
            evento["habilidade"] = meu["habilidade"]
        if especie == "independente":
            fator *= 1.2
            evento["habilidade"] = meu["habilidade"]
        if especie == "constante":
            dias = sequencia(sessao, aluno.id)["dias"]
            if dias:
                fator *= 1 + min(dias * 0.05, 0.3)
                evento["habilidade"] = meu["habilidade"]
        dano = round(meu["dano"] * fator)
        batalha.vida_treinador = max(0, batalha.vida_treinador - dano)
        evento["dano_causado"] = dano
    else:
        batalha.acertos_seguidos = 0
        batalha.erros += 1
        if aluno.criatura == "persistente" and batalha.erros == 1:
            evento["habilidade"] = meu["habilidade"]  # o primeiro erro não tira vida
        else:
            dano = treinador["dano"]
            if VANTAGEM.get(treinador["tipo"]) == meu["tipo"]:
                dano = round(dano * 1.25)
            batalha.vida_aluno = max(0, batalha.vida_aluno - dano)
            evento["dano_recebido"] = dano
    batalha.indice += 1
    batalha.pergunta_desde = agora()
    evento["vitoria"] = None
    if batalha.vida_treinador == 0:
        batalha.estado = "vencida"
        evento["vitoria"] = _concluir_desafio_final(sessao, aluno, modulo)
    elif batalha.vida_aluno == 0:
        batalha.estado = "perdida"
    return evento


def _desafio_final(sessao: Session, modulo_id: str) -> Exercicio | None:
    return sessao.scalar(select(Exercicio).where(Exercicio.modulo_id == modulo_id, Exercicio.eh_desafio_final.is_(True)))


def _concluir_desafio_final(sessao: Session, aluno: Usuario, modulo: Modulo) -> dict:
    """Vencer o treinador conclui o desafio final da sala. Na primeira vitória entra o XP (como um envio certo),
    e as tentativas são as batalhas jogadas nesta sala: perder antes desconta XP, como errar um exercício."""
    final = _desafio_final(sessao, modulo.id)
    if final is None:
        return {"primeira": False, "xp": 0, "partes": [], "modulo_concluido": False}
    progresso = sessao.scalar(select(ProgressoExercicio).where(
        ProgressoExercicio.aluno_id == aluno.id, ProgressoExercicio.exercicio_id == final.id))
    if progresso and progresso.concluido_em:
        return {"primeira": False, "xp": 0, "partes": [], "modulo_concluido": False}
    tentativas = sessao.scalar(select(func.count()).select_from(Batalha).where(
        Batalha.aluno_id == aluno.id, Batalha.modulo_id == modulo.id)) or 1
    if progresso is None:
        progresso = ProgressoExercicio(aluno_id=aluno.id, exercicio_id=final.id, tentativas=0)
        sessao.add(progresso)
    progresso.tentativas = tentativas
    progresso.concluido_em = agora()
    progresso.tentativas_ate_acertar = tentativas
    sessao.flush()
    modulo_concluido = registrar_conclusao_do_modulo(sessao, aluno.id, modulo.id)
    ganho = calcular_xp(final.xp_base, tentativas, 0, modulo_concluido)
    sessao.add(Envio(aluno_id=aluno.id, exercicio_id=final.id, resposta="(batalha vencida contra o treinador)",
                     correto=True, testes_passados=0, testes_total=0, dicas_vistas=0, xp_ganho=ganho.total))
    return {"primeira": True, "xp": ganho.total, "partes": ganho.partes, "modulo_concluido": modulo_concluido}


def situacao(sessao: Session, aluno: Usuario, modulo: Modulo, batalha: Batalha | None) -> dict:
    vencidas = salas_vencidas(sessao, aluno.id)
    final = _desafio_final(sessao, modulo.id)
    dados = {
        "modulo": {"id": modulo.id, "titulo": modulo.titulo, "ordem": modulo.ordem},
        "treinador": treinador_da_sala(modulo),
        "criatura": ficha_da_criatura(sessao, aluno) if aluno.criatura else None,
        "pronto": pronto_para_batalha(sessao, aluno, modulo.id),
        "ja_venceu": modulo.id in vencidas,
        "desafio_final": {"id": final.id, "titulo": final.titulo} if final else None,
        "batalha": None,
    }
    if batalha:
        dados["batalha"] = {
            "id": batalha.id, "estado": batalha.estado, "turno": batalha.indice + 1,
            "vida_aluno": batalha.vida_aluno, "vida_maxima_aluno": batalha.vida_maxima_aluno,
            "vida_treinador": batalha.vida_treinador, "vida_maxima_treinador": batalha.vida_maxima_treinador,
            "pergunta": pergunta_atual(sessao, batalha), "rapido_segundos": RAPIDO_SEGUNDOS,
        }
    return dados


def contar_vitorias(sessao: Session, aluno_id: int) -> int:
    return sessao.scalar(select(func.count()).select_from(Batalha).where(
        Batalha.aluno_id == aluno_id, Batalha.estado == "vencida")) or 0

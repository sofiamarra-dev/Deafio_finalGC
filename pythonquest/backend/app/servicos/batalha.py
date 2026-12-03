"""Batalha contra o treinador no fim de cada sala.

Corrida de digitação: cada turno mostra uma linha de Python tirada das soluções da própria sala, depois de uma
contagem (3, 2, 1, Já!). O treinador também "digita" a linha, num tempo que aparece numa barra (tempo_do_treinador_ms,
mais curto nas salas mais avançadas). Digitou a linha igualzinho ANTES do treinador: a sua criatura ataca.
Errou a linha ou foi mais devagar: o treinador ataca. A batalha É o desafio final da sala:
zerou a vida do treinador, o desafio final fica concluído (com XP) e a porta para a próxima sala abre.
Tudo é conferido aqui no servidor, com o relógio do servidor.

Bônus de dano:
- tipo: cada tipo leva vantagem sobre outro (VANTAGEM), +25%;
- relâmpago: terminou em até FRACAO_RELAMPAGO do tempo do treinador, golpe crítico +50%;
- habilidade da criatura (uma por espécie, veja HABILIDADES)."""
import random
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import Batalha, Envio, Exercicio, Modulo, ProgressoExercicio, Usuario
from app.modelos.tempo import agora
from app.servicos.catalogo import visual
from app.servicos.criatura import ESPECIES, forma_da_criatura
from app.servicos.jogador import calcular_xp, sequencia
from app.servicos.progressao import exercicios_concluidos, registrar_conclusao_do_modulo

BYTES_PRIMEIRA_VITORIA = 20
PAUSA_SEGUNDOS = 4                       # entre um turno e outro: a tela mostra o golpe e conta 3, 2, 1
FRACAO_RELAMPAGO = 0.6                   # terminou em até 60% do tempo do treinador: golpe crítico
MS_MINIMO_POR_CARACTERE = 40             # mais rápido que isso ninguém digita: foi colado, não vale
LINHA_MINIMA, LINHA_MAXIMA = 10, 48      # tamanho das linhas tiradas das soluções
LINHA_LONGA = 25                         # a partir daqui a linha conta como "longa" (habilidade da exploradora)
LINHAS_BASICAS = [
    'print("Olá, mundo!")', 'nome = input("Seu nome: ")', 'idade = int(input())', 'print(nome, "tem", idade, "anos")',
    'total = preco * quantidade', 'media = (nota1 + nota2) / 2', 'if idade >= 18:', 'elif nota >= 5:',
    'print("Aprovado")', 'if n % 2 == 0:', 'resto = valor % 50', 'print(f"Total: {total}")',
    'if x > 0 and x < 10:', 'pontos = pontos + 10', 'print(a + b)', 'altura = float(input())',
]

# Cada tipo vence o próximo da lista, e o último vence o primeiro:
# a eletricidade conduz na água, a água apaga o fogo, o fogo queima a planta,
# a planta cresce e cobre a sombra, e a sombra engole a luz do elétrico.
CICLO = ["Elétrico", "Água", "Fogo", "Planta", "Sombra"]
VANTAGEM = {t: CICLO[(i + 1) % len(CICLO)] for i, t in enumerate(CICLO)}

HABILIDADES = {
    "certeira": "Assert Certeiro: a partir do 2º acerto seguido, todo golpe é crítico.",
    "persistente": "While True: o primeiro erro da batalha não tira vida.",
    "exploradora": "import antigravity: +30% de dano nas linhas longas.",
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
    batalha = sessao.scalar(select(Batalha).where(Batalha.aluno_id == aluno_id, Batalha.modulo_id == modulo_id,
                                                  Batalha.estado == "andamento").order_by(Batalha.id.desc()).limit(1))
    if batalha and (not batalha.perguntas or sessao.get(Exercicio, batalha.perguntas[0]) is not None):
        # batalha do tempo das perguntas de múltipla escolha (guardava ids de exercícios): começa de novo
        batalha.estado = "cancelada"
        sessao.flush()
        return None
    return batalha


def digitou_igual(resposta: str, linha: str) -> bool:
    """Igual à linha, sem contar espaços repetidos ou nas pontas (maiúsculas, aspas e símbolos contam)."""
    return " ".join(resposta.split()) == " ".join(linha.split())


def linhas_das_solucoes(sessao: Session, exercicio_ids) -> list[str]:
    """Linhas de código das soluções destes exercícios, sem repetir, sem comentários e de tamanho bom para digitar."""
    linhas = []
    for solucao in sessao.scalars(select(Exercicio.solucao).where(Exercicio.id.in_(list(exercicio_ids)))):
        for linha in (solucao or "").splitlines():
            linha = linha.strip()
            if LINHA_MINIMA <= len(linha) <= LINHA_MAXIMA and not linha.startswith("#") and linha not in linhas:
                linhas.append(linha)
    return linhas


def completar_com_basicas(linhas: list[str], quantidade: int) -> list[str]:
    linhas = list(linhas)
    random.shuffle(linhas)
    basicas = [l for l in LINHAS_BASICAS if l not in linhas]
    random.shuffle(basicas)
    return (linhas + basicas)[:quantidade]


def _sortear_linhas(sessao: Session, modulo_id: str) -> list[str]:
    linhas = linhas_das_solucoes(sessao, [e.id for e in _exercicios_da_sala(sessao, modulo_id)])
    return completar_com_basicas(linhas, max(len(linhas), 12))


def tempo_do_treinador_ms(linha: str, ordem_da_sala: int) -> int:
    """Quanto o treinador leva para digitar a linha: 1,5 s para começar e mais um tanto por letra,
    de 480 ms por letra na Sala 1 até 280 ms na Sala 6 (nunca menos que 250 ms)."""
    por_letra = max(250, 480 - 40 * (ordem_da_sala - 1))
    return 1500 + len(linha) * por_letra


def ficha_da_criatura(sessao: Session, aluno: Usuario) -> dict:
    forma = forma_da_criatura(sessao, aluno.id)
    especie = ESPECIES[aluno.criatura]
    estilo = visual(aluno)  # o golpe e a comemoração comprados na loja
    return {"especie": aluno.criatura, "forma": forma, "nome": especie["formas"][forma - 1], "tipo": especie["tipo"],
            "habilidade": especie["habilidade"], "efeito": HABILIDADES[aluno.criatura],
            "pintura": aluno.avatar if aluno.escolheu_cor else None,
            "golpe": estilo["golpe"], "comemoracao": estilo["comemoracao"],
            "vida": 100 + 15 * (forma - 1), "dano": 26 + 6 * (forma - 1)}


def iniciar(sessao: Session, aluno: Usuario, modulo: Modulo) -> Batalha:
    if not pronto_para_batalha(sessao, aluno, modulo.id):
        raise BatalhaRecusada("Conclua os exercícios Fácil e Intermediário da sala para enfrentar o treinador.")
    andamento = batalha_em_andamento(sessao, aluno.id, modulo.id)
    if andamento:
        return andamento
    meu, treinador = ficha_da_criatura(sessao, aluno), treinador_da_sala(modulo)
    batalha = Batalha(aluno_id=aluno.id, modulo_id=modulo.id, perguntas=_sortear_linhas(sessao, modulo.id),
                      vida_aluno=meu["vida"], vida_maxima_aluno=meu["vida"],
                      vida_treinador=treinador["vida"], vida_maxima_treinador=treinador["vida"],
                      pergunta_desde=agora() + timedelta(seconds=PAUSA_SEGUNDOS))  # contagem antes da 1ª linha
    sessao.add(batalha)
    sessao.flush()
    return batalha


def _linha_atual(batalha: Batalha) -> str:
    return batalha.perguntas[batalha.indice % len(batalha.perguntas)]


def _ms(delta: timedelta) -> int:
    return int(delta / timedelta(milliseconds=1))


def pergunta_atual(sessao: Session, batalha: Batalha) -> dict | None:
    """A linha só aparece depois da contagem; antes disso a tela recebe só quanto falta para começar."""
    if batalha.estado != "andamento":
        return None
    modulo = sessao.get(Modulo, batalha.modulo_id)
    linha = _linha_atual(batalha)
    falta = _ms(batalha.pergunta_desde - agora())
    return {"tipo": "digitar", "comeca_em_ms": max(0, falta), "codigo": None if falta > 0 else linha,
            "tempo_treinador_ms": tempo_do_treinador_ms(linha, modulo.ordem),
            "passou_ms": max(0, -falta)}


def responder(sessao: Session, aluno: Usuario, batalha: Batalha, resposta: str) -> dict:
    if batalha.estado != "andamento":
        raise BatalhaRecusada("Esta batalha já terminou.")
    if agora() < batalha.pergunta_desde:
        raise BatalhaRecusada("A linha ainda não apareceu.")
    modulo = sessao.get(Modulo, batalha.modulo_id)
    meu, treinador = ficha_da_criatura(sessao, aluno), treinador_da_sala(modulo)
    linha = _linha_atual(batalha)
    ms, tempo_treinador = _ms(agora() - batalha.pergunta_desde), tempo_do_treinador_ms(linha, modulo.ordem)
    digitou_certo = digitou_igual(resposta, linha)
    if digitou_certo and ms < len(linha) * MS_MINIMO_POR_CARACTERE:
        raise BatalhaRecusada("Rápido demais! Digite a linha, sem colar.")
    acertou = digitou_certo and ms <= tempo_treinador  # quem digita mais rápido ataca
    evento = {"acertou": acertou, "digitou_certo": digitou_certo, "linha": linha, "ms": ms,
              "tempo_treinador_ms": tempo_treinador, "explicacao": "", "dano_causado": 0, "dano_recebido": 0,
              "critico": False, "vantagem": False, "habilidade": None}
    if acertou:
        batalha.acertos_seguidos += 1
        fator, especie = 1.0, aluno.criatura
        if VANTAGEM.get(meu["tipo"]) == treinador["tipo"]:
            fator *= 1.25
            evento["vantagem"] = True
        relampago = ms <= tempo_treinador * FRACAO_RELAMPAGO
        critico = relampago or (especie == "certeira" and batalha.acertos_seguidos >= 2)
        if critico:
            fator *= 1.5
            evento["critico"] = True
        if especie == "certeira" and batalha.acertos_seguidos >= 2:
            evento["habilidade"] = meu["habilidade"]
        if especie == "exploradora" and len(linha) >= LINHA_LONGA:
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
    batalha.pergunta_desde = agora() + timedelta(seconds=PAUSA_SEGUNDOS)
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
            "pergunta": pergunta_atual(sessao, batalha), "fracao_relampago": FRACAO_RELAMPAGO,
        }
    return dados


def contar_vitorias(sessao: Session, aluno_id: int) -> int:
    return sessao.scalar(select(func.count()).select_from(Batalha).where(
        Batalha.aluno_id == aluno_id, Batalha.estado == "vencida")) or 0

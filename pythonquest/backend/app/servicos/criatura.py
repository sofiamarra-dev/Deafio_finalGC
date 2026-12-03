"""A criatura que nasce do ovo depende do JEITO de estudar, comparado com o da turma.

Cinco notas, cada uma de 0 a 100, tiradas do que está gravado (envios, dicas, progresso). Todas dão para medir
num dia só de uso:
- certeira (Assertinho): acerta de primeira
- persistente (Whilinho): acerta depois de errar várias vezes (não desiste)
- exploradora (Pytinho): quantidade de exercícios feitos
- independente (Lambdinha): acerta sem abrir dica
- constante (Yieldo): abre dica e chega lá, um passo por vez

A espécie é a da nota em que o aluno MAIS SE DESTACA da média da turma (e não a da nota mais alta). Assim a turma
fica variada mesmo quando todo mundo estuda no mesmo dia: quase todo mundo acerta sem dica, então ser
"independente" só ganha quem foge do comum. Com poucos colegas para comparar, a média usa valores de referência.

Enquanto o ovo não eclode, a criatura "em formação" pode mudar. Quando o ovo eclode (primeira sala concluída),
a espécie fica gravada para sempre. Depois ela evolui na lojinha: forma 1, forma 2 e forma final."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import Compra, Envio, Exercicio, Matricula, ProgressoExercicio, ProgressoModulo, Usuario
from app.servicos.progressao import ESTAGIO_NASCEU, estagio_do_ovo

ESPECIES = {
    "certeira": {"formas": ["Assertinho", "Assertor", "Assertrix"], "nome": "Assertinho", "traco": "Acerta de primeira", "tipo": "Água", "habilidade": "Assert Certeiro",
                 "frase": "Confere tudo antes de agir, como um assert, e quase nunca erra o alvo."},
    "persistente": {"formas": ["Whilinho", "Whilodon", "Whilossauro"], "nome": "Whilinho", "traco": "Não desiste", "tipo": "Fogo", "habilidade": "While True",
                    "frase": "Repete até conseguir, como um while. Cada erro deixa a armadura mais forte."},
    "exploradora": {"formas": ["Pytinho", "Pythorn", "Pythondra"], "nome": "Pytinho", "traco": "Faz muitos exercícios", "tipo": "Planta", "habilidade": "import antigravity",
                    "frase": "Não para no mínimo: quanto mais exercício, mais ele cresce."},
    "independente": {"formas": ["Lambdinha", "Lambdusk", "Lambdark"], "nome": "Lambdinha", "traco": "Resolve sem dica", "tipo": "Sombra", "habilidade": "Função Anônima",
                     "frase": "Como uma função lambda, não precisa de nome nem de ajuda: resolve tudo sozinho."},
    "constante": {"formas": ["Yieldo", "Yieldron", "Yieldorus"], "nome": "Yieldo", "traco": "Aprende com as dicas", "tipo": "Elétrico", "habilidade": "Yield Diário",
                  "frase": "Vai um passo por vez, como o yield: pega uma dica, entende e chega lá."},
}
ORDEM = list(ESPECIES)  # desempate: a ordem acima
MINIMO_EXERCICIOS = 3  # antes disso, ainda é cedo para saber o jeito de estudar
ESTAGIO_ECLOSAO = 6  # ovo da turma: estágio em que ele eclode
SALAS_PARA_CHOCAR = 1  # ovo do aluno: choca ao concluir a primeira sala
# Média "de referência" de cada nota, usada enquanto a turma ainda tem poucos alunos para comparar.
# Ela pesa como PESO_REFERENCIA colegas; com a turma grande, quase só a média real conta.
REFERENCIA = {"certeira": 60, "persistente": 20, "exploradora": 25, "independente": 75, "constante": 25}
PESO_REFERENCIA = 3


def _pct(valor, total):
    return round(100 * min(valor / total, 1)) if total else 0


def notas_de(sessao: Session, ids: list[int]) -> dict[int, dict]:
    """As 5 notas de vários alunos de uma vez (3 consultas, não importa quantos alunos)."""
    if not ids:
        return {}
    total = sessao.scalar(select(func.count()).select_from(Exercicio)) or 1
    feitos, de_primeira, persistentes = {i: 0 for i in ids}, {i: 0 for i in ids}, {i: 0 for i in ids}
    for aluno_id, tentativas in sessao.execute(select(ProgressoExercicio.aluno_id, ProgressoExercicio.tentativas_ate_acertar)
                                               .where(ProgressoExercicio.aluno_id.in_(ids), ProgressoExercicio.concluido_em.is_not(None))):
        feitos[aluno_id] += 1
        de_primeira[aluno_id] += tentativas == 1
        persistentes[aluno_id] += (tentativas or 0) >= 3
    sem_dica, com_dica = {i: 0 for i in ids}, {i: 0 for i in ids}
    for aluno_id, dicas in sessao.execute(select(Envio.aluno_id, Envio.dicas_vistas)  # o acerto que valeu (o primeiro)
                                          .where(Envio.aluno_id.in_(ids), Envio.xp_ganho > 0)):
        (com_dica if dicas else sem_dica)[aluno_id] += 1
    return {i: {"feitos": feitos[i], "valores": {
        "certeira": _pct(de_primeira[i], feitos[i]),
        "persistente": _pct(persistentes[i] * 3, feitos[i]),  # acertar depois de 2+ erros vale mais: é raro
        "exploradora": _pct(feitos[i], total),
        "independente": _pct(sem_dica[i], feitos[i]),
        "constante": _pct(com_dica[i] * 2, feitos[i]),        # um acerto com dica a cada 2 = 100
    }} for i in ids}


def _colegas(sessao: Session, aluno_id: int) -> list[int]:
    """Com quem comparar: a turma do aluno; sem turma, todos os alunos."""
    turmas = select(Matricula.turma_id).where(Matricula.aluno_id == aluno_id)
    if sessao.scalar(select(func.count()).select_from(turmas.subquery())):
        consulta = select(Matricula.aluno_id).where(Matricula.turma_id.in_(turmas))
    else:
        consulta = select(Usuario.id).where(Usuario.papel == "aluno")
    return list(set(sessao.scalars(consulta)))


def media_da_turma(notas: dict[int, dict], sem: int | None = None) -> dict:
    """Média de cada nota entre quem já fez o mínimo de exercícios, puxada para a REFERENCIA quando são poucos."""
    validos = [n["valores"] for i, n in notas.items() if i != sem and n["feitos"] >= MINIMO_EXERCICIOS]
    return {t: round((sum(v[t] for v in validos) + REFERENCIA[t] * PESO_REFERENCIA) / (len(validos) + PESO_REFERENCIA))
            for t in ORDEM}


def especie_de(valores: dict, media: dict) -> str:
    """A nota em que o aluno mais passa da média (empate: a ordem de ESPECIES)."""
    return max(ORDEM, key=lambda t: (valores[t] - media[t], -ORDEM.index(t)))


def _jeito(sessao: Session, aluno_id: int) -> tuple[dict, dict]:
    notas = notas_de(sessao, _colegas(sessao, aluno_id) + [aluno_id])
    return notas[aluno_id], media_da_turma(notas, sem=aluno_id)


def forma_da_criatura(sessao: Session, aluno_id: int) -> int:
    """1 = acabou de nascer; 2 e 3 = evoluções compradas na lojinha."""
    feitas = set(sessao.scalars(select(Compra.item_id).where(Compra.aluno_id == aluno_id)))
    return 3 if "evolucao-3" in feitas else 2 if "evolucao-2" in feitas else 1


def criatura_do_aluno(sessao: Session, aluno: Usuario) -> dict:
    estagio = sessao.scalar(select(func.count()).select_from(ProgressoModulo).where(ProgressoModulo.aluno_id == aluno.id)) or 0
    dados, media = _jeito(sessao, aluno.id)
    if not aluno.criatura and estagio_do_ovo(sessao, aluno.id) >= ESTAGIO_NASCEU:
        aluno.criatura = especie_de(dados["valores"], media)  # quem já tinha chegado lá antes desta regra
    if aluno.criatura:
        especie, situacao = aluno.criatura, "nasceu"
    elif dados["feitos"] < MINIMO_EXERCICIOS:
        especie, situacao = None, "cedo"
    else:
        especie, situacao = especie_de(dados["valores"], media), "formando"
    forma = forma_da_criatura(sessao, aluno.id) if situacao == "nasceu" else 1
    info = dict(ESPECIES[especie]) if especie else {}
    if info:
        info["nome"] = info["formas"][forma - 1]
    # As notas NÃO vão para o navegador: que jeito de estudar dá cada criatura é segredo (o aluno descobre estudando).
    return {"situacao": situacao, "especie": especie, "forma": forma, **info,
            "estagio": estagio, "minimo": MINIMO_EXERCICIOS, "feitos": dados["feitos"]}


def fixar_se_eclodiu(sessao: Session, aluno: Usuario) -> None:
    """Chamado quando uma sala é concluída: na primeira, o ovo choca e a espécie fica gravada."""
    if not aluno.criatura and estagio_do_ovo(sessao, aluno.id) >= ESTAGIO_NASCEU:
        dados, media = _jeito(sessao, aluno.id)
        aluno.criatura = especie_de(dados["valores"], media)


def ovo_da_turma(sessao: Session, turma_id: int) -> dict:
    """O ovo coletivo: cada sala que QUALQUER aluno da turma conclui aquece o ovo.
    Ele racha um estágio quando a turma soma, em média, uma sala por aluno. Para eclodir, todo mundo precisa chegar
    ao fim junto: quem está na frente ganha motivo para ajudar quem está atrás."""
    alunos = list(sessao.scalars(select(Matricula.aluno_id).where(Matricula.turma_id == turma_id)))
    n = len(alunos)
    salas = 0
    if alunos:
        salas = sessao.scalar(select(func.count()).select_from(ProgressoModulo)
                              .where(ProgressoModulo.aluno_id.in_(alunos))) or 0
    estagio = min(salas // n, ESTAGIO_ECLOSAO) if n else 0
    proximo = (estagio + 1) * n if estagio < ESTAGIO_ECLOSAO else None
    votos = {}
    notas = notas_de(sessao, alunos)
    for aluno in sessao.scalars(select(Usuario).where(Usuario.id.in_(alunos))):
        if aluno.criatura or notas[aluno.id]["feitos"] >= MINIMO_EXERCICIOS:
            especie = aluno.criatura or especie_de(notas[aluno.id]["valores"], media_da_turma(notas, sem=aluno.id))
            votos[especie] = votos.get(especie, 0) + 1
    especie = max(ORDEM, key=lambda e: (votos.get(e, 0), -ORDEM.index(e))) if votos else None
    return {"alunos": n, "salas": salas, "estagio": estagio, "salas_para_proximo": proximo - salas if proximo else 0,
            "especie": especie, "nome_especie": ESPECIES[especie]["nome"] if especie else None,
            "votos": [{"especie": e, "nome": ESPECIES[e]["nome"], "alunos": votos[e]} for e in ORDEM if e in votos]}

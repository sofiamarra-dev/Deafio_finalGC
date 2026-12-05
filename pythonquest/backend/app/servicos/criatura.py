"""A criatura que nasce do ovo é SORTEADA pelo servidor na hora em que o ovo choca (primeira sala concluída).

O sorteio é equilibrado: sai uma das espécies que MENOS aparecem na turma do aluno (sem turma, entre todos os alunos).
Assim, numa sala cheia, as cinco espécies aparecem mais ou menos na mesma quantidade, e ninguém sabe qual vai sair.

Antes de chocar, o ovo é surpresa: nenhuma espécie aparece. Depois de sorteada, a espécie fica gravada para sempre
e evolui na lojinha: forma 1, forma 2 e forma final."""
import random

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import Compra, Matricula, ProgressoModulo, Usuario
from app.servicos.progressao import ESTAGIO_NASCEU, estagio_do_ovo

ESPECIES = {
    "certeira": {"formas": ["Splashy", "Splashor", "Splashrix"], "nome": "Splashy", "tipo": "Água", "habilidade": "Assert Certeiro",
                 "frase": "Confere tudo antes de agir, como um assert, e quase nunca erra o alvo."},
    "persistente": {"formas": ["Whilinho", "Whilodon", "Whilossauro"], "nome": "Whilinho", "tipo": "Fogo", "habilidade": "While True",
                    "frase": "Repete até conseguir, como um while. Cada erro deixa a armadura mais forte."},
    "exploradora": {"formas": ["Pytinho", "Pythorn", "Pythondra"], "nome": "Pytinho", "tipo": "Planta", "habilidade": "import antigravity",
                    "frase": "Não para no mínimo: quanto mais exercício, mais ele cresce."},
    "independente": {"formas": ["Lambdinha", "Lambdusk", "Lambdark"], "nome": "Lambdinha", "tipo": "Sombra", "habilidade": "Função Anônima",
                     "frase": "Como uma função lambda, não precisa de nome nem de ajuda: resolve tudo sozinho."},
    "constante": {"formas": ["Yieldo", "Yieldron", "Yieldorus"], "nome": "Yieldo", "tipo": "Elétrico", "habilidade": "Yield Diário",
                  "frase": "Vai um passo por vez, como o yield: pega uma dica, entende e chega lá."},
}
ORDEM = list(ESPECIES)
ESTAGIO_ECLOSAO = 6  # ovo da turma: estágio em que ele eclode


def _colegas(sessao: Session, aluno_id: int) -> list[int]:
    """Com quem dividir as espécies: a turma do aluno; sem turma, todos os alunos."""
    turmas = select(Matricula.turma_id).where(Matricula.aluno_id == aluno_id)
    if sessao.scalar(select(func.count()).select_from(turmas.subquery())):
        consulta = select(Matricula.aluno_id).where(Matricula.turma_id.in_(turmas))
    else:
        consulta = select(Usuario.id).where(Usuario.papel == "aluno")
    return [i for i in set(sessao.scalars(consulta)) if i != aluno_id]


def sortear_especie(sessao: Session, aluno_id: int, sorteio: random.Random | None = None) -> str:
    """Sorteia entre as espécies que menos aparecem entre os colegas (a turma fica variada)."""
    colegas = _colegas(sessao, aluno_id)
    contagem = {e: 0 for e in ORDEM}
    if colegas:
        for especie in sessao.scalars(select(Usuario.criatura).where(Usuario.id.in_(colegas), Usuario.criatura.is_not(None))):
            if especie in contagem:
                contagem[especie] += 1
    menor = min(contagem.values())
    return (sorteio or random).choice([e for e in ORDEM if contagem[e] == menor])


def forma_da_criatura(sessao: Session, aluno_id: int) -> int:
    """1 = acabou de nascer; 2 e 3 = evoluções compradas na lojinha."""
    feitas = set(sessao.scalars(select(Compra.item_id).where(Compra.aluno_id == aluno_id)))
    return 3 if "evolucao-3" in feitas else 2 if "evolucao-2" in feitas else 1


def criatura_do_aluno(sessao: Session, aluno: Usuario) -> dict:
    estagio = sessao.scalar(select(func.count()).select_from(ProgressoModulo).where(ProgressoModulo.aluno_id == aluno.id)) or 0
    fixar_se_eclodiu(sessao, aluno)  # quem já tinha chegado lá antes desta regra
    if not aluno.criatura:
        return {"situacao": "ovo", "especie": None, "forma": 1, "estagio": estagio}
    forma = forma_da_criatura(sessao, aluno.id)
    info = dict(ESPECIES[aluno.criatura])
    info["nome"] = info["formas"][forma - 1]
    return {"situacao": "nasceu", "especie": aluno.criatura, "forma": forma, **info, "estagio": estagio}


def fixar_se_eclodiu(sessao: Session, aluno: Usuario) -> None:
    """Chamado quando uma sala é concluída: na primeira, o ovo choca e a espécie sorteada fica gravada."""
    if not aluno.criatura and estagio_do_ovo(sessao, aluno.id) >= ESTAGIO_NASCEU:
        aluno.criatura = sortear_especie(sessao, aluno.id)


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
    for especie in sessao.scalars(select(Usuario.criatura).where(Usuario.id.in_(alunos), Usuario.criatura.is_not(None))):
        if especie in ESPECIES:
            votos[especie] = votos.get(especie, 0) + 1
    especie = max(ORDEM, key=lambda e: (votos.get(e, 0), -ORDEM.index(e))) if votos else None
    return {"alunos": n, "salas": salas, "estagio": estagio, "salas_para_proximo": proximo - salas if proximo else 0,
            "especie": especie, "nome_especie": ESPECIES[especie]["nome"] if especie else None,
            "votos": [{"especie": e, "nome": ESPECIES[e]["nome"], "alunos": votos[e]} for e in ORDEM if e in votos]}

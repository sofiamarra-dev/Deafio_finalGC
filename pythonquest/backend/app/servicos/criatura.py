"""A criatura que nasce do ovo depende da SEQUÊNCIA: quantos dias seguidos o aluno estudou.

Cada faixa de dias seguidos (com pelo menos um acerto por dia) tem uma espécie, veja FAIXAS:
1 dia Assertinho, 2 Whilinho, 3 Pytinho, 4 Lambdinha, 5 ou mais Yieldo.
Enquanto o ovo não eclode, a criatura "em formação" acompanha a sequência e pode mudar.
Quando o ovo eclode (primeira sala concluída), vale a sequência daquele dia e a espécie fica gravada para sempre.
Depois ela evolui na lojinha: forma 1 (nasceu), forma 2 e forma final, cada uma com um nome."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import Compra, Envio, Matricula, ProgressoModulo, Usuario
from app.servicos.jogador import sequencia
from app.servicos.progressao import ESTAGIO_NASCEU, estagio_do_ovo

ESPECIES = {
    "certeira": {"formas": ["Assertinho", "Assertor", "Assertrix"], "nome": "Assertinho", "tipo": "Água", "habilidade": "Assert Certeiro",
                 "frase": "Confere tudo antes de agir, como um assert, e quase nunca erra o alvo."},
    "persistente": {"formas": ["Whilinho", "Whilodon", "Whilossauro"], "nome": "Whilinho", "tipo": "Fogo", "habilidade": "While True",
                    "frase": "Repete até conseguir, como um while. Cada erro deixa a armadura mais forte."},
    "exploradora": {"formas": ["Pytinho", "Pythorn", "Pythondra"], "nome": "Pytinho", "tipo": "Planta", "habilidade": "import antigravity",
                    "frase": "Não fica só no caminho obrigatório: vai atrás dos desafios extras."},
    "independente": {"formas": ["Lambdinha", "Lambdusk", "Lambdark"], "nome": "Lambdinha", "tipo": "Sombra", "habilidade": "Função Anônima",
                     "frase": "Como uma função lambda, não precisa de nome nem de ajuda: resolve tudo sozinho."},
    "constante": {"formas": ["Yieldo", "Yieldron", "Yieldorus"], "nome": "Yieldo", "tipo": "Elétrico", "habilidade": "Yield Diário",
                  "frase": "Entrega um pouquinho por vez, como o yield. Um pouco por dia, sem pular nenhum."},
}
ORDEM = list(ESPECIES)
FAIXAS = ORDEM  # dias seguidos -> espécie: 1 dia a primeira, 2 a segunda... 5 ou mais a última
ESTAGIO_ECLOSAO = 6  # ovo da turma: estágio em que ele eclode
SALAS_PARA_CHOCAR = 1  # ovo do aluno: choca ao concluir a primeira sala


def especie_pela_sequencia(dias: int) -> str:
    return FAIXAS[min(max(dias, 1), len(FAIXAS)) - 1]


def ja_acertou(sessao: Session, aluno_id: int) -> bool:
    return bool(sessao.scalar(select(func.count()).select_from(Envio).where(Envio.aluno_id == aluno_id, Envio.correto)))


def forma_da_criatura(sessao: Session, aluno_id: int) -> int:
    """1 = acabou de nascer; 2 e 3 = evoluções compradas na lojinha."""
    feitas = set(sessao.scalars(select(Compra.item_id).where(Compra.aluno_id == aluno_id)))
    return 3 if "evolucao-3" in feitas else 2 if "evolucao-2" in feitas else 1


def criatura_do_aluno(sessao: Session, aluno: Usuario) -> dict:
    dias = sequencia(sessao, aluno.id)["dias"]
    estagio = sessao.scalar(select(func.count()).select_from(ProgressoModulo).where(ProgressoModulo.aluno_id == aluno.id)) or 0
    if not aluno.criatura and estagio_do_ovo(sessao, aluno.id) >= ESTAGIO_NASCEU:
        aluno.criatura = especie_pela_sequencia(dias)  # quem já tinha chegado lá antes desta regra
    if aluno.criatura:
        especie, situacao = aluno.criatura, "nasceu"
    elif not ja_acertou(sessao, aluno.id):
        especie, situacao = None, "cedo"
    else:
        especie, situacao = especie_pela_sequencia(dias), "formando"
    forma = forma_da_criatura(sessao, aluno.id) if situacao == "nasceu" else 1
    info = dict(ESPECIES[especie]) if especie else {}
    if info:
        info["nome"] = info["formas"][forma - 1]
    return {"situacao": situacao, "especie": especie, "forma": forma, **info, "sequencia": dias,
            "faixas": [{"especie": e, "nome": ESPECIES[e]["nome"], "dias": i + 1} for i, e in enumerate(FAIXAS)],
            "estagio": estagio}


def fixar_se_eclodiu(sessao: Session, aluno: Usuario) -> None:
    """Chamado quando uma sala é concluída: na primeira, o ovo choca e a sequência do dia escolhe a espécie."""
    if not aluno.criatura and estagio_do_ovo(sessao, aluno.id) >= ESTAGIO_NASCEU:
        aluno.criatura = especie_pela_sequencia(sequencia(sessao, aluno.id)["dias"])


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
    for aluno in sessao.scalars(select(Usuario).where(Usuario.id.in_(alunos))):
        if aluno.criatura or ja_acertou(sessao, aluno.id):
            especie = aluno.criatura or especie_pela_sequencia(sequencia(sessao, aluno.id)["dias"])
            votos[especie] = votos.get(especie, 0) + 1
    especie = max(ORDEM, key=lambda e: (votos.get(e, 0), -ORDEM.index(e))) if votos else None
    return {"alunos": n, "salas": salas, "estagio": estagio, "salas_para_proximo": proximo - salas if proximo else 0,
            "especie": especie, "nome_especie": ESPECIES[especie]["nome"] if especie else None,
            "votos": [{"especie": e, "nome": ESPECIES[e]["nome"], "alunos": votos[e]} for e in ORDEM if e in votos]}

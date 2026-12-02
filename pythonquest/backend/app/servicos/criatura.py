"""A criatura que nasce do ovo depende do JEITO de estudar, não só de quanto o aluno estudou.

Cinco traços, cada um de 0 a 100, calculados a partir do que está gravado (envios, dicas, progresso):
- certeira: acerta de primeira
- persistente: acerta depois de errar várias vezes (não desiste)
- exploradora: faz os avançados opcionais, que não são obrigatórios
- independente: resolve sem abrir dica
- constante: estuda em dias diferentes, um pouco por vez

Enquanto o ovo não eclode, a criatura "em formação" é a do traço mais forte e pode mudar.
Quando o ovo eclode (primeira sala concluída), a espécie fica gravada para sempre.
Depois ela evolui na lojinha: forma 1 (nasceu), forma 2 e forma final, cada uma com um nome.

Raridade: a criatura nasce comum e fica rara e depois épica conforme os DIAS diferentes em que o aluno estudou
(dias com pelo menos um acerto; recarregar a página não conta). Veja RARIDADES. Rara e épica ganham brilho e um
pouco mais de vida na batalha."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import Compra, Envio, Exercicio, Matricula, ProgressoExercicio, ProgressoModulo, Usuario
from app.servicos.jogador import dia_local
from app.servicos.progressao import ESTAGIO_NASCEU, estagio_do_ovo

ESPECIES = {
    "certeira": {"formas": ["Assertinho", "Assertor", "Assertrix"], "nome": "Assertinho", "traco": "Certeira", "tipo": "Água", "habilidade": "Assert Certeiro",
                 "frase": "Confere tudo antes de agir, como um assert, e quase nunca erra o alvo."},
    "persistente": {"formas": ["Whilinho", "Whilodon", "Whilossauro"], "nome": "Whilinho", "traco": "Persistente", "tipo": "Fogo", "habilidade": "While True",
                    "frase": "Repete até conseguir, como um while. Cada erro deixa a armadura mais forte."},
    "exploradora": {"formas": ["Pytinho", "Pythorn", "Pythondra"], "nome": "Pytinho", "traco": "Exploradora", "tipo": "Planta", "habilidade": "import antigravity",
                    "frase": "Não fica só no caminho obrigatório: vai atrás dos desafios extras."},
    "independente": {"formas": ["Lambdinha", "Lambdusk", "Lambdark"], "nome": "Lambdinha", "traco": "Independente", "tipo": "Sombra", "habilidade": "Função Anônima",
                     "frase": "Como uma função lambda, não precisa de nome nem de ajuda: resolve tudo sozinho."},
    "constante": {"formas": ["Yieldo", "Yieldron", "Yieldorus"], "nome": "Yieldo", "traco": "Constante", "tipo": "Elétrico", "habilidade": "Yield Diário",
                  "frase": "Entrega um pouquinho por vez, como o yield. Um pouco por dia, sem pular nenhum."},
}
ORDEM = list(ESPECIES)  # desempate: a ordem acima
# (id, nome, dias de estudo para chegar, bônus de vida)
RARIDADES = [("comum", "Comum", 0, 0.0), ("raro", "Rara", 7, 0.05), ("epico", "Épica", 21, 0.10)]
MINIMO_EXERCICIOS = 3
ESTAGIO_ECLOSAO = 6  # ovo da turma: estágio em que ele eclode
SALAS_PARA_CHOCAR = 1  # ovo do aluno: choca ao concluir a primeira sala


def tracos(sessao: Session, aluno_id: int) -> dict:
    progresso = sessao.scalars(select(ProgressoExercicio).where(
        ProgressoExercicio.aluno_id == aluno_id, ProgressoExercicio.concluido_em.is_not(None))).all()
    feitos = len(progresso)
    if feitos == 0:
        return {"feitos": 0, "valores": {t: 0 for t in ORDEM}}
    de_primeira = sum(p.tentativas_ate_acertar == 1 for p in progresso)
    persistentes = sum((p.tentativas_ate_acertar or 0) >= 3 for p in progresso)
    sem_dica = sessao.scalar(select(func.count()).select_from(Envio).where(
        Envio.aluno_id == aluno_id, Envio.xp_ganho > 0, Envio.dicas_vistas == 0)) or 0
    opcionais = sessao.scalars(select(Exercicio.id).where(Exercicio.dificuldade == "avancado",
                                                          Exercicio.eh_desafio_final.is_(False))).all()
    ids_feitos = {p.exercicio_id for p in progresso}
    opcionais_feitos = sum(i in ids_feitos for i in opcionais)
    dias = {dia_local(m) for m in sessao.scalars(select(Envio.criado_em).where(Envio.aluno_id == aluno_id, Envio.correto))}

    def pct(valor, total):
        return round(100 * min(valor / total, 1)) if total else 0

    return {"feitos": feitos, "valores": {
        "certeira": pct(de_primeira, feitos),
        "persistente": pct(persistentes * 3, feitos),      # acertar depois de 2+ erros vale mais: é raro
        "exploradora": pct(opcionais_feitos, max(len(opcionais), 1)),
        "independente": pct(sem_dica, feitos),
        "constante": pct(len(dias), max(feitos / 3, 1)),   # um dia de estudo a cada 3 exercícios = 100
    }}


def especie_dominante(valores: dict) -> str:
    return max(ORDEM, key=lambda t: (valores[t], -ORDEM.index(t)))


def forma_da_criatura(sessao: Session, aluno_id: int) -> int:
    """1 = acabou de nascer; 2 e 3 = evoluções compradas na lojinha."""
    feitas = set(sessao.scalars(select(Compra.item_id).where(Compra.aluno_id == aluno_id)))
    return 3 if "evolucao-3" in feitas else 2 if "evolucao-2" in feitas else 1


def dias_de_estudo(sessao: Session, aluno_id: int) -> int:
    return len({dia_local(m) for m in sessao.scalars(select(Envio.criado_em).where(Envio.aluno_id == aluno_id, Envio.correto))})


def raridade_por_dias(dias: int) -> dict:
    atual = max((r for r in RARIDADES if dias >= r[2]), key=lambda r: r[2])
    proxima = next((r for r in RARIDADES if r[2] > dias), None)
    return {"id": atual[0], "nome": atual[1], "bonus_vida": atual[3], "dias": dias,
            "proxima": proxima[1] if proxima else None, "faltam_dias": proxima[2] - dias if proxima else 0}


def raridade_da_criatura(sessao: Session, aluno_id: int) -> dict:
    return raridade_por_dias(dias_de_estudo(sessao, aluno_id))


def criatura_do_aluno(sessao: Session, aluno: Usuario) -> dict:
    dados = tracos(sessao, aluno.id)
    estagio = sessao.scalar(select(func.count()).select_from(ProgressoModulo).where(ProgressoModulo.aluno_id == aluno.id)) or 0
    if not aluno.criatura and estagio_do_ovo(sessao, aluno.id) >= ESTAGIO_NASCEU:
        aluno.criatura = especie_dominante(dados["valores"])  # quem já tinha chegado lá antes desta regra
    if aluno.criatura:
        especie, situacao = aluno.criatura, "nasceu"
    elif dados["feitos"] < MINIMO_EXERCICIOS:
        especie, situacao = None, "cedo"
    else:
        especie, situacao = especie_dominante(dados["valores"]), "formando"
    forma = forma_da_criatura(sessao, aluno.id) if situacao == "nasceu" else 1
    info = dict(ESPECIES[especie]) if especie else {}
    if info:
        info["nome"] = info["formas"][forma - 1]
    return {"situacao": situacao, "especie": especie, "forma": forma, **info,
            "raridade": raridade_da_criatura(sessao, aluno.id) if situacao == "nasceu" else None,
            "tracos": [{"id": t, "nome": ESPECIES[t]["traco"], "valor": dados["valores"][t]} for t in ORDEM],
            "estagio": estagio, "minimo": MINIMO_EXERCICIOS, "feitos": dados["feitos"]}


def fixar_se_eclodiu(sessao: Session, aluno: Usuario) -> None:
    """Chamado quando uma sala é concluída: na primeira, o ovo choca e a espécie fica gravada."""
    if not aluno.criatura and estagio_do_ovo(sessao, aluno.id) >= ESTAGIO_NASCEU:
        aluno.criatura = especie_dominante(tracos(sessao, aluno.id)["valores"])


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
        dados = tracos(sessao, aluno.id)
        if aluno.criatura or dados["feitos"] >= MINIMO_EXERCICIOS:
            especie = aluno.criatura or especie_dominante(dados["valores"])
            votos[especie] = votos.get(especie, 0) + 1
    especie = max(ORDEM, key=lambda e: (votos.get(e, 0), -ORDEM.index(e))) if votos else None
    return {"alunos": n, "salas": salas, "estagio": estagio, "salas_para_proximo": proximo - salas if proximo else 0,
            "especie": especie, "nome_especie": ESPECIES[especie]["nome"] if especie else None,
            "votos": [{"especie": e, "nome": ESPECIES[e]["nome"], "alunos": votos[e]} for e in ORDEM if e in votos]}

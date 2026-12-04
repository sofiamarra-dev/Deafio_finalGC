from fastapi.testclient import TestClient

from app.main import app
from testes.test_trilha_e_permissoes import _resolver
from app.servicos.criatura import MINIMO_EXERCICIOS, ORDEM, REFERENCIA, especie_de, media_da_turma


def _notas(**valores):
    return {"feitos": 5, "valores": {t: valores.get(t, REFERENCIA[t]) for t in ORDEM}}


def test_nasce_a_do_jeito_em_que_mais_passa_da_media():
    media = dict(REFERENCIA)
    # quase todo mundo acerta sem dica: 90 em "independente" fica pouco acima da média (75);
    # 50 em "persistente" fica bem acima (20), então nasce o Whilinho
    assert especie_de({**media, "independente": 90, "persistente": 50}, media) == "persistente"
    assert especie_de({**media, "constante": 60}, media) == "constante"
    assert especie_de(media, media) == "certeira"  # empate: a ordem das espécies


def test_turma_que_estuda_igual_no_mesmo_dia_fica_variada():
    """48 alunos no mesmo dia: cada um nasce do que tem de diferente dos colegas, não todos iguais."""
    jeitos = [dict(certeira=95, independente=100), dict(persistente=60), dict(exploradora=70),
              dict(independente=100, certeira=50), dict(constante=80, independente=40)]
    notas = {i: _notas(**jeitos[i % len(jeitos)]) for i in range(48)}
    especies = {especie_de(notas[i]["valores"], media_da_turma(notas, sem=i)) for i in notas}
    assert especies == set(ORDEM)


def test_media_usa_a_referencia_quando_a_turma_e_pequena():
    notas = {1: _notas(certeira=100), 2: {"feitos": 1, "valores": {t: 0 for t in ORDEM}}}  # o 2 ainda não conta
    media = media_da_turma(notas)
    assert media["certeira"] == round((100 + REFERENCIA["certeira"] * 3) / 4)
    assert media["independente"] == REFERENCIA["independente"]


def test_criatura_aparece_depois_do_minimo_de_exercicios(aluno):
    assert aluno.get("/api/perfil").json()["criatura"]["situacao"] == "cedo"
    for exercicio_id in ("fundamentos-c1", "fundamentos-f1", "fundamentos-f2")[:MINIMO_EXERCICIOS]:
        _resolver(aluno, exercicio_id)
    criatura = aluno.get("/api/perfil").json()["criatura"]
    assert criatura["situacao"] == "formando" and criatura["especie"] in ORDEM
    assert "tracos" not in criatura  # o jeito de estudar de cada criatura é segredo


def test_criatura_so_e_pintada_depois_de_escolher_a_cor(aluno):
    assert aluno.get("/api/perfil").json()["pintura"] is None
    assert aluno.patch("/api/perfil", json={"apelido": "Bibi"}).json()["pintura"] is None  # só o apelido: não pinta
    perfil = aluno.patch("/api/perfil", json={"cor": "verde"}).json()
    assert perfil["pintura"] == "verde"  # escolheu o verde de propósito: agora pinta
    assert aluno.get("/api/contas/eu").json()["pintura"] == "verde"
    original = aluno.patch("/api/perfil", json={"cor": "original"}).json()  # volta ao padrão, sem cor
    assert original["pintura"] is None and original["cor"] == "verde"


def test_ovo_da_turma_racha_com_a_media_de_salas(cliente, fabrica):
    def novo(nome, email):
        c = TestClient(app)
        assert c.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, "nome": nome, "email": email, "senha": "12345678",
                                                    "codigo_turma": "ABC234"}).status_code == 201
        return c
    ana, caio = novo("Ana Souza", "ana@x.com"), novo("Caio Lima", "caio@x.com")
    from testes.test_trilha_e_permissoes import OBRIGATORIOS_MODULO_1 as obrigatorios
    for exercicio_id in obrigatorios:
        _resolver(ana, exercicio_id)
    ovo = ana.get("/api/trilha").json()["ovos_turma"][0]
    assert ovo["alunos"] == 2 and ovo["salas"] == 1 and ovo["estagio"] == 0 and ovo["salas_para_proximo"] == 1
    for exercicio_id in obrigatorios:
        _resolver(caio, exercicio_id)
    ovo = caio.get("/api/ranking?escopo=turma").json()["ovos_turma"][0]
    assert ovo["estagio"] == 1 and ovo["especie"] == "certeira"

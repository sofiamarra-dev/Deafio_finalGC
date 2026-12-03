from fastapi.testclient import TestClient

from app.main import app
from app.servicos.criatura import especie_pela_sequencia
from testes.test_trilha_e_permissoes import _resolver


def test_sequencia_escolhe_a_especie():
    assert [especie_pela_sequencia(d) for d in (0, 1, 2, 3, 4, 5, 30)] == [
        "certeira", "certeira", "persistente", "exploradora", "independente", "constante", "constante"]


def test_criatura_aparece_no_primeiro_acerto_e_acompanha_a_sequencia(aluno):
    assert aluno.get("/api/perfil").json()["criatura"]["situacao"] == "cedo"
    _resolver(aluno, "fundamentos-c1")
    criatura = aluno.get("/api/perfil").json()["criatura"]
    assert criatura["situacao"] == "formando" and criatura["sequencia"] == 1 and criatura["especie"] == "certeira"
    assert [f["dias"] for f in criatura["faixas"]] == [1, 2, 3, 4, 5]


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
        assert c.post("/api/contas/cadastro", json={"nome": nome, "email": email, "senha": "12345678",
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

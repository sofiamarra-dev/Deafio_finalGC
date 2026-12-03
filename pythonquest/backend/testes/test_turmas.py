"""Regras de turma (PAINEL-PROFESSOR.md, seção 4 e testes 16.2): um aluno numa turma só, só o professor tira,
encerrar turma libera os alunos e fecha a turma para atividades novas, e um professor não mexe na turma de outro."""
import base64

from fastapi.testclient import TestClient

from app.main import app
from app.modelos import Matricula, Turma, Usuario
from app.servicos import senhas


def _aluno(nome, email, codigo=None):
    c = TestClient(app)
    dados = {"nome": nome, "email": email, "senha": "12345678"}
    if codigo:
        dados["codigo_turma"] = codigo
    r = c.post("/api/contas/cadastro", json=dados)
    assert r.status_code == 201, r.text
    c.id = r.json()["id"]
    return c


def _professor(email="prof@escola.br", senha="senha-prof"):
    c = TestClient(app)
    assert c.post("/api/contas/entrar", json={"email": email, "senha": senha}).status_code == 200
    return c


def _turma_b(fabrica, professor_id=1):
    with fabrica() as s:
        turma = Turma(nome="Turma B", codigo_convite="XYZ789", professor_id=professor_id)
        s.add(turma)
        s.commit()
        return turma.id


def _outro_professor(fabrica):
    with fabrica() as s:
        s.add(Usuario(nome="Outra", email="outra@escola.br", senha_hash=senhas.gerar_hash("senha-outra"), papel="professor"))
        s.commit()
    return _professor("outra@escola.br", "senha-outra")


def test_aluno_numa_turma_nao_entra_em_outra_e_recebe_o_aviso(fabrica):
    _turma_b(fabrica)
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    r = ana.post("/api/contas/turma", json={"codigo_turma": "XYZ789"})
    assert r.status_code == 409
    assert r.json()["detail"] == "Você já está na turma Turma A. Para entrar em outra, peça ao professor para te tirar dela."
    assert ana.get("/api/contas/eu").json()["turmas"] == ["Turma A"]
    # o mesmo código de novo não é erro
    assert ana.post("/api/contas/turma", json={"codigo_turma": "abc234"}).status_code == 200


def test_aluno_nao_sai_sozinho_e_o_professor_tira(fabrica):
    _turma_b(fabrica)
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    assert ana.delete("/api/contas/turma/1").status_code in (404, 405)
    prof = _professor()
    assert prof.delete(f"/api/professor/turmas/1/alunos/{ana.id}").status_code == 200
    assert prof.delete(f"/api/professor/turmas/1/alunos/{ana.id}").status_code == 404  # já saiu
    assert [a["nome"] for a in prof.get("/api/professor/turmas/1/painel").json()["alunos"]] == []
    assert ana.get("/api/contas/eu").json()["turmas"] == []
    assert ana.post("/api/contas/turma", json={"codigo_turma": "XYZ789"}).json()["turmas"] == ["Turma B"]


def test_aluno_nao_tira_ninguem(fabrica):
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    bia = _aluno("Bia Lima", "bia@x.com", "ABC234")
    assert ana.delete(f"/api/professor/turmas/1/alunos/{bia.id}").status_code == 403
    assert ana.post("/api/professor/turmas/1/encerrar").status_code == 403


def test_tirado_da_turma_some_do_ranking_da_turma_mas_o_progresso_continua(fabrica):
    from testes.test_trilha_e_permissoes import _resolver
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    bia = _aluno("Bia Lima", "bia@x.com", "ABC234")
    _resolver(bia, "fundamentos-c1")
    xp_antes = bia.get("/api/perfil").json()["jogador"]["xp"]
    assert xp_antes > 0
    assert any(l["id"] == bia.id for l in ana.get("/api/ranking?escopo=turma").json()["linhas"])
    _professor().delete(f"/api/professor/turmas/1/alunos/{bia.id}")
    assert not any(l["id"] == bia.id for l in ana.get("/api/ranking?escopo=turma").json()["linhas"])
    assert bia.get("/api/perfil").json()["jogador"]["xp"] == xp_antes


def test_turma_encerrada_libera_os_alunos_e_guarda_a_historia(fabrica):
    _turma_b(fabrica)
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    prof = _professor()
    r = prof.post("/api/professor/turmas/1/encerrar")
    assert r.status_code == 200 and r.json()["encerrada"] is True
    assert [t["encerrada"] for t in prof.get("/api/professor/turmas").json() if t["id"] == 1] == [True]
    assert ana.get("/api/contas/eu").json()["turmas"] == []           # livre
    assert ana.post("/api/contas/turma", json={"codigo_turma": "XYZ789"}).status_code == 200
    assert ana.get("/api/contas/eu").json()["turmas"] == ["Turma B"]
    # a turma encerrada continua com a história: a matrícula antiga fica no banco e no painel
    with fabrica() as s:
        assert s.query(Matricula).filter_by(aluno_id=ana.id, turma_id=1).count() == 1
    assert [a["nome"] for a in prof.get("/api/professor/turmas/1/painel").json()["alunos"]] == ["Ana Souza"]


def test_turma_encerrada_nao_aceita_aluno_novo(fabrica):
    _professor().post("/api/professor/turmas/1/encerrar")
    c = TestClient(app)
    r = c.post("/api/contas/cadastro", json={"nome": "Rui", "email": "rui@x.com", "senha": "12345678", "codigo_turma": "ABC234"})
    assert r.status_code == 409 and "encerrada" in r.json()["detail"]
    rui = _aluno("Rui Melo", "rui@x.com")
    assert rui.post("/api/contas/turma", json={"codigo_turma": "ABC234"}).status_code == 409


def test_turma_encerrada_nao_aceita_atividade_nova(fabrica):
    prof = _professor()
    prof.post("/api/professor/turmas/1/encerrar")
    arquivo = base64.b64encode(b'[{"tipo": "material", "titulo": "Oi", "enunciado": "Texto"}]').decode()
    r = prof.post("/api/professor/extras", json={"turma_id": 1, "nome_arquivo": "a.json", "conteudo_base64": arquivo})
    assert r.status_code == 422 and "encerrada" in r.json()["detail"]


def test_professor_nao_mexe_na_turma_nem_nos_alunos_de_outro(fabrica):
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    outra = _outro_professor(fabrica)
    assert outra.get("/api/professor/turmas").json() == []
    assert outra.get("/api/professor/turmas/1/painel").status_code == 404
    assert outra.post("/api/professor/turmas/1/encerrar").status_code == 404
    assert outra.delete(f"/api/professor/turmas/1/alunos/{ana.id}").status_code == 404
    assert ana.get("/api/contas/eu").json()["turmas"] == ["Turma A"]
    # e não consegue tirar um aluno da própria turma usando o id de outra
    propria = outra.post("/api/professor/turmas", json={"nome": "Turma da Outra"}).json()["id"]
    assert outra.delete(f"/api/professor/turmas/{propria}/alunos/{ana.id}").status_code == 404


def test_migracao_deixa_so_a_matricula_mais_recente():
    """A migração de regras de turma apaga as matrículas antigas de quem estava em várias turmas."""
    import importlib.util
    from datetime import datetime
    from pathlib import Path
    from sqlalchemy import create_engine, text
    caminho = Path(__file__).parent.parent / "migracoes" / "versions" / "a1f2c3d4e5b6_regras_de_turma.py"
    spec = importlib.util.spec_from_file_location("migracao_turmas", caminho)
    migracao = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migracao)
    motor = create_engine("sqlite://")
    with motor.begin() as con:
        con.execute(text("CREATE TABLE matriculas (id INTEGER PRIMARY KEY, aluno_id INT, turma_id INT, entrou_em DATETIME)"))
        con.execute(text("INSERT INTO matriculas VALUES (1, 7, 1, :a), (2, 7, 2, :b), (3, 8, 1, :a)"),
                    {"a": datetime(2026, 1, 1), "b": datetime(2026, 2, 1)})
        con.execute(text(migracao.APAGAR_MATRICULAS_ANTIGAS))
        assert sorted(con.execute(text("SELECT id FROM matriculas")).scalars()) == [2, 3]

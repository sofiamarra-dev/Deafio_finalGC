"""Abas Gráficos e Alunos do painel do professor (fase 3): só leitura, com os dados que já existem."""
from fastapi.testclient import TestClient

from app.main import app
from testes.test_trilha_e_permissoes import _resolver
from testes.test_turmas import _aluno, _outro_professor, _professor


def test_painel_traz_progresso_na_trilha_e_ranking(fabrica):
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    _aluno("Bia Lima", "bia@x.com", "ABC234")
    _resolver(ana, "fundamentos-c1")
    p = _professor().get("/api/professor/turmas/1/painel").json()
    assert [s["ordem"] for s in p["trilha"]] == sorted(s["ordem"] for s in p["trilha"])
    assert all(s["alunos"] == 2 and s["concluiram"] == 0 for s in p["trilha"])
    assert [r["nome"] for r in p["ranking"]] == ["Ana Souza", "Bia Lima"]
    assert p["ranking"][0]["xp"] > 0 and p["ranking"][1]["xp"] == 0


def test_professor_ve_o_historico_de_cada_aluno(fabrica):
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    _resolver(ana, "fundamentos-c1")
    _resolver(ana, "fundamentos-f1")
    aberto = ana.get("/api/exercicios/fundamentos-f2").json()
    ana.post("/api/exercicios/fundamentos-f2/dicas")
    for errada in (",", "*"):
        ana.post("/api/exercicios/fundamentos-f2/envios", json={"resposta": errada, "abertura_id": aberto.get("abertura_id")})
    _resolver(ana, "fundamentos-f2")
    d = _professor().get(f"/api/professor/turmas/1/alunos/{ana.id}").json()
    assert d["aluno"]["nome"] == "Ana Souza" and d["aluno"]["xp"] > 0
    f2 = next(h for h in d["historico"] if h["id"] == "fundamentos-f2")
    assert f2["envios"] == 3 and f2["erros"] == 2 and f2["acertos"] == 1 and f2["concluido"] is True
    assert f2["envios_ate_acertar"] == 3 and f2["dicas"] == 1
    assert sum(t["vezes"] for t in f2["tipos_de_erro"]) == 2 and "TypeError" in {t["tipo"] for t in f2["tipos_de_erro"]}
    f1 = next(h for h in d["historico"] if h["id"] == "fundamentos-f1")
    assert f1["erros"] == 0 and f1["envios_ate_acertar"] == 1
    assert d["evolucao"]["total_envios"] == sum(h["envios"] for h in d["historico"])
    assert d["trilha"]["total_salas"] >= 1 and d["trilha"]["salas_lista"][0]["feitos"] >= 2
    assert d["extras"] == {"total": 0, "feitas": 0}


def test_aluno_sem_nada_mostra_listas_vazias(fabrica):
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    d = _professor().get(f"/api/professor/turmas/1/alunos/{ana.id}").json()
    assert d["historico"] == [] and d["evolucao"]["total_envios"] == 0 and d["trilha"]["salas"] == 0


def test_professor_so_ve_aluno_das_proprias_turmas(fabrica):
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    rui = _aluno("Rui Melo", "rui@x.com")  # sem turma
    prof = _professor()
    assert prof.get(f"/api/professor/turmas/1/alunos/{rui.id}").status_code == 404
    assert prof.get("/api/professor/turmas/1/alunos/9999").status_code == 404
    outra = _outro_professor(fabrica)
    assert outra.get(f"/api/professor/turmas/1/alunos/{ana.id}").status_code == 404
    assert ana.get(f"/api/professor/turmas/1/alunos/{ana.id}").status_code == 403
    assert TestClient(app).get(f"/api/professor/turmas/1/alunos/{ana.id}").status_code == 401

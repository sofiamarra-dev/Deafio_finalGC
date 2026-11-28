from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.modelos.tempo import agora
from app.servicos import duelo as servico
from testes.test_trilha_e_permissoes import OBRIGATORIOS_MODULO_1, _resolver, _resposta_certa_da_batalha


class Relogio:
    def __init__(self):
        self.agora = agora()

    def __call__(self):
        return self.agora

    def andar(self, segundos):
        self.agora += timedelta(seconds=segundos)


@pytest.fixture()
def relogio(monkeypatch):
    r = Relogio()
    monkeypatch.setattr(servico, "agora", r)
    servico._presenca.clear()
    return r


def _aluno(nome, email, turma="ABC234", chocar=True):
    c = TestClient(app)
    corpo = {"nome": nome, "email": email, "senha": "12345678"}
    if turma:
        corpo["codigo_turma"] = turma
    assert c.post("/api/contas/cadastro", json=corpo).status_code == 201
    if chocar:
        for exercicio_id in OBRIGATORIOS_MODULO_1[:-1]:  # termina os Fácil e Intermediário: o ovo choca
            _resolver(c, exercicio_id)
    return c


def _errada(pergunta):
    certa = _resposta_certa_da_batalha(pergunta)
    return next(o["id"] for o in pergunta["opcoes"] if o["id"] != certa)


def test_so_desafia_colega_online_com_criatura(fabrica, relogio):
    ana, caio = _aluno("Ana Souza", "ana@x.com"), _aluno("Caio Lima", "caio@x.com", chocar=False)
    fora = _aluno("Rui Melo", "rui@x.com", turma=None, chocar=False)
    ids = {c["nome"]: c["id"] for c in ana.get("/api/arena").json()["colegas"]}
    assert set(ids) == {"Caio L."}  # quem não é da turma não aparece
    assert ana.post("/api/arena/desafiar", json={"aluno_id": ids["Caio L."]}).status_code == 409  # sem criatura
    fora_id = max(ids.values()) + 1
    assert ana.post("/api/arena/desafiar", json={"aluno_id": fora_id}).status_code == 409
    assert fora.get("/api/arena").json()["colegas"] == []


def test_duelo_ao_vivo_do_convite_ao_fim(fabrica, relogio):
    ana, bia = _aluno("Ana Souza", "ana@x.com"), _aluno("Bia Reis", "bia@x.com")
    bia_id = ana.get("/api/arena").json()["colegas"][0]["id"]
    assert ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).status_code == 409  # Bia não abriu a Arena
    bia.get("/api/arena")
    duelo_id = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    assert ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).status_code == 409  # um convite por vez
    convite = bia.get("/api/arena").json()["convites"][0]
    assert convite["id"] == duelo_id and convite["de"] == "Ana S."
    d = bia.post(f"/api/arena/duelos/{duelo_id}/aceitar").json()
    assert d["estado"] == "andamento" and d["pergunta"] is None and d["comeca_em_ms"] > 0  # contagem regressiva
    relogio.andar(3)

    # rodada 1: Ana acerta, Bia erra. Ana dá o golpe crítico (acertou primeiro).
    d = ana.get(f"/api/arena/duelos/{duelo_id}").json()
    vida_bia = d["rival"]["vida"]
    r = ana.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": 0, "resposta": _resposta_certa_da_batalha(d["pergunta"])})
    assert r.json()["ja_respondi"] is True and r.json()["rodada"] == 0
    assert ana.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": 0, "resposta": "1"}).status_code == 409
    d = bia.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": 0, "resposta": _errada(d["pergunta"])}).json()
    assert d["rodada"] == 1
    res = d["ultimo_resultado"]
    assert res["rival"]["correta"] and res["rival"]["critico"] and not res["eu"]["correta"]
    assert d["eu"]["vida"] == vida_bia - res["rival"]["dano"]

    # rodada 2: ninguém responde; o tempo acaba e ninguém leva dano
    relogio.andar(3 + servico.SEGUNDOS_RODADA)
    d = ana.get(f"/api/arena/duelos/{duelo_id}").json()
    assert d["rodada"] == 2 and d["ultimo_resultado"]["eu"]["respondeu"] is False and d["ultimo_resultado"]["eu"]["dano"] == 0

    # Ana acerta até a vida da Bia zerar
    while d["estado"] == "andamento":
        relogio.andar(3)
        d = ana.get(f"/api/arena/duelos/{duelo_id}").json()
        d = ana.post(f"/api/arena/duelos/{duelo_id}/responder",
                     json={"rodada": d["rodada"], "resposta": _resposta_certa_da_batalha(d["pergunta"])}).json()
        relogio.andar(servico.SEGUNDOS_RODADA)
        d = ana.get(f"/api/arena/duelos/{duelo_id}").json()
    assert d["estado"] == "terminado" and d["vencedor"] == "eu" and d["rival"]["vida"] == 0
    assert bia.get(f"/api/arena/duelos/{duelo_id}").json()["vencedor"] == "rival"
    assert ana.get("/api/arena").json()["placar"] == {"vitorias": 1, "empates": 0, "derrotas": 0}
    assert bia.get("/api/arena").json()["placar"]["derrotas"] == 1


def test_convite_vence_recusa_e_desistencia(fabrica, relogio):
    ana, bia = _aluno("Ana Souza", "ana@x.com"), _aluno("Bia Reis", "bia@x.com")
    bia.get("/api/arena")
    bia_id = ana.get("/api/arena").json()["colegas"][0]["id"]
    primeiro = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    relogio.andar(servico.CONVITE_SEGUNDOS + 1)
    bia.get("/api/arena")
    assert bia.post(f"/api/arena/duelos/{primeiro}/aceitar").status_code == 409  # venceu
    relogio.andar(1)
    ana.get("/api/arena")
    segundo = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    assert bia.post(f"/api/arena/duelos/{segundo}/recusar").status_code == 200
    terceiro = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    assert TestClient(app).get(f"/api/arena/duelos/{terceiro}").status_code == 401
    bia.post(f"/api/arena/duelos/{terceiro}/aceitar")
    d = bia.post(f"/api/arena/duelos/{terceiro}/desistir").json()
    assert d["vencedor"] == "rival" and d["desistencia"] == "eu"


def test_entrar_na_turma_depois(fabrica, relogio):
    rui = _aluno("Rui Melo", "rui@x.com", turma=None, chocar=False)
    assert rui.post("/api/contas/turma", json={"codigo_turma": "ZZZ999"}).status_code == 404
    r = rui.post("/api/contas/turma", json={"codigo_turma": "abc234"})
    assert r.status_code == 200 and r.json()["turmas"] == ["Turma A"]
    assert rui.get("/api/arena").json()["tem_turma"] is True

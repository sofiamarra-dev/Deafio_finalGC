"""Esqueci minha senha: link por e-mail que vale pouco tempo e uma vez só."""
from datetime import timedelta

import pytest

from app.servicos import recuperacao


@pytest.fixture()
def emails(monkeypatch):
    """Guarda os links que seriam mandados por e-mail, em vez de mandar."""
    enviados = []
    monkeypatch.setattr(recuperacao, "mandar_link", lambda nome, email, link: enviados.append((email, link)))
    return enviados


def _codigo(link: str) -> str:
    assert "/#nova-senha/" in link
    return link.rsplit("/", 1)[1]


def test_pedido_responde_igual_com_ou_sem_conta(aluno, emails):
    com = aluno.post("/api/contas/esqueci-senha", json={"email": "BIA@x.com "})
    sem = aluno.post("/api/contas/esqueci-senha", json={"email": "ninguem@x.com"})
    assert com.status_code == sem.status_code == 202
    assert com.json() == sem.json()
    assert [e for e, _ in emails] == ["bia@x.com"]


def test_link_troca_a_senha_entra_e_derruba_as_outras_sessoes(aluno, cliente, emails):
    from fastapi.testclient import TestClient
    from app.main import app
    outro_pc = TestClient(app)
    assert outro_pc.post("/api/contas/entrar", json={"email": "bia@x.com", "senha": "12345678"}).status_code == 200

    aluno.post("/api/contas/sair")
    aluno.post("/api/contas/esqueci-senha", json={"email": "bia@x.com"})
    codigo = _codigo(emails[-1][1])
    assert aluno.get(f"/api/contas/nova-senha/{codigo}").json() == {"nome": "Bia"}

    r = aluno.post("/api/contas/nova-senha", json={"codigo": codigo, "senha": "senha-nova-123"})
    assert r.status_code == 200 and r.json()["email"] == "bia@x.com"
    assert aluno.get("/api/contas/eu").status_code == 200          # já entrou
    assert outro_pc.get("/api/contas/eu").status_code == 401       # a sessão antiga caiu

    assert aluno.post("/api/contas/entrar", json={"email": "bia@x.com", "senha": "12345678"}).status_code == 401
    assert aluno.post("/api/contas/entrar", json={"email": "bia@x.com", "senha": "senha-nova-123"}).status_code == 200
    # o link não vale duas vezes
    assert aluno.post("/api/contas/nova-senha", json={"codigo": codigo, "senha": "outra-senha-9"}).status_code == 410


def test_link_expira_e_pedido_novo_derruba_o_antigo(aluno, fabrica, emails):
    from app.modelos import RecuperacaoSenha
    aluno.post("/api/contas/esqueci-senha", json={"email": "bia@x.com"})
    antigo = _codigo(emails[-1][1])
    aluno.post("/api/contas/esqueci-senha", json={"email": "bia@x.com"})
    novo = _codigo(emails[-1][1])
    assert aluno.get(f"/api/contas/nova-senha/{antigo}").status_code == 410

    with fabrica() as sessao:  # o tempo passou
        for pedido in sessao.query(RecuperacaoSenha).all():
            pedido.expira_em -= timedelta(hours=1)
        sessao.commit()
    r = aluno.post("/api/contas/nova-senha", json={"codigo": novo, "senha": "senha-nova-123"})
    assert r.status_code == 410 and "expirou" in r.json()["detail"]


def test_codigo_inventado_e_senha_curta_sao_recusados(aluno, emails):
    assert aluno.get("/api/contas/nova-senha/" + "x" * 43).status_code == 410
    aluno.post("/api/contas/esqueci-senha", json={"email": "bia@x.com"})
    codigo = _codigo(emails[-1][1])
    assert aluno.post("/api/contas/nova-senha", json={"codigo": codigo, "senha": "123"}).status_code == 422


def test_limite_de_pedidos_por_email(aluno, emails):
    for _ in range(3):
        assert aluno.post("/api/contas/esqueci-senha", json={"email": "bia@x.com"}).status_code == 202
    assert aluno.post("/api/contas/esqueci-senha", json={"email": "bia@x.com"}).status_code == 429


def test_sem_smtp_o_link_vai_para_o_terminal(caplog):
    recuperacao.mandar_link("Bia Souza", "bia@x.com", "http://127.0.0.1:8000/#nova-senha/abc")
    assert "http://127.0.0.1:8000/#nova-senha/abc" in caplog.text

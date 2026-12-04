"""Proteções gerais do servidor e das contas (auditoria de segurança)."""
from datetime import timedelta

from sqlalchemy import inspect, select, text

from app.modelos import Usuario
from app.modelos.pessoas import Sessao
from app.modelos.tempo import agora
from app.servicos.autenticacao import _hash_token


def test_toda_resposta_vem_com_os_cabecalhos_de_seguranca(cliente):
    r = cliente.get("/api/saude")
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert r.headers["X-Frame-Options"] == "DENY"
    assert "default-src 'self'" in r.headers["Content-Security-Policy"]
    assert "frame-ancestors 'none'" in r.headers["Content-Security-Policy"]


def test_pedido_grande_demais_e_recusado_antes_de_ler(cliente):
    r = cliente.post("/api/contas/entrar", content=b"{}", headers={"Content-Length": str(17 * 1024 * 1024),
                                                                   "Content-Type": "application/json"})
    assert r.status_code == 413


def test_tamanho_invalido_e_recusado(cliente):
    r = cliente.post("/api/contas/entrar", content=b"{}", headers={"Content-Length": "abc",
                                                                   "Content-Type": "application/json"})
    assert r.status_code == 413


def test_em_producao_o_erro_de_login_nao_diz_se_o_email_existe(aluno, monkeypatch):
    """Em desenvolvimento o motivo aparece de propósito (test_login_ajuda); em produção a mensagem é igual."""
    from app.config import obter_configuracao
    monkeypatch.setattr(obter_configuracao(), "ambiente", "producao")
    aluno.post("/api/contas/sair")
    existe = aluno.post("/api/contas/entrar", json={"email": "bia@x.com", "senha": "errada!!"})
    nao_existe = aluno.post("/api/contas/entrar", json={"email": "ninguem@x.com", "senha": "errada!!"})
    assert existe.status_code == nao_existe.status_code == 401
    assert existe.json() == nao_existe.json()


def test_muitas_falhas_do_mesmo_computador_bloqueiam_mesmo_trocando_o_email(cliente):
    # 30 falhas espalhadas por e-mails diferentes (nenhum e-mail chega ao limite dele)
    for i in range(30):
        cliente.post("/api/contas/entrar", json={"email": f"pessoa{i}@x.com", "senha": "errada!!"})
    r = cliente.post("/api/contas/entrar", json={"email": "outra@x.com", "senha": "errada!!"})
    assert r.status_code == 429


def test_muitos_cadastros_do_mesmo_computador_bloqueiam(cliente):
    for i in range(20):
        r = cliente.post("/api/contas/cadastro", json={"nome": "Aluno", "email": f"a{i}@x.com", "senha": "12345678"})
        assert r.status_code == 201, r.text
        cliente.post("/api/contas/sair")
    r = cliente.post("/api/contas/cadastro", json={"nome": "Aluno", "email": "a99@x.com", "senha": "12345678"})
    assert r.status_code == 429


def test_cookie_de_sessao_e_protegido(cliente):
    r = cliente.post("/api/contas/cadastro", json={"nome": "Bia", "email": "bia@x.com", "senha": "12345678"})
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie


def test_sessoes_vencidas_sao_apagadas_ao_entrar(aluno, fabrica):
    with fabrica() as s:
        bia = s.scalar(select(Usuario).where(Usuario.email == "bia@x.com"))
        s.add(Sessao(token_hash=_hash_token("velha"), usuario_id=bia.id, expira_em=agora() - timedelta(days=1)))
        s.commit()
    aluno.post("/api/contas/entrar", json={"email": "bia@x.com", "senha": "12345678"})
    with fabrica() as s:
        assert s.scalar(select(Sessao).where(Sessao.token_hash == _hash_token("velha"))) is None


def test_sessao_vencida_nao_entra(aluno, fabrica):
    with fabrica() as s:
        for sessao in s.scalars(select(Sessao)):
            sessao.expira_em = agora() - timedelta(minutes=1)
        s.commit()
    assert aluno.get("/api/contas/eu").status_code == 401


def test_banco_liga_as_chaves_estrangeiras(fabrica):
    with fabrica() as s:
        assert s.execute(text("PRAGMA foreign_keys")).scalar() == 1


def test_apagar_um_aluno_apaga_o_que_e_dele(aluno, fabrica):
    """Com as chaves estrangeiras ligadas, o ON DELETE CASCADE das tabelas passa a valer de verdade."""
    with fabrica() as s:
        bia = s.scalar(select(Usuario).where(Usuario.email == "bia@x.com"))
        s.delete(bia)
        s.commit()
        assert s.scalar(select(Sessao)) is None


def test_indices_novos_existem(fabrica):
    motor = fabrica.kw["bind"]
    assert "ix_duelos_estado" in {i["name"] for i in inspect(motor).get_indexes("duelos")}
    assert "ix_sessoes_expira_em" in {i["name"] for i in inspect(motor).get_indexes("sessoes")}

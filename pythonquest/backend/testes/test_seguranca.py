"""Proteções gerais do servidor e das contas (auditoria de segurança)."""
from datetime import timedelta

from sqlalchemy import inspect, select, text

from app.modelos import Usuario
from app.modelos.pessoas import Sessao
from app.modelos.tempo import agora
from fastapi.testclient import TestClient

from app.main import app
from app.servicos.autenticacao import _hash_token, cadastros_por_ip, falhas_por_ip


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
    # falhas espalhadas por e-mails diferentes (nenhum e-mail chega ao limite dele)
    for i in range(falhas_por_ip.maximo):
        cliente.post("/api/contas/entrar", json={"email": f"pessoa{i}@x.com", "senha": "errada!!"})
    r = cliente.post("/api/contas/entrar", json={"email": "outra@x.com", "senha": "errada!!"})
    assert r.status_code == 429


def test_muitos_cadastros_do_mesmo_computador_bloqueiam(cliente):
    for i in range(cadastros_por_ip.maximo):
        r = cliente.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, "nome": "Aluno", "email": f"a{i}@x.com", "senha": "12345678"})
        assert r.status_code == 201, r.text
        cliente.post("/api/contas/sair")
    r = cliente.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, "nome": "Aluno", "email": "a99@x.com", "senha": "12345678"})
    assert r.status_code == 429


def test_uma_turma_inteira_no_mesmo_ip_consegue_se_cadastrar(cliente):
    # Numa sala de aula todos saem pelo mesmo IP: 30 cadastros seguidos não podem ser bloqueados.
    for i in range(30):
        r = cliente.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, "nome": "Aluno", "email": f"t{i}@x.com", "senha": "12345678"})
        assert r.status_code == 201, r.text
        cliente.post("/api/contas/sair")


def _falhar_ate_bloquear(cliente, cabecalhos):
    for i in range(falhas_por_ip.maximo):
        cliente.post("/api/contas/entrar", json={"email": f"p{i}@x.com", "senha": "errada!!"}, headers=cabecalhos)
    return cliente.post("/api/contas/entrar", json={"email": "z@x.com", "senha": "errada!!"}, headers=cabecalhos)


def test_atras_do_proxy_o_limite_vale_por_ip_real(fabrica):
    # O Tailscale Funnel entrega tudo a partir de 127.0.0.1 e manda o IP real no X-Forwarded-For.
    proxy = TestClient(app, client=("127.0.0.1", 50000))
    assert _falhar_ate_bloquear(proxy, {"X-Forwarded-For": "203.0.113.7"}).status_code == 429
    # outro visitante, pelo mesmo proxy, não foi bloqueado junto
    r = proxy.post("/api/contas/entrar", json={"email": "z@x.com", "senha": "errada!!"},
                   headers={"X-Forwarded-For": "198.51.100.9"})
    assert r.status_code == 401


def test_visitante_direto_nao_escapa_do_limite_inventando_o_ip(fabrica):
    # Quem não é o proxy não pode escolher o próprio IP pelo cabeçalho.
    direto = TestClient(app, client=("192.0.2.50", 50000))
    for i in range(falhas_por_ip.maximo):
        direto.post("/api/contas/entrar", json={"email": f"p{i}@x.com", "senha": "errada!!"},
                    headers={"X-Forwarded-For": f"10.0.0.{i}"})
    r = direto.post("/api/contas/entrar", json={"email": "z@x.com", "senha": "errada!!"},
                    headers={"X-Forwarded-For": "10.9.9.9"})
    assert r.status_code == 429


def test_cookie_de_sessao_e_protegido(cliente):
    r = cliente.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, "nome": "Bia", "email": "bia@x.com", "senha": "12345678"})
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


def test_cadastro_exige_o_aviso_de_dados(cliente, fabrica):
    base = {"nome": "Leo", "email": "leo@x.com", "senha": "12345678"}
    r = cliente.post("/api/contas/cadastro", json=base)
    assert r.status_code == 422 and "dados" in r.json()["detail"]
    r = cliente.post("/api/contas/cadastro", json={**base, "aceite_dados": True})
    assert r.status_code == 422 and "responsável" in r.json()["detail"]
    r = cliente.post("/api/contas/cadastro", json={**base, "aceite_dados": True, "responsavel_ciente": True})
    assert r.status_code == 201
    with fabrica() as s:
        leo = s.scalar(select(Usuario).where(Usuario.email == "leo@x.com"))
        assert leo.aviso_aceito_em is not None and leo.aviso_versao == 1


def test_professor_so_precisa_aceitar_o_aviso(cliente, monkeypatch):
    from app.config import obter_configuracao
    monkeypatch.setattr(obter_configuracao(), "codigo_professor", "segredo-prof")
    r = cliente.post("/api/contas/cadastro", json={"nome": "Prof Novo", "email": "novo@x.com", "senha": "12345678",
                                                   "papel": "professor", "codigo_professor": "segredo-prof",
                                                   "aceite_dados": True})
    assert r.status_code == 201, r.text

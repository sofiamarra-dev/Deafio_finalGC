"""Apagar a própria conta (LGPD): o aluno confirma com a senha e tudo o que é dele some do banco."""
from sqlalchemy import inspect, text

from app.modelos import Usuario


def _referencias_ao_usuario(fabrica, usuario_id: int) -> dict[str, int]:
    """Quantas linhas, em cada tabela, ainda apontam para o usuário (qualquer coluna ligada a usuarios.id)."""
    restos = {}
    with fabrica() as sessao:
        motor = sessao.get_bind()
        for tabela in inspect(motor).get_table_names():
            for fk in inspect(motor).get_foreign_keys(tabela):
                if fk["referred_table"] != "usuarios":
                    continue
                coluna = fk["constrained_columns"][0]
                n = sessao.execute(text(f'SELECT COUNT(*) FROM "{tabela}" WHERE "{coluna}" = :id'), {"id": usuario_id}).scalar()
                if n:
                    restos[f"{tabela}.{coluna}"] = n
    return restos


def _id_da_bia(fabrica) -> int:
    with fabrica() as sessao:
        return sessao.query(Usuario).filter_by(email="bia@x.com").one().id


def test_senha_errada_nao_apaga(aluno, fabrica):
    r = aluno.post("/api/contas/apagar", json={"senha": "errada!!"})
    assert r.status_code == 403
    assert aluno.get("/api/contas/eu").status_code == 200


def test_aluno_apaga_a_propria_conta_e_nada_dele_fica_no_banco(aluno, fabrica):
    aluno.post("/api/contas/turma", json={"codigo_turma": "ABC234"})
    aluno.get("/api/exercicios/fundamentos-f2")
    aluno.post("/api/exercicios/fundamentos-f2/envios", json={"resposta": ","})
    bia = _id_da_bia(fabrica)
    assert _referencias_ao_usuario(fabrica, bia)  # tem sessão, matrícula, envio...

    r = aluno.post("/api/contas/apagar", json={"senha": "12345678"})
    assert r.status_code == 204
    assert 'pq_sessao=""' in r.headers["set-cookie"] or "max-age=0" in r.headers["set-cookie"].lower()

    assert aluno.get("/api/contas/eu").status_code == 401
    with fabrica() as sessao:
        assert sessao.get(Usuario, bia) is None
    assert _referencias_ao_usuario(fabrica, bia) == {}
    entrar = aluno.post("/api/contas/entrar", json={"email": "bia@x.com", "senha": "12345678"})
    assert entrar.status_code == 401
    # o e-mail fica livre para uma conta nova
    assert aluno.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, "nome": "Bia", "email": "bia@x.com", "senha": "12345678"}).status_code == 201


def test_professor_nao_apaga_a_conta_por_aqui(cliente):
    cliente.post("/api/contas/entrar", json={"email": "prof@escola.br", "senha": "senha-prof"})
    assert cliente.post("/api/contas/apagar", json={"senha": "senha-prof"}).status_code == 403
    assert cliente.get("/api/contas/eu").status_code == 200


def test_sem_login_nao_apaga(cliente):
    assert cliente.post("/api/contas/apagar", json={"senha": "qualquer"}).status_code == 401


def test_muitas_senhas_erradas_bloqueiam(aluno):
    for _ in range(8):
        aluno.post("/api/contas/apagar", json={"senha": "errada!!"})
    assert aluno.post("/api/contas/apagar", json={"senha": "12345678"}).status_code == 429

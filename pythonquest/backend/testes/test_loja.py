from testes.test_trilha_e_permissoes import _resolver


def test_loja_comeca_com_saldo_zero_e_itens_travados(aluno):
    loja = aluno.get("/api/loja").json()
    assert loja["saldo"] == 0
    assert all(not i["pode_comprar"] for i in loja["itens"])
    assert aluno.post("/api/loja/comprar", json={"item_id": "ninho-palha"}).status_code == 409


def test_bytes_vem_do_xp_e_das_conquistas_e_compras_descontam(aluno):
    _resolver(aluno, "fundamentos-c1")  # a lição de conceitos abre a sala
    _resolver(aluno, "fundamentos-f1")  # 15 + 15 XP -> 15 bytes; conquista "Primeiro passo" -> +15
    loja = aluno.get("/api/loja").json()
    assert loja["ganhos"] == {"do_xp": 15, "das_conquistas": 15, "das_batalhas": 0, "total": 30} and loja["saldo"] == 30
    depois = aluno.post("/api/loja/comprar", json={"item_id": "ninho-palha"}).json()
    assert depois["saldo"] == 10 and depois["equipado"]["ninho"] == "ninho-palha"
    assert aluno.post("/api/loja/comprar", json={"item_id": "ninho-palha"}).json()["detail"] == "Você já tem."
    # refazer o exercício não dá mais bytes
    _resolver(aluno, "fundamentos-f1")
    assert aluno.get("/api/loja").json()["saldo"] == 10


def test_nao_equipa_o_que_nao_tem_e_evolucao_exige_criatura(aluno):
    assert aluno.post("/api/loja/equipar", json={"categoria": "casca", "item_id": "casca-dourada"}).status_code == 409
    itens = {i["id"]: i for i in aluno.get("/api/loja").json()["itens"]}
    assert itens["evolucao-2"]["motivo"] == "Sua criatura ainda não nasceu."
    assert aluno.post("/api/loja/comprar", json={"item_id": "dica-gratis"}).status_code == 409


def test_ovo_choca_na_sala_1_e_a_loja_evolui_a_criatura(aluno):
    from testes.test_trilha_e_permissoes import OBRIGATORIOS_MODULO_1
    for exercicio in OBRIGATORIOS_MODULO_1:
        _resolver(aluno, exercicio)
    trilha = aluno.get("/api/trilha").json()
    assert trilha["ovo"]["estagio"] == 6 and trilha["criatura"]["situacao"] == "nasceu"
    nomes = trilha["criatura"]["formas"]
    assert trilha["criatura"]["nome"] == nomes[0]
    itens = {i["id"]: i for i in aluno.get("/api/loja").json()["itens"]}
    # nasceu, mas a evolução ainda pede nível e bytes (conferidos no servidor)
    assert itens["evolucao-2"]["motivo"] != "Sua criatura ainda não nasceu."
    assert itens["evolucao-3"]["motivo"] in ("Precisa da forma 2 antes.",) or itens["evolucao-3"]["motivo"].startswith("Libera")


def _chocar(aluno):
    from testes.test_trilha_e_permissoes import OBRIGATORIOS_MODULO_1
    for exercicio in OBRIGATORIOS_MODULO_1:
        _resolver(aluno, exercicio)


def test_elixir_comprado_evolui_a_criatura_na_hora(aluno, monkeypatch):
    from app.servicos import loja
    _chocar(aluno)
    # bytes e nível de sobra, para testar só o elixir
    monkeypatch.setattr(loja, "saldo", lambda sessao, aluno_id: 1000)
    monkeypatch.setattr(loja, "nivel_de", lambda xp: 10)
    itens = {i["id"]: i for i in aluno.get("/api/loja").json()["itens"]}
    assert itens["evolucao-2"]["nome"] == "Elixir de evolução" and itens["evolucao-3"]["nome"] == "Elixir supremo"
    assert itens["evolucao-3"]["motivo"] == "Precisa da forma 2 antes."

    depois = aluno.post("/api/loja/comprar", json={"item_id": "evolucao-2"}).json()
    assert depois["forma"] == 2
    trilha = aluno.get("/api/trilha").json()
    assert trilha["criatura"]["nome"] == trilha["criatura"]["formas"][1]
    assert aluno.post("/api/loja/comprar", json={"item_id": "evolucao-2"}).json()["detail"] == "Já evoluiu."

    assert aluno.post("/api/loja/comprar", json={"item_id": "evolucao-3"}).json()["forma"] == 3


def test_quem_comprou_a_evolucao_antiga_continua_evoluido(aluno, fabrica):
    from app.modelos import Compra, Usuario
    _chocar(aluno)
    with fabrica() as sessao:  # compra feita antes de a evolução virar elixir: mesmo id, preço antigo
        bia = sessao.query(Usuario).filter_by(email="bia@x.com").one()
        sessao.add(Compra(aluno_id=bia.id, item_id="evolucao-2", preco=100))
        sessao.commit()
    loja = aluno.get("/api/loja").json()
    assert loja["forma"] == 2
    assert next(i for i in loja["itens"] if i["id"] == "evolucao-2")["possui"] is True


def test_compras_simultaneas_nao_deixam_saldo_negativo(aluno):
    """Vários cliques em "Comprar" ao mesmo tempo: só uma compra passa (antes o saldo ficava negativo)."""
    import threading
    from app.servicos import loja
    from unittest.mock import patch
    resultados = []
    with patch.object(loja, "bytes_ganhos", return_value={"total": 30}):
        def comprar():
            resultados.append(aluno.post("/api/loja/comprar", json={"item_id": "ninho-palha"}).status_code)
        fios = [threading.Thread(target=comprar) for _ in range(5)]
        [f.start() for f in fios]
        [f.join() for f in fios]
        assert sorted(resultados) == [200, 409, 409, 409, 409]
        assert aluno.get("/api/loja").json()["saldo"] == 10


def test_batalha_recusa_algarismo_estranho_sem_quebrar():
    from app.servicos.batalha import BatalhaRecusada, conferir
    from types import SimpleNamespace
    import pytest
    with pytest.raises(BatalhaRecusada):
        conferir(None, SimpleNamespace(tipo="multipla_escolha", id="x"), "²")

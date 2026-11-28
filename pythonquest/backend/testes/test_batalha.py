from app.servicos.batalha import BYTES_PRIMEIRA_VITORIA, VANTAGEM
from testes.test_trilha_e_permissoes import OBRIGATORIOS_MODULO_1, _resolver, _resposta_certa_da_batalha, _vencer_batalha

ANTES_DO_FINAL = OBRIGATORIOS_MODULO_1[:-1]


def _opcao_errada(pergunta):
    certa = _resposta_certa_da_batalha(pergunta)
    return next(o["id"] for o in pergunta["opcoes"] if o["id"] != certa)


def test_ciclo_de_tipos_fecha():
    assert len(VANTAGEM) == 5 and len(set(VANTAGEM.values())) == 5


def test_batalha_so_abre_depois_dos_obrigatorios(aluno):
    _resolver(aluno, "fundamentos-c1")
    assert aluno.get("/api/batalha/fundamentos").json()["pronto"] is False
    assert aluno.post("/api/batalha/fundamentos/iniciar").status_code == 409
    assert aluno.get("/api/batalha/condicionais").status_code == 403  # sala trancada


def test_vencer_conclui_o_desafio_final_a_sala_e_da_bytes(aluno):
    for exercicio_id in ANTES_DO_FINAL:
        _resolver(aluno, exercicio_id)
    saldo_antes = aluno.get("/api/loja").json()["saldo"]
    dados = _vencer_batalha(aluno, "fundamentos")
    assert dados["evento"]["bytes_ganhos"] == BYTES_PRIMEIRA_VITORIA
    assert dados["ja_venceu"] is True
    vitoria = dados["evento"]["vitoria"]
    assert vitoria["primeira"] and vitoria["modulo_concluido"] and vitoria["xp"] > 0
    trilha = aluno.get("/api/trilha").json()
    assert trilha["modulos"][0]["estado"] == "concluido" and trilha["modulos"][1]["estado"] == "liberado"
    loja = aluno.get("/api/loja").json()
    assert loja["ganhos"]["das_batalhas"] == BYTES_PRIMEIRA_VITORIA and loja["saldo"] > saldo_antes + BYTES_PRIMEIRA_VITORIA
    assert aluno.get("/api/exercicios/fundamentos-a2").status_code == 200
    # revanche não dá bytes de novo
    revanche = _vencer_batalha(aluno, "fundamentos")["evento"]
    assert revanche["bytes_ganhos"] == 0 and revanche["vitoria"]["xp"] == 0
    assert aluno.get("/api/batalha").json()["vitorias"] == 2


def test_errar_tira_vida_e_pode_perder(aluno):
    for exercicio_id in ANTES_DO_FINAL:
        _resolver(aluno, exercicio_id)
    dados = aluno.post("/api/batalha/fundamentos/iniciar").json()
    # retomar devolve a mesma batalha
    assert aluno.post("/api/batalha/fundamentos/iniciar").json()["batalha"]["id"] == dados["batalha"]["id"]
    vida = dados["batalha"]["vida_aluno"]
    while dados["batalha"]["estado"] == "andamento":
        dados = aluno.post("/api/batalha/fundamentos/responder",
                           json={"resposta": _opcao_errada(dados["batalha"]["pergunta"])}).json()
        assert dados["evento"]["acertou"] is False and dados["evento"]["explicacao"]
    assert dados["batalha"]["estado"] == "perdida" and dados["batalha"]["vida_aluno"] == 0 < vida
    assert aluno.post("/api/batalha/fundamentos/responder", json={"resposta": "1"}).status_code == 409
    assert aluno.get("/api/exercicios/fundamentos-a2").status_code == 403

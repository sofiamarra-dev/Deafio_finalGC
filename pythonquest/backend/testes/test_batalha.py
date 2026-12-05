from app.modelos import Compra, Usuario
from app.servicos.batalha import (BYTES_PRIMEIRA_VITORIA, DANO_CRIATURA, PAUSA_SEGUNDOS, VIDA_CRIATURA,
                                   ficha_da_criatura, tempo_do_treinador_ms)
from app.servicos.criatura import ESPECIES
from testes.test_trilha_e_permissoes import OBRIGATORIOS_MODULO_1, _linha_da_batalha, _resolver, _vencer_batalha

ANTES_DO_FINAL = OBRIGATORIOS_MODULO_1[:-1]


def test_todas_as_criaturas_batem_igual_em_qualquer_forma(fabrica):
    """Espécie, tipo e evolução são só visuais: quem começou agora não luta em desvantagem."""
    with fabrica() as sessao:
        for i, especie in enumerate(ESPECIES):
            aluno = Usuario(nome=f"A{i}", email=f"a{i}@x.com", senha_hash="x", papel="aluno", criatura=especie)
            sessao.add(aluno)
            sessao.flush()
            if i % 2:  # metade evoluída até a forma final
                sessao.add_all([Compra(aluno_id=aluno.id, item_id="evolucao-2", preco=0),
                                Compra(aluno_id=aluno.id, item_id="evolucao-3", preco=0)])
                sessao.flush()
            ficha = ficha_da_criatura(sessao, aluno)
            assert (ficha["vida"], ficha["dano"]) == (VIDA_CRIATURA, DANO_CRIATURA), especie
            assert ficha["forma"] == (3 if i % 2 else 1)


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


def test_errar_tira_vida_e_pode_perder(aluno):
    for exercicio_id in ANTES_DO_FINAL:
        _resolver(aluno, exercicio_id)
    primeira = aluno.post("/api/batalha/fundamentos/iniciar").json()
    # começar de novo (saiu e voltou) recomeça do zero, com uma batalha nova e a vida cheia
    dados = aluno.post("/api/batalha/fundamentos/iniciar").json()
    assert dados["batalha"]["id"] != primeira["batalha"]["id"] and dados["batalha"]["turno"] == 1
    assert dados["batalha"]["vida_aluno"] == dados["batalha"]["vida_maxima_aluno"]
    vida = dados["batalha"]["vida_aluno"]
    while dados["batalha"]["estado"] == "andamento":
        linha = _linha_da_batalha(aluno, "fundamentos")
        dados = aluno.post("/api/batalha/fundamentos/responder", json={"resposta": linha + "x"}).json()
        assert dados["evento"]["acertou"] is False and dados["evento"]["linha"] == linha
    assert dados["batalha"]["estado"] == "perdida" and dados["batalha"]["vida_aluno"] == 0 < vida
    assert aluno.post("/api/batalha/fundamentos/responder", json={"resposta": "1"}).status_code == 409
    assert aluno.get("/api/exercicios/fundamentos-a2").status_code == 403


def test_contagem_colar_e_ser_mais_lento_que_o_treinador(aluno, relogio_da_batalha):
    for exercicio_id in ANTES_DO_FINAL:
        _resolver(aluno, exercicio_id)
    dados = aluno.post("/api/batalha/fundamentos/iniciar").json()
    pergunta = dados["batalha"]["pergunta"]
    assert pergunta["codigo"] is None and pergunta["comeca_em_ms"] > 0  # contagem 3, 2, 1: a linha ainda não aparece
    assert aluno.post("/api/batalha/fundamentos/responder", json={"resposta": "x"}).status_code == 422
    relogio_da_batalha.andar(PAUSA_SEGUNDOS)
    pergunta = aluno.get("/api/batalha/fundamentos").json()["batalha"]["pergunta"]
    linha = pergunta["codigo"]
    assert pergunta["tempo_treinador_ms"] == tempo_do_treinador_ms(linha, 1)
    colou = aluno.post("/api/batalha/fundamentos/responder", json={"resposta": linha})
    assert colou.status_code == 422 and "colar" in colou.json()["detail"]
    # digitou certinho, mas depois do treinador: quem ataca é o treinador
    relogio_da_batalha.andar(pergunta["tempo_treinador_ms"] / 1000 + 1)
    ev = aluno.post("/api/batalha/fundamentos/responder", json={"resposta": linha}).json()["evento"]
    assert ev["digitou_certo"] and not ev["acertou"] and ev["ms"] > ev["tempo_treinador_ms"]


def test_treinador_digita_mais_rapido_nas_salas_avancadas():
    linha = 'print("Olá, mundo!")'
    assert tempo_do_treinador_ms(linha, 1) > tempo_do_treinador_ms(linha, 3) > tempo_do_treinador_ms(linha, 6)


def test_treinador_da_tempo_de_sobra_para_digitar():
    """O treinador espera 3 s antes de começar e leva bem mais de meio segundo por letra na Sala 1."""
    linha = 'print("Olá, mundo!")'
    assert tempo_do_treinador_ms(linha, 1) == 3000 + len(linha) * 650
    assert tempo_do_treinador_ms(linha, 6) == 3000 + len(linha) * 450

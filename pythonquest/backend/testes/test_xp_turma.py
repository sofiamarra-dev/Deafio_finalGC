"""XP da turma (fase 7, testes 16.7): os números do documento, bônus, prazo, travas e separação da trilha."""
import copy
import json
from datetime import timedelta

import pytest
from sqlalchemy.exc import IntegrityError

from app.modelos import Envio, XpDaTurma
from app.servicos.xp_turma import totais, xp_da_questao
from testes.test_publicacoes import _atividade, _brasilia, _publicar
from testes.test_turmas import _aluno, _outro_professor, _professor


def _q(titulo, xp=None, dicas=None):
    q = {"tipo": "multipla_escolha", "titulo": titulo, "enunciado": f"{titulo}?",
         "alternativas": [{"texto": "certa", "correta": True}, {"texto": "errada"}]}
    if xp is not None:
        q["xp"] = xp
    if dicas:
        q["dicas"] = dicas
    return q


QUATRO = [_q("A"), _q("B"), _q("C"), _q("D", xp=250)]  # o exemplo de 9.2: 3 de 100 e uma de 250


def _cenario(itens, regras, **datas):
    prof = _professor()
    a = _atividade(prof, copy.deepcopy(itens))
    pub = _publicar(prof, a["id"], regras=regras, **datas)
    assert pub.status_code == 201, pub.text
    pub = pub.json()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    tela = ana.get(f"/api/extras/{pub['id']}").json()
    ids = {i["titulo"]: i["id"] for i in tela["itens"]}
    resp = {i["titulo"]: {a["texto"]: a["id"] for a in i["alternativas"]} for i in tela["itens"]}
    return prof, ana, pub["id"], ids, resp, a["id"]


def _v(aluno, pub, ids, resp, titulo, certa=True):
    r = aluno.post(f"/api/extras/{pub}/itens/{ids[titulo]}/verificar",
                   json={"resposta": resp[titulo]["certa" if certa else "errada"]})
    assert r.status_code == 200, r.text
    return r.json()


def _meu_xp(aluno):
    return aluno.get("/api/extras-xp").json()


# ---------- As contas da tabela de 9.1 ----------

@pytest.mark.parametrize("erros, dicas, dicas_tiram, atrasado, esperado", [
    (0, 0, False, False, 150),   # de primeira
    (1, 0, False, False, 90),    # 2º Verificar
    (2, 0, False, False, 80),    # 3º Verificar
    (1, 1, True, False, 75),     # 2º, com 1 dica e "dicas tiram XP"
    (8, 0, False, False, 40),    # 9º Verificar: mínimo
    (1, 0, False, True, 36),     # 2º, depois do prazo (40%)
    (1, 3, False, False, 90),    # dicas não tiram XP quando a opção está desmarcada
])
def test_tabela_da_secao_9_1(erros, dicas, dicas_tiram, atrasado, esperado):
    assert xp_da_questao(100, erros, dicas, reducao_erro_pct=10, dicas_tiram_xp=dicas_tiram,
                         atrasado=atrasado, atraso_pct=40) == esperado


def test_questao_de_250_no_segundo_depois_do_prazo():
    assert xp_da_questao(250, 1, 0, reducao_erro_pct=10, dicas_tiram_xp=False, atrasado=True, atraso_pct=40) == 90


def test_totais_do_exemplo_9_2():
    assert totais({"bonus_pct": 10}, [100, 100, 100, 250]) == {"soma_base": 550, "bonus": 55, "total_base": 605, "maximo": 880}


# ---------- Os exemplos de 9.2 e 9.3, pela API ----------

def test_exemplo_9_2_da_730(fabrica):
    _, ana, pub, ids, resp, _ = _cenario(QUATRO, {"tentar_na_hora": False})
    for t in "ABC":
        assert _v(ana, pub, ids, resp, t)["xp_turma"] == 150
    r = _v(ana, pub, ids, resp, "D", certa=False)
    assert r["tentativa_terminou"] is True and "bonus_xp" not in r
    assert _meu_xp(ana)["total"] == 450
    ana.post(f"/api/extras/{pub}/tentativas")
    r = _v(ana, pub, ids, resp, "D")
    assert r["xp_turma"] == 225 and r["bonus_xp"] == 55
    extrato = _meu_xp(ana)
    assert extrato["total"] == 730
    assert extrato["linhas"][0]["motivo"] in ("Bônus de Lista 1", "D (Lista 1)")


def test_exemplo_9_3_da_562(fabrica, relogio_das_extras):
    relogio = relogio_das_extras
    _, ana, pub, ids, resp, _ = _cenario(QUATRO, {"tentar_na_hora": False, "aceita_atrasada": True, "atraso_pct": 40},
                                         fecha_em=_brasilia(relogio() + timedelta(days=1)))
    for t in "ABC":
        _v(ana, pub, ids, resp, t)
    _v(ana, pub, ids, resp, "D", certa=False)
    relogio.andar(2 * 24 * 3600)  # a tentativa 2 é depois do prazo
    ana.post(f"/api/extras/{pub}/tentativas")
    r = _v(ana, pub, ids, resp, "D")
    assert r["xp_turma"] == 90 and r["bonus_xp"] == 22 and r["xp_atrasado"] is True
    assert _meu_xp(ana)["total"] == 562


# ---------- Bônus ----------

def test_com_tentar_na_hora_o_bonus_exige_todas_no_primeiro_verificar(fabrica):
    _, ana, pub, ids, resp, _ = _cenario([_q("A"), _q("B")], {"tentar_na_hora": True})
    _v(ana, pub, ids, resp, "A")
    _v(ana, pub, ids, resp, "B", certa=False)
    r = _v(ana, pub, ids, resp, "B")  # certa no 2º: todas certas, mas não de primeira
    assert r["tentativa_terminou"] is True and "bonus_xp" not in r
    assert _meu_xp(ana)["total"] == 150 + 90  # certas espalhadas, sem tentativa perfeita: sem bônus


def test_com_tentar_na_hora_e_todas_de_primeira_ganha_bonus(fabrica):
    _, ana, pub, ids, resp, _ = _cenario([_q("A"), _q("B")], {"tentar_na_hora": True, "bonus_pct": 10})
    _v(ana, pub, ids, resp, "A")
    assert _v(ana, pub, ids, resp, "B")["bonus_xp"] == 20


def test_tentativa_terminada_sem_todas_certas_nao_da_bonus(fabrica):
    _, ana, pub, ids, resp, _ = _cenario([_q("A"), _q("B")], {"tentar_na_hora": True})
    _v(ana, pub, ids, resp, "A")
    tela = ana.post(f"/api/extras/{pub}/terminar").json()
    assert tela["xp_ganho"]["bonus"] is None and tela["xp_ganho"]["total"] == 150


def test_bonus_zero_nao_paga(fabrica):
    _, ana, pub, ids, resp, _ = _cenario([_q("A")], {"bonus_pct": 0})
    assert "bonus_xp" not in _v(ana, pub, ids, resp, "A")


# ---------- Uma vez só ----------

def test_o_mesmo_acerto_e_o_mesmo_bonus_nunca_pagam_duas_vezes(fabrica):
    from app.modelos import ItemPublicacao, Publicacao, TentativaExtra, Usuario, Verificacao
    from app.servicos import xp_turma
    _, ana, pub_id, ids, resp, _ = _cenario([_q("A")], {})
    _v(ana, pub_id, ids, resp, "A")
    with fabrica() as s:
        pub, item, aluno = s.get(Publicacao, pub_id), s.get(ItemPublicacao, ids["A"]), s.get(Usuario, ana.id)
        verificacao = s.query(Verificacao).one()
        tentativa = s.query(TentativaExtra).one()
        # chamar de novo (como um segundo pedido que chegou junto) não paga nada
        assert xp_turma.pagar_acerto(s, pub, item, aluno, verificacao)["xp_turma"] == 0
        assert xp_turma.pagar_bonus(s, pub, aluno, tentativa) == {}
        s.commit()
        assert s.query(XpDaTurma).count() == 2  # a questão e o bônus, uma vez cada
        # e o próprio banco recusa uma linha repetida
        s.add(XpDaTurma(aluno_id=ana.id, turma_id=1, publicacao_id=pub_id, item_id=item.id, chave=f"q{item.id}", xp=1, motivo="x"))
        with pytest.raises(IntegrityError):
            s.flush()


def test_acertar_no_prazo_e_tentar_de_novo_depois_nao_muda_nada(fabrica, relogio_das_extras):
    _, ana, pub, ids, resp, _ = _cenario([_q("A")], {"aceita_atrasada": True},
                                         fecha_em=_brasilia(relogio_das_extras() + timedelta(hours=1)))
    _v(ana, pub, ids, resp, "A")
    relogio_das_extras.andar(3 * 3600)
    r = ana.post(f"/api/extras/{pub}/itens/{ids['A']}/verificar", json={"resposta": resp["A"]["certa"]})
    assert r.status_code == 409
    assert _meu_xp(ana)["total"] == 150 + 10  # questão de primeira + bônus (10% de 100), no prazo


def test_aceita_atrasada_com_zero_paga_zero(fabrica, relogio_das_extras):
    _, ana, pub, ids, resp, _ = _cenario([_q("A")], {"aceita_atrasada": True, "atraso_pct": 0, "bonus_pct": 0},
                                         fecha_em=_brasilia(relogio_das_extras() + timedelta(hours=1)))
    relogio_das_extras.andar(2 * 3600)
    assert _v(ana, pub, ids, resp, "A")["xp_turma"] == 0


def test_estender_o_prazo_poe_o_que_falta_no_prazo(fabrica, relogio_das_extras):
    relogio = relogio_das_extras
    prof, ana, pub, ids, resp, _ = _cenario([_q("A")], {"aceita_atrasada": True, "atraso_pct": 40, "bonus_pct": 0},
                                            fecha_em=_brasilia(relogio() + timedelta(hours=1)))
    relogio.andar(2 * 3600)
    prof.patch(f"/api/professor/publicacoes/{pub}/datas", json={"fecha_em": _brasilia(relogio() + timedelta(days=1))})
    assert _v(ana, pub, ids, resp, "A")["xp_turma"] == 150


def test_ver_gabarito_nao_paga_mais(fabrica):
    prof, ana, pub, ids, resp, _ = _cenario([_q("A"), _q("B")], {})
    _v(ana, pub, ids, resp, "A")
    ana.post(f"/api/extras/{pub}/gabarito")
    prof.post(f"/api/professor/publicacoes/{pub}/alunos/{ana.id}/destrancar")
    ana.post(f"/api/extras/{pub}/tentativas")
    r = _v(ana, pub, ids, resp, "B")
    assert r["xp_turma"] == 0 and "bonus_xp" not in r
    assert _meu_xp(ana)["total"] == 150  # o que já tinha ganhado continua


# ---------- Travas e limites ----------

def test_valores_travam_depois_do_primeiro_pagamento(fabrica):
    prof, ana, pub, ids, resp, _ = _cenario([_q("A"), _q("B", xp=200)], {"tentar_na_hora": True})
    _v(ana, pub, ids, resp, "B")
    detalhe = prof.get(f"/api/professor/publicacoes/{pub}").json()
    chave_b = detalhe["conteudo"]["itens"][1]["id"]
    assert chave_b in detalhe["travas"] and "_padrao" not in detalhe["travas"]
    conteudo = detalhe["conteudo"]
    conteudo["itens"][1]["xp"] = 300
    r = prof.put(f"/api/professor/publicacoes/{pub}/conteudo", json={"conteudo": conteudo})
    assert r.status_code == 422 and "200 XP" in json.dumps(r.json(), ensure_ascii=False)
    conteudo["itens"][1]["xp"] = 200
    conteudo["xp_padrao"] = 120  # A ainda não pagou: o padrão pode mudar
    assert prof.put(f"/api/professor/publicacoes/{pub}/conteudo", json={"conteudo": conteudo}).status_code == 200
    _v(ana, pub, ids, resp, "A")  # agora A (que usa o padrão) pagou e a tentativa terminou com bônus
    detalhe = prof.get(f"/api/professor/publicacoes/{pub}").json()
    assert "_padrao" in detalhe["travas"]
    conteudo["xp_padrao"] = 130
    assert prof.put(f"/api/professor/publicacoes/{pub}/conteudo", json={"conteudo": conteudo}).status_code == 422
    r = prof.patch(f"/api/professor/publicacoes/{pub}/regras", json={"bonus_pct": 20})
    assert r.status_code == 422 and "bônus" in r.json()["detail"]
    assert prof.patch(f"/api/professor/publicacoes/{pub}/regras", json={"atraso_pct": 50}).status_code == 200


def test_valores_fora_dos_limites_sao_recusados(fabrica):
    prof = _professor()
    a = _atividade(prof, [_q("A")])
    for regras in ({"bonus_pct": 101}, {"atraso_pct": -1}, {"reducao_erro_pct": 150}, {"tentativas": 0}):
        assert _publicar(prof, a["id"], regras=regras).status_code == 422, regras
    doc = prof.get(f"/api/professor/atividades/{a['id']}").json()["conteudo"]
    doc["itens"][0]["xp"] = 1001
    r = prof.put(f"/api/professor/atividades/{a['id']}", json={"conteudo": doc}).json()
    assert r["estado"] == "rascunho" and r["problemas"]


# ---------- Separado da trilha ----------

def test_xp_da_turma_nao_mexe_na_trilha(fabrica):
    from app.servicos.jogador import nivel_de, xp_total
    from app.servicos.loja import saldo
    from app.servicos.ranking import ranking
    _, ana, pub, ids, resp, _ = _cenario([_q("A")], {})
    with fabrica() as s:
        antes = (xp_total(s, ana.id), saldo(s, ana.id), s.query(Envio).count(),
                 ranking(s, ana.id, "geral")["eu"]["xp"], ranking(s, ana.id, "semana")["eu"]["xp"])
    _v(ana, pub, ids, resp, "A")
    with fabrica() as s:
        depois = (xp_total(s, ana.id), saldo(s, ana.id), s.query(Envio).count(),
                  ranking(s, ana.id, "geral")["eu"]["xp"], ranking(s, ana.id, "semana")["eu"]["xp"])
        assert depois == antes and nivel_de(depois[0]) == nivel_de(antes[0])
        turma = ranking(s, ana.id, "turma")["eu"]
    assert turma["xp_turma"] == 160 and turma["xp"] == turma["xp_trilha"] + 160


def test_ranking_da_turma_soma_e_arquivada_continua_valendo(fabrica):
    prof, ana, pub, ids, resp, _ = _cenario([_q("A")], {"bonus_pct": 0})
    _v(ana, pub, ids, resp, "A")
    prof.post(f"/api/professor/publicacoes/{pub}/arquivar")
    linha = ana.get("/api/ranking?escopo=turma").json()["eu"]
    assert linha["xp_turma"] == 150 and linha["xp"] == linha["xp_trilha"] + 150
    painel = prof.get("/api/professor/turmas/1/painel").json()
    assert painel["ranking"][0]["xp_turma"] == 150
    assert _meu_xp(ana)["total"] == 150


def test_descritivo_muda_quando_a_configuracao_muda(fabrica):
    prof, ana, pub, _, _, atividade = _cenario(QUATRO, {"tentativas": 3, "tentar_na_hora": False})
    linhas = ana.get(f"/api/extras/{pub}").json()["como_funciona"]
    assert linhas[0] == "Cada questão vale o XP indicado nela. Total: 550 XP."
    assert "Acertando todas numa mesma tentativa, você ganha mais 55 XP de bônus." in linhas
    assert "Você tem 3 tentativas. Em cada uma, refaz só o que errou. Cada acerto só conta uma vez." in linhas
    assert linhas[-1] == "Esse XP conta só no ranking da sua turma."
    prof.patch(f"/api/professor/publicacoes/{pub}/regras", json={"bonus_pct": 0, "tentativas": None})
    linhas = ana.get(f"/api/extras/{pub}").json()["como_funciona"]
    assert not any("bônus" in l for l in linhas) and any(l.startswith("Tentativas sem limite") for l in linhas)
    # a prévia antes de publicar usa a mesma conta
    previa = prof.post(f"/api/professor/atividades/{atividade}/previa",
                       json={"regras": {"bonus_pct": 10}, "fecha_em": "2026-12-10T23:59"}).json()
    assert previa["totais"] == {"soma_base": 550, "bonus": 55, "total_base": 605, "maximo": 880}
    assert any(l.startswith("Prazo: 10/12 às 23:59.") for l in previa["descritivo"])
    assert _outro_professor(fabrica).post(f"/api/professor/atividades/{atividade}/previa", json={}).status_code == 404


def test_excluir_de_vez_tira_o_xp_e_mostra_na_previa(fabrica):
    prof, ana, pub, ids, resp, _ = _cenario([_q("A")], {"bonus_pct": 0})
    _v(ana, pub, ids, resp, "A")
    previa = prof.get(f"/api/professor/publicacoes/{pub}/exclusao").json()
    assert previa["avisos"] == ["1 aluno perde 150 XP da turma."]
    prof.post(f"/api/professor/publicacoes/{pub}/excluir", json={"confirmacao": "Lista 1"})
    assert _meu_xp(ana)["total"] == 0


def test_professor_ve_o_extrato_do_aluno(fabrica):
    prof, ana, pub, ids, resp, _ = _cenario([_q("A")], {"bonus_pct": 0})
    _v(ana, pub, ids, resp, "A")
    dados = prof.get(f"/api/professor/turmas/1/alunos/{ana.id}").json()
    assert dados["xp_turma"]["total"] == 150 and dados["xp_turma"]["linhas"][0]["motivo"] == "A (Lista 1)"


def test_a_regra_da_trilha_e_a_das_atividades_sao_a_mesma():
    """A trilha calcula em float (como sempre); as atividades, em porcentagem inteira. O fator tem de ser o mesmo."""
    from app.servicos.jogador import BONUS_PRIMEIRA, DESCONTO_DICA, DESCONTO_ERRO, MINIMO, fator_de_xp_pct
    for erros in range(12):
        for dicas in range(6):
            float_da_trilha = max(1 + (BONUS_PRIMEIRA if erros == 0 else 0) - DESCONTO_ERRO * erros - DESCONTO_DICA * dicas, MINIMO)
            assert abs(fator_de_xp_pct(erros, dicas) / 100 - float_da_trilha) < 1e-9, (erros, dicas)

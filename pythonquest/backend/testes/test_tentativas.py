"""Tentativas (fase 6, testes 16.6): "Verificar" por questão, tentar na hora, tentativas, resumo, gabarito e trancar."""
import copy
import json
from datetime import timedelta

from testes.test_publicacoes import ESCOLHA, _atividade, _brasilia, _publicar
from testes.test_turmas import _aluno, _professor

OUTRA = {**copy.deepcopy(ESCOLHA), "titulo": "Dobro", "enunciado": "Quanto é 2*2?",
         "alternativas": [{"texto": "4", "correta": True}, {"texto": "5"}], "explicacao": "2 vezes 2 dá 4."}


def _cenario(regras, **datas):
    prof = _professor()
    a = _atividade(prof, [copy.deepcopy(ESCOLHA), copy.deepcopy(OUTRA)])
    pub = _publicar(prof, a["id"], regras=regras, **datas).json()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    tela = ana.get(f"/api/extras/{pub['id']}").json()
    q = {i["titulo"]: i for i in tela["itens"]}
    alt = {(t, a["texto"]): a["id"] for t, i in q.items() for a in i["alternativas"]}
    return prof, ana, pub["id"], q["Soma"]["id"], q["Dobro"]["id"], alt


def _verificar(aluno, pub_id, item_id, resposta):
    return aluno.post(f"/api/extras/{pub_id}/itens/{item_id}/verificar", json={"resposta": resposta})


def test_sem_tentar_na_hora_o_segundo_verificar_e_recusado(fabrica):
    _, ana, pub, soma, _, alt = _cenario({"tentar_na_hora": False})
    r = _verificar(ana, pub, soma, alt[("Soma", "3")]).json()
    assert r["correto"] is False and r["fechada"] is True
    r = _verificar(ana, pub, soma, alt[("Soma", "2")])
    assert r.status_code == 409 and "um \"Verificar\" só" in r.json()["detail"]


def test_tentar_na_hora_respeita_o_limite(fabrica):
    _, ana, pub, soma, _, alt = _cenario({"tentar_na_hora": True, "limite_verificar": 2})
    assert _verificar(ana, pub, soma, alt[("Soma", "3")]).json()["verificar_restantes"] == 1
    assert _verificar(ana, pub, soma, alt[("Soma", "3")]).json()["fechada"] is True
    r = _verificar(ana, pub, soma, alt[("Soma", "2")])
    assert r.status_code == 409 and "2 \"Verificar\"" in r.json()["detail"]


def test_sem_limite_verifica_ate_acertar_e_questao_certa_fecha(fabrica):
    _, ana, pub, soma, _, alt = _cenario({})
    for _ in range(4):
        assert _verificar(ana, pub, soma, alt[("Soma", "3")]).json()["correto"] is False
    assert _verificar(ana, pub, soma, alt[("Soma", "2")]).json()["correto"] is True
    r = _verificar(ana, pub, soma, alt[("Soma", "2")])
    assert r.status_code == 409 and "já acertou" in r.json()["detail"]


def test_tentativa_nova_so_depois_do_resumo_e_traz_so_as_erradas(fabrica):
    _, ana, pub, soma, dobro, alt = _cenario({"tentativas": 2, "tentar_na_hora": False})
    _verificar(ana, pub, soma, alt[("Soma", "2")])
    assert ana.post(f"/api/extras/{pub}/tentativas").status_code == 409  # ainda está na 1ª
    r = _verificar(ana, pub, dobro, alt[("Dobro", "5")]).json()
    assert r["tentativa_terminou"] is True  # todas fechadas: a tentativa termina e vem o resumo
    tela = ana.get(f"/api/extras/{pub}").json()
    assert tela["momento"] == "resumo" and tela["resumo"]["acertos"] == 1 and tela["resumo"]["total"] == 2
    assert tela["tentativas_sobrando"] == 1
    # sem "Tentar de novo", o Verificar é recusado
    r = _verificar(ana, pub, dobro, alt[("Dobro", "4")])
    assert r.status_code == 409 and "Tentar de novo" in r.json()["detail"]
    tela = ana.post(f"/api/extras/{pub}/tentativas").json()
    assert tela["momento"] == "em_andamento" and tela["tentativa"] == 2
    itens = {i["titulo"]: i for i in tela["itens"]}
    assert itens["Soma"]["certa"] is True and itens["Soma"]["fechada"] is True    # a certa continua certa
    assert itens["Dobro"]["certa"] is False and itens["Dobro"]["fechada"] is False  # só a errada para refazer
    assert _verificar(ana, pub, soma, alt[("Soma", "2")]).status_code == 409
    assert _verificar(ana, pub, dobro, alt[("Dobro", "4")]).json()["correto"] is True
    tela = ana.get(f"/api/extras/{pub}").json()
    assert tela["todas_certas"] is True and tela["resumo"]["numero"] == 2


def test_acabaram_as_tentativas_so_com_tentativa_extra(fabrica):
    prof, ana, pub, soma, dobro, alt = _cenario({"tentativas": 1, "tentar_na_hora": False})
    _verificar(ana, pub, soma, alt[("Soma", "3")])
    _verificar(ana, pub, dobro, alt[("Dobro", "5")])
    tela = ana.get(f"/api/extras/{pub}").json()
    assert tela["momento"] == "acabou" and tela["pode_mais"] is False and "todas as tentativas" in tela["motivo"]
    r = ana.post(f"/api/extras/{pub}/tentativas")
    assert r.status_code == 409 and "todas as tentativas" in r.json()["detail"]
    # o professor muda a correção e libera uma tentativa para quem respondeu
    assert prof.post(f"/api/professor/publicacoes/{pub}/liberar-tentativa", json={"item_ids": [soma]}).json() == {"alunos": 1}
    assert ana.post(f"/api/extras/{pub}/tentativas").status_code == 200
    assert _verificar(ana, pub, soma, alt[("Soma", "2")]).json()["correto"] is True


def test_enquanto_pode_tentar_nao_ve_gabarito_e_depois_ve(fabrica):
    _, ana, pub, soma, dobro, alt = _cenario({"tentativas": 1, "tentar_na_hora": False})
    r = _verificar(ana, pub, dobro, alt[("Dobro", "5")]).json()
    assert r["correto"] is False and "explicacao" not in r and "gabarito" not in r
    tela = ana.get(f"/api/extras/{pub}").json()
    assert all("gabarito" not in i for i in tela["itens"] if i["tipo"] != "material")
    assert "correta" not in json.dumps(tela)
    _verificar(ana, pub, soma, alt[("Soma", "3")])  # última questão: acabou
    tela = ana.get(f"/api/extras/{pub}").json()
    dobro_tela = next(i for i in tela["itens"] if i["titulo"] == "Dobro")
    assert dobro_tela["gabarito"]["alternativa"] == alt[("Dobro", "4")] and dobro_tela["gabarito"]["explicacao"] == "2 vezes 2 dá 4."


def test_ver_gabarito_tranca_e_verificar_e_recusado(fabrica):
    _, ana, pub, soma, dobro, alt = _cenario({})
    assert _verificar(ana, pub, soma, alt[("Soma", "2")]).json()["correto"] is True
    tela = ana.post(f"/api/extras/{pub}/gabarito").json()
    assert tela["viu_gabarito"] is True and tela["trancada"] is True and tela["momento"] == "acabou"
    assert all("gabarito" in i for i in tela["itens"])
    r = _verificar(ana, pub, dobro, alt[("Dobro", "4")])
    assert r.status_code == 409 and "gabarito" in r.json()["detail"]
    assert ana.post(f"/api/extras/{pub}/tentativas").status_code == 409


def test_trancado_nao_verifica_e_destrancar_da_exatamente_uma_tentativa(fabrica):
    prof, ana, pub, soma, dobro, alt = _cenario({"tentativas": 1, "tentar_na_hora": False})
    _verificar(ana, pub, soma, alt[("Soma", "3")])
    respostas = prof.post(f"/api/professor/publicacoes/{pub}/alunos/{ana.id}/trancar").json()
    linha = respostas["alunos"][0]
    assert linha["trancada"] is True and linha["verificar_por_questao"][0]["verificacoes"] == 1
    r = _verificar(ana, pub, dobro, alt[("Dobro", "4")])
    assert r.status_code == 409 and "trancou" in r.json()["detail"]
    prof.post(f"/api/professor/publicacoes/{pub}/alunos/{ana.id}/destrancar")
    tela = ana.get(f"/api/extras/{pub}").json()
    assert tela["tentativas_permitidas"] == 2 and tela["tentativas_sobrando"] == 1 and tela["momento"] == "resumo"
    ana.post(f"/api/extras/{pub}/tentativas")
    _verificar(ana, pub, soma, alt[("Soma", "3")])
    _verificar(ana, pub, dobro, alt[("Dobro", "5")])
    assert ana.post(f"/api/extras/{pub}/tentativas").status_code == 409  # só uma extra


def test_tentativa_em_andamento_continua_de_onde_parou(fabrica):
    _, ana, pub, soma, dobro, alt = _cenario({"tentar_na_hora": False})
    _verificar(ana, pub, soma, alt[("Soma", "2")])
    tela = ana.get(f"/api/extras/{pub}").json()  # fechou e abriu de novo
    itens = {i["titulo"]: i for i in tela["itens"]}
    assert tela["momento"] == "em_andamento" and tela["tentativa"] == 1
    assert itens["Soma"]["certa"] is True and itens["Dobro"]["verificacoes_nesta"] == 0
    assert _verificar(ana, pub, dobro, alt[("Dobro", "4")]).json()["tentativa_terminou"] is True


def test_terminar_tentativa_pelo_botao(fabrica):
    _, ana, pub, soma, dobro, alt = _cenario({"tentativas": 2})
    _verificar(ana, pub, soma, alt[("Soma", "3")])
    tela = ana.post(f"/api/extras/{pub}/terminar").json()
    assert tela["momento"] == "resumo" and tela["resumo"]["acertos"] == 0
    assert ana.post(f"/api/extras/{pub}/terminar").status_code == 409


def test_prazo_fechado_sem_atrasada_recusa_e_mostra_gabarito(fabrica, relogio_das_extras):
    _, ana, pub, soma, _, alt = _cenario({}, fecha_em=_brasilia(relogio_das_extras() + timedelta(hours=1)))
    relogio_das_extras.andar(2 * 3600)
    r = _verificar(ana, pub, soma, alt[("Soma", "2")])
    assert r.status_code == 409 and "prazo" in r.json()["detail"]
    tela = ana.get(f"/api/extras/{pub}").json()
    assert tela["prazo_fechado"] is True and all("gabarito" in i for i in tela["itens"])


def test_prazo_fechado_com_atrasada_aceita(fabrica, relogio_das_extras):
    _, ana, pub, soma, _, alt = _cenario({"aceita_atrasada": True}, fecha_em=_brasilia(relogio_das_extras() + timedelta(hours=1)))
    relogio_das_extras.andar(2 * 3600)
    assert _verificar(ana, pub, soma, alt[("Soma", "2")]).json()["correto"] is True


def test_professor_ve_respostas_e_so_da_propria_publicacao(fabrica):
    from testes.test_turmas import _outro_professor
    prof, ana, pub, soma, _, alt = _cenario({})
    _verificar(ana, pub, soma, alt[("Soma", "3")])
    _verificar(ana, pub, soma, alt[("Soma", "2")])
    r = prof.get(f"/api/professor/publicacoes/{pub}/respostas").json()
    assert [q["titulo"] for q in r["questoes"]] == ["Soma", "Dobro"]
    assert r["alunos"][0]["nome"] == "Ana Souza" and r["alunos"][0]["acertos"] == 1
    assert r["alunos"][0]["verificar_por_questao"][0] == {"item_id": soma, "verificacoes": 2, "certa": True}
    outra = _outro_professor(fabrica)
    assert outra.get(f"/api/professor/publicacoes/{pub}/respostas").status_code == 404
    assert outra.post(f"/api/professor/publicacoes/{pub}/alunos/{ana.id}/trancar").status_code == 404
    assert prof.post(f"/api/professor/publicacoes/{pub}/alunos/9999/trancar").status_code == 404


def test_aba_alunos_mostra_verificar_por_questao(fabrica):
    prof, ana, pub, soma, _, alt = _cenario({})
    _verificar(ana, pub, soma, alt[("Soma", "3")])
    _verificar(ana, pub, soma, alt[("Soma", "2")])
    dados = prof.get(f"/api/professor/turmas/1/alunos/{ana.id}").json()
    linha = dados["publicacoes"][0]
    assert linha["id"] == pub and linha["acertos"] == 1 and linha["tentativas_usadas"] == 1
    assert linha["verificar_por_questao"] == [{"titulo": "Soma", "verificacoes": 2, "certa": True},
                                              {"titulo": "Dobro", "verificacoes": 0, "certa": False}]

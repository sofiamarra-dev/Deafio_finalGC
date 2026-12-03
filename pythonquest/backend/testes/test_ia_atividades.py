"""Gerar questões de um PDF com IA (fase 9, testes 16.9). Só o provedor falso: nunca chama uma IA de verdade."""
import base64
import json

import pytest

from app.config import obter_configuracao
from app.ia import gerar_dica, provedores
from app.ia.atividades import INSTRUCOES
from app.ia.falso import RESPOSTA_FIXA, ProvedorFalso
from testes.test_biblioteca import _pdf
from testes.test_ia import EXERCICIO
from testes.test_turmas import _outro_professor, _professor


@pytest.fixture()
def ia(monkeypatch):
    """Liga a geração com o provedor falso. ia(resposta) troca a resposta; ia(erro=...) faz a IA falhar."""
    monkeypatch.setattr(obter_configuracao(), "ia_provedor", "falso")
    monkeypatch.setattr(obter_configuracao(), "ia_gerar_atividades", True)
    estado = {}

    def ligar(resposta=None, erro=None):
        falso = ProvedorFalso(resposta)
        if erro:
            def falhar(instrucoes, pedido):
                raise erro
            falso.responder = falhar
        estado["falso"] = falso
        monkeypatch.setitem(provedores.PROVEDORES, "falso", lambda config: falso)
        return falso
    ligar()
    return ligar


def _gerar(prof, pdf, nome="Aula.pdf"):
    return prof.post("/api/professor/atividades/importar",
                     json={"nome_arquivo": nome, "conteudo_base64": base64.b64encode(pdf).decode(), "usar_ia": True})


def test_gera_rascunho_com_o_provedor_falso(fabrica, ia):
    falso = ia()
    prof = _professor()
    r = _gerar(prof, _pdf(["print mostra textos na tela."]))
    assert r.status_code == 201, r.text
    a = r.json()
    assert a["estado"] == "rascunho" and a["origem"] == "ia" and a["tem_pdf"] is True
    assert [i["tipo"] for i in a["conteudo"]["itens"]] == [i["tipo"] for i in RESPOSTA_FIXA["itens"]]
    assert a["ia"]["entendeu"] is True and a["ia"]["problemas"] == [] and a["ia"]["usadas_hoje"] == 1
    instrucoes, pedido = falso.pedidos[0]
    assert instrucoes == INSTRUCOES and '"formato": 1' in instrucoes   # o formato JSON vai junto
    assert "print mostra textos na tela." in pedido


def test_sem_ia_ligada_e_recusado_e_o_pdf_normal_continua(fabrica):
    prof = _professor()
    assert prof.get("/api/professor/atividades/ia").json()["ligada"] is False
    r = _gerar(prof, _pdf(["Texto"]))
    assert r.status_code == 422 and "desligada" in r.json()["detail"]
    normal = prof.post("/api/professor/atividades/importar",
                       json={"nome_arquivo": "a.pdf", "conteudo_base64": base64.b64encode(_pdf(["Texto"])).decode()})
    assert normal.status_code == 201 and normal.json()["origem"] == "pdf"


def test_ia_ligada_mas_sem_a_chave_de_gerar_fica_desligada(fabrica, ia, monkeypatch):
    monkeypatch.setattr(obter_configuracao(), "ia_gerar_atividades", False)
    assert _gerar(_professor(), _pdf(["Texto"])).status_code == 422


def test_pdf_com_mais_de_5_paginas_e_recusado(fabrica, ia):
    prof = _professor()
    r = _gerar(prof, _pdf(["Texto"], paginas=6))
    assert r.status_code == 422 and "6 páginas" in r.json()["detail"] and "até 5" in r.json()["detail"]
    assert _gerar(prof, _pdf(["Texto"], paginas=5)).status_code == 201


def test_a_sexta_geracao_do_dia_e_recusada_mesmo_apagando(fabrica, ia):
    prof = _professor()
    for _ in range(5):
        a = _gerar(prof, _pdf(["Texto"])).json()
        prof.delete(f"/api/professor/atividades/{a['id']}")   # apagar não devolve a cota
    r = _gerar(prof, _pdf(["Texto"]))
    assert r.status_code == 429 and "5 gerações" in r.json()["detail"]
    assert prof.get("/api/professor/atividades/ia").json()["usadas_hoje"] == 5
    assert _gerar(_outro_professor(fabrica), _pdf(["Texto"])).status_code == 201  # a cota é de cada professor


def test_resposta_que_nao_e_json_nao_quebra(fabrica, ia):
    ia("Desculpe, não consigo ajudar com isso.")
    prof = _professor()
    r = _gerar(prof, _pdf(["1) Qual comando mostra texto?", "a) input", "b) print", "Resposta: b"]))
    assert r.status_code == 201
    a = r.json()
    assert a["origem"] == "pdf" and a["ia"]["entendeu"] is False          # caiu no leitor sem IA
    assert "não é um JSON" in a["ia"]["problemas"][0]
    assert a["ia"]["resposta_bruta"] == "Desculpe, não consigo ajudar com isso."  # o professor vê o que veio
    assert any(i["tipo"] == "multipla_escolha" for i in a["conteudo"]["itens"])


def test_json_invalido_entra_como_rascunho_com_os_erros(fabrica, ia):
    ruim = {"formato": 1, "titulo": "Da IA", "itens": [
        {"tipo": "multipla_escolha", "titulo": "Sem certa", "enunciado": "?", "alternativas": [{"texto": "a"}, {"texto": "b"}]}]}
    ia("Aqui está:\n```json\n" + json.dumps(ruim) + "\n```")
    prof = _professor()
    a = _gerar(prof, _pdf(["Texto"])).json()
    assert a["origem"] == "ia" and a["estado"] == "rascunho" and a["ia"]["entendeu"] is True
    assert a["ia"]["problemas"] and a["ia"]["problemas"] == a["problemas"]  # o mesmo validador da importação
    assert a["ia"]["resposta_bruta"].startswith("Aqui está")
    assert prof.post(f"/api/professor/atividades/{a['id']}/pronta").status_code == 422


def test_ia_fora_do_ar_nao_quebra(fabrica, ia):
    ia(erro=TimeoutError("demorou"))
    a = _gerar(_professor(), _pdf(["Texto"])).json()
    assert a["origem"] == "pdf" and "não respondeu" in a["ia"]["problemas"][0]


def test_so_pdf(fabrica, ia):
    r = _professor().post("/api/professor/atividades/importar",
                          json={"nome_arquivo": "a.json", "conteudo_base64": base64.b64encode(b'{"itens": []}').decode(),
                                "usar_ia": True})
    assert r.status_code == 422 and "PDF" in r.json()["detail"]


def test_o_provedor_falso_nao_da_dica_e_as_dicas_desligam_separado(ia, monkeypatch):
    assert gerar_dica(EXERCICIO, "print(1)") is None   # o falso só responde a geração: a dica fixa continua
    falso = ProvedorFalso("Uma dica qualquer.")
    monkeypatch.setitem(provedores.PROVEDORES, "falso", lambda config: falso)
    monkeypatch.setattr(falso, "responder", lambda instrucoes, pedido: "Uma dica qualquer.")
    assert gerar_dica(EXERCICIO, "print(1)") == "Uma dica qualquer."
    monkeypatch.setattr(obter_configuracao(), "ia_dicas", False)
    assert gerar_dica(EXERCICIO, "print(1)") is None


def test_outro_professor_nao_ve_a_cota_do_outro(fabrica, ia):
    prof = _professor()
    _gerar(prof, _pdf(["Texto"]))
    assert _outro_professor(fabrica).get("/api/professor/atividades/ia").json()["usadas_hoje"] == 0

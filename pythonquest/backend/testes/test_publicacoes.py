"""Publicação (fase 5, testes 16.5): publicar é copiar, status pelas datas, o aluno só vê o que pode, versões,
cancelar, arquivar e excluir de vez."""
import copy
import json
from datetime import timedelta

from app.modelos import Turma, Verificacao
from app.servicos.biblioteca import EXEMPLO_JSON
from app.servicos.jogador import FUSO
from testes.test_biblioteca import _importar
from testes.test_turmas import _aluno, _outro_professor, _professor

ESCOLHA = {"tipo": "multipla_escolha", "titulo": "Soma", "enunciado": "Quanto é 1+1?",
           "alternativas": [{"texto": "2", "correta": True}, {"texto": "3"}]}


def _atividade(prof, itens=None, titulo="Lista 1"):
    doc = {"formato": 1, "titulo": titulo, "xp_padrao": 100, "itens": itens or [copy.deepcopy(ESCOLHA)]}
    r = _importar(prof, "a.json", json.dumps(doc).encode())
    assert r.status_code == 201, r.text
    return r.json()


def _publicar(prof, atividade_id, turma_id=1, **extra):
    return prof.post(f"/api/professor/atividades/{atividade_id}/publicar", json={"turma_id": turma_id, **extra})


def _brasilia(momento_utc):
    """Como o professor digita: horário de Brasília, sem fuso."""
    return (momento_utc + FUSO).strftime("%Y-%m-%dT%H:%M")


def _turma_b(fabrica):
    with fabrica() as s:
        s.add(Turma(nome="Turma B", codigo_convite="XYZ789", professor_id=1))
        s.commit()


def _alternativa(aluno, pub_id, texto):
    tela = aluno.get(f"/api/extras/{pub_id}").json()
    questao = next(i for i in tela["itens"] if i["tipo"] == "multipla_escolha")
    return questao["id"], next(a["id"] for a in questao["alternativas"] if a["texto"] == texto)


def test_publicar_copia_e_o_aluno_da_turma_ve(fabrica):
    prof = _professor()
    a = _atividade(prof)
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    r = _publicar(prof, a["id"])
    assert r.status_code == 201, r.text
    pub = r.json()
    assert pub["status"] == "no_ar" and pub["rotulo_status"] == "No ar" and pub["questoes"] == 1 and pub["xp_total"] == 100
    lista = ana.get("/api/extras").json()
    assert [(x["id"], x["nova"]) for x in lista] == [(pub["id"], True)]
    tela = ana.get(f"/api/extras/{pub['id']}").json()
    assert "correta" not in json.dumps(tela)
    assert ana.get("/api/extras").json()[0]["nova"] is False  # o selo some quando abre
    assert [p["id"] for p in prof.get("/api/professor/turmas/1/publicacoes").json()] == [pub["id"]]


def test_publicar_atividade_invalida_e_recusado_com_mensagens(fabrica):
    prof = _professor()
    nova = prof.post("/api/professor/atividades").json()
    r = _publicar(prof, nova["id"])
    assert r.status_code == 422
    assert "Coloque pelo menos um item (questão ou material)." in [d["msg"] for d in r.json()["detail"]]


def test_aluno_nao_ve_agendada_arquivada_nem_de_outra_turma(fabrica, relogio_das_extras):
    relogio = relogio_das_extras
    _turma_b(fabrica)
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    rui = _aluno("Rui Melo", "rui@x.com", "XYZ789")
    agendada = _publicar(prof, _atividade(prof, titulo="Agendada")["id"], abre_em=_brasilia(relogio() + timedelta(days=2))).json()
    assert agendada["status"] == "agendada" and agendada["rotulo_status"].startswith("Agendada para ")
    arquivada = _publicar(prof, _atividade(prof, titulo="Arquivada")["id"]).json()
    prof.post(f"/api/professor/publicacoes/{arquivada['id']}/arquivar")
    da_b = _publicar(prof, _atividade(prof, titulo="Da B")["id"], turma_id=2).json()
    rascunho = prof.post("/api/professor/atividades").json()  # rascunho nunca chega ao aluno

    assert ana.get("/api/extras").json() == []
    inexistente = ana.get("/api/extras/9999")
    for escondida in (agendada["id"], arquivada["id"], da_b["id"], rascunho["id"]):
        r = ana.get(f"/api/extras/{escondida}")
        assert r.status_code == 404 and r.json() == inexistente.json()  # mesma resposta de um id que não existe
        assert ana.post(f"/api/extras/{escondida}/itens/1/verificar", json={"resposta": "0"}).status_code == 404
    assert [x["titulo"] for x in rui.get("/api/extras").json()] == ["Da B"]

    relogio.andar(2 * 24 * 3600 + 60)  # a agendada aparece sozinha quando abre_em passa
    assert [x["titulo"] for x in ana.get("/api/extras").json()] == ["Agendada"]
    assert ana.get(f"/api/extras/{agendada['id']}").status_code == 200


def test_datas_abre_em_trava_depois_de_abrir_e_prazo_estende(fabrica, relogio_das_extras):
    relogio = relogio_das_extras
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    pub = _publicar(prof, _atividade(prof)["id"], abre_em=_brasilia(relogio() + timedelta(hours=1)),
                    fecha_em=_brasilia(relogio() + timedelta(days=1))).json()
    # antes de abrir, dá para mudar a abertura
    assert prof.patch(f"/api/professor/publicacoes/{pub['id']}/datas",
                      json={"abre_em": _brasilia(relogio() + timedelta(hours=2))}).status_code == 200
    relogio.andar(3 * 3600)
    assert prof.get(f"/api/professor/publicacoes/{pub['id']}").json()["status"] == "no_ar"
    r = prof.patch(f"/api/professor/publicacoes/{pub['id']}/datas", json={"abre_em": _brasilia(relogio() + timedelta(hours=5))})
    assert r.status_code == 422 and "já abriu" in r.json()["detail"]
    relogio.andar(24 * 3600)
    assert prof.get(f"/api/professor/publicacoes/{pub['id']}").json()["rotulo_status"] == "Encerrada"
    assert ana.get("/api/extras").json()[0]["status"] == "encerrada"  # encerrada continua visível ao aluno
    r = prof.patch(f"/api/professor/publicacoes/{pub['id']}/datas", json={"fecha_em": _brasilia(relogio() + timedelta(days=3))})
    assert r.status_code == 200 and r.json()["status"] == "no_ar"


def test_editar_biblioteca_nao_muda_publicacao_e_publicacao_nao_muda_outra_turma(fabrica):
    _turma_b(fabrica)
    prof = _professor()
    a = _atividade(prof)
    pub_a = _publicar(prof, a["id"]).json()
    pub_b = _publicar(prof, a["id"], turma_id=2).json()
    doc = prof.get(f"/api/professor/atividades/{a['id']}").json()["conteudo"]
    doc["itens"][0]["enunciado"] = "Mudou na biblioteca"
    prof.put(f"/api/professor/atividades/{a['id']}", json={"conteudo": doc})
    assert prof.get(f"/api/professor/publicacoes/{pub_a['id']}").json()["conteudo"]["itens"][0]["enunciado"] == "Quanto é 1+1?"
    conteudo = prof.get(f"/api/professor/publicacoes/{pub_a['id']}").json()["conteudo"]
    conteudo["itens"][0]["enunciado"] = "Só na turma A"
    assert prof.put(f"/api/professor/publicacoes/{pub_a['id']}/conteudo", json={"conteudo": conteudo}).status_code == 200
    assert prof.get(f"/api/professor/publicacoes/{pub_b['id']}").json()["conteudo"]["itens"][0]["enunciado"] == "Quanto é 1+1?"
    # "aplicar também na biblioteca"
    prof.post(f"/api/professor/publicacoes/{pub_a['id']}/para-biblioteca")
    assert prof.get(f"/api/professor/atividades/{a['id']}").json()["conteudo"]["itens"][0]["enunciado"] == "Só na turma A"


def test_duas_publicacoes_ativas_na_mesma_turma_sao_recusadas(fabrica):
    prof = _professor()
    a = _atividade(prof)
    primeira = _publicar(prof, a["id"]).json()
    r = _publicar(prof, a["id"])
    assert r.status_code == 409 and "Arquive" in r.json()["detail"]
    prof.post(f"/api/professor/publicacoes/{primeira['id']}/arquivar")
    assert _publicar(prof, a["id"]).status_code == 201


def test_turma_encerrada_nao_aceita_publicacao_nova(fabrica):
    prof = _professor()
    a = _atividade(prof)
    prof.post("/api/professor/turmas/1/encerrar")
    r = _publicar(prof, a["id"])
    assert r.status_code == 422 and "encerrada" in r.json()["detail"]


def test_trocar_o_gabarito_sobe_a_versao_e_respostas_antigas_mantem_a_nota(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    pub = _publicar(prof, _atividade(prof)["id"]).json()
    item, dois = _alternativa(ana, pub["id"], "2")
    assert ana.post(f"/api/extras/{pub['id']}/itens/{item}/verificar", json={"resposta": dois}).json()["correto"] is True
    conteudo = prof.get(f"/api/professor/publicacoes/{pub['id']}").json()["conteudo"]
    conteudo["itens"][0]["alternativas"] = [{"texto": "2"}, {"texto": "3", "correta": True}]  # gabarito trocado
    r = prof.put(f"/api/professor/publicacoes/{pub['id']}/conteudo", json={"conteudo": conteudo}).json()
    assert r["novas_versoes"] == [{"item_id": item, "titulo": "Soma", "versao": 2, "alunos_que_responderam": 1}]
    assert r["itens"][0]["versao"] == 2
    # (fase 6: questão certa fica fechada, então a resposta nova vem de outros alunos)
    rui = _aluno("Rui Melo", "rui@x.com", "ABC234")
    _, tres = _alternativa(rui, pub["id"], "3")
    assert rui.post(f"/api/extras/{pub['id']}/itens/{item}/verificar", json={"resposta": tres}).json()["correto"] is True
    bia = _aluno("Bia Lima", "bia@x.com", "ABC234")
    assert bia.post(f"/api/extras/{pub['id']}/itens/{item}/verificar", json={"resposta": dois}).json()["correto"] is False
    with fabrica() as s:
        notas = [(v.versao, v.correto) for v in s.query(Verificacao).order_by(Verificacao.id)]
    assert notas == [(1, True), (2, True), (2, False)]  # a primeira resposta continua certa
    # mudar só o enunciado não sobe a versão
    conteudo["itens"][0]["enunciado"] = "Pense bem: quanto é 1+1?"
    assert prof.put(f"/api/professor/publicacoes/{pub['id']}/conteudo", json={"conteudo": conteudo}).json()["novas_versoes"] == []


def test_apagar_questao_com_respostas_esconde(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    outra = {**copy.deepcopy(ESCOLHA), "titulo": "Outra"}
    pub = _publicar(prof, _atividade(prof, [copy.deepcopy(ESCOLHA), outra])["id"]).json()
    item, dois = _alternativa(ana, pub["id"], "2")
    ana.post(f"/api/extras/{pub['id']}/itens/{item}/verificar", json={"resposta": dois})
    conteudo = prof.get(f"/api/professor/publicacoes/{pub['id']}").json()["conteudo"]
    conteudo["itens"] = conteudo["itens"][1:]
    prof.put(f"/api/professor/publicacoes/{pub['id']}/conteudo", json={"conteudo": conteudo})
    assert [i["titulo"] for i in ana.get(f"/api/extras/{pub['id']}").json()["itens"]] == ["Outra"]
    with fabrica() as s:
        assert s.query(Verificacao).count() == 1  # o histórico não quebra


def test_cancelar_so_sem_respostas(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    a = _atividade(prof)
    pub = _publicar(prof, a["id"]).json()
    item, dois = _alternativa(ana, pub["id"], "2")
    ana.post(f"/api/extras/{pub['id']}/itens/{item}/verificar", json={"resposta": dois})
    r = prof.delete(f"/api/professor/publicacoes/{pub['id']}")
    assert r.status_code == 409 and "arquivar" in r.json()["detail"]
    sem_respostas = _publicar(prof, _atividade(prof, titulo="Outra")["id"]).json()
    assert prof.delete(f"/api/professor/publicacoes/{sem_respostas['id']}").status_code == 204
    assert prof.get(f"/api/professor/publicacoes/{sem_respostas['id']}").status_code == 404


def test_excluir_de_vez_apaga_respostas_com_confirmacao_pelo_nome(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    pub = _publicar(prof, _atividade(prof)["id"]).json()
    item, dois = _alternativa(ana, pub["id"], "2")
    ana.post(f"/api/extras/{pub['id']}/itens/{item}/verificar", json={"resposta": dois})
    previa = prof.get(f"/api/professor/publicacoes/{pub['id']}/exclusao").json()
    assert previa["alunos_que_responderam"] == 1 and previa["verificacoes"] == 1
    assert prof.post(f"/api/professor/publicacoes/{pub['id']}/excluir", json={"confirmacao": "lista"}).status_code == 422
    assert prof.post(f"/api/professor/publicacoes/{pub['id']}/excluir", json={"confirmacao": "Lista 1"}).status_code == 204
    with fabrica() as s:
        assert s.query(Verificacao).count() == 0
    assert ana.get(f"/api/extras/{pub['id']}").status_code == 404


def test_professor_nao_acessa_publicacao_de_outro(fabrica):
    prof = _professor()
    a = _atividade(prof)
    pub = _publicar(prof, a["id"]).json()
    outra = _outro_professor(fabrica)
    propria = outra.post("/api/professor/turmas", json={"nome": "Turma da Outra"}).json()["id"]
    assert _publicar(outra, a["id"], turma_id=propria).status_code == 404       # atividade de outro
    minha = outra.post("/api/professor/atividades").json()
    assert _publicar(outra, minha["id"], turma_id=1).status_code in (404, 422)   # turma de outro
    for metodo, caminho, corpo in (("get", "", None), ("patch", "/datas", {"fecha_em": None}), ("post", "/arquivar", None),
                                   ("delete", "", None), ("get", "/exclusao", None), ("post", "/excluir", {"confirmacao": "Lista 1"}),
                                   ("put", "/conteudo", {"conteudo": {}})):
        r = getattr(outra, metodo)(f"/api/professor/publicacoes/{pub['id']}{caminho}", **({"json": corpo} if corpo else {}))
        assert r.status_code == 404, (metodo, caminho)
    assert outra.get("/api/professor/turmas/1/publicacoes").status_code == 404


def test_pdf_da_publicacao_so_para_quem_ve(fabrica):
    from testes.test_biblioteca import _pdf
    prof = _professor()
    pdf = _pdf(["Texto do material"])
    a = _importar(prof, "Leitura.pdf", pdf).json()
    pub = _publicar(prof, a["id"]).json()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    rui = _aluno("Rui Melo", "rui@x.com")
    assert ana.get(f"/api/extras/{pub['id']}/pdf").content == pdf
    assert rui.get(f"/api/extras/{pub['id']}/pdf").status_code == 404
    assert EXEMPLO_JSON["formato"] == 1

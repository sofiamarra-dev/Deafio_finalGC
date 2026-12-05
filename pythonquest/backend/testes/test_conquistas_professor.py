"""Conquistas do professor (fase 8, testes 16.8)."""
import base64
import copy
from datetime import timedelta

from app.modelos import ConquistaDada
from testes.test_publicacoes import _atividade, _brasilia, _publicar
from testes.test_turmas import _aluno, _outro_professor, _professor
from testes.test_xp_turma import _q

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def _b64(conteudo: bytes) -> str:
    return base64.b64encode(conteudo).decode()


def _conquista(prof, nome="Mestre das listas", imagem=PNG, ativar_na=1):
    r = prof.post("/api/professor/conquistas", json={"nome": nome, "descricao": "Fez todas as listas.",
                                                     "imagem_base64": _b64(imagem) if imagem else None})
    assert r.status_code == 201, r.text
    c = r.json()
    if ativar_na:
        assert prof.post(f"/api/professor/turmas/{ativar_na}/conquistas/{c['id']}").status_code == 200
    return c


def _dar(prof, aluno_id, conquista_id, turma=1):
    return prof.post(f"/api/professor/turmas/{turma}/alunos/{aluno_id}/conquistas/{conquista_id}")


def test_nao_muda_bytes_titulos_nem_o_x_de_7(fabrica):
    from app.servicos.loja import saldo
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    c = _conquista(prof)
    antes = ana.get("/api/perfil").json()
    with fabrica() as s:
        bytes_antes = saldo(s, ana.id)
    assert _dar(prof, ana.id, c["id"]).status_code == 201
    depois = ana.get("/api/perfil").json()
    with fabrica() as s:
        assert saldo(s, ana.id) == bytes_antes
    assert depois["conquistas"] == antes["conquistas"]               # as 7 do sistema não mudam
    assert sum(x["ganhou"] for x in depois["conquistas"]) == sum(x["ganhou"] for x in antes["conquistas"])
    assert depois["visual"] == antes["visual"]                       # nenhum título novo
    assert [x["nome"] for x in depois["conquistas_turma"]] == ["Mestre das listas"]


def test_arquivar_nao_tira_e_arquivada_nao_e_dada_nem_ligada(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    rui = _aluno("Rui Melo", "rui@x.com", "ABC234")
    c = _conquista(prof)
    _dar(prof, ana.id, c["id"])
    assert prof.delete(f"/api/professor/conquistas/{c['id']}").json() == {"resultado": "arquivada"}
    assert [x["nome"] for x in ana.get("/api/perfil/conquistas-turma").json()] == ["Mestre das listas"]
    r = _dar(prof, rui.id, c["id"])
    assert r.status_code == 422 and "arquivada" in r.json()["detail"]
    a = _atividade(prof, [_q("A")])
    r = _publicar(prof, a["id"], regras={"conquista_id": c["id"]})
    assert r.status_code == 422 and "arquivada" in r.json()["detail"]
    assert prof.get("/api/professor/conquistas").json() == []                       # some da lista
    assert [x["id"] for x in prof.get("/api/professor/conquistas?arquivadas=true").json()] == [c["id"]]
    prof.post(f"/api/professor/conquistas/{c['id']}/restaurar")
    assert [x["id"] for x in prof.get("/api/professor/conquistas").json()] == [c["id"]]


def test_excluir_sem_ninguem_ter_ganhado_apaga_de_verdade(fabrica):
    prof = _professor()
    c = _conquista(prof)
    assert prof.delete(f"/api/professor/conquistas/{c['id']}").json() == {"resultado": "apagada"}
    assert prof.get("/api/professor/conquistas?arquivadas=true").json() == []


def test_so_liga_e_so_da_conquista_ativa_na_turma_e_aluno_da_turma(fabrica):
    from testes.test_publicacoes import _turma_b
    _turma_b(fabrica)
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    rui = _aluno("Rui Melo", "rui@x.com", "XYZ789")  # turma B
    c = _conquista(prof, ativar_na=None)
    a = _atividade(prof, [_q("A")])
    r = _publicar(prof, a["id"], regras={"conquista_id": c["id"]})
    assert r.status_code == 422 and "não está ativa" in r.json()["detail"]
    assert _dar(prof, ana.id, c["id"]).status_code == 422
    prof.post(f"/api/professor/turmas/1/conquistas/{c['id']}")
    assert _publicar(prof, a["id"], regras={"conquista_id": c["id"]}).status_code == 201
    assert _dar(prof, rui.id, c["id"]).status_code == 404             # aluno de outra turma
    assert _dar(prof, ana.id, c["id"]).status_code == 201
    assert _dar(prof, ana.id, c["id"]).status_code == 409             # já tem: não duplica


def test_desativar_na_turma_nao_tira_e_avisa_se_estiver_ligada(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    c = _conquista(prof)
    _dar(prof, ana.id, c["id"])
    a = _atividade(prof, [_q("A")])
    _publicar(prof, a["id"], regras={"conquista_id": c["id"]})
    r = prof.delete(f"/api/professor/turmas/1/conquistas/{c['id']}")
    assert r.status_code == 409 and "Lista 1" in r.json()["detail"]
    assert prof.delete(f"/api/professor/turmas/1/conquistas/{c['id']}?confirmar=true").json()["ativa"] is False
    assert [x["nome"] for x in ana.get("/api/perfil/conquistas-turma").json()] == ["Mestre das listas"]


def test_automatica_ao_completar_uma_vez_so(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    c = _conquista(prof)
    a = _atividade(prof, [_q("A"), _q("B")])
    pub = _publicar(prof, a["id"], regras={"conquista_id": c["id"]}).json()["id"]
    tela = ana.get(f"/api/extras/{pub}").json()
    assert any(l == "Completando, você ganha a conquista \"Mestre das listas\"." for l in tela["como_funciona"])
    ids = {i["titulo"]: (i["id"], {x["texto"]: x["id"] for x in i["alternativas"]}) for i in tela["itens"]}
    r = ana.post(f"/api/extras/{pub}/itens/{ids['A'][0]}/verificar", json={"resposta": ids["A"][1]["certa"]}).json()
    assert "conquista" not in r
    r = ana.post(f"/api/extras/{pub}/itens/{ids['B'][0]}/verificar", json={"resposta": ids["B"][1]["certa"]}).json()
    assert r["conquista"]["nome"] == "Mestre das listas"
    with fabrica() as s:
        assert s.query(ConquistaDada).count() == 1


def test_so_no_prazo_atrasado_ganha_xp_reduzido_e_nao_a_conquista(fabrica, relogio_das_extras):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    c = _conquista(prof)
    a = _atividade(prof, [_q("A")])
    pub = _publicar(prof, a["id"], fecha_em=_brasilia(relogio_das_extras() + timedelta(hours=1)),
                    regras={"conquista_id": c["id"], "conquista_so_no_prazo": True, "aceita_atrasada": True,
                            "atraso_pct": 40, "bonus_pct": 0}).json()["id"]
    tela = ana.get(f"/api/extras/{pub}").json()
    item = tela["itens"][0]
    relogio_das_extras.andar(2 * 3600)
    r = ana.post(f"/api/extras/{pub}/itens/{item['id']}/verificar",
                 json={"resposta": next(x["id"] for x in item["alternativas"] if x["texto"] == "certa")}).json()
    assert r["xp_turma"] == 60 and "conquista" not in r and "prazo" in r["conquista_perdida"]
    with fabrica() as s:
        assert s.query(ConquistaDada).count() == 0


def test_imagem_svg_grande_ou_com_extensao_falsa_e_recusada(fabrica):
    prof = _professor()
    svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    for conteudo, trecho in ((svg, "SVG"), (PNG + b"\x00" * (256 * 1024), "256 KB"),
                             (b"isto nao e um png de verdade", "PNG, JPG")):
        r = prof.post("/api/professor/conquistas", json={"nome": "X", "imagem_base64": _b64(conteudo)})
        assert r.status_code == 422 and trecho in r.json()["detail"], r.text
    for valido in (PNG, b"\xff\xd8\xff\xe0" + b"\x00" * 20, b"GIF89a" + b"\x00" * 20, b"RIFF\x00\x00\x00\x00WEBPVP8 "):
        assert prof.post("/api/professor/conquistas", json={"nome": "Ok", "imagem_base64": _b64(valido)}).status_code == 201


def test_imagem_servida_com_tipo_do_conteudo(fabrica):
    prof = _professor()
    c = _conquista(prof)
    r = prof.get(f"/api/conquistas/{c['id']}/imagem")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png" and r.content == PNG
    assert r.headers["x-content-type-options"] == "nosniff"
    assert _outro_professor(fabrica).get(f"/api/conquistas/{c['id']}/imagem").status_code == 404


def test_imagem_so_para_a_turma_ou_quando_alguem_mostra_no_perfil(fabrica):
    from testes.test_publicacoes import _turma_b
    _turma_b(fabrica)
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    rui = _aluno("Rui Melo", "rui@x.com", "XYZ789")  # turma B
    c = _conquista(prof)  # ativa só na turma 1
    url = f"/api/conquistas/{c['id']}/imagem"
    assert ana.get(url).status_code == 200
    assert rui.get(url).status_code == 404            # outra turma e ninguém mostra
    _dar(prof, ana.id, c["id"])
    assert rui.get(url).status_code == 404            # ganhou, mas não pôs em destaque
    ana.put("/api/perfil/conquistas-turma", json={"ids": [c["id"]]})
    assert rui.get(url).status_code == 200            # em destaque no perfil: pública


def test_editar_muda_para_quem_ja_tem(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    c = _conquista(prof)
    _dar(prof, ana.id, c["id"])
    prof.put(f"/api/professor/conquistas/{c['id']}", json={"nome": "Mestra das listas", "descricao": "Nova", "tirar_imagem": True})
    minha = ana.get("/api/perfil/conquistas-turma").json()[0]
    assert minha["nome"] == "Mestra das listas" and minha["tem_imagem"] is False


def test_aluno_escolhe_ate_3_para_mostrar_e_colegas_so_veem_essas(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    rui = _aluno("Rui Melo", "rui@x.com", "ABC234")
    ids = [_conquista(prof, nome=f"C{i}")["id"] for i in range(4)]
    for i in ids:
        _dar(prof, ana.id, i)
    assert ana.put("/api/perfil/conquistas-turma", json={"ids": ids}).status_code == 422
    ana.put("/api/perfil/conquistas-turma", json={"ids": ids[:2]})
    assert len(ana.get("/api/perfil").json()["conquistas_turma"]) == 4
    assert [x["nome"] for x in rui.get(f"/api/perfil/{ana.id}").json()["conquistas_turma"]] == ["C0", "C1"]
    outra = _conquista(_outro_professor(fabrica), nome="De outra", ativar_na=None)
    assert ana.put("/api/perfil/conquistas-turma", json={"ids": [outra["id"]]}).status_code == 422


def test_outro_professor_nao_acessa(fabrica):
    prof = _professor()
    c = _conquista(prof)
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    outra = _outro_professor(fabrica)
    assert outra.put(f"/api/professor/conquistas/{c['id']}", json={"nome": "X"}).status_code == 404
    assert outra.delete(f"/api/professor/conquistas/{c['id']}").status_code == 404
    assert outra.get("/api/professor/turmas/1/conquistas").status_code == 404
    assert outra.post(f"/api/professor/turmas/1/alunos/{ana.id}/conquistas/{c['id']}").status_code == 404
    assert outra.get("/api/professor/conquistas").json() == []
    propria = outra.post("/api/professor/turmas", json={"nome": "Turma da Outra"}).json()["id"]
    a = _atividade(outra, [_q("A")])
    assert _publicar(outra, a["id"], turma_id=propria, regras={"conquista_id": c["id"]}).status_code == 422


def test_nova_turma_copia_as_conquistas_ativas(fabrica):
    prof = _professor()
    c = _conquista(prof)
    nova = prof.post("/api/professor/turmas", json={"nome": "Turma 2", "copiar_conquistas_de": 1}).json()
    assert [x["ativa"] for x in prof.get(f"/api/professor/turmas/{nova['id']}/conquistas").json()] == [True]
    assert c["id"]


def test_excluir_de_vez_tira_a_conquista_automatica(fabrica):
    prof = _professor()
    ana = _aluno("Ana Souza", "ana@x.com", "ABC234")
    c = _conquista(prof)
    a = _atividade(prof, [copy.deepcopy(_q("A"))])
    pub = _publicar(prof, a["id"], regras={"conquista_id": c["id"]}).json()["id"]
    item = ana.get(f"/api/extras/{pub}").json()["itens"][0]
    ana.post(f"/api/extras/{pub}/itens/{item['id']}/verificar",
             json={"resposta": next(x["id"] for x in item["alternativas"] if x["texto"] == "certa")})
    previa = prof.get(f"/api/professor/publicacoes/{pub}/exclusao").json()
    assert "1 aluno perde a conquista \"Mestre das listas\"." in previa["avisos"]
    prof.post(f"/api/professor/publicacoes/{pub}/excluir", json={"confirmacao": "Lista 1"})
    assert ana.get("/api/perfil/conquistas-turma").json() == []

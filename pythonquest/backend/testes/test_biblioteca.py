"""Biblioteca do professor (fase 4): formato JSON, validador, importação de JSON e PDF, rascunho, pronta e XP padrão.
Substitui os testes das extras antigas (a regra mudou: as extras viraram atividades da biblioteca, sem turma)."""
import base64
import copy
import json

from fastapi.testclient import TestClient

from app.main import app
from app.servicos import tipos_questao
from app.servicos.biblioteca import EXEMPLO_JSON, limpar_documento, problemas_do_documento, questoes_do_texto, xp_total
from testes.test_turmas import _outro_professor, _professor


def _pdf(linhas: list[str], paginas: int = 1) -> bytes:
    """Um PDF com estas linhas de texto (feito à mão, sem biblioteca). Com paginas > 1, repete a página."""
    escapar = lambda l: l.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    texto = "BT /F1 12 Tf 50 750 Td 14 TL " + " ".join(f"({escapar(l)}) Tj T*" for l in linhas) + " ET"
    kids = " ".join(f"{3 + i} 0 R" for i in range(paginas))
    fonte, conteudo = 3 + paginas, 4 + paginas
    objetos = ["<< /Type /Catalog /Pages 2 0 R >>", f"<< /Type /Pages /Kids [{kids}] /Count {paginas} >>"]
    objetos += [f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents {conteudo} 0 R "
                f"/Resources << /Font << /F1 {fonte} 0 R >> >> >>" for _ in range(paginas)]
    objetos += ["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", f"<< /Length {len(texto)} >>\nstream\n{texto}\nendstream"]
    saida, posicoes = "%PDF-1.4\n", []
    for i, obj in enumerate(objetos, start=1):
        posicoes.append(len(saida))
        saida += f"{i} 0 obj\n{obj}\nendobj\n"
    xref = len(saida)
    saida += f"xref\n0 {len(objetos) + 1}\n0000000000 65535 f \n" + "".join(f"{p:010d} 00000 n \n" for p in posicoes)
    saida += f"trailer\n<< /Size {len(objetos) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF"
    return saida.encode("latin-1")


def _importar(prof, nome, conteudo: bytes, titulo=""):
    return prof.post("/api/professor/atividades/importar", json={"nome_arquivo": nome, "titulo": titulo,
                                                                 "conteudo_base64": base64.b64encode(conteudo).decode()})


def _mensagens(resposta) -> list[str]:
    return [d["msg"] for d in resposta.json()["detail"]]


def test_json_valido_de_todos_os_tipos_vira_rascunho(fabrica):
    prof = _professor()
    r = _importar(prof, "lista.json", json.dumps(EXEMPLO_JSON).encode())
    assert r.status_code == 201, r.text
    a = r.json()
    assert a["estado"] == "rascunho" and a["origem"] == "json" and a["problemas"] == []
    assert [i["tipo"] for i in a["conteudo"]["itens"]] == ["material", "multipla_escolha", "completar", "montar",
                                                           "achar_erro", "programa"]
    assert set(tipos_questao.TIPOS) == {i["tipo"] for i in a["conteudo"]["itens"]}
    assert all(i["id"] for i in a["conteudo"]["itens"])  # cada item ganha um id estável
    assert a["xp_total"] == 100 * 4 + 250  # 5 questões: 4 no padrão (100) e uma com 250; material não conta
    assert [x["id"] for x in prof.get("/api/professor/atividades").json()] == [a["id"]]


def test_json_invalido_e_recusado_com_mensagens_legiveis(fabrica):
    prof = _professor()
    ruim = copy.deepcopy(EXEMPLO_JSON)
    ruim["itens"][1]["alternativas"][0]["correta"] = True        # duas certas
    ruim["itens"][2]["codigo_inicial"] = "print('Oi')"           # completar sem lacuna
    ruim["itens"][5]["casos"] = []                               # programa sem casos
    ruim["itens"].append({"tipo": "desenho", "titulo": "?"})
    r = _importar(prof, "ruim.json", json.dumps(ruim).encode())
    assert r.status_code == 422
    msgs = _mensagens(r)
    assert "Questão 2: marque exatamente uma alternativa correta." in msgs
    assert any(m.startswith("Questão 3: o código precisa ter exatamente uma lacuna") for m in msgs)
    assert any(m.startswith("Questão 6: coloque de 1 a") for m in msgs)
    assert any(m.startswith('Item 7: o tipo "desenho" não existe') for m in msgs)
    assert "linha 1" in _mensagens(_importar(prof, "x.json", b"{ quebrado"))[0]
    assert "formato 2" in _mensagens(_importar(prof, "x.json", json.dumps({**EXEMPLO_JSON, "formato": 2}).encode()))[0]
    assert _importar(prof, "foto.png", b"\x89PNG").status_code == 422
    assert prof.get("/api/professor/atividades").json() == []  # nada entrou


def test_rascunho_incompleto_e_salvo_e_pronta_so_valida(fabrica):
    prof = _professor()
    nova = prof.post("/api/professor/atividades").json()
    assert nova["estado"] == "rascunho" and nova["conteudo"]["itens"] == []
    meio = {"titulo": "Lista 1", "xp_padrao": 100, "itens": [{"tipo": "multipla_escolha", "titulo": "Q1", "enunciado": "",
                                                               "alternativas": [{"texto": "a"}]}]}
    r = prof.put(f"/api/professor/atividades/{nova['id']}", json={"conteudo": meio})
    assert r.status_code == 200 and r.json()["titulo"] == "Lista 1"
    assert "Questão 1: escreva o enunciado." in r.json()["problemas"]
    recusa = prof.post(f"/api/professor/atividades/{nova['id']}/pronta")
    assert recusa.status_code == 422 and "Questão 1: coloque de 2 a 6 alternativas." in _mensagens(recusa)
    assert prof.get(f"/api/professor/atividades/{nova['id']}").json()["estado"] == "rascunho"

    meio["itens"][0].update(enunciado="Quanto é 1+1?", alternativas=[{"texto": "2", "correta": True}, {"texto": "3"}])
    prof.put(f"/api/professor/atividades/{nova['id']}", json={"conteudo": meio})
    assert prof.post(f"/api/professor/atividades/{nova['id']}/pronta").json()["estado"] == "pronta"
    # pronta que deixa de passar no validador volta a ser rascunho
    meio["itens"][0]["alternativas"] = [{"texto": "2"}, {"texto": "3"}]
    assert prof.put(f"/api/professor/atividades/{nova['id']}", json={"conteudo": meio}).json()["estado"] == "rascunho"


def test_questao_sem_valor_proprio_usa_o_padrao():
    doc = limpar_documento({"titulo": "X", "xp_padrao": 100, "itens": [
        {"tipo": "multipla_escolha", "titulo": "a", "enunciado": "?", "alternativas": [{"texto": "1", "correta": True}, {"texto": "2"}]},
        {"tipo": "multipla_escolha", "titulo": "b", "enunciado": "?", "xp": 250,
         "alternativas": [{"texto": "1", "correta": True}, {"texto": "2"}]},
        {"tipo": "material", "titulo": "m", "texto": "ler"}]})
    assert doc["itens"][0]["xp"] is None and xp_total(doc) == 350
    doc["xp_padrao"] = 40  # mudar o padrão muda só a questão sem valor próprio
    assert xp_total(doc) == 290
    doc["itens"][1]["xp"] = 1001
    assert "Questão 2: o XP da questão precisa ficar entre 1 e 1000." in problemas_do_documento(doc)
    doc["xp_padrao"] = 0
    assert any("XP padrão" in p for p in problemas_do_documento(doc))


def test_pdf_vira_um_rascunho_com_material_e_questoes(fabrica):
    prof = _professor()
    pdf = _pdf(["Lista de exercicios", "1) Qual comando mostra um texto na tela?", "a) input", "b) print", "c) len",
                "Resposta: b", "2) Pergunta sem gabarito", "a) sim", "b) nao"])
    r = _importar(prof, "Lista 1.pdf", pdf)
    assert r.status_code == 201, r.text
    a = r.json()
    assert a["estado"] == "rascunho" and a["origem"] == "pdf" and a["tem_pdf"] and a["titulo"] == "Lista 1"
    itens = a["conteudo"]["itens"]
    assert [i["tipo"] for i in itens] == ["material", "multipla_escolha"]  # a questão 2 não tem gabarito: fica só no material
    assert "Qual comando mostra" in itens[0]["texto"] and itens[0]["pdf"] is True
    assert [x["correta"] for x in itens[1]["alternativas"]] == [False, True, False]
    baixado = prof.get(f"/api/professor/atividades/{a['id']}/pdf")
    assert baixado.status_code == 200 and baixado.content == pdf and baixado.headers["content-type"] == "application/pdf"


def test_questoes_do_texto_aceita_varios_jeitos():
    texto = "1. Quanto é 2+2?\n(a) 3\n(b) 4\nGabarito: B\n2 - Outra\na) x\nb) y\nResposta correta: a\n"
    q = questoes_do_texto(texto)
    assert [x["titulo"] for x in q] == ["Questão 1", "Questão 2"]
    assert [a["correta"] for a in q[0]["alternativas"]] == [False, True]


def test_exportar_json_e_importar_de_novo_da_o_mesmo_conteudo(fabrica):
    prof = _professor()
    a = _importar(prof, "lista.json", json.dumps(EXEMPLO_JSON).encode()).json()
    baixado = prof.get(f"/api/professor/atividades/{a['id']}/json")
    assert baixado.status_code == 200 and "attachment" in baixado.headers["content-disposition"]
    de_novo = _importar(prof, "copia.json", baixado.content).json()
    assert de_novo["conteudo"] == a["conteudo"]


def test_professor_so_ve_a_propria_biblioteca(fabrica):
    prof = _professor()
    a = prof.post("/api/professor/atividades").json()
    outra = _outro_professor(fabrica)
    assert outra.get("/api/professor/atividades").json() == []
    for metodo, caminho in (("get", ""), ("put", ""), ("post", "/pronta"), ("delete", ""), ("get", "/json")):
        corpo = {"json": {"conteudo": {}}} if metodo == "put" else {}
        assert getattr(outra, metodo)(f"/api/professor/atividades/{a['id']}{caminho}", **corpo).status_code == 404
    aluno = TestClient(app)
    aluno.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, "nome": "Ana", "email": "ana@x.com", "senha": "12345678"})
    assert aluno.get("/api/professor/atividades").status_code == 403
    assert prof.delete(f"/api/professor/atividades/{a['id']}").status_code == 204
    assert prof.get(f"/api/professor/atividades/{a['id']}").status_code == 404


def test_registro_de_tipos_esconde_o_gabarito_e_corrige_com_o_corretor_da_trilha():
    doc = limpar_documento(EXEMPLO_JSON)
    por_tipo = {i["tipo"]: i for i in doc["itens"]}
    escolha = tipos_questao.REGISTRO["multipla_escolha"]
    visto = escolha.para_aluno(por_tipo["multipla_escolha"])
    assert "correta" not in json.dumps(visto) and "explicacao" not in json.dumps(visto)
    assert escolha.corrigir(por_tipo["multipla_escolha"], "1").correto
    assert not escolha.corrigir(por_tipo["multipla_escolha"], "0").correto
    montar = tipos_questao.REGISTRO["montar"]
    assert sorted(montar.para_aluno(por_tipo["montar"])["blocos"]) == sorted(
        ["a = int(input())", "b = int(input())", "print(a + b)", "print(a - b)"])
    assert montar.corrigir(por_tipo["montar"], "a = int(input())\nb = int(input())\nprint(a + b)").correto
    programa = tipos_questao.REGISTRO["programa"]
    visto = programa.para_aluno(por_tipo["programa"])
    assert visto["exemplos"] == [{"entrada": "4", "saida": "8"}] and visto["casos_escondidos"] == 1
    assert "solucao" not in visto and "casos" not in visto
    assert programa.corrigir(por_tipo["programa"], "n = int(input())\nprint(n * 2)").correto
    assert tipos_questao.REGISTRO["completar"].corrigir(por_tipo["completar"], "print").correto
    assert tipos_questao.REGISTRO["achar_erro"].corrigir(por_tipo["achar_erro"], "n = int(input())\nprint(n * 2)").correto
    # o que muda a correção e o que não muda
    antes = por_tipo["multipla_escolha"]
    assert not tipos_questao.muda_a_correcao(antes, {**antes, "enunciado": "outro", "dicas": ["x"]})
    assert tipos_questao.muda_a_correcao(antes, {**antes, "alternativas": antes["alternativas"][::-1]})

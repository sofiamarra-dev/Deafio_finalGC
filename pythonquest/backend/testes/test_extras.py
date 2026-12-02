"""Atividades extras importadas pelo professor (PDF ou JSON), só para a turma dele."""
import base64
import json

from fastapi.testclient import TestClient

from app.main import app
from app.servicos.extras import EXEMPLO_JSON, questoes_do_texto


def _pdf(linhas: list[str]) -> bytes:
    """Um PDF de uma página com estas linhas de texto (feito à mão, sem biblioteca)."""
    escapar = lambda l: l.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    texto = "BT /F1 12 Tf 50 750 Td 14 TL " + " ".join(f"({escapar(l)}) Tj T*" for l in linhas) + " ET"
    objetos = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(texto)} >>\nstream\n{texto}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    saida, posicoes = "%PDF-1.4\n", []
    for i, obj in enumerate(objetos, start=1):
        posicoes.append(len(saida))
        saida += f"{i} 0 obj\n{obj}\nendobj\n"
    xref = len(saida)
    saida += f"xref\n0 {len(objetos) + 1}\n0000000000 65535 f \n" + "".join(f"{p:010d} 00000 n \n" for p in posicoes)
    saida += f"trailer\n<< /Size {len(objetos) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF"
    return saida.encode("latin-1")


def _professor():
    c = TestClient(app)
    assert c.post("/api/contas/entrar", json={"email": "prof@escola.br", "senha": "senha-prof"}).status_code == 200
    return c, c.get("/api/professor/turmas").json()[0]["id"]


def _aluno(email, turma="ABC234"):
    c = TestClient(app)
    corpo = {"nome": "Aluno Teste", "email": email, "senha": "12345678"}
    if turma:
        corpo["codigo_turma"] = turma
    assert c.post("/api/contas/cadastro", json=corpo).status_code == 201
    return c


def _importar(prof, turma_id, nome, conteudo: bytes):
    return prof.post("/api/professor/extras", json={"turma_id": turma_id, "nome_arquivo": nome,
                                                    "conteudo_base64": base64.b64encode(conteudo).decode()})


def test_json_vira_atividades_so_para_a_turma(fabrica):
    prof, turma_id = _professor()
    r = _importar(prof, turma_id, "extras.json", json.dumps(EXEMPLO_JSON).encode())
    assert r.status_code == 201, r.text
    assert [a["tipo"] for a in r.json()["criadas"]] == ["material", "multipla_escolha", "programa"]

    da_turma, de_fora = _aluno("a@x.com"), _aluno("b@x.com", turma=None)
    lista = da_turma.get("/api/extras").json()
    assert len(lista) == 3 and not any(a["feita"] for a in lista)
    assert de_fora.get("/api/extras").json() == []
    escolha = next(a for a in lista if a["tipo"] == "multipla_escolha")
    assert de_fora.get(f"/api/extras/{escolha['id']}").status_code == 404

    aberta = da_turma.get(f"/api/extras/{escolha['id']}").json()
    assert "correta" not in json.dumps(aberta)  # a resposta certa não sai do servidor
    certa = next(a["id"] for a in aberta["alternativas"] if a["texto"] == "print()")
    errada = next(a["id"] for a in aberta["alternativas"] if a["texto"] == "len()")
    assert da_turma.post(f"/api/extras/{escolha['id']}/responder", json={"resposta": errada}).json()["correto"] is False
    assert da_turma.post(f"/api/extras/{escolha['id']}/responder", json={"resposta": certa}).json()["correto"] is True

    programa = next(a for a in lista if a["tipo"] == "programa")
    aberto = da_turma.get(f"/api/extras/{programa['id']}").json()
    assert aberto["exemplos"] == [{"entrada": "4", "saida": "8"}] and aberto["casos_escondidos"] == 1
    r = da_turma.post(f"/api/extras/{programa['id']}/responder", json={"resposta": "n = int(input())\nprint(n * 2)\n"}).json()
    assert r["correto"] and r["passados"] == 2

    feitas = {a["id"]: a["feita"] for a in da_turma.get("/api/extras").json()}
    assert feitas[escolha["id"]] and feitas[programa["id"]]
    resumo = {a["id"]: a for a in prof.get("/api/professor/extras").json()}
    assert resumo[escolha["id"]]["alunos_que_fizeram"] == 1


def test_json_com_erro_explica_o_que_falta(fabrica):
    prof, turma_id = _professor()
    ruim = {"atividades": [{"tipo": "multipla_escolha", "titulo": "X", "enunciado": "?", "alternativas": [{"texto": "a"}, {"texto": "b"}]}]}
    r = _importar(prof, turma_id, "ruim.json", json.dumps(ruim).encode())
    assert r.status_code == 422 and "Atividade 1" in r.json()["detail"] and "correta" in r.json()["detail"]
    assert _importar(prof, turma_id, "x.json", b"{ quebrado").status_code == 422
    assert _importar(prof, turma_id, "foto.png", b"\x89PNG").status_code == 422
    assert _importar(prof, 9999, "extras.json", json.dumps(EXEMPLO_JSON).encode()).status_code == 422  # turma de outro


def test_pdf_vira_material_e_questoes(fabrica):
    prof, turma_id = _professor()
    pdf = _pdf(["Lista de exercicios", "1) Qual comando mostra um texto na tela?", "a) input", "b) print", "c) len",
                "Resposta: b", "2) Pergunta sem gabarito", "a) sim", "b) nao"])
    r = _importar(prof, turma_id, "Lista 1.pdf", pdf)
    assert r.status_code == 201, r.text
    criadas = r.json()["criadas"]
    assert [a["tipo"] for a in criadas] == ["material", "multipla_escolha"]  # a questão 2 não tem gabarito: fica só no material
    assert criadas[0]["titulo"] == "Lista 1" and criadas[0]["tem_pdf"]

    aluno = _aluno("a@x.com")
    material = aluno.get(f"/api/extras/{criadas[0]['id']}").json()
    assert "Qual comando mostra" in material["enunciado"]
    baixado = aluno.get(f"/api/extras/{criadas[0]['id']}/pdf")
    assert baixado.status_code == 200 and baixado.content == pdf and baixado.headers["content-type"] == "application/pdf"
    assert aluno.post(f"/api/extras/{criadas[0]['id']}/responder", json={}).json()["correto"] is True  # "li"

    assert prof.delete(f"/api/professor/extras/{criadas[0]['id']}").status_code == 204
    assert aluno.get(f"/api/extras/{criadas[0]['id']}").status_code == 404


def test_questoes_do_texto_aceita_varios_jeitos():
    texto = "1. Quanto é 2+2?\n(a) 3\n(b) 4\nGabarito: B\n2 - Outra\na) x\nb) y\nResposta correta: a\n"
    q = questoes_do_texto(texto)
    assert [x["titulo"] for x in q] == ["Questão 1", "Questão 2"]
    assert [a["correta"] for a in q[0]["alternativas"]] == [False, True]

from app.modelos import Exercicio


def test_sem_login_nao_ve_trilha(cliente):
    assert cliente.get("/api/trilha").status_code == 401
    assert cliente.get("/api/exercicios/fundamentos-f1").status_code == 401


def test_professor_nao_usa_rotas_de_aluno(cliente):
    cliente.post("/api/contas/entrar", json={"email": "prof@escola.br", "senha": "senha-prof"})
    assert cliente.get("/api/trilha").status_code == 403


def test_trilha_inicial(aluno):
    trilha = aluno.get("/api/trilha").json()
    m1, m2 = trilha["modulos"][0], trilha["modulos"][1]
    assert m1["estado"] == "liberado" and m2["estado"] == "bloqueado"
    estados = [e["estado"] for e in m1["exercicios"]]
    assert estados[0] == "liberado" and set(estados[1:]) == {"bloqueado"}
    # Os 6 módulos têm conteúdo (os módulos 3 a 6 ganharam exercícios em 06/12/2026): todos depois do 1º começam bloqueados.
    assert [m["estado"] for m in trilha["modulos"][2:]] == ["bloqueado"] * 4
    assert trilha["ovo"]["estagio"] == 0
    assert trilha["proximo_exercicio"] == "fundamentos-c1"


def test_modulo_sem_exercicios_aparece_em_producao(aluno, fabrica):
    from app.modelos import Modulo
    with fabrica() as sessao:
        sessao.add(Modulo(id="modulo-novo", ordem=7, titulo="Módulo novo", descricao="Ainda sem exercícios."))
        sessao.commit()
    modulos = aluno.get("/api/trilha").json()["modulos"]
    assert modulos[-1]["id"] == "modulo-novo" and modulos[-1]["estado"] == "em_producao"


def test_exercicio_bloqueado_nao_abre_nem_aceita_envio(aluno):
    assert aluno.get("/api/exercicios/fundamentos-f2").status_code == 403
    assert aluno.post("/api/exercicios/fundamentos-f2/envios", json={"resposta": "+"}).status_code == 403
    assert aluno.post("/api/exercicios/fundamentos-f2/dicas").status_code == 403


def test_exercicio_nao_vaza_gabarito_nem_casos_escondidos(aluno, fabrica):
    _resolver(aluno, "fundamentos-c1")  # a lição de conceitos abre a sala
    mc = aluno.get("/api/exercicios/fundamentos-f1").json()
    assert all(set(a) == {"id", "texto"} for a in mc["alternativas"])
    assert "solucao" not in mc and "respostas_erradas" not in mc
    with fabrica() as s:
        s.get(Exercicio, "fundamentos-f1")
    _resolver(aluno, "fundamentos-f1", mc)
    codigo = aluno.get("/api/exercicios/fundamentos-f2").json()
    assert len(codigo["exemplos"]) == 2 and codigo["casos_escondidos"] == 1
    assert "Carlos Eduardo" not in str(codigo)


def test_dicas_aparecem_uma_por_vez(aluno):
    _resolver(aluno, "fundamentos-c1")  # a lição de conceitos abre a sala
    primeira = aluno.post("/api/exercicios/fundamentos-f1/dicas")
    assert primeira.status_code == 200 and primeira.json()["restantes"] == 0
    assert aluno.post("/api/exercicios/fundamentos-f1/dicas").status_code == 409
    assert aluno.get("/api/exercicios/fundamentos-f1").json()["dicas"] == [primeira.json()["texto"]]


def _resolver(cliente, exercicio_id, dados=None):
    """Envia a resposta certa (lida do gabarito no banco de teste)."""
    from app.conteudo.leitor import ler_modulos
    ex = next(e for m in ler_modulos() for e in m["exercicios"] if e["id"] == exercicio_id)
    if ex["tipo"] in ("multipla_escolha", "conceito"):
        dados = dados or cliente.get(f"/api/exercicios/{exercicio_id}").json()
        certa = next(i for i, a in enumerate(ex["alternativas"]) if a.get("correta"))
        resposta = str(dados["alternativas"][certa]["id"])
    else:
        resposta = ex["solucao"]
    if ex.get("desafio_final"):  # o desafio final é a batalha contra o treinador
        vitoria = _vencer_batalha(cliente, next(m["id"] for m in ler_modulos() if ex in m["exercicios"]))["evento"]["vitoria"]
        return {"correto": True, "modulo_concluido": vitoria["modulo_concluido"], "primeira_conclusao": vitoria["primeira"],
                "xp": vitoria["xp"]}
    r = cliente.post(f"/api/exercicios/{exercicio_id}/envios", json={"resposta": resposta})
    assert r.status_code == 200, r.text
    assert r.json()["correto"], r.json()
    return r.json()


DIGITANDO = 2.0  # segundos que o teste "leva" para digitar a linha: mais que colar, menos que o treinador


def _linha_da_batalha(cliente, modulo_id):
    """Passa a contagem 3, 2, 1 e devolve a linha que apareceu para digitar."""
    from app.servicos.batalha import PAUSA_SEGUNDOS
    from testes import relogio
    relogio.atual.andar(PAUSA_SEGUNDOS + DIGITANDO)
    pergunta = cliente.get(f"/api/batalha/{modulo_id}").json()["batalha"]["pergunta"]
    assert pergunta["tipo"] == "digitar" and pergunta["codigo"]
    return pergunta["codigo"]


def _vencer_batalha(cliente, modulo_id):
    dados = cliente.post(f"/api/batalha/{modulo_id}/iniciar").json()
    while dados["batalha"]["estado"] == "andamento":
        r = cliente.post(f"/api/batalha/{modulo_id}/responder", json={"resposta": _linha_da_batalha(cliente, modulo_id)})
        assert r.status_code == 200, r.text
        dados = r.json()
        assert dados["evento"]["acertou"]
    assert dados["batalha"]["estado"] == "vencida"
    return dados


def test_erro_registra_tentativa_e_explica_no_segundo_erro(aluno):
    _resolver(aluno, "fundamentos-c1")  # a lição de conceitos abre a sala
    dados = aluno.get("/api/exercicios/fundamentos-f1").json()
    errada = str(dados["alternativas"][1]["id"])
    r = aluno.post("/api/exercicios/fundamentos-f1/envios", json={"resposta": errada}).json()
    assert r["correto"] is False and r["explicacao"]  # múltipla escolha explica a alternativa na hora
    _resolver(aluno, "fundamentos-f1")
    aluno.get("/api/exercicios/fundamentos-f2")
    r1 = aluno.post("/api/exercicios/fundamentos-f2/envios", json={"resposta": ","}).json()
    assert r1["correto"] is False and r1["explicacao"] == "" and r1["explicacao_em"] == 1
    r2 = aluno.post("/api/exercicios/fundamentos-f2/envios", json={"resposta": "-"}).json()
    assert r2["explicacao"]
    assert any(not c["visivel"] for c in r2["casos"])
    assert all(c["entrada"] == "" for c in r2["casos"] if not c["visivel"])


OBRIGATORIOS_MODULO_1 = ["fundamentos-c1", "fundamentos-f1", "fundamentos-f2", "fundamentos-f3", "fundamentos-f4",
                         "fundamentos-f5", "fundamentos-f6", "fundamentos-f7", "fundamentos-c2", "fundamentos-i1",
                         "fundamentos-i2", "fundamentos-i3", "fundamentos-i4", "fundamentos-i5", "fundamentos-a2"]


def test_concluir_modulo_1_choca_o_ovo_e_libera_o_modulo_2(aluno):
    obrigatorios = OBRIGATORIOS_MODULO_1
    for exercicio_id in obrigatorios[:-2]:
        r = _resolver(aluno, exercicio_id)
        assert r["modulo_concluido"] is False
    ultimo = _resolver(aluno, obrigatorios[-2])  # o último Intermediário choca o ovo
    assert 0 < ultimo["ovo"]["de"] < 6 and ultimo["ovo"]["para"] == 6
    assert ultimo["criatura"]["situacao"] == "nasceu" and ultimo["criatura"]["forma"] == 1
    # o desafio final é a batalha contra o treinador
    trilha = aluno.get("/api/trilha").json()
    assert next(e for e in trilha["modulos"][0]["exercicios"] if e["id"] == "fundamentos-a2")["estado"] == "batalha"
    assert aluno.get("/api/exercicios/fundamentos-a2").status_code == 403
    assert trilha["proxima_batalha"] == "fundamentos"  # a batalha vem antes do avançado opcional
    final = _resolver(aluno, "fundamentos-a2")  # vence o treinador
    assert final["modulo_concluido"] is True and final["xp"] > 0
    trilha = aluno.get("/api/trilha").json()
    assert trilha["modulos"][0]["estado"] == "concluido"
    assert trilha["modulos"][1]["estado"] == "liberado"
    # o próximo sugerido é o módulo 2, não o avançado opcional do módulo 1
    assert trilha["proximo_exercicio"] == "condicionais-c1"
    # o avançado opcional continua disponível
    assert next(e for e in trilha["modulos"][0]["exercicios"] if e["id"] == "fundamentos-a1")["estado"] == "liberado"
    # refazer um exercício concluído não conclui de novo
    assert _resolver(aluno, "fundamentos-f1")["primeira_conclusao"] is False


def test_professor_ve_so_as_proprias_turmas(cliente, aluno):
    assert aluno.get("/api/professor/turmas").status_code == 403
    aluno.post("/api/contas/sair")
    cliente.post("/api/contas/entrar", json={"email": "prof@escola.br", "senha": "senha-prof"})
    turmas = cliente.get("/api/professor/turmas").json()
    assert len(turmas) == 1
    assert {k: turmas[0][k] for k in ("nome", "codigo_convite", "alunos")} == {"nome": "Turma A", "codigo_convite": "ABC234", "alunos": 0}
    assert turmas[0]["ovo"]["estagio"] == 0


def test_exercicio_diz_em_que_sala_o_aluno_esta(aluno):
    """A tela do exercício mostra a sala, a posição na ordem da trilha e quantos já foram feitos."""
    sala = aluno.get("/api/exercicios/fundamentos-c1").json()["sala"]
    assert sala["numero"] == 1 and sala["titulo"] == "Fundamentos de Python" and sala["descricao"]
    assert sala["posicao"] == 1 and sala["feitos"] == 0 and sala["total"] >= sala["posicao"]

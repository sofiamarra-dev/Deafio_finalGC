from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.modelos.tempo import agora
from app.servicos import duelo as servico
from testes.test_trilha_e_permissoes import OBRIGATORIOS_MODULO_1, _resolver


class Relogio:
    def __init__(self):
        self.agora = agora()

    def __call__(self):
        return self.agora

    def andar(self, segundos):
        self.agora += timedelta(seconds=segundos)


@pytest.fixture()
def relogio(monkeypatch):
    r = Relogio()
    monkeypatch.setattr(servico, "agora", r)
    servico._presenca.clear()
    return r


def _aluno(nome, email, turma="ABC234", chocar=True):
    c = TestClient(app)
    corpo = {"nome": nome, "email": email, "senha": "12345678"}
    if turma:
        corpo["codigo_turma"] = turma
    assert c.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, **corpo}).status_code == 201
    if chocar:
        for exercicio_id in OBRIGATORIOS_MODULO_1[:-1]:  # termina os Fácil e Intermediário: o ovo choca
            _resolver(c, exercicio_id)
    return c


DIGITANDO = 2  # segundos "digitando" antes de mandar (mais rápido que isso parece colado)


def test_so_desafia_colega_online_com_criatura(fabrica, relogio):
    ana, caio = _aluno("Ana Souza", "ana@x.com"), _aluno("Caio Lima", "caio@x.com", chocar=False)
    fora = _aluno("Rui Melo", "rui@x.com", turma=None, chocar=False)
    ids = {c["nome"]: c["id"] for c in ana.get("/api/arena").json()["colegas"]}
    assert set(ids) == {"Caio L."}  # quem não é da turma não aparece
    assert ana.post("/api/arena/desafiar", json={"aluno_id": ids["Caio L."]}).status_code == 409  # sem criatura
    fora_id = max(ids.values()) + 1
    assert ana.post("/api/arena/desafiar", json={"aluno_id": fora_id}).status_code == 409
    assert fora.get("/api/arena").json()["colegas"] == []


def test_duelo_ao_vivo_do_convite_ao_fim(fabrica, relogio):
    ana, bia = _aluno("Ana Souza", "ana@x.com"), _aluno("Bia Reis", "bia@x.com")
    bia_id = ana.get("/api/arena").json()["colegas"][0]["id"]
    assert ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).status_code == 409  # Bia não abriu a Arena
    bia.get("/api/arena")
    duelo_id = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    assert ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).status_code == 409  # um convite por vez
    convite = bia.get("/api/arena").json()["convites"][0]
    assert convite["id"] == duelo_id and convite["de"] == "Ana S."
    d = bia.post(f"/api/arena/duelos/{duelo_id}/aceitar").json()
    assert d["estado"] == "andamento" and d["pergunta"] is None and d["comeca_em_ms"] > 0  # contagem regressiva
    relogio.andar(servico.PAUSA_SEGUNDOS)

    # rodada 1: as duas recebem a mesma linha. Ana digita certo e rápido (relâmpago), Bia erra.
    d = ana.get(f"/api/arena/duelos/{duelo_id}").json()
    linha = d["pergunta"]["codigo"]
    assert d["pergunta"]["tipo"] == "digitar" and bia.get(f"/api/arena/duelos/{duelo_id}").json()["pergunta"]["codigo"] == linha
    vida_bia = d["rival"]["vida"]
    colou = ana.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": 0, "resposta": linha})
    assert colou.status_code == 409 and "colar" in colou.json()["detail"]  # na hora em que a linha apareceu: colado
    relogio.andar(DIGITANDO)
    errou = bia.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": 0, "resposta": linha.upper() + "x"}).json()
    assert errou["rodada"] == 0 and errou["ja_respondi"]  # errar não fecha a rodada: a Ana ainda pode vencer
    relogio.andar(1)
    r = ana.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": 0, "resposta": "  " + linha + " "})
    assert r.json()["rodada"] == 1  # a primeira a digitar certo vence a corrida e a rodada fecha na hora
    assert ana.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": 0, "resposta": linha}).status_code == 409
    d = bia.get(f"/api/arena/duelos/{duelo_id}").json()
    res = d["ultimo_resultado"]
    assert res["certa"] == linha and res["rival"]["correta"] and res["rival"]["venceu"] and not res["eu"]["correta"]
    assert res["rival"]["critico"] and res["rival"]["velocidade"] == servico.fator_velocidade((DIGITANDO + 1) * 1000)
    assert d["eu"]["vida"] == vida_bia - res["rival"]["dano"]

    # rodada 2: ninguém responde; o tempo acaba e ninguém leva dano
    relogio.andar(servico.PAUSA_SEGUNDOS + servico.SEGUNDOS_RODADA)
    d = ana.get(f"/api/arena/duelos/{duelo_id}").json()
    assert d["rodada"] == 2 and d["ultimo_resultado"]["eu"]["respondeu"] is False and d["ultimo_resultado"]["eu"]["dano"] == 0

    # Ana acerta até a vida da Bia zerar
    while d["estado"] == "andamento":
        relogio.andar(servico.PAUSA_SEGUNDOS + DIGITANDO)
        d = ana.get(f"/api/arena/duelos/{duelo_id}").json()
        d = ana.post(f"/api/arena/duelos/{duelo_id}/responder",
                     json={"rodada": d["rodada"], "resposta": d["pergunta"]["codigo"]}).json()  # fecha na hora
    assert d["estado"] == "terminado" and d["vencedor"] == "eu" and d["rival"]["vida"] == 0
    assert bia.get(f"/api/arena/duelos/{duelo_id}").json()["vencedor"] == "rival"
    assert ana.get("/api/arena").json()["placar"] == {"vitorias": 1, "empates": 0, "derrotas": 0}
    assert bia.get("/api/arena").json()["placar"]["derrotas"] == 1


def test_convite_vence_recusa_e_desistencia(fabrica, relogio):
    ana, bia = _aluno("Ana Souza", "ana@x.com"), _aluno("Bia Reis", "bia@x.com")
    bia.get("/api/arena")
    bia_id = ana.get("/api/arena").json()["colegas"][0]["id"]
    primeiro = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    relogio.andar(servico.CONVITE_SEGUNDOS + 1)
    bia.get("/api/arena")
    assert bia.post(f"/api/arena/duelos/{primeiro}/aceitar").status_code == 409  # venceu
    relogio.andar(1)
    ana.get("/api/arena")
    segundo = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    assert bia.post(f"/api/arena/duelos/{segundo}/recusar").status_code == 200
    terceiro = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    assert TestClient(app).get(f"/api/arena/duelos/{terceiro}").status_code == 401
    bia.post(f"/api/arena/duelos/{terceiro}/aceitar")
    d = bia.post(f"/api/arena/duelos/{terceiro}/desistir").json()
    assert d["vencedor"] == "rival" and d["desistencia"] == "eu"


def test_entrar_na_turma_depois(fabrica, relogio):
    rui = _aluno("Rui Melo", "rui@x.com", turma=None, chocar=False)
    assert rui.post("/api/contas/turma", json={"codigo_turma": "ZZZ999"}).status_code == 404
    r = rui.post("/api/contas/turma", json={"codigo_turma": "abc234"})
    assert r.status_code == 200 and r.json()["turmas"] == ["Turma A"]
    assert rui.get("/api/arena").json()["tem_turma"] is True


def test_quanto_mais_rapido_mais_dano():
    assert servico.fator_velocidade(0) == 1.5
    assert servico.fator_velocidade(servico.SEGUNDOS_RODADA * 1000) == 0.75
    assert servico.fator_velocidade(2000) > servico.fator_velocidade(8000) > servico.fator_velocidade(15000)


def test_digitar_igual_ignora_so_espacos_sobrando():
    assert servico.digitou_igual("print( 'oi')", "print( 'oi')")
    assert servico.digitou_igual("  if x  > 5: ", "if x > 5:")
    assert not servico.digitou_igual("Print('oi')", "print('oi')")       # maiúscula conta
    assert not servico.digitou_igual('print("oi")', "print('oi')")       # aspas contam


def test_linhas_do_duelo_vem_dos_exercicios_feitos_e_da_lista_basica(fabrica):
    with fabrica() as s:
        linhas = servico._linhas_para_digitar(s, 1, 2)  # ninguém fez nada: só as básicas
    assert len(linhas) == servico.MAXIMO_RODADAS and set(linhas) <= set(servico.LINHAS_BASICAS)


def test_so_o_mais_rapido_ataca(fabrica, relogio):
    ana, bia = _aluno("Ana Souza", "ana@x.com"), _aluno("Bia Reis", "bia@x.com")
    bia_id = ana.get("/api/arena").json()["colegas"][0]["id"]
    bia.get("/api/arena")
    duelo_id = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    bia.post(f"/api/arena/duelos/{duelo_id}/aceitar")
    relogio.andar(servico.PAUSA_SEGUNDOS + DIGITANDO)
    d = ana.get(f"/api/arena/duelos/{duelo_id}").json()
    vida_ana, vida_bia = d["eu"]["vida"], d["rival"]["vida"]
    d = bia.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": 0, "resposta": d["pergunta"]["codigo"]}).json()
    res = d["ultimo_resultado"]
    assert res["eu"]["venceu"] and res["eu"]["dano"] > 0 and res["rival"]["dano"] == 0
    assert d["rival"]["vida"] == vida_ana - res["eu"]["dano"] and d["eu"]["vida"] == vida_bia


def _duelo_comecado(relogio, ana, bia):
    bia.get("/api/arena")
    ana.get("/api/arena")
    bia_id = next(c["id"] for c in ana.get("/api/arena").json()["colegas"] if c["nome"] == "Bia R.")
    duelo_id = ana.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"]
    assert bia.post(f"/api/arena/duelos/{duelo_id}/aceitar").json()["estado"] == "andamento"
    relogio.andar(servico.PAUSA_SEGUNDOS)
    return duelo_id


def test_quem_some_por_tres_rodadas_perde_por_abandono(fabrica, relogio):
    ana, bia = _aluno("Ana Souza", "ana@x.com"), _aluno("Bia Reis", "bia@x.com")
    duelo_id = _duelo_comecado(relogio, ana, bia)
    for rodada in range(servico.RODADAS_PARA_ABANDONO):
        relogio.andar(DIGITANDO)
        d = ana.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": rodada, "resposta": "linha errada"}).json()
        assert d["estado"] == "andamento"  # errar não fecha a rodada; o tempo fecha
        relogio.andar(servico.SEGUNDOS_RODADA + servico.PAUSA_SEGUNDOS)
        d = ana.get(f"/api/arena/duelos/{duelo_id}").json()
    assert d["estado"] == "terminado" and d["vencedor"] == "eu" and d["abandono"] == "rival"
    assert bia.get(f"/api/arena/duelos/{duelo_id}").json()["abandono"] == "eu"
    assert ana.get("/api/arena").json()["duelo_em_andamento"] is None


def test_duelo_esquecido_pelos_dois_termina_sozinho(fabrica, relogio):
    ana, bia = _aluno("Ana Souza", "ana@x.com"), _aluno("Bia Reis", "bia@x.com")
    duelo_id = _duelo_comecado(relogio, ana, bia)
    relogio.andar(3600)  # os dois fecharam o navegador
    arena = ana.get("/api/arena").json()
    assert arena["duelo_em_andamento"] is None  # abrir a Arena não puxa mais para um duelo abandonado
    assert all(not c["ocupado"] for c in arena["colegas"])
    d = bia.get(f"/api/arena/duelos/{duelo_id}").json()
    assert d["estado"] == "terminado" and d["abandono"] == "ambos"


def test_nada_muda_depois_que_o_duelo_acaba(fabrica, relogio):
    ana, bia = _aluno("Ana Souza", "ana@x.com"), _aluno("Bia Reis", "bia@x.com")
    duelo_id = _duelo_comecado(relogio, ana, bia)
    d = bia.post(f"/api/arena/duelos/{duelo_id}/desistir").json()
    assert d["estado"] == "terminado" and d["vencedor"] == "rival"
    # a Ana tenta desistir depois: não pode virar o resultado
    assert ana.post(f"/api/arena/duelos/{duelo_id}/desistir").status_code == 409
    assert ana.post(f"/api/arena/duelos/{duelo_id}/responder", json={"rodada": 0, "resposta": "x"}).status_code == 409
    assert ana.get(f"/api/arena/duelos/{duelo_id}").json()["vencedor"] == "eu"
    assert ana.get("/api/arena").json()["placar"]["vitorias"] == 1


def test_aceitar_dois_convites_ao_mesmo_tempo_abre_so_um_duelo(fabrica, relogio):
    import threading
    ana, caio, bia = _aluno("Ana Souza", "ana@x.com"), _aluno("Caio Lima", "caio@x.com"), _aluno("Bia Reis", "bia@x.com")
    bia.get("/api/arena")
    convites = []
    for quem in (ana, caio):
        bia_id = next(c["id"] for c in quem.get("/api/arena").json()["colegas"] if c["nome"] == "Bia R.")
        convites.append(quem.post("/api/arena/desafiar", json={"aluno_id": bia_id}).json()["id"])
    resultados = []
    fios = [threading.Thread(target=lambda i=i: resultados.append(bia.post(f"/api/arena/duelos/{i}/aceitar").status_code))
            for i in convites]
    [f.start() for f in fios]
    [f.join() for f in fios]
    assert sorted(resultados) == [200, 409]
    from app.modelos import Duelo
    with fabrica() as s:
        assert s.query(Duelo).filter(Duelo.estado == "andamento").count() == 1

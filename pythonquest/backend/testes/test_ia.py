"""Dicas por IA: sem IA configurada, ou se ela falhar, gerar_dica devolve None (o site usa a dica fixa).
Os testes usam um provedor falso: nunca chamam uma IA de verdade."""
from types import SimpleNamespace

import pytest

from app.config import obter_configuracao
from app.ia import gerar_dica
from app.ia import provedores
from app.ia.pedido import montar_pedido

EXERCICIO = SimpleNamespace(
    id="teste-1", titulo="Soma", enunciado="Leia dois números e mostre a soma.", codigo_inicial="",
    solucao="primeiro = int(input())\nsegundo = int(input())\nprint(primeiro + segundo)")


class Falso:
    def __init__(self, resposta=None, erro=None):
        self.resposta, self.erro, self.pedidos = resposta, erro, []

    def responder(self, instrucoes, pedido):
        self.pedidos.append((instrucoes, pedido))
        if self.erro:
            raise self.erro
        return self.resposta


@pytest.fixture()
def usar(monkeypatch):
    """Liga um provedor falso chamado "falsa"."""
    def ligar(falso):
        monkeypatch.setitem(provedores.PROVEDORES, "falsa", lambda config: falso)
        monkeypatch.setattr(obter_configuracao(), "ia_provedor", "falsa")
        return falso
    return ligar


def test_sem_ia_configurada_usa_a_dica_fixa():
    assert obter_configuracao().ia_provedor == "nenhuma"
    assert gerar_dica(EXERCICIO, "print(1)") is None


def test_ia_desconhecida_no_env_usa_a_dica_fixa(monkeypatch):
    monkeypatch.setattr(obter_configuracao(), "ia_provedor", "inexistente")
    assert gerar_dica(EXERCICIO, "print(1)") is None


def test_ia_responde_a_dica(usar):
    falso = usar(Falso("Você leu os números como texto: lembre de converter com int()."))
    assert gerar_dica(EXERCICIO, "a = input()\nb = input()\nprint(a + b)", "saída 23, esperado 5") == \
        "Você leu os números como texto: lembre de converter com int()."
    instrucoes, pedido = falso.pedidos[0]
    assert "não a resposta" in instrucoes
    assert "print(a + b)" in pedido and "saída 23, esperado 5" in pedido


def test_ia_fora_do_ar_usa_a_dica_fixa(usar):
    usar(Falso(erro=TimeoutError("demorou")))
    assert gerar_dica(EXERCICIO, "") is None


def test_resposta_vazia_usa_a_dica_fixa(usar):
    usar(Falso("   "))
    assert gerar_dica(EXERCICIO, "") is None


def test_dica_que_entrega_a_solucao_e_barrada(usar):
    usar(Falso("É só escrever print(primeiro + segundo) no final."))
    assert gerar_dica(EXERCICIO, "") is None


def test_dica_longa_e_cortada(usar):
    usar(Falso("palavra " * 200))
    dica = gerar_dica(EXERCICIO, "")
    assert len(dica) <= 601 and dica.endswith("…")


def test_pedido_marca_o_codigo_do_aluno_e_avisa_quando_esta_vazio():
    pedido = montar_pedido(EXERCICIO, "", "")
    assert "ainda não escreveu nada" in pedido and "NÃO mostre ao aluno" in pedido


# --- Uma IA por uso (dicas local, atividades externa) e o provedor compatível com a API do OpenAI ---

from app.ia.provedores import ProvedorCompativelOpenAI, ajustes_da_ia, obter_provedor  # noqa: E402


def test_cada_uso_tem_a_sua_ia_e_cai_no_geral_quando_vazio(monkeypatch):
    config = obter_configuracao()
    monkeypatch.setattr(config, "ia_provedor", "falso")
    monkeypatch.setattr(config, "ia_modelo", "geral")
    monkeypatch.setattr(config, "ia_provedor_dicas", "lmstudio")
    monkeypatch.setattr(config, "ia_modelo_dicas", "qwen-local")
    dicas, atividades = ajustes_da_ia(config, "dicas"), ajustes_da_ia(config, "atividades")
    assert (dicas.ia_provedor, dicas.ia_modelo) == ("lmstudio", "qwen-local")
    assert (atividades.ia_provedor, atividades.ia_modelo) == ("falso", "geral")
    assert atividades.ia_tempo_limite_s == config.ia_tempo_limite_s_atividades


def test_lmstudio_usa_o_endereco_padrao_e_exige_o_modelo(monkeypatch):
    config = obter_configuracao()
    monkeypatch.setattr(config, "ia_provedor_dicas", "lmstudio")
    assert obter_provedor(config, "dicas") is None  # sem IA_MODELO: não dá para montar, segue sem IA
    monkeypatch.setattr(config, "ia_modelo_dicas", "qwen")
    provedor = obter_provedor(config, "dicas")
    assert isinstance(provedor, ProvedorCompativelOpenAI) and provedor.url == "http://127.0.0.1:1234/v1"


def test_provedor_compativel_manda_o_formato_certo(monkeypatch):
    enviado = {}

    class Resposta:
        def raise_for_status(self):
            pass

        def json(self):
            return {"choices": [{"message": {"content": "Converta com int()."}}]}

    def post(url, json, headers, timeout):
        enviado.update(url=url, corpo=json, headers=headers, timeout=timeout)
        return Resposta()

    monkeypatch.setattr("app.ia.provedores.httpx.post", post)
    ajustes = SimpleNamespace(ia_url="http://ia:1/v1/", ia_modelo="m", ia_chave="segredo", ia_tempo_limite_s=5)
    assert ProvedorCompativelOpenAI(ajustes).responder("regras", "pedido") == "Converta com int()."
    assert enviado["url"] == "http://ia:1/v1/chat/completions" and enviado["timeout"] == 5
    assert enviado["headers"] == {"Authorization": "Bearer segredo"}
    assert enviado["corpo"]["messages"] == [{"role": "system", "content": "regras"}, {"role": "user", "content": "pedido"}]


def _abrir_ate_o_completar(cliente):
    from testes.test_trilha_e_permissoes import _resolver
    _resolver(cliente, "fundamentos-c1")
    _resolver(cliente, "fundamentos-f1")


def test_rota_de_dica_junta_a_dica_da_ia_ao_codigo_do_aluno(aluno, usar):
    falso = usar(Falso("Olhe a vírgula da linha 1."))
    _abrir_ate_o_completar(aluno)
    r = aluno.post("/api/exercicios/fundamentos-f2/dicas", json={"codigo": "print('oi'", "erro": "faltou fechar"})
    assert r.status_code == 200
    assert r.json()["texto_ia"] == "Olhe a vírgula da linha 1." and r.json()["texto"]  # a dica fixa continua vindo
    assert "print('oi'" in falso.pedidos[0][1]
    # A dica guardada (que volta ao reabrir) é a fixa, e o pedido contou uma dica só.
    assert aluno.get("/api/exercicios/fundamentos-f2").json()["dicas"] == [r.json()["texto"]]


def test_rota_de_dica_sem_codigo_ou_sem_ia_devolve_so_a_fixa(aluno):
    _abrir_ate_o_completar(aluno)
    r = aluno.post("/api/exercicios/fundamentos-f2/dicas")  # pedido antigo, sem corpo
    assert r.status_code == 200 and r.json()["texto_ia"] is None


def test_multipla_escolha_nao_chama_a_ia(aluno, usar):
    falso = usar(Falso("não devia aparecer"))
    from testes.test_trilha_e_permissoes import _resolver
    _resolver(aluno, "fundamentos-c1")
    r = aluno.post("/api/exercicios/fundamentos-f1/dicas", json={"codigo": "qualquer coisa"})
    assert r.json()["texto_ia"] is None and falso.pedidos == []


def test_limite_de_dicas_da_ia_por_minuto(aluno, usar, monkeypatch):
    from app.rotas import exercicios
    falso = usar(Falso("dica"))
    monkeypatch.setattr(exercicios, "limite_dicas_ia", exercicios.LimiteDeTentativas(maximo=0, janela_s=60))
    _abrir_ate_o_completar(aluno)
    r = aluno.post("/api/exercicios/fundamentos-f2/dicas", json={"codigo": "x = 1"})
    assert r.status_code == 200 and r.json()["texto_ia"] is None and falso.pedidos == []

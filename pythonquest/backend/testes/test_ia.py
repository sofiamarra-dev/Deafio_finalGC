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

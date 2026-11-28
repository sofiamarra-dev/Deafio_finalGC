from types import SimpleNamespace

from app.conteudo.validar import validar_tudo
from app.correcao.corretor import corrigir_codigo


def _programa(casos, modo="stdin", funcao=None):
    ex = SimpleNamespace(tipo="programa", codigo_inicial="", modo_teste=modo, funcao=funcao, variavel=None)
    return ex, [SimpleNamespace(ordem=i, entrada=e, saida_esperada=s, visivel=i == 1)
                for i, (e, s) in enumerate(casos, start=1)]


def test_todo_o_conteudo_e_valido():
    assert validar_tudo() == []


def test_solucoes_diferentes_sao_aceitas():
    ex, casos = _programa([("2\n3", "5"), ("10\n-1", "9")])
    for codigo in ("print(int(input()) + int(input()))",
                   "a = int(input())\nb = int(input())\ntotal = sum([a, b])\nprint(total)"):
        assert corrigir_codigo(ex, casos, codigo).correto


def test_laco_infinito_vira_tempo_esgotado():
    ex, casos = _programa([("", "1")])
    r = corrigir_codigo(ex, casos, "while True:\n    pass")
    assert not r.correto and r.tipo_erro == "tempo_esgotado"


def test_erro_de_python_e_traduzido():
    ex, casos = _programa([("", "1")])
    r = corrigir_codigo(ex, casos, "print(x)")
    assert r.tipo_erro == "NameError" and "Linha 1" in r.mensagem and "'x'" in r.mensagem


def test_texto_do_input_nao_entra_na_saida():
    ex, casos = _programa([("2\n3", "5")])
    assert corrigir_codigo(ex, casos, "a = int(input('Primeiro: '))\nb = int(input('Segundo: '))\nprint(a + b)").correto


def test_faltou_so_dois_pontos_conta_como_certo_com_aviso():
    ex, casos = _programa([("2", "par")])
    r = corrigir_codigo(ex, casos, "n = int(input())\nif n % 2 == 0\n    print('par')")
    assert r.correto and "linha 2" in r.aviso


def test_faltou_dois_pontos_e_logica_errada_continua_errado():
    ex, casos = _programa([("2", "par")])
    r = corrigir_codigo(ex, casos, "n = int(input())\nif n % 2 == 1\n    print('par')")
    assert not r.correto and "dois-pontos" in r.mensagem


def test_resultado_certo_com_texto_a_mais_explica():
    ex, casos = _programa([("2\n3", "5")])
    r = corrigir_codigo(ex, casos, "a = int(input())\nb = int(input())\nprint('A soma é', a + b)")
    assert not r.correto and r.mensagem.startswith("Quase!")


def test_modo_funcao_compara_valor_e_ignora_prints():
    ex, casos = _programa([("[2, 3]", "5")], modo="funcao", funcao="soma")
    assert corrigir_codigo(ex, casos, "def soma(a, b):\n    print('oi')\n    return a + b").correto
    assert not corrigir_codigo(ex, casos, "def soma(a, b):\n    print(a + b)").correto


def _montar():
    exercicio = SimpleNamespace(tipo="montar", codigo_inicial="", modo_teste="stdin", funcao=None, variavel=None,
                                blocos=["a = int(input())", "b = int(input())", "print(a * b)", "print(a + b)"])
    casos = [SimpleNamespace(ordem=1, entrada="3\n4", saida_esperada="12", visivel=True)]
    return exercicio, casos


def test_montar_aceita_qualquer_ordem_que_funcione():
    exercicio, casos = _montar()
    assert corrigir_codigo(exercicio, casos, "a = int(input())\nb = int(input())\nprint(a * b)").correto
    assert corrigir_codigo(exercicio, casos, "b = int(input())\na = int(input())\nprint(a * b)").correto
    assert not corrigir_codigo(exercicio, casos, "a = int(input())\nb = int(input())\nprint(a + b)").correto


def test_montar_recusa_linha_que_nao_e_peca():
    import pytest
    from app.correcao.corretor import RespostaInvalida
    exercicio, casos = _montar()
    with pytest.raises(RespostaInvalida):
        corrigir_codigo(exercicio, casos, "print(12)")
    with pytest.raises(RespostaInvalida):  # a mesma peça duas vezes
        corrigir_codigo(exercicio, casos, "a = int(input())\na = int(input())\nprint(a * a)")

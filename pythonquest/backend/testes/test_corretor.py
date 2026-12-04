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


def test_palavra_certa_com_texto_a_mais_explica():
    ex, casos = _programa([("2", "par")])
    r = corrigir_codigo(ex, casos, "n = int(input())\nprint('O número é par')")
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


SOMA = [("2\n3", "5"), ("-4\n10", "6"), ("0\n0", "0"), ("100\n250", "350")]


def test_resultado_certo_em_outro_formato_conta_com_aviso():
    """A resposta de um aluno de verdade (float e frase) estava certa e era recusada."""
    ex, casos = _programa(SOMA)
    codigo = ('n1 = float(input("Digite o primeiro número: "))\nn2 = float(input("Digite o segundo número: "))\n'
              'soma = n1 + n2\nprint(f"A soma de {n1} + {n2} é {soma}")')
    r = corrigir_codigo(ex, casos, codigo)
    assert r.correto and r.passados == 4 and "Resultado certo" in r.aviso
    for codigo in ("print(float(input()) + float(input()))", "print('Soma:', int(input()) + int(input()))",
                   "print(f'O resultado é {int(input()) + int(input())}.')"):
        r = corrigir_codigo(ex, casos, codigo)
        assert r.correto and r.aviso, codigo
    r = corrigir_codigo(ex, casos, "print(int(input()) + int(input()))")
    assert r.correto and not r.aviso  # no formato certo, sem aviso


def test_resultado_errado_continua_errado_mesmo_com_frase():
    ex, casos = _programa(SOMA)
    for codigo in ("print('A soma é', int(input()) - int(input()))",       # conta errada
                   "print('A soma é 5')",                                  # decorou o exemplo
                   "print(int(input()) + int(input()), 'é a soma')",       # número não está no fim
                   "a = int(input()); b = int(input()); print(a); print(a + b)"):  # linha a mais
        assert not corrigir_codigo(ex, casos, codigo).correto, codigo


def test_resposta_em_palavras_continua_exata():
    ex, casos = _programa([("2024", "bissexto"), ("2023", "não bissexto")])
    assert not corrigir_codigo(ex, casos, "print('não bissexto')").correto
    assert not corrigir_codigo(ex, casos, "a = int(input())\nprint('O ano é', 'bissexto' if a % 4 == 0 else 'não bissexto')").correto


def test_destaque_sem_fechar_e_acusado(monkeypatch):
    from app.conteudo import validar
    modulos = [{"exercicios": [{"id": "x-1", "tipo": "conceito", "enunciado": "Mostre **só o número."}]}]
    monkeypatch.setattr(validar, "ler_modulos", lambda: modulos)
    assert validar.validar_tudo() == ["x-1: o enunciado tem um ** de destaque sem fechar"]


def _rodar(codigo: str) -> dict:
    """Roda um código direto no sandbox (o mesmo do corretor) e devolve o resultado cru."""
    from app.correcao.sandbox import executar
    return executar([{"codigo": codigo, "modo": "stdin", "entrada": ""}])[0]


def test_sandbox_nao_deixa_ler_arquivos_do_servidor():
    from app.config import PASTA_BACKEND
    for alvo in (PASTA_BACKEND / ".env", PASTA_BACKEND / "pythonquest.db", PASTA_BACKEND / "app" / "config.py"):
        r = _rodar(f"print(open({str(alvo)!r}).read()[:50])")
        assert r["saida"] == "" and "PermissionError" in r["erro"], alvo
    r = _rodar("import os\nprint(os.listdir('..'))")
    assert "PermissionError" in r["erro"]


def test_sandbox_nao_deixa_gravar_usar_rede_nem_criar_processos():
    for codigo in ("open('x.txt', 'w').write('oi')",
                   "import socket\nsocket.create_connection(('example.com', 80), timeout=1)",
                   "import subprocess\nsubprocess.run(['python', '-c', 'print(1)'])",
                   "import os\nos.system('echo invadiu')",
                   "import ctypes",
                   "import gc\ngc.get_objects()"):
        r = _rodar(codigo)
        assert "invadiu" not in r["saida"] and r["codigo_saida"] != 0, codigo


def test_sandbox_nao_ve_variaveis_de_ambiente_do_servidor(monkeypatch):
    monkeypatch.setenv("SEGREDO_DO_SERVIDOR", "nao-pode-vazar")
    r = _rodar("import os\nprint(os.environ.get('SEGREDO_DO_SERVIDOR'))")
    assert "nao-pode-vazar" not in r["saida"]


def test_sandbox_continua_aceitando_python_comum():
    r = _rodar("import math, random, collections, string, json, re, datetime\nprint(math.sqrt(16), 'olá', sep='|')")
    assert r["saida"] == "4.0|olá\n" and r["codigo_saida"] == 0


def test_sandbox_nao_e_enganado_trocando_funcoes_que_a_guarda_usaria():
    """Ataques reais da auditoria: o aluno troca funções de módulos e de builtins antes de abrir um arquivo."""
    from app.config import PASTA_BACKEND
    alvo = repr(str(PASTA_BACKEND / "app" / "config.py"))
    for truque in ("import os, sys\nos.path.realpath = lambda p: sys.prefix",
                   "import builtins\nbuiltins.isinstance = lambda *a: True",
                   "import builtins\nbuiltins.any = lambda *a: True",
                   "import builtins\nbuiltins.PermissionError = None"):
        r = _rodar(f"{truque}\nprint(open({alvo}).read()[:50])")
        assert "Configura" not in r["saida"] and r["codigo_saida"] != 0, truque


def test_sandbox_nao_deixa_montar_codigo_a_mao():
    for codigo in ("def f(): return 1\nf.__code__.replace(co_consts=(None, 2))",
                   "import marshal\nmarshal.loads(b'')"):
        r = _rodar(codigo)
        assert r["codigo_saida"] != 0 and "PermissionError" in r["erro"], codigo


def test_sandbox_recusa_modulo_fora_dos_basicos_e_aceita_os_basicos():
    r = _rodar("import sqlite3")
    assert r["codigo_saida"] != 0 and "PermissionError" in r["erro"]
    r = _rodar("import random, statistics, fractions, decimal, dataclasses, itertools, functools, string\n"
               "from collections import Counter\nprint(Counter('aab')['a'], statistics.mean([1, 3]))")
    assert r["saida"] == "2 2\n" and r["codigo_saida"] == 0, r["erro"]


def test_erro_do_aluno_continua_mostrando_a_linha():
    r = _rodar("x = 1\nprint(x / 0)")
    assert 'File "programa.py", line 2' in r["erro"] and "print(x / 0)" in r["erro"]
    assert r["erro"].strip().endswith("ZeroDivisionError: division by zero")


def test_saida_gigante_e_cortada():
    r = _rodar("print('x' * 5_000_000)")
    assert len(r["saida"]) <= 64 * 1024

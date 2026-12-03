"""Transforma o erro do Python numa frase que ajude o aluno iniciante.

Primeiro tenta um motivo ESPECÍFICO (faltou ":", aspas abertas, = no lugar de ==...), lendo a mensagem do Python.
Se não reconhecer, usa a frase geral do tipo de erro. A linha do erro sempre aparece quando o Python diz qual é."""
import re

MENSAGENS = {
    "SyntaxError": "Erro de sintaxe: o Python não entendeu como o código está escrito. Confira dois-pontos, parênteses e aspas.",
    "IndentationError": "Erro de indentação: os espaços no começo das linhas não estão alinhados. Use 4 espaços por nível.",
    "TabError": "Mistura de TAB e espaços na indentação. Use só espaços.",
    "NameError": "Um nome (variável ou função) foi usado antes de existir, ou está escrito diferente.",
    "TypeError": "Operação com um tipo de valor que não combina (por exemplo, somar texto com número).",
    "ValueError": "Um valor está no formato errado (por exemplo, int('abc')).",
    "IndexError": "A posição pedida não existe na lista ou no texto.",
    "KeyError": "Essa chave não existe no dicionário.",
    "ZeroDivisionError": "Divisão por zero.",
    "AttributeError": "Esse tipo de valor não tem esse método ou atributo.",
    "EOFError": "O programa chamou input() mais vezes do que a quantidade de entradas do teste.",
    "RecursionError": "A função chamou a si mesma vezes demais.",
    "MemoryError": "O programa usou memória demais.",
}

# (padrão na última linha do erro, frase). {0}, {1}... são os grupos do padrão.
ESPECIFICOS = [
    (r"expected ':'", "Faltou os dois-pontos (:) no fim da linha. Depois de if, elif, else, for, while e def sempre vem ':'."),
    (r"unterminated string literal", "Faltou fechar as aspas. Todo texto começa e termina com aspas iguais: \"assim\"."),
    (r"unterminated triple-quoted string", "Faltou fechar as aspas triplas (\"\"\")."),
    (r"'(\(|\[|\{)' was never closed", "Você abriu '{0}' e não fechou. Confira se cada parêntese aberto tem o seu par."),
    (r"unmatched '(\)|\]|\})'", "Tem um '{0}' sobrando: ele fecha algo que não foi aberto."),
    (r"Maybe you meant '==' or ':=' instead of '='", "Para comparar dois valores use == (dois iguais). Um = só serve para guardar valor numa variável."),
    (r"Perhaps you forgot a comma", "Parece que faltou uma vírgula entre dois valores."),
    (r"invalid character '(.)'", "Tem um caractere estranho no código: {0}. Se copiou de outro lugar, troque as aspas curvas por aspas normais (\" ou ')."),
    (r"expected an indented block after '(\w+)'", "A linha depois do '{0} ...:' precisa estar recuada (4 espaços para a direita)."),
    (r"expected an indented block", "A linha depois do ':' precisa estar recuada (4 espaços para a direita)."),
    (r"unexpected indent", "Essa linha tem espaços a mais no começo. Tire o recuo ou alinhe com a linha de cima."),
    (r"unindent does not match", "O recuo dessa linha não bate com nenhuma linha acima. Alinhe com 4 espaços por nível."),
    (r"name '(\w+)' is not defined\. Did you mean: '(\w+)'", "'{0}' não existe. Você quis dizer '{1}'? Lembre que o Python diferencia maiúsculas de minúsculas."),
    (r"name '(\w+)' is not defined", "'{0}' foi usado mas não existe. Confira se escreveu igual ao criar a variável, ou se faltou aspas num texto."),
    (r"can only concatenate str \(not \"int\"\) to str", "Você juntou texto com número. Use int(...) para virar número, ou str(...) para virar texto."),
    (r"unsupported operand type\(s\) for [+\-*/]+: 'int' and 'str'", "Você fez conta com um número e um texto. O input() devolve texto: use int(input())."),
    (r"invalid literal for int\(\) with base 10: '(.*)'", "int() recebeu '{0}', que não é um número inteiro."),
    (r"'(\w+)' object is not callable", "Você usou parênteses depois de algo que não é função ({0})."),
]


def tipo_do_erro(stderr: str) -> str | None:
    for linha in reversed(stderr.strip().splitlines()):
        achado = re.match(r"^(\w+(?:Error|Exception))\b", linha.strip())
        if achado:
            return achado.group(1)
    return None


def linha_do_erro(stderr: str) -> int | None:
    numero = None
    for linha in stderr.splitlines():
        achado = re.search(r'File "(?:[^"]*[/\\])?programa\.py", line (\d+)', linha)
        if achado:
            numero = int(achado.group(1))
    return numero


def motivo_especifico(original: str) -> str | None:
    for padrao, frase in ESPECIFICOS:
        achado = re.search(padrao, original)
        if achado:
            return frase.format(*achado.groups())
    return None


def explicar(stderr: str) -> tuple[str | None, str]:
    """Devolve (tipo, mensagem amigável + a última linha do erro original)."""
    tipo = tipo_do_erro(stderr)
    linhas = [l for l in stderr.strip().splitlines() if l.strip()]
    original = linhas[-1].strip() if linhas else ""
    numero_linha = linha_do_erro(stderr)
    amigavel = motivo_especifico(original) or MENSAGENS.get(tipo or "", "O programa terminou com erro.")
    if numero_linha:
        amigavel = f"Linha {numero_linha}: {amigavel}"
    return tipo, f"{amigavel}\nDetalhe: {original}" if original else amigavel

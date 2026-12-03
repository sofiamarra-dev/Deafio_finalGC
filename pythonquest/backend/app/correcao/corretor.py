"""Corrige uma resposta: monta o programa, manda para o sandbox e compara com o esperado AQUI no servidor.
Nunca compara o código do aluno com uma resposta pronta: só o comportamento nos casos de teste."""
import ast
import math
import re
from collections import Counter
from dataclasses import dataclass, field

from app.correcao import sandbox
from app.correcao.erros import explicar, linha_do_erro

TAMANHO_MAXIMO = 20_000
LACUNA = "___"


class RespostaInvalida(ValueError):
    """A resposta nem chegou a ser corrigida (vazia, grande demais, alternativa inexistente)."""


@dataclass
class ResultadoCaso:
    ordem: int
    visivel: bool
    passou: bool
    entrada: str = ""
    esperado: str = ""
    obtido: str = ""
    erro: str = ""


@dataclass
class Resultado:
    correto: bool
    passados: int
    total: int
    tipo_erro: str | None = None
    mensagem: str = ""
    casos: list[ResultadoCaso] = field(default_factory=list)
    alternativa_explicacao: str = ""
    aviso: str = ""  # acertou, mas com um detalhe para corrigir (ex.: faltou ':')
    faltou_dois_pontos: int | None = None  # linha em que TODOS os testes pararam por falta de ':'


def normalizar_saida(texto: str) -> str:
    linhas = texto.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    return "\n".join(l.rstrip() for l in linhas).strip("\n")


def saidas_iguais(modo: str, esperado: str, obtido: str) -> bool:
    if modo == "funcao":
        try:
            return ast.literal_eval(esperado) == ast.literal_eval(obtido)
        except (ValueError, SyntaxError):
            return esperado.strip() == obtido.strip()
    return normalizar_saida(esperado) == normalizar_saida(obtido)


NUMERO = re.compile(r"[-+]?\d+(?:[.,]\d+)?")
AVISO_FORMATO = ("Resultado certo! Só que o exercício pede para mostrar só o resultado, exatamente como no exemplo "
                 "(por exemplo 5, e não 5.0 nem \"A soma é 5\"). Desta vez contou; da próxima, siga o formato do exemplo.")


def _como_numero(texto: str) -> float | None:
    t = texto.strip().rstrip(".!;:")
    return float(t.replace(",", ".")) if NUMERO.fullmatch(t) else None


def _linha_com_resultado_certo(esperada: str, obtida: str) -> bool:
    """A linha esperada é um número e a linha mostrada TERMINA com esse mesmo valor: "5" vale para "5.0" e
    para "A soma é 5". Só para números: com palavras, "não bissexto" terminaria igual a "bissexto"."""
    alvo = _como_numero(esperada)
    partes = obtida.split()
    if alvo is None or not partes:
        return False
    valor = _como_numero(partes[-1])
    return valor is not None and math.isclose(valor, alvo, rel_tol=1e-9, abs_tol=1e-9)


def resultado_certo_em_outro_formato(esperado: str, obtido: str) -> bool:
    esperadas, obtidas = normalizar_saida(esperado).split("\n"), normalizar_saida(obtido).split("\n")
    return len(esperadas) == len(obtidas) and all(
        e == o or _linha_com_resultado_certo(e, o) for e, o in zip(esperadas, obtidas))


def montar_programa(exercicio, resposta: str) -> str:
    if exercicio.tipo == "montar":
        # Só valem as peças entregues, cada uma no máximo uma vez. A ordem quem julga são os testes.
        sobrando = Counter(exercicio.blocos)
        for linha in (l.rstrip() for l in resposta.splitlines() if l.strip()):
            if sobrando[linha] <= 0:
                raise RespostaInvalida("Monte o programa só com as peças disponíveis.")
            sobrando[linha] -= 1
        return resposta
    if exercicio.tipo == "completar":
        if "\n" in resposta.strip():
            raise RespostaInvalida("A lacuna aceita só uma linha.")
        return exercicio.codigo_inicial.replace(LACUNA, resposta.strip(), 1)
    return resposta


def trocar_variavel(codigo: str, variavel: str, valor: str) -> str:
    padrao = re.compile(r"^[ \t]*" + re.escape(variavel) + r"[ \t]*=.*$", re.M)
    if not padrao.search(codigo):
        raise RespostaInvalida(f'Mantenha a linha "{variavel} = ..." no código: os testes trocam o valor dela.')
    return padrao.sub(lambda _: f"{variavel} = {valor}", codigo, count=1)


def corrigir_multipla_escolha(alternativas, resposta: str) -> Resultado:
    escolhida = next((a for a in alternativas if str(a.id) == str(resposta)), None)
    if escolhida is None:
        raise RespostaInvalida("Escolha uma das alternativas.")
    return Resultado(
        correto=escolhida.correta, passados=int(escolhida.correta), total=1,
        tipo_erro=None if escolhida.correta else "alternativa_errada",
        alternativa_explicacao=escolhida.explicacao,
    )


def _so_faltou_dois_pontos(saidas: list[dict]) -> int | None:
    """Se TODOS os casos pararam no mesmo "expected ':'", devolve o número da linha."""
    linhas = set()
    for saida in saidas:
        if saida["tempo_esgotado"] or saida["codigo_saida"] == 0 or "expected ':'" not in saida["erro"]:
            return None
        linhas.add(linha_do_erro(saida["erro"]))
    return linhas.pop() if len(linhas) == 1 and None not in linhas else None


def _pista_da_saida(esperado: str, obtido: str) -> str | None:
    """Explica uma saída quase certa: o valor certo apareceu, mas com texto a mais, maiúsculas ou espaços diferentes."""
    esperado, obtido = normalizar_saida(esperado), normalizar_saida(obtido)
    if not esperado or not obtido:
        return None
    if esperado.lower() == obtido.lower():
        return "Quase! Só mudou maiúscula/minúscula. Escreva exatamente como no exemplo."
    if " ".join(esperado.split()) == " ".join(obtido.split()):
        return "Quase! A diferença está só nos espaços ou nas quebras de linha. Compare com o exemplo."
    if esperado in obtido:
        return ("Quase! O resultado certo apareceu, mas junto com texto a mais. "
                "O exercício pede para mostrar só o que está no exemplo, sem frases como \"O resultado é\".")
    return None


def corrigir_codigo(exercicio, casos, resposta: str) -> Resultado:
    if not resposta.strip():
        raise RespostaInvalida("A resposta está vazia.")
    if len(resposta) > TAMANHO_MAXIMO:
        raise RespostaInvalida("O código passou do tamanho máximo (20 mil caracteres).")

    programa = montar_programa(exercicio, resposta)
    resultado = _rodar(exercicio, casos, programa)
    linha = resultado.faltou_dois_pontos
    if linha:
        # A lógica pode estar certa e só faltar o ':'. Testa com o ':' no lugar: se passar em tudo, conta como certo e avisa.
        partes = programa.split("\n")
        if 0 < linha <= len(partes) and not partes[linha - 1].rstrip().endswith(":"):
            partes[linha - 1] = partes[linha - 1].rstrip() + ":"
            consertado = _rodar(exercicio, casos, "\n".join(partes))
            if consertado.correto:
                consertado.aviso = (f"Sua lógica está certa! Só faltou os dois-pontos (:) no fim da linha {linha}. "
                                    "Lembre de colocar da próxima vez: sem ele o Python não roda o programa.")
                return consertado
    return resultado


def _rodar(exercicio, casos, programa: str) -> Resultado:
    modo = exercicio.modo_teste or "stdin"
    pedidos = []
    for caso in casos:
        if modo == "variavel":
            pedidos.append({"codigo": trocar_variavel(programa, exercicio.variavel, caso.entrada), "modo": "stdin", "entrada": ""})
        elif modo == "funcao":
            pedidos.append({"codigo": programa, "modo": "funcao", "funcao": exercicio.funcao, "entrada": caso.entrada})
        else:
            pedidos.append({"codigo": programa, "modo": "stdin", "entrada": caso.entrada})

    saidas = sandbox.executar(pedidos)

    resultado = Resultado(correto=True, passados=0, total=len(casos))
    resultado.faltou_dois_pontos = _so_faltou_dois_pontos(saidas)
    pista = None
    so_formato = modo != "funcao"  # vira False se algum caso errar de verdade (valor errado, erro, tempo)
    for caso, saida in zip(casos, saidas):
        erro_texto, tipo = "", None
        if saida["tempo_esgotado"]:
            tipo, erro_texto = "tempo_esgotado", "O programa passou do tempo limite. Algum laço nunca termina?"
            passou = False
        elif saida["codigo_saida"] != 0:
            tipo, erro_texto = explicar(saida["erro"])
            tipo = tipo or "erro_execucao"
            passou = False
        else:
            passou = saidas_iguais(modo, caso.saida_esperada, saida["saida"])
            tipo = None if passou else "saida_errada"
            if not passou and not resultado_certo_em_outro_formato(caso.saida_esperada, saida["saida"]):
                so_formato = False
            if not passou and pista is None:
                pista = _pista_da_saida(caso.saida_esperada, saida["saida"])
        if saida["tempo_esgotado"] or saida["codigo_saida"] != 0:
            so_formato = False
        resultado.passados += int(passou)
        if not passou and resultado.correto:
            resultado.correto = False
            resultado.tipo_erro = tipo
            resultado.mensagem = erro_texto or "A saída não foi a esperada. Compare, logo abaixo, o que o seu programa mostrou com o que era esperado."
        visivel = caso.visivel
        resultado.casos.append(ResultadoCaso(
            ordem=caso.ordem, visivel=visivel, passou=passou,
            entrada=caso.entrada if visivel else "",
            esperado=caso.saida_esperada if visivel else "",
            obtido=saida["saida"][:2048] if visivel else "",
            erro=erro_texto if visivel else ("" if passou else (tipo or "")),
        ))
    if not resultado.correto and so_formato:
        # Todos os testes deram o número certo, só que escrito de outro jeito: conta, com um aviso.
        resultado.correto, resultado.passados, resultado.tipo_erro, resultado.mensagem = True, resultado.total, None, ""
        resultado.aviso = AVISO_FORMATO
        for caso in resultado.casos:
            caso.passou, caso.erro = True, ""
        return resultado
    if not resultado.correto and resultado.tipo_erro == "saida_errada":
        if pista:
            resultado.mensagem = pista
        elif resultado.passados:
            resultado.mensagem = (f"Seu programa funcionou em {resultado.passados} de {resultado.total} testes. "
                                  "Veja abaixo qual entrada deu resultado diferente.")
    return resultado


def corrigir(exercicio, casos, alternativas, resposta: str) -> Resultado:
    if exercicio.tipo in ("multipla_escolha", "conceito"):
        return corrigir_multipla_escolha(alternativas, resposta)
    return corrigir_codigo(exercicio, casos, resposta)

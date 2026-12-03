"""Gerar questões a partir do texto de um PDF (PAINEL-PROFESSOR.md, seção 14).

A IA recebe o texto e o formato JSON da importação (o mesmo de 5.3) e devolve uma atividade. A resposta passa pelo
MESMO validador da importação por JSON e entra sempre como rascunho. Se vier inválida, o professor vê o que veio e
os erros. Esta função nunca levanta erro por causa da IA: devolve o que deu."""
import json
import logging
import re
from dataclasses import dataclass, field

from app.servicos import biblioteca

log = logging.getLogger("uvicorn.error")

TAMANHO_MAXIMO_TEXTO = 30_000   # caracteres do PDF mandados à IA
TAMANHO_MAXIMO_RESPOSTA = 5_000  # quanto da resposta a tela mostra quando ela vem inválida

INSTRUCOES = (
    "Você cria atividades de Python para alunos iniciantes, em português do Brasil, a partir de um material.\n"
    "Responda SOMENTE com um JSON, sem texto antes ou depois, neste formato (o mesmo da importação do PythonQuest):\n"
    + json.dumps(biblioteca.EXEMPLO_JSON, ensure_ascii=False, indent=1) + "\n"
    "Regras: \"formato\" é 1. Tipos de item: material, multipla_escolha, completar, montar, achar_erro, programa. "
    "Múltipla escolha tem de 2 a 6 alternativas e exatamente uma com \"correta\": true. "
    "Questões de código têm casos de teste com \"entrada\" e \"saida\", e pelo menos um \"visivel\": true. "
    "Use só o que está no material. Linguagem simples. No máximo 10 questões."
)


@dataclass
class Geracao:
    documento: dict | None = None        # já limpo pelo validador (pode ter problemas)
    problemas: list[str] = field(default_factory=list)
    resposta_bruta: str = ""
    entendeu: bool = False               # a resposta era um JSON de atividade


def montar_pedido(texto_pdf: str, titulo: str) -> str:
    return f"Título sugerido: {titulo}\n\nMaterial (texto do PDF):\n---\n{texto_pdf[:TAMANHO_MAXIMO_TEXTO]}\n---"


def _extrair_json(texto: str):
    """Aceita o JSON puro ou dentro de ```json ... ```."""
    texto = (texto or "").strip()
    bloco = re.search(r"```(?:json)?\s*(.*?)```", texto, re.DOTALL)
    if bloco:
        texto = bloco.group(1).strip()
    if not texto.startswith("{"):
        inicio, fim = texto.find("{"), texto.rfind("}")
        texto = texto[inicio:fim + 1] if inicio >= 0 and fim > inicio else texto
    return json.loads(texto)


def gerar(provedor, texto_pdf: str, titulo: str) -> Geracao:
    try:
        bruta = provedor.responder(INSTRUCOES, montar_pedido(texto_pdf, titulo)) or ""
    except Exception as erro:  # noqa: BLE001 - IA fora do ar, chave errada, demorou...
        log.warning("A IA não respondeu a geração de atividade.", exc_info=True)
        return Geracao(problemas=[f"A IA não respondeu ({type(erro).__name__}). O PDF foi lido sem IA."])
    g = Geracao(resposta_bruta=bruta[:TAMANHO_MAXIMO_RESPOSTA])
    try:
        dados = _extrair_json(bruta)
    except (ValueError, TypeError):
        g.problemas = ["A resposta da IA não é um JSON. O PDF foi lido sem IA; veja abaixo o que a IA mandou."]
        return g
    if not isinstance(dados, dict) or not isinstance(dados.get("itens"), list):
        g.problemas = ["A resposta da IA não tem a lista \"itens\". O PDF foi lido sem IA; veja abaixo o que a IA mandou."]
        return g
    dados.setdefault("titulo", titulo)
    g.documento = biblioteca.limpar_documento(dados)
    g.problemas = biblioteca.problemas_do_documento(g.documento)
    g.entendeu = True
    return g

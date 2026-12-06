"""Quem responde: cada IA (provedor) é uma classe com um método responder(instrucoes, pedido) -> str.

Cada uso escolhe a sua IA no .env (IA_PROVEDOR_DICAS e IA_PROVEDOR_ATIVIDADES); vazio = o IA_PROVEDOR geral.
Sem nenhuma, obter_provedor devolve None e o site usa as dicas fixas. Veja o LEIA-ME.md desta pasta."""
import logging
from types import SimpleNamespace
from typing import Literal, Protocol

import httpx

log = logging.getLogger("uvicorn.error")

Uso = Literal["dicas", "atividades"]


class Provedor(Protocol):
    def responder(self, instrucoes: str, pedido: str) -> str:
        """Manda as instruções e o pedido para a IA e devolve o texto da resposta.
        Pode levantar qualquer erro: quem chama trata e cai no caminho sem IA."""
        ...


def ajustes_da_ia(config, uso: Uso | None = None) -> SimpleNamespace:
    """Os ajustes daquele uso: o IA_*_DICAS (ou _ATIVIDADES) quando preenchido, se não o IA_* geral.
    Os nomes dos campos são os do geral (ia_modelo, ia_url...), para um provedor servir para qualquer uso."""
    def escolher(campo: str):
        proprio = getattr(config, f"{campo}_{uso}", None) if uso else None
        return proprio if proprio else getattr(config, campo)

    tempo = getattr(config, f"ia_tempo_limite_s_{uso}", 0) if uso else 0
    return SimpleNamespace(ia_provedor=escolher("ia_provedor"), ia_modelo=escolher("ia_modelo"),
                           ia_chave=escolher("ia_chave"), ia_url=escolher("ia_url"),
                           ia_tempo_limite_s=tempo or config.ia_tempo_limite_s)


class ProvedorCompativelOpenAI:
    """Qualquer IA que fala o formato /v1/chat/completions: LM Studio, Ollama (com /v1), Gemini, Groq, OpenRouter...
    Só usa o httpx, que já está no projeto: nenhum pacote novo."""

    def __init__(self, ajustes, url_padrao: str = "", modelo_padrao: str = ""):
        self.url = (ajustes.ia_url or url_padrao).rstrip("/")
        self.modelo = ajustes.ia_modelo or modelo_padrao
        self.chave = ajustes.ia_chave
        self.tempo = ajustes.ia_tempo_limite_s
        if not self.url:
            raise ValueError("Falta o IA_URL (ex.: http://127.0.0.1:1234/v1 para o LM Studio).")
        if not self.modelo:
            raise ValueError("Falta o IA_MODELO (o nome do modelo carregado na IA).")

    def responder(self, instrucoes: str, pedido: str) -> str:
        cabecalhos = {"Authorization": f"Bearer {self.chave}"} if self.chave else {}
        corpo = {"model": self.modelo, "temperature": 0.3,
                 "messages": [{"role": "system", "content": instrucoes}, {"role": "user", "content": pedido}]}
        resposta = httpx.post(f"{self.url}/chat/completions", json=corpo, headers=cabecalhos, timeout=self.tempo)
        resposta.raise_for_status()
        return resposta.json()["choices"][0]["message"]["content"] or ""


# nome no .env -> função que monta o provedor a partir dos ajustes daquele uso.
PROVEDORES: dict = {
    "openai_compativel": lambda a: ProvedorCompativelOpenAI(a),
    "lmstudio": lambda a: ProvedorCompativelOpenAI(a, url_padrao="http://127.0.0.1:1234/v1"),
    "ollama": lambda a: ProvedorCompativelOpenAI(a, url_padrao="http://127.0.0.1:11434/v1"),
    "gemini": lambda a: ProvedorCompativelOpenAI(a, url_padrao="https://generativelanguage.googleapis.com/v1beta/openai"),
}


def obter_provedor(config, uso: Uso | None = None) -> Provedor | None:
    """O provedor configurado para aquele uso, ou None quando a IA está desligada ou não dá para usar."""
    ajustes = ajustes_da_ia(config, uso)
    nome = (ajustes.ia_provedor or "").strip().lower()
    if nome in ("", "nenhuma"):
        return None
    montar = PROVEDORES.get(nome)
    if montar is None:
        log.warning("IA %s no .env, mas essa IA não existe no projeto; seguindo sem IA.", nome)
        return None
    try:
        return montar(ajustes)
    except Exception:  # noqa: BLE001 - chave ou endereço faltando... segue sem IA
        log.warning("Não consegui preparar a IA %s; seguindo sem IA.", nome, exc_info=True)
        return None


def _falso(ajustes):
    from app.ia.falso import ProvedorFalso
    return ProvedorFalso()


PROVEDORES["falso"] = _falso  # sem IA de verdade: devolve um JSON fixo (testes e demonstração)

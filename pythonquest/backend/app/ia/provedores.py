"""Quem responde: cada IA (provedor) é uma classe com um método responder(instrucoes, pedido) -> str.

Hoje nenhuma IA está ligada: obter_provedor devolve None e o site usa as dicas fixas.
Para ligar uma IA, veja "Como adicionar uma IA" no LEIA-ME.md desta pasta."""
import logging
from typing import Protocol

log = logging.getLogger("uvicorn.error")


class Provedor(Protocol):
    def responder(self, instrucoes: str, pedido: str) -> str:
        """Manda as instruções e o pedido para a IA e devolve o texto da resposta.
        Pode levantar qualquer erro: gerar_dica trata e cai na dica fixa."""
        ...


# nome no .env (IA_PROVEDOR) -> função que monta o provedor a partir da configuração.
# Ainda vazio: as IAs entram aqui quando forem escolhidas (ex.: "ollama", "claude").
PROVEDORES: dict = {}


def obter_provedor(config) -> Provedor | None:
    """O provedor configurado no .env, ou None quando a IA está desligada ou não dá para usar."""
    nome = (config.ia_provedor or "").strip().lower()
    if nome in ("", "nenhuma"):
        return None
    montar = PROVEDORES.get(nome)
    if montar is None:
        log.warning("IA_PROVEDOR=%s no .env, mas essa IA ainda não foi ligada no projeto; usando as dicas fixas.", nome)
        return None
    try:
        return montar(config)
    except Exception:  # noqa: BLE001 - chave faltando, pacote não instalado... cai na dica fixa
        log.warning("Não consegui preparar a IA %s; usando as dicas fixas.", nome, exc_info=True)
        return None


def _falso(config):
    from app.ia.falso import ProvedorFalso
    return ProvedorFalso()


PROVEDORES["falso"] = _falso  # sem IA de verdade: devolve um JSON fixo (testes e demonstração)

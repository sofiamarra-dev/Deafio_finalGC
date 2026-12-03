"""Provedor FALSO: não chama IA nenhuma. Devolve sempre o mesmo JSON de atividade (para os testes e para ver a tela
funcionando sem chave). Ligado com IA_PROVEDOR=falso no .env. Nas dicas, devolve vazio (o site usa a dica fixa)."""
import json

RESPOSTA_FIXA = {
    "formato": 1,
    "titulo": "Atividade gerada (provedor falso)",
    "xp_padrao": 100,
    "itens": [
        {"tipo": "material", "titulo": "Resumo", "texto": "Este texto foi montado pelo provedor falso, sem IA de verdade."},
        {"tipo": "multipla_escolha", "titulo": "Mostrar na tela", "enunciado": "Qual comando mostra um texto na tela?",
         "alternativas": [{"texto": "input()"}, {"texto": "print()", "correta": True, "explicacao": "print mostra o texto."},
                          {"texto": "len()"}],
         "dicas": ["É o comando que \"imprime\"."], "explicacao": "Use print para mostrar textos."},
        {"tipo": "programa", "titulo": "Dobro", "enunciado": "Leia um número inteiro e mostre o dobro dele.",
         "solucao": "n = int(input())\nprint(n * 2)",
         "casos": [{"entrada": "2", "saida": "4", "visivel": True}, {"entrada": "7", "saida": "14"}]},
    ],
}


class ProvedorFalso:
    def __init__(self, resposta: str | None = None):
        self.resposta = resposta if resposta is not None else json.dumps(RESPOSTA_FIXA, ensure_ascii=False)
        self.pedidos: list[tuple[str, str]] = []

    def responder(self, instrucoes: str, pedido: str) -> str:
        self.pedidos.append((instrucoes, pedido))
        from app.ia.atividades import INSTRUCOES
        return self.resposta if instrucoes == INSTRUCOES else ""

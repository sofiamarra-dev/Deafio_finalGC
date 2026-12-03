"""O catálogo da lojinha e o "visual" de cada aluno (o que ele comprou e escolheu usar).

Fica separado de servicos/loja.py para o ranking, o perfil e as batalhas poderem ler o visual sem import circular.

Categorias:
- evolucao: elixires que evoluem a criatura (uma vez cada);
- escudo / recuperar: protegem ou consertam a sequência de dias (dá para comprar de novo);
- cenario, golpe, comemoracao: aparecem nas batalhas;
- titulo, moldura: aparecem no perfil e no ranking.
Os itens de visual são comprados uma vez e o aluno escolhe qual usar (um por categoria)."""
from dataclasses import dataclass

from app.modelos import Usuario


@dataclass(frozen=True)
class Item:
    id: str
    nome: str
    descricao: str
    categoria: str
    preco: int
    nivel: int = 1
    valor: str | int | None = None    # o que o item muda: número do cenário, estilo do golpe, texto do título...
    conquista: str | None = None      # id da conquista que precisa ter para comprar (títulos especiais)


CATALOGO = [
    # Os elixires mantêm os ids "evolucao-2" e "evolucao-3": quem já tinha comprado continua evoluído
    # (a forma da criatura sai dessas compras, veja servicos/criatura.py).
    Item("evolucao-2", "Elixir de evolução", "Um gole e sua criatura evolui para a forma 2, com nome novo. Precisa que ela já tenha nascido.", "evolucao", 100, 4),
    Item("evolucao-3", "Elixir supremo", "O elixir mais raro: leva sua criatura à forma final, com aura e tudo. Precisa da forma 2.", "evolucao", 250, 6),

    Item("escudo-sequencia", "Escudo de sequência", "Se você pular um dia, o escudo protege sua sequência. Guarde até 2.", "escudo", 30),
    Item("recuperar-sequencia", "Conserto de sequência", "Esqueceu de estudar ontem e a sequência zerou? Ela volta como estava. Só vale no dia seguinte.", "recuperar", 60),

    Item("cenario-deserto", "Deserto", "Duelos na areia quente, com cactos e dunas.", "cenario", 40, valor=2),
    Item("cenario-neve", "Montanha gelada", "Duelos na neve, com flocos caindo.", "cenario", 40, valor=3),
    Item("cenario-masmorra", "Masmorra de tijolos", "Duelos entre paredes de pedra e tochas.", "cenario", 60, 2, valor=4),
    Item("cenario-oficina", "Oficina dos canos", "Duelos entre canos, engrenagens e vapor.", "cenario", 60, 3, valor=5),
    Item("cenario-caverna", "Caverna de cristal", "Duelos no escuro, com cristais brilhando.", "cenario", 80, 4, valor=6),

    Item("golpe-estrelas", "Chuva de estrelas", "Seu golpe vira uma estrela que gira e deixa um rastro de estrelinhas.", "golpe", 50, valor="estrelas"),
    Item("golpe-fogo", "Bola de fogo", "Seu golpe pega fogo e deixa fumaça pelo caminho.", "golpe", 60, 2, valor="fogo"),
    Item("golpe-raio", "Raio", "Seu golpe vira um raio que corta a arena em zigue-zague.", "golpe", 60, 3, valor="raio"),
    Item("golpe-binario", "Código binário", "Seu golpe solta uma trilha de zeros e uns, como num filme de hacker.", "golpe", 80, 4, valor="binario"),

    Item("comemora-gg", "print('GG')", "Quando você vence, sua criatura solta um print('GG').", "comemoracao", 30, valor="print('GG')"),
    Item("comemora-bug", "Bug resolvido!", "Quando você vence, sua criatura grita: Bug resolvido!", "comemoracao", 30, valor="Bug resolvido!"),
    Item("comemora-return", "return vitoria", "Quando você vence, sua criatura encerra a luta com return vitoria.", "comemoracao", 40, 2, valor="return vitoria"),
    Item("comemora-loop", "while True: vencer()", "Quando você vence, sua criatura avisa que vai vencer pra sempre.", "comemoracao", 50, 3, valor="while True: vencer()"),

    Item("titulo-print", "Lenda do print", "Um título para mostrar embaixo do seu nome.", "titulo", 40, valor="Lenda do print"),
    Item("titulo-loop", "Fera do loop", "Um título para mostrar embaixo do seu nome.", "titulo", 60, 3, valor="Fera do loop"),
    Item("titulo-certeiro", "Mira de ouro", "Só para quem ganhou a conquista Mira certeira.", "titulo", 50, valor="Mira de ouro", conquista="de-primeira"),
    Item("titulo-bugs", "Caça-bugs", "Só para quem ganhou a conquista Não desisto.", "titulo", 50, valor="Caça-bugs", conquista="persistente"),
    Item("titulo-ritmo", "Imparável", "Só para quem ganhou a conquista Ritmo (3 dias seguidos).", "titulo", 50, valor="Imparável", conquista="sequencia"),
    Item("titulo-salas", "Desbrava-salas", "Só para quem ganhou a conquista Explorador de salas.", "titulo", 80, valor="Desbrava-salas", conquista="tres-salas"),

    Item("moldura-pixel", "Moldura pixel", "Uma borda em pixel art em volta do seu nome no ranking e no perfil.", "moldura", 60, valor="pixel"),
    Item("moldura-neon", "Moldura neon", "Uma borda que brilha em volta do seu nome no ranking e no perfil.", "moldura", 70, 2, valor="neon"),
    Item("moldura-dourada", "Moldura dourada", "A borda de ouro, para quem chegou longe.", "moldura", 120, 5, valor="dourada"),
]
ITENS = {i.id: i for i in CATALOGO}

REPETIVEIS = {"escudo", "recuperar"}                              # dá para comprar mais de uma vez
VISUAIS = ("cenario", "golpe", "comemoracao", "titulo", "moldura")  # compra uma vez, escolhe qual usar


def visual(usuario: Usuario) -> dict:
    """O que o aluno escolheu usar, já traduzido: {"cenario": 3, "golpe": "fogo", "titulo": "Fera do loop", ...}.
    Categoria sem nada escolhido vem como None (cenário 1 = campo, golpe normal, sem título...)."""
    escolhidos = usuario.equipados or {}
    resultado = {}
    for categoria in VISUAIS:
        item = ITENS.get(escolhidos.get(categoria) or "")
        resultado[categoria] = item.valor if item and item.categoria == categoria else None
    return resultado

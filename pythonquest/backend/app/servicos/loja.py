"""A lojinha: o aluno gasta "bytes" com elixires, proteção da sequência e itens de visual (veja servicos/catalogo.py).

Bytes ganhos = metade do XP + 15 por conquista + vitórias. Como o XP só vem na primeira vez que o aluno acerta cada
exercício, não dá para farmar bytes refazendo exercício. O saldo é recalculado sempre (ganhos - compras).
A loja NÃO vende dica, XP nem resposta: o ranking continua medindo estudo."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import Compra, Usuario
from app.servicos.catalogo import CATALOGO, ITENS, REPETIVEIS, VISUAIS, Item
from app.servicos.criatura import ESPECIES, forma_da_criatura
from app.servicos.jogador import dias_para_consertar, nivel_de, sequencia, xp_total
from app.servicos.ranking import conquistas

BYTES_POR_CONQUISTA = 15
MAX_ESCUDOS = 2


class CompraRecusada(ValueError):
    pass


def bytes_ganhos(sessao: Session, aluno_id: int) -> dict:
    xp = xp_total(sessao, aluno_id)
    from app.servicos.batalha import bytes_das_batalhas  # import aqui: batalha usa criatura, que a loja também usa
    ganhas = sum(c["ganhou"] for c in conquistas(sessao, aluno_id)) * BYTES_POR_CONQUISTA
    batalhas = bytes_das_batalhas(sessao, aluno_id)
    return {"do_xp": xp // 2, "das_conquistas": ganhas, "das_batalhas": batalhas, "total": xp // 2 + ganhas + batalhas}


def compras(sessao: Session, aluno_id: int) -> list[Compra]:
    return list(sessao.scalars(select(Compra).where(Compra.aluno_id == aluno_id)))


def saldo(sessao: Session, aluno_id: int) -> int:
    # Item que saiu da loja (como os efeitos de golpe) não conta mais como gasto: os bytes voltam para o aluno.
    gasto = sessao.scalar(select(func.coalesce(func.sum(Compra.preco), 0))
                          .where(Compra.aluno_id == aluno_id, Compra.item_id.in_(list(ITENS))))
    return bytes_ganhos(sessao, aluno_id)["total"] - int(gasto)


def _situacao(sessao: Session, aluno: Usuario) -> dict:
    """Tudo o que os requisitos dos itens precisam, calculado uma vez só."""
    return {
        "nivel": nivel_de(xp_total(sessao, aluno.id)),
        "possui": {c.item_id for c in compras(sessao, aluno.id)},
        "escudos": sequencia(sessao, aluno.id)["escudos"],
        "consertar": dias_para_consertar(sessao, aluno.id),
        "conquistas": {c["id"]: c for c in conquistas(sessao, aluno.id)},
    }


def _bloqueio(item: Item, aluno: Usuario, s: dict) -> str | None:
    if item.categoria not in REPETIVEIS and item.id in s["possui"]:
        return "Já evoluiu." if item.categoria == "evolucao" else "Já é seu."
    if item.categoria == "escudo" and s["escudos"] >= MAX_ESCUDOS:
        return f"Você já tem {MAX_ESCUDOS} escudos guardados."
    if item.categoria == "recuperar" and not s["consertar"]:
        return "Sua sequência não quebrou ontem."
    if item.categoria == "evolucao":
        if not aluno.criatura:
            return "Sua criatura ainda não nasceu."
        if item.id == "evolucao-3" and "evolucao-2" not in s["possui"]:
            return "Precisa da forma 2 antes."
    if item.conquista and not s["conquistas"].get(item.conquista, {}).get("ganhou"):
        return f"Ganhe a conquista {s['conquistas'][item.conquista]['titulo']} antes."
    if s["nivel"] < item.nivel:
        return f"Libera no nível {item.nivel}."
    return None


def vitrine(sessao: Session, aluno: Usuario) -> dict:
    s = _situacao(sessao, aluno)
    disponivel = saldo(sessao, aluno.id)
    usando = aluno.equipados or {}
    seq = sequencia(sessao, aluno.id)
    itens = []
    for item in CATALOGO:
        motivo = _bloqueio(item, aluno, s)
        if motivo is None and disponivel < item.preco:
            motivo = f"Faltam {item.preco - disponivel} bytes."
        itens.append({"id": item.id, "nome": item.nome, "descricao": item.descricao, "categoria": item.categoria,
                      "preco": item.preco, "nivel": item.nivel, "valor": item.valor,
                      "possui": item.id in s["possui"] and item.categoria not in REPETIVEIS,
                      "usando": usando.get(item.categoria) == item.id,
                      "pode_comprar": motivo is None, "motivo": motivo})
    return {"saldo": disponivel, "ganhos": bytes_ganhos(sessao, aluno.id), "nivel": s["nivel"],
            "escudos": seq["escudos"], "sequencia": seq["dias"], "consertar": s["consertar"],
            "forma": forma_da_criatura(sessao, aluno.id),
            "criatura": ({"especie": aluno.criatura, "formas": ESPECIES[aluno.criatura]["formas"]} if aluno.criatura else None),
            "itens": itens}


def comprar(sessao: Session, aluno: Usuario, item_id: str) -> Compra:
    item = ITENS.get(item_id)
    if item is None:
        raise CompraRecusada("Esse item não existe.")
    motivo = _bloqueio(item, aluno, _situacao(sessao, aluno))
    if motivo:
        raise CompraRecusada(motivo)
    if saldo(sessao, aluno.id) < item.preco:
        raise CompraRecusada("Bytes insuficientes.")
    compra = Compra(aluno_id=aluno.id, item_id=item.id, preco=item.preco)
    sessao.add(compra)
    if item.categoria in VISUAIS:  # comprou, já usa
        aluno.equipados = {**(aluno.equipados or {}), item.categoria: item.id}
    return compra


def usar(sessao: Session, aluno: Usuario, categoria: str, item_id: str | None) -> None:
    """Escolhe qual item de visual usar na categoria (ou nenhum, com item_id=None)."""
    if categoria not in VISUAIS:
        raise CompraRecusada("Essa categoria não tem o que escolher.")
    if item_id is not None:
        item = ITENS.get(item_id)
        if item is None or item.categoria != categoria:
            raise CompraRecusada("Esse item não existe.")
        if item_id not in {c.item_id for c in compras(sessao, aluno.id)}:
            raise CompraRecusada("Compre o item antes de usar.")
    # um dict novo: o SQLAlchemy só percebe a mudança na coluna JSON se o valor for trocado
    equipados = {**(aluno.equipados or {})}
    if item_id is None:
        equipados.pop(categoria, None)
    else:
        equipados[categoria] = item_id
    aluno.equipados = equipados

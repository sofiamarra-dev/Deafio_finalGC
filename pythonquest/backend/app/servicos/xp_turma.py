"""XP da turma (seção 9): o que as atividades publicadas pagam, num extrato separado da trilha.

- Conta de uma questão: a mesma regra da trilha (`jogador.fator_de_xp_pct`), com a redução por erro escolhida pelo
  professor e as dicas só se "dicas tiram XP". Depois do prazo, multiplica pela porcentagem de atraso.
  Tudo em porcentagem inteira e arredondado para baixo só no fim, para os exemplos do documento baterem.
- Paga uma vez só, no primeiro acerto. O banco impede pagar duas vezes (chave única no extrato).
- Bônus: % da soma dos valores base, no fim de uma tentativa com todas certas. O valor trava no primeiro pagamento.
- Nada aqui mexe em `envios.xp_ganho`, nível, bytes, ranking geral ou da semana."""
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modelos import (DicaExtraVista, ItemPublicacao, Publicacao, SituacaoNaPublicacao, TentativaExtra, Usuario,
                         Verificacao, XpDaTurma)
from app.modelos.tempo import agora
from app.servicos import publicacoes, publicacoes_apagar, tentativas
from app.servicos.jogador import BONUS_PRIMEIRA, DESCONTO_DICA, MINIMO, fator_de_xp_pct
from app.servicos.tipos_questao import tipo_de

PCT_PRIMEIRA = round(BONUS_PRIMEIRA * 100)   # 50
PCT_DICA = round(DESCONTO_DICA * 100)        # 15
PCT_MINIMO = round(MINIMO * 100)             # 40


# ---------- Contas (só calculam) ----------

def xp_da_questao(base: int, erros: int, dicas: int, *, reducao_erro_pct: int, dicas_tiram_xp: bool,
                  atrasado: bool = False, atraso_pct: int = 100) -> int:
    fator = fator_de_xp_pct(erros, dicas if dicas_tiram_xp else 0, reducao_erro_pct, PCT_DICA)
    return base * fator * (atraso_pct if atrasado else 100) // 10_000


def valor_do_bonus(regras: dict, valores_base: list[int]) -> int:
    if regras.get("bonus_xp_travado") is not None:
        return regras["bonus_xp_travado"]
    return sum(valores_base) * regras.get("bonus_pct", 0) // 100


def totais(regras: dict, valores_base: list[int]) -> dict:
    """ "Total da atividade: 605 XP (até 880)"."""
    soma, bonus = sum(valores_base), valor_do_bonus(regras, valores_base)
    return {"soma_base": soma, "bonus": bonus, "total_base": soma + bonus,
            "maximo": soma * (100 + PCT_PRIMEIRA) // 100 + bonus}


def _data(momento: datetime) -> str:
    return publicacoes.data_de_brasilia(momento)


def descritivo(regras: dict, fecha_em: datetime | None, valores_base: list[int], conquista: str | None = None) -> list[str]:
    """ "Como funciona o XP desta atividade", montado da configuração real (seção 7.3). Só as linhas que se aplicam."""
    t = totais(regras, valores_base)
    linhas = [f"Cada questão vale o XP indicado nela. Total: {t['soma_base']} XP."]
    regra = f"Acertando de primeira, a questão vale {PCT_PRIMEIRA}% a mais."
    if regras.get("reducao_erro_pct"):
        regra += f" Cada erro antes de acertar tira {regras['reducao_erro_pct']}%."
    if regras.get("dicas_tiram_xp"):
        regra += f" Cada dica aberta tira {PCT_DICA}%."
    if regras.get("reducao_erro_pct") or regras.get("dicas_tiram_xp"):
        regra += f" A questão nunca vale menos de {PCT_MINIMO}% do XP dela."
    linhas.append(regra)
    if t["bonus"]:
        linhas.append(f"Acertando todas numa mesma tentativa, você ganha mais {t['bonus']} XP de bônus."
                      + (" Vale só se cada uma sair certa no 1º \"Verificar\"." if regras.get("tentar_na_hora", True) else ""))
    if fecha_em is not None:
        if not regras.get("aceita_atrasada"):
            linhas.append(f"Prazo: {_data(fecha_em)}. Depois do prazo, não dá mais para responder.")
        elif regras.get("atraso_pct"):
            linhas.append(f"Prazo: {_data(fecha_em)}. Depois do prazo, cada acerto vale {regras['atraso_pct']}% do XP.")
        else:
            linhas.append(f"Prazo: {_data(fecha_em)}. Depois do prazo, dá para responder só para treinar (sem XP).")
    n = regras.get("tentativas")
    inicio = "Tentativas sem limite" if n is None else ("Você tem 1 tentativa" if n == 1 else f"Você tem {n} tentativas")
    linhas.append(inicio + (". Cada acerto só conta uma vez." if n == 1 else ". Em cada uma, refaz só o que errou. Cada acerto só conta uma vez."))
    if not regras.get("tentar_na_hora", True):
        linhas.append("Em cada tentativa, cada questão tem um \"Verificar\" só.")
    elif regras.get("limite_verificar"):
        linhas.append(f"Errou? Pode verificar de novo na hora, até {regras['limite_verificar']} vezes por questão em cada tentativa.")
    else:
        linhas.append("Errou? Pode verificar de novo na hora.")
    if conquista:
        linhas.append(f"Completando{' no prazo' if regras.get('conquista_so_no_prazo') and fecha_em else ''}, "
                      f"você ganha a conquista \"{conquista}\".")
    linhas.append("Esse XP conta só no ranking da sua turma.")
    return linhas


# ---------- Pagamentos ----------

def _gravar(sessao: Session, linha: XpDaTurma) -> bool:
    """Grava uma linha do extrato. Se já existe (dois pedidos juntos), o banco recusa e nada é pago de novo."""
    if sessao.scalar(select(XpDaTurma.id).where(XpDaTurma.publicacao_id == linha.publicacao_id,
                                                XpDaTurma.aluno_id == linha.aluno_id, XpDaTurma.chave == linha.chave)):
        return False
    try:
        with sessao.begin_nested():
            sessao.add(linha)
            sessao.flush()
    except IntegrityError:
        return False
    return True


def _viu_gabarito(sessao: Session, pub: Publicacao, aluno_id: int) -> bool:
    return bool(sessao.scalar(select(SituacaoNaPublicacao.viu_gabarito).where(
        SituacaoNaPublicacao.publicacao_id == pub.id, SituacaoNaPublicacao.aluno_id == aluno_id)))


def _atrasado(pub: Publicacao, momento: datetime) -> bool:
    return pub.fecha_em is not None and momento > pub.fecha_em


def pagar_acerto(sessao: Session, pub: Publicacao, item: ItemPublicacao, aluno: Usuario, verificacao: Verificacao) -> dict:
    """Gancho de tentativas.AO_ACERTAR: paga a questão no primeiro acerto."""
    if _viu_gabarito(sessao, pub, aluno.id):
        return {"xp_turma": 0, "xp_aviso": "Você viu o gabarito: esta atividade não dá mais XP."}
    erros = sessao.scalar(select(func.count()).select_from(Verificacao).where(
        Verificacao.item_id == item.id, Verificacao.aluno_id == aluno.id, Verificacao.correto.is_(False))) or 0
    dicas = sessao.scalar(select(func.count()).select_from(DicaExtraVista).where(
        DicaExtraVista.item_id == item.id, DicaExtraVista.aluno_id == aluno.id)) or 0
    r = pub.regras
    atrasado = _atrasado(pub, verificacao.criado_em)
    xp = xp_da_questao(publicacoes.xp_do_item(pub, item), erros, dicas, reducao_erro_pct=r.get("reducao_erro_pct", 0),
                       dicas_tiram_xp=r.get("dicas_tiram_xp", False), atrasado=atrasado, atraso_pct=r.get("atraso_pct", 100))
    titulo = item.dados.get("titulo") or "Questão"
    pago = _gravar(sessao, XpDaTurma(aluno_id=aluno.id, turma_id=pub.turma_id, publicacao_id=pub.id, item_id=item.id,
                                     chave=f"q{item.id}", xp=xp, motivo=f"{titulo} ({pub.titulo})"[:200], criado_em=agora()))
    return {"xp_turma": xp if pago else 0, "xp_atrasado": atrasado}


def _bonus_merecido(sessao: Session, pub: Publicacao, aluno_id: int, tentativa: TentativaExtra) -> datetime | None:
    """A hora do último acerto da tentativa, se ela vale o bônus; None se não vale."""
    questoes = [i for i in publicacoes.itens(sessao, pub) if tipo_de(i.dados).eh_questao]
    if not questoes:
        return None
    verificacoes = list(sessao.scalars(select(Verificacao).where(Verificacao.publicacao_id == pub.id,
                                                                 Verificacao.aluno_id == aluno_id).order_by(Verificacao.id)))
    certas = {v.item_id for v in verificacoes if v.correto}
    if not all(q.id in certas for q in questoes):
        return None
    desta = [v for v in verificacoes if v.tentativa_id == tentativa.id]
    if not desta:
        return None
    if pub.regras.get("tentar_na_hora", True):  # só com todas certas no 1º "Verificar" de cada uma, nesta tentativa
        primeiras = {}
        for v in desta:
            primeiras.setdefault(v.item_id, v)
        if not all(v.correto for v in primeiras.values()):
            return None
    return max(v.criado_em for v in desta if v.correto) if any(v.correto for v in desta) else None


def pagar_bonus(sessao: Session, pub: Publicacao, aluno: Usuario, tentativa: TentativaExtra) -> dict:
    """Gancho de tentativas.AO_TERMINAR: bônus por completar todas numa tentativa."""
    if not pub.regras.get("bonus_pct") or _viu_gabarito(sessao, pub, aluno.id):
        return {}
    ultimo_acerto = _bonus_merecido(sessao, pub, aluno.id, tentativa)
    if ultimo_acerto is None:
        return {}
    questoes = [i for i in publicacoes.itens(sessao, pub) if tipo_de(i.dados).eh_questao]
    valor = valor_do_bonus(pub.regras, [publicacoes.xp_do_item(pub, q) for q in questoes])
    if pub.regras.get("bonus_xp_travado") is None:
        pub.regras = {**pub.regras, "bonus_xp_travado": valor}  # o bônus não muda depois que alguém recebeu
    atrasado = _atrasado(pub, ultimo_acerto)
    xp = valor * (pub.regras.get("atraso_pct", 100) if atrasado else 100) // 100
    pago = _gravar(sessao, XpDaTurma(aluno_id=aluno.id, turma_id=pub.turma_id, publicacao_id=pub.id, item_id=None,
                                     chave="bonus", xp=xp, motivo=f"Bônus de {pub.titulo}"[:200], criado_em=agora()))
    return {"bonus_xp": xp} if pago else {}


tentativas.AO_ACERTAR.append(pagar_acerto)
tentativas.AO_TERMINAR.append(pagar_bonus)


# ---------- Leitura ----------

def xp_na_turma(sessao: Session, aluno_id: int, turma_id: int) -> int:
    return sessao.scalar(select(func.coalesce(func.sum(XpDaTurma.xp), 0)).where(
        XpDaTurma.aluno_id == aluno_id, XpDaTurma.turma_id == turma_id)) or 0


def xp_por_aluno(sessao: Session, turma_id: int) -> dict[int, int]:
    return dict(sessao.execute(select(XpDaTurma.aluno_id, func.sum(XpDaTurma.xp)).where(XpDaTurma.turma_id == turma_id)
                               .group_by(XpDaTurma.aluno_id)).all())


def extrato(sessao: Session, aluno_id: int, turma_id: int) -> dict:
    linhas = sessao.scalars(select(XpDaTurma).where(XpDaTurma.aluno_id == aluno_id, XpDaTurma.turma_id == turma_id)
                            .order_by(XpDaTurma.criado_em.desc(), XpDaTurma.id.desc())).all()
    return {"total": sum(l.xp for l in linhas),
            "linhas": [{"xp": l.xp, "motivo": l.motivo, "bonus": l.chave == "bonus", "publicacao_id": l.publicacao_id,
                        "criado_em": publicacoes.iso(l.criado_em)} for l in linhas]}


def pago_por_item(sessao: Session, pub: Publicacao) -> set[int]:
    return set(sessao.scalars(select(XpDaTurma.item_id).where(XpDaTurma.publicacao_id == pub.id, XpDaTurma.item_id.is_not(None))))


# ---------- Travas (seção 6.4: valores de XP travam depois do primeiro pagamento) ----------

def travas(sessao: Session, pub: Publicacao) -> dict:
    """Para o editor: chave do item → aviso, e "_padrao" se o XP padrão não pode mais mudar."""
    pagos = pago_por_item(sessao, pub)
    resultado = {}
    for item in publicacoes.itens(sessao, pub, com_escondidos=True):
        if item.id in pagos:
            resultado[item.chave] = f"Alguém já ganhou XP por esta questão: o valor ({publicacoes.xp_do_item(pub, item)} XP) não muda mais."
    if any(item.id in pagos and item.dados.get("xp") is None for item in publicacoes.itens(sessao, pub, com_escondidos=True)):
        resultado["_padrao"] = "Alguma questão que usa o XP padrão já pagou XP: o padrão não muda mais."
    return resultado


def problemas_de_trava(sessao: Session, pub: Publicacao, doc: dict) -> list[str]:
    pagos = pago_por_item(sessao, pub)
    if not pagos:
        return []
    novos = {i["id"]: i for i in doc["itens"]}
    problemas = []
    for item in publicacoes.itens(sessao, pub, com_escondidos=True):
        if item.id not in pagos or item.chave not in novos:
            continue
        antes = publicacoes.xp_do_item(pub, item)
        novo = novos[item.chave]
        depois = novo.get("xp") if novo.get("xp") is not None else doc["xp_padrao"]
        if antes != depois:
            problemas.append(f"\"{novo.get('titulo') or 'Questão'}\": alguém já ganhou XP por ela, então o valor ({antes} XP) não muda mais.")
    return problemas


def problemas_nas_regras(pub: Publicacao, novas: dict) -> list[str]:
    if pub.regras.get("bonus_xp_travado") is not None and novas.get("bonus_pct") != pub.regras.get("bonus_pct"):
        return ["Alguém já recebeu o bônus: a porcentagem do bônus não muda mais."]
    return []


# ---------- Excluir de vez (seção 6.5) ----------

def _apagar(sessao: Session, pub: Publicacao) -> None:
    sessao.query(XpDaTurma).filter(XpDaTurma.publicacao_id == pub.id).delete()


def _previa(sessao: Session, pub: Publicacao) -> dict:
    por_aluno = sessao.execute(select(XpDaTurma.aluno_id, func.sum(XpDaTurma.xp)).where(XpDaTurma.publicacao_id == pub.id)
                               .group_by(XpDaTurma.aluno_id)).all()
    total = sum(x for _, x in por_aluno)
    avisos = [f"{len(por_aluno)} {'aluno perde' if len(por_aluno) == 1 else 'alunos perdem'} {total} XP da turma."] if por_aluno else []
    return {"alunos_perdem_xp": len(por_aluno), "xp_que_some": total,
            "avisos": avisos}


publicacoes_apagar.ANTES.append(_apagar)
publicacoes_apagar.PREVIA.append(_previa)

"""O aluno dentro de uma publicação: tentativas, o "Verificar" de cada questão, resumo, gabarito e trancar (seção 8).

Como funciona [TÉCNICO]:
- Uma tentativa é uma linha em `tentativas_extra`. A primeira começa sozinha no primeiro "Verificar". As seguintes só
  começam pelo botão "Tentar de novo" (POST .../tentativas), e só depois que a anterior terminou (o aluno viu o resumo).
- Uma questão certa (em qualquer tentativa) fica fechada: não verifica de novo e aparece marcada nas próximas.
- Numa tentativa, uma questão errada fica fechada quando acabam os "Verificar" dela nesta tentativa:
  com "tentar na hora = não", depois de 1; com "sim", depois do limite (sem limite, nunca fecha).
- A tentativa termina sozinha quando todas as questões estão fechadas, ou quando o aluno clica em "Terminar tentativa".
- Número de tentativas que o aluno pode usar = o da publicação (ou sem limite) + as extras dadas ao destrancar.
- "Ver gabarito" e "Trancar" terminam a tentativa em andamento e trancam. Destrancar tira a tranca e dá 1 tentativa extra.
- O gabarito (resposta certa e explicações) só aparece quando o aluno não pode mais tentar."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modelos import DicaExtraVista, ItemPublicacao, Publicacao, TentativaExtra, Usuario, Verificacao
from app.modelos.tempo import agora
from app.servicos import publicacoes
from app.servicos.respostas_extras import VerificarRecusado, corrigir_e_gravar, dicas_vistas, resultado_para_aluno
from app.servicos.tipos_questao import tipo_de

# Ganchos da fase 7 (XP da turma) e da fase 8 (conquistas): funções chamadas depois de cada acerto e de cada fim de
# tentativa. Cada uma recebe (sessao, pub, aluno, ...) e devolve um dict que entra na resposta para o aluno.
AO_ACERTAR: list = []    # f(sessao, pub, item, aluno, verificacao) -> dict
AO_TERMINAR: list = []   # f(sessao, pub, aluno, tentativa) -> dict


# ---------- Leitura do estado ----------

def _questoes(sessao: Session, pub: Publicacao) -> list[ItemPublicacao]:
    return [i for i in publicacoes.itens(sessao, pub) if tipo_de(i.dados).eh_questao]


def _verificacoes(sessao: Session, pub: Publicacao, aluno_id: int) -> list[Verificacao]:
    return list(sessao.scalars(select(Verificacao).where(Verificacao.publicacao_id == pub.id, Verificacao.aluno_id == aluno_id)
                               .order_by(Verificacao.id)))


def tentativas_do_aluno(sessao: Session, pub: Publicacao, aluno_id: int) -> list[TentativaExtra]:
    return list(sessao.scalars(select(TentativaExtra).where(TentativaExtra.publicacao_id == pub.id,
                                                            TentativaExtra.aluno_id == aluno_id).order_by(TentativaExtra.numero)))


def tentativa_aberta(sessao: Session, pub: Publicacao, aluno_id: int) -> TentativaExtra | None:
    return next((t for t in tentativas_do_aluno(sessao, pub, aluno_id) if t.terminada_em is None), None)


def tentativas_permitidas(pub: Publicacao, situacao) -> int | None:
    """None = sem limite."""
    limite = pub.regras.get("tentativas")
    return None if limite is None else limite + (situacao.tentativas_extras if situacao else 0)


def _prazo_fechado(pub: Publicacao) -> bool:
    return publicacoes.status(pub) == "encerrada" and not pub.regras.get("aceita_atrasada")


def _limite_na_tentativa(pub: Publicacao) -> int | None:
    """Quantos "Verificar" uma questão aceita numa tentativa. None = sem limite."""
    return pub.regras.get("limite_verificar") if pub.regras.get("tentar_na_hora", True) else 1


def _estado(sessao: Session, pub: Publicacao, aluno_id: int) -> dict:
    """Tudo o que as regras precisam, lido de uma vez."""
    situacao = publicacoes._situacao(sessao, pub, aluno_id)
    tentativas = tentativas_do_aluno(sessao, pub, aluno_id)
    aberta = next((t for t in tentativas if t.terminada_em is None), None)
    verificacoes = _verificacoes(sessao, pub, aluno_id)
    certas = {v.item_id for v in verificacoes if v.correto}
    nesta = {}
    if aberta:
        for v in verificacoes:
            if v.tentativa_id == aberta.id:
                nesta[v.item_id] = nesta.get(v.item_id, 0) + 1
    permitidas = tentativas_permitidas(pub, situacao)
    sobram = None if permitidas is None else max(0, permitidas - len(tentativas))
    return {"situacao": situacao, "tentativas": tentativas, "aberta": aberta, "verificacoes": verificacoes,
            "certas": certas, "nesta": nesta, "permitidas": permitidas, "sobram": sobram,
            "trancada": bool(situacao and situacao.trancada), "viu_gabarito": bool(situacao and situacao.viu_gabarito)}


def _questao_fechada(pub: Publicacao, e: dict, item_id: int) -> bool:
    if item_id in e["certas"]:
        return True
    limite = _limite_na_tentativa(pub)
    return limite is not None and e["nesta"].get(item_id, 0) >= limite


def _pode_mais(pub: Publicacao, e: dict) -> bool:
    """O aluno ainda pode responder alguma coisa (agora ou numa tentativa nova)?"""
    if e["trancada"] or _prazo_fechado(pub):
        return False
    return e["aberta"] is not None or e["sobram"] is None or e["sobram"] > 0


# ---------- Tela do aluno ----------

def _resumo(sessao: Session, pub: Publicacao, tentativa: TentativaExtra, e: dict) -> dict:
    questoes = _questoes(sessao, pub)
    da_tentativa = [v for v in e["verificacoes"] if v.tentativa_id == tentativa.id]
    linhas = []
    for q in questoes:
        minhas = [v for v in da_tentativa if v.item_id == q.id]
        linhas.append({"item_id": q.id, "titulo": q.dados.get("titulo") or "Questão",
                       "certa": q.id in e["certas"], "certa_antes": q.id in e["certas"] and not minhas,
                       "verificacoes": len(minhas), "xp": publicacoes.xp_do_item(pub, q)})
    return {"numero": tentativa.numero, "terminada_em": publicacoes.iso(tentativa.terminada_em),
            "acertos": sum(l["certa"] for l in linhas), "total": len(linhas), "questoes": linhas}


def tela_do_aluno(sessao: Session, pub: Publicacao, aluno: Usuario) -> dict:
    e = _estado(sessao, pub, aluno.id)
    pode_mais = _pode_mais(pub, e)
    mostrar_gabarito = not pode_mais or e["viu_gabarito"]
    itens = []
    for item in publicacoes.itens(sessao, pub):
        dados = publicacoes.item_para_aluno(sessao, pub, item, aluno.id)
        if tipo_de(item.dados).eh_questao:
            dados.update(certa=item.id in e["certas"], verificacoes_nesta=e["nesta"].get(item.id, 0),
                         fechada=_questao_fechada(pub, e, item.id) if e["aberta"] else item.id in e["certas"])
            if mostrar_gabarito:
                dados["gabarito"] = {**tipo_de(item.dados).gabarito(item.dados), "explicacao": item.dados.get("explicacao", "")}
        itens.append(dados)
    ultima = e["tentativas"][-1] if e["tentativas"] else None
    if e["aberta"]:
        momento = "em_andamento"
    elif not pode_mais:
        momento = "acabou"
    elif ultima is None:
        momento = "comecar"
    else:
        momento = "resumo"
    todas_certas = bool(_questoes(sessao, pub)) and all(q.id in e["certas"] for q in _questoes(sessao, pub))
    return {"id": pub.id, "titulo": pub.titulo, "status": publicacoes.status(pub), "rotulo_status": publicacoes.rotulo_status(pub),
            "fecha_em": publicacoes.iso(pub.fecha_em), "tem_pdf": pub.arquivo is not None, "itens": itens,
            "momento": momento, "pode_mais": pode_mais, "todas_certas": todas_certas,
            "tentativa": e["aberta"].numero if e["aberta"] else None,
            "tentativas_usadas": len(e["tentativas"]), "tentativas_permitidas": e["permitidas"], "tentativas_sobrando": e["sobram"],
            "tentar_na_hora": bool(pub.regras.get("tentar_na_hora", True)), "limite_verificar": _limite_na_tentativa(pub),
            "trancada": e["trancada"], "viu_gabarito": e["viu_gabarito"], "prazo_fechado": _prazo_fechado(pub),
            "motivo": _motivo(pub, e) if not pode_mais else None,
            "como_funciona": _como_funciona(sessao, pub), "xp_ganho": _xp_ganho(sessao, pub, aluno.id),
            "resumo": _resumo(sessao, pub, ultima, e) if ultima and ultima.terminada_em else None}


def _como_funciona(sessao: Session, pub: Publicacao) -> list[str]:
    from app.servicos import conquistas_professor, xp_turma
    return xp_turma.descritivo(pub.regras, pub.fecha_em, publicacoes.valores_base(sessao, pub),
                               conquistas_professor.nome_ligada(sessao, pub.regras))


def _xp_ganho(sessao: Session, pub: Publicacao, aluno_id: int) -> dict:
    """O XP da turma que o aluno já ganhou nesta atividade, por questão e bônus."""
    from app.modelos import XpDaTurma
    linhas = sessao.scalars(select(XpDaTurma).where(XpDaTurma.publicacao_id == pub.id, XpDaTurma.aluno_id == aluno_id)).all()
    return {"total": sum(l.xp for l in linhas), "bonus": next((l.xp for l in linhas if l.chave == "bonus"), None),
            "por_questao": {str(l.item_id): l.xp for l in linhas if l.item_id is not None}}


def _motivo(pub: Publicacao, e: dict) -> str:
    if e["viu_gabarito"] and e["trancada"]:
        return "Você viu o gabarito, então esta atividade fechou para você. O XP que você já ganhou continua seu."
    if e["trancada"]:
        return "Seu professor trancou esta atividade para você. Fale com ele se achar que foi engano."
    if _prazo_fechado(pub):
        return "O prazo acabou e esta atividade não aceita respostas atrasadas."
    return "Você usou todas as tentativas."


# ---------- Ações do aluno ----------

def _recusar_se_nao_pode(pub: Publicacao, e: dict) -> None:
    if e["trancada"]:
        raise VerificarRecusado(_motivo(pub, e))
    if _prazo_fechado(pub):
        raise VerificarRecusado("O prazo acabou e esta atividade não aceita respostas atrasadas.")


def _nova_tentativa(sessao: Session, pub: Publicacao, aluno_id: int, e: dict) -> TentativaExtra:
    if e["sobram"] is not None and e["sobram"] <= 0:
        raise VerificarRecusado("Você usou todas as tentativas desta atividade.")
    t = TentativaExtra(publicacao_id=pub.id, aluno_id=aluno_id, numero=len(e["tentativas"]) + 1, iniciada_em=agora())
    sessao.add(t)
    sessao.flush()
    publicacoes._situacao(sessao, pub, aluno_id, criar=True)
    return t


def comecar_tentativa(sessao: Session, pub: Publicacao, aluno: Usuario) -> dict:
    """ "Tentar de novo": só depois do resumo da anterior, e só se sobrar tentativa e faltar questão."""
    e = _estado(sessao, pub, aluno.id)
    _recusar_se_nao_pode(pub, e)
    if e["aberta"]:
        raise VerificarRecusado("Você já está numa tentativa. Termine esta primeiro.")
    questoes = _questoes(sessao, pub)
    if questoes and all(q.id in e["certas"] for q in questoes):
        raise VerificarRecusado("Você já acertou todas as questões.")
    _nova_tentativa(sessao, pub, aluno.id, e)
    return tela_do_aluno(sessao, pub, aluno)


def _terminar(sessao: Session, pub: Publicacao, aluno: Usuario, tentativa: TentativaExtra) -> dict:
    tentativa.terminada_em = agora()
    sessao.flush()
    extra = {}
    for gancho in AO_TERMINAR:
        extra.update(gancho(sessao, pub, aluno, tentativa) or {})
    return extra


def terminar_tentativa(sessao: Session, pub: Publicacao, aluno: Usuario) -> dict:
    """ "Terminar tentativa": as questões que ele não verificou contam como não feitas nesta tentativa."""
    aberta = tentativa_aberta(sessao, pub, aluno.id)
    if aberta is None:
        raise VerificarRecusado("Você não está numa tentativa agora.")
    extra = _terminar(sessao, pub, aluno, aberta)
    return {**tela_do_aluno(sessao, pub, aluno), **extra}


def verificar(sessao: Session, pub: Publicacao, item: ItemPublicacao, aluno: Usuario, resposta: str) -> dict:
    e = _estado(sessao, pub, aluno.id)
    _recusar_se_nao_pode(pub, e)
    if item.id in e["certas"]:
        raise VerificarRecusado("Você já acertou esta questão.")
    aberta = e["aberta"]
    if aberta is None:
        if e["tentativas"]:  # a anterior terminou: a nova só começa pelo "Tentar de novo"
            raise VerificarRecusado("Esta tentativa já terminou. Veja o resumo e clique em \"Tentar de novo\".")
        aberta = _nova_tentativa(sessao, pub, aluno.id, e)
        e = _estado(sessao, pub, aluno.id)
    if _questao_fechada(pub, e, item.id):
        if not pub.regras.get("tentar_na_hora", True):
            raise VerificarRecusado("Nesta tentativa, cada questão tem um \"Verificar\" só. Você refaz as erradas na próxima tentativa.")
        raise VerificarRecusado(f"Você já usou os {_limite_na_tentativa(pub)} \"Verificar\" desta questão nesta tentativa.")

    verificacao, resultado = corrigir_e_gravar(sessao, pub, item, aluno, resposta, tentativa_id=aberta.id)
    r = resultado_para_aluno(resultado)
    if resultado.correto:
        r["explicacao"] = item.dados.get("explicacao", "")
        for gancho in AO_ACERTAR:
            r.update(gancho(sessao, pub, item, aluno, verificacao) or {})

    e = _estado(sessao, pub, aluno.id)
    r["fechada"] = _questao_fechada(pub, e, item.id)
    restantes = _limite_na_tentativa(pub)
    r["verificar_restantes"] = None if restantes is None or resultado.correto else max(0, restantes - e["nesta"].get(item.id, 0))
    if all(_questao_fechada(pub, e, q.id) for q in _questoes(sessao, pub)):
        r.update(_terminar(sessao, pub, aluno, aberta))
        r["tentativa_terminou"] = True
    else:
        r["tentativa_terminou"] = False
    return r


def ver_gabarito(sessao: Session, pub: Publicacao, aluno: Usuario) -> dict:
    s = publicacoes._situacao(sessao, pub, aluno.id, criar=True)
    aberta = tentativa_aberta(sessao, pub, aluno.id)
    if aberta:
        _terminar(sessao, pub, aluno, aberta)
    s.viu_gabarito = True
    s.trancada = True
    sessao.flush()
    return tela_do_aluno(sessao, pub, aluno)


def abrir_dica(sessao: Session, pub: Publicacao, item: ItemPublicacao, aluno: Usuario) -> dict:
    dicas = item.dados.get("dicas") or []
    vistas = dicas_vistas(sessao, item, aluno.id)
    if vistas >= len(dicas):
        raise VerificarRecusado("Você já viu todas as dicas desta questão.")
    sessao.add(DicaExtraVista(item_id=item.id, aluno_id=aluno.id, indice=vistas))
    sessao.flush()
    return {"indice": vistas, "texto": dicas[vistas], "restantes": len(dicas) - vistas - 1}


# ---------- Professor ----------

def trancar(sessao: Session, pub: Publicacao, aluno_id: int) -> None:
    s = publicacoes._situacao(sessao, pub, aluno_id, criar=True)
    aberta = tentativa_aberta(sessao, pub, aluno_id)
    if aberta:
        aberta.terminada_em = agora()  # sem ganchos: trancar não paga bônus
    s.trancada = True
    sessao.flush()


def destrancar(sessao: Session, pub: Publicacao, aluno_id: int) -> None:
    """Tira a tranca e dá exatamente uma tentativa extra (vale também depois de "Ver gabarito")."""
    s = publicacoes._situacao(sessao, pub, aluno_id, criar=True)
    s.trancada = False
    s.tentativas_extras += 1
    sessao.flush()


def liberar_tentativa(sessao: Session, pub: Publicacao, item_ids: list[int] | None = None) -> int:
    """Depois de mudar a correção: 1 tentativa extra para cada aluno que já respondeu (a questão, ou a publicação)."""
    consulta = select(Verificacao.aluno_id).where(Verificacao.publicacao_id == pub.id).distinct()
    if item_ids:
        consulta = consulta.where(Verificacao.item_id.in_(item_ids))
    alunos = list(sessao.scalars(consulta))
    for aluno_id in alunos:
        publicacoes._situacao(sessao, pub, aluno_id, criar=True).tentativas_extras += 1
    sessao.flush()
    return len(alunos)


def respostas_da_publicacao(sessao: Session, pub: Publicacao) -> dict:
    """Para o professor: cada aluno da turma, com acertos, tentativas e quantos "Verificar" fez em cada questão."""
    from app.servicos.turmas import alunos_da_turma
    questoes = _questoes(sessao, pub)
    contagem = dict(((a, i), n) for a, i, n in sessao.execute(
        select(Verificacao.aluno_id, Verificacao.item_id, func.count()).where(Verificacao.publicacao_id == pub.id)
        .group_by(Verificacao.aluno_id, Verificacao.item_id)))
    linhas = []
    ids = alunos_da_turma(sessao, pub.turma_id)
    for aluno in sessao.scalars(select(Usuario).where(Usuario.id.in_(ids)).order_by(Usuario.nome)) if ids else []:
        e = _estado(sessao, pub, aluno.id)
        linhas.append({"aluno_id": aluno.id, "nome": aluno.nome, "acertos": sum(q.id in e["certas"] for q in questoes),
                       "tentativas_usadas": len(e["tentativas"]), "tentativas_permitidas": e["permitidas"],
                       "em_tentativa": e["aberta"] is not None, "trancada": e["trancada"], "viu_gabarito": e["viu_gabarito"],
                       "verificar_por_questao": [{"item_id": q.id, "verificacoes": contagem.get((aluno.id, q.id), 0),
                                                  "certa": q.id in e["certas"]} for q in questoes]})
    return {"questoes": [{"item_id": q.id, "titulo": q.dados.get("titulo") or "Questão"} for q in questoes], "alunos": linhas}


def aluno_nas_publicacoes(sessao: Session, turma_id: int, aluno_id: int) -> list[dict]:
    """Para a aba Alunos: em cada publicação da turma (menos as agendadas), acertos, tentativas, tranca
    e quantos "Verificar" o aluno fez em cada questão."""
    pubs = sessao.scalars(select(Publicacao).where(Publicacao.turma_id == turma_id).order_by(Publicacao.abre_em.desc()))
    contagem = dict(((p, i), n) for p, i, n in sessao.execute(
        select(Verificacao.publicacao_id, Verificacao.item_id, func.count()).where(Verificacao.aluno_id == aluno_id)
        .group_by(Verificacao.publicacao_id, Verificacao.item_id)))
    linhas = []
    for pub in pubs:
        if publicacoes.status(pub) == "agendada":
            continue
        e = _estado(sessao, pub, aluno_id)
        questoes = _questoes(sessao, pub)
        linhas.append({"id": pub.id, "titulo": pub.titulo, "rotulo_status": publicacoes.rotulo_status(pub),
                       "acertos": sum(q.id in e["certas"] for q in questoes), "questoes": len(questoes),
                       "tentativas_usadas": len(e["tentativas"]), "tentativas_permitidas": e["permitidas"],
                       "trancada": e["trancada"], "viu_gabarito": e["viu_gabarito"],
                       "verificar_por_questao": [{"titulo": q.dados.get("titulo") or "Questão",
                                                  "verificacoes": contagem.get((pub.id, q.id), 0),
                                                  "certa": q.id in e["certas"]} for q in questoes]})
    return linhas

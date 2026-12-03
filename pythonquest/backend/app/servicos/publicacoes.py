"""Publicações (PAINEL-PROFESSOR.md, seções 6 e 7): publicar é copiar, status calculado pelas datas, edição com versões,
cancelar, arquivar e excluir de vez. E o que o aluno vê: só publicações da turma dele, já abertas e não arquivadas.

Regras do servidor (o navegador só mostra):
- status calculado com o relógio do servidor, sem cron;
- datas guardadas em UTC; o professor digita no horário de Brasília;
- toda rota de aluno filtra publicada e abre_em <= agora; o resto dá 404, igual a um id que não existe."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, object_session

from app.modelos import (Atividade, DicaExtraVista, ItemPublicacao, Publicacao, SituacaoNaPublicacao, TentativaExtra,
                         Turma, Usuario, Verificacao)
from app.modelos.tempo import agora
from app.servicos import biblioteca
from app.servicos.jogador import FUSO
from app.servicos.tipos_questao import NOME_DO_TIPO, muda_a_correcao, tipo_de
from app.servicos.turmas import turma_do_aluno

# Opções escolhidas ao publicar (seções 8.2, 9 e 10). Os valores padrão são os do documento quando ele diz um.
REGRAS_PADRAO = {
    "tentativas": None,          # número de tentativas da publicação; None = sem limite
    "tentar_na_hora": True,      # pode verificar de novo a mesma questão na hora
    "limite_verificar": None,    # com tentar_na_hora: máximo de "Verificar" por questão em cada tentativa; None = sem limite
    "bonus_pct": 10,             # bônus por completar todas (% da soma dos valores base)
    "reducao_erro_pct": 10,      # quanto cada "Verificar" errado tira (0 desliga)
    "dicas_tiram_xp": False,     # cada dica aberta tira 15%
    "aceita_atrasada": False,    # aceita "Verificar" depois do prazo
    "atraso_pct": 40,            # recompensa depois do prazo (% do XP)
    "conquista_id": None,        # conquista do professor dada ao completar (fase 8)
    "conquista_so_no_prazo": False,
}
MAXIMO_TENTATIVAS = 50
NOME_STATUS = {"agendada": "Agendada", "no_ar": "No ar", "encerrada": "Encerrada", "arquivada": "Arquivada"}


class PublicacaoRecusada(ValueError):
    def __init__(self, mensagem: str, problemas: list[str] | None = None, status: int = 422):
        super().__init__(mensagem)
        self.problemas = problemas or [mensagem]
        self.status = status


# ---------- Datas ----------

def ler_data(valor) -> datetime | None:
    """"2026-12-05T14:00" (horário de Brasília, como o professor digita) ou com fuso ("...Z") → UTC sem fuso."""
    if valor in (None, ""):
        return None
    try:
        momento = datetime.fromisoformat(str(valor).replace("Z", "+00:00"))
    except ValueError as erro:
        raise PublicacaoRecusada(f"Data inválida: {valor}.") from erro
    if momento.tzinfo is None:
        return momento - FUSO  # Brasília → UTC
    return momento.astimezone(timezone.utc).replace(tzinfo=None)


def iso(momento: datetime | None) -> str | None:
    return momento.isoformat() + "Z" if momento else None


def data_de_brasilia(momento: datetime) -> str:
    local = momento + FUSO
    return local.strftime("%d/%m às %H:%M")


def status(pub: Publicacao, momento: datetime | None = None) -> str:
    momento = momento or agora()
    if pub.estado == "arquivada":
        return "arquivada"
    if pub.abre_em > momento:
        return "agendada"
    if pub.fecha_em is not None and pub.fecha_em <= momento:
        return "encerrada"
    return "no_ar"


def rotulo_status(pub: Publicacao, momento: datetime | None = None) -> str:
    s = status(pub, momento)
    return f"Agendada para {data_de_brasilia(pub.abre_em)}" if s == "agendada" else NOME_STATUS[s]


# ---------- Regras ----------

def validar_regras(dados: dict | None, base: dict | None = None) -> dict:
    regras = {**REGRAS_PADRAO, **(base or {})}
    erros = []
    for chave, valor in (dados or {}).items():
        if chave not in REGRAS_PADRAO:
            continue
        regras[chave] = valor
    for chave in ("tentativas", "limite_verificar"):
        v = regras[chave]
        if v is not None and (isinstance(v, bool) or not isinstance(v, int) or not 1 <= v <= MAXIMO_TENTATIVAS):
            erros.append(f"{'Número de tentativas' if chave == 'tentativas' else 'Limite de Verificar por questão'}: "
                         f"use de 1 a {MAXIMO_TENTATIVAS}, ou sem limite.")
    for chave, nome in (("bonus_pct", "Bônus por completar"), ("reducao_erro_pct", "Redução por erro"),
                        ("atraso_pct", "Recompensa depois do prazo")):
        v = regras[chave]
        if isinstance(v, bool) or not isinstance(v, int) or not 0 <= v <= 100:
            erros.append(f"{nome}: use uma porcentagem de 0 a 100.")
    for chave in ("tentar_na_hora", "dicas_tiram_xp", "aceita_atrasada", "conquista_so_no_prazo"):
        regras[chave] = bool(regras[chave])
    if erros:
        raise PublicacaoRecusada("Confira as opções da publicação.", erros)
    return regras


# ---------- Publicar ----------

def publicacao_ativa(sessao: Session, atividade_id: int, turma_id: int) -> Publicacao | None:
    return sessao.scalar(select(Publicacao).where(Publicacao.atividade_id == atividade_id, Publicacao.turma_id == turma_id,
                                                  Publicacao.estado == "publicada").limit(1))


def _copiar_itens(sessao: Session, pub: Publicacao, itens: list[dict]) -> None:
    for ordem, item in enumerate(itens, start=1):
        sessao.add(ItemPublicacao(publicacao_id=pub.id, chave=item["id"], ordem=ordem, dados=item))


def publicar(sessao: Session, professor: Usuario, atividade: Atividade, turma: Turma, abre_em=None, fecha_em=None,
             regras: dict | None = None) -> Publicacao:
    if turma is None or turma.professor_id != professor.id:
        raise PublicacaoRecusada("Turma não encontrada.", status=404)
    if turma.encerrada_em is not None:
        raise PublicacaoRecusada("Essa turma foi encerrada: não dá para publicar nela.")
    problemas = biblioteca.marcar_pronta(sessao, atividade)
    if problemas:
        raise PublicacaoRecusada("A atividade ainda não está pronta.", problemas)
    if publicacao_ativa(sessao, atividade.id, turma.id):
        raise PublicacaoRecusada(f"Esta atividade já está publicada na turma {turma.nome}. Arquive a publicação "
                                 "anterior antes de publicar de novo.", status=409)
    momento = agora()
    inicio, fim = ler_data(abre_em), ler_data(fecha_em)
    inicio = max(inicio, momento) if inicio else momento  # data no passado = abre na hora
    if fim is not None and fim <= inicio:
        raise PublicacaoRecusada("O prazo precisa ser depois da abertura.")
    regras = validar_regras(regras)
    _conferir_conquista(sessao, professor.id, turma.id, regras)
    doc = atividade.conteudo
    pub = Publicacao(atividade_id=atividade.id, turma_id=turma.id, professor_id=professor.id, titulo=doc["titulo"],
                     xp_padrao=doc["xp_padrao"], estado="publicada", abre_em=inicio, fecha_em=fim,
                     regras=regras, arquivo_nome=atividade.arquivo_nome, arquivo=atividade.arquivo)
    sessao.add(pub)
    sessao.flush()
    _copiar_itens(sessao, pub, doc["itens"])
    sessao.flush()
    return pub


def do_professor(sessao: Session, professor: Usuario, publicacao_id: int) -> Publicacao | None:
    pub = sessao.get(Publicacao, publicacao_id)
    return pub if pub is not None and pub.professor_id == professor.id else None


def itens(sessao: Session, pub: Publicacao, *, com_escondidos: bool = False) -> list[ItemPublicacao]:
    consulta = select(ItemPublicacao).where(ItemPublicacao.publicacao_id == pub.id)
    if not com_escondidos:
        consulta = consulta.where(ItemPublicacao.escondido.is_(False))
    return list(sessao.scalars(consulta.order_by(ItemPublicacao.ordem)))


def documento(sessao: Session, pub: Publicacao) -> dict:
    """O conteúdo da publicação no formato da biblioteca (para o editor)."""
    return {"formato": biblioteca.FORMATO, "titulo": pub.titulo, "xp_padrao": pub.xp_padrao,
            "itens": [i.dados for i in itens(sessao, pub)]}


def xp_do_item(pub: Publicacao, item: ItemPublicacao) -> int:
    return item.dados.get("xp") if item.dados.get("xp") is not None else pub.xp_padrao


def alunos_que_responderam(sessao: Session, pub: Publicacao) -> int:
    return sessao.scalar(select(func.count(func.distinct(Verificacao.aluno_id))).where(Verificacao.publicacao_id == pub.id)) or 0


def respostas_por_item(sessao: Session, pub: Publicacao) -> dict[int, int]:
    linhas = sessao.execute(select(Verificacao.item_id, func.count(func.distinct(Verificacao.aluno_id)))
                            .where(Verificacao.publicacao_id == pub.id).group_by(Verificacao.item_id)).all()
    return dict(linhas)


# ---------- Editar ----------

def editar_datas(pub: Publicacao, dados: dict) -> None:
    """abre_em só muda enquanto a publicação não abriu; fecha_em (prazo) muda sempre."""
    momento = agora()
    if "abre_em" in dados:
        novo = ler_data(dados["abre_em"])
        if pub.abre_em <= momento:
            if novo is not None and novo != pub.abre_em:
                raise PublicacaoRecusada("A publicação já abriu: a data de abertura não muda mais.")
        else:
            pub.abre_em = max(novo, momento) if novo else momento
    if "fecha_em" in dados:
        fim = ler_data(dados["fecha_em"])
        if fim is not None and fim <= pub.abre_em:
            raise PublicacaoRecusada("O prazo precisa ser depois da abertura.")
        pub.fecha_em = fim


def editar_regras(pub: Publicacao, dados: dict) -> None:
    from app.servicos import xp_turma
    novas = validar_regras(dados, pub.regras)
    problemas = xp_turma.problemas_nas_regras(pub, novas)
    if problemas:
        raise PublicacaoRecusada(problemas[0])
    _conferir_conquista(object_session(pub), pub.professor_id, pub.turma_id, novas)
    pub.regras = novas


def _conferir_conquista(sessao: Session, professor_id: int, turma_id: int, regras: dict) -> None:
    from app.servicos import conquistas_professor
    try:
        conquistas_professor.conferir_ligacao(sessao, professor_id, turma_id, regras)
    except conquistas_professor.ConquistaRecusada as erro:
        raise PublicacaoRecusada(str(erro)) from erro


def editar_conteudo(sessao: Session, pub: Publicacao, dados) -> dict:
    """Edita só esta publicação. Mudança que não mexe na correção vale na hora; a que mexe sobe a versão da questão
    (as respostas antigas ficam com a nota que tiveram). Apagar questão com respostas = esconder.
    Devolve o que mudou de versão, para a tela oferecer "liberar nova tentativa"."""
    doc = biblioteca.limpar_documento(dados)
    problemas = biblioteca.problemas_do_documento(doc)
    if problemas:
        raise PublicacaoRecusada("A publicação precisa continuar válida.", problemas)
    from app.servicos import xp_turma
    problemas = xp_turma.problemas_de_trava(sessao, pub, doc)
    if problemas:
        raise PublicacaoRecusada("Valores de XP que já foram pagos não mudam.", problemas)
    existentes = {i.chave: i for i in itens(sessao, pub, com_escondidos=True)}
    respondidos = respostas_por_item(sessao, pub)
    novas_versoes, chaves = [], set()
    for ordem, novo in enumerate(doc["itens"], start=1):
        chaves.add(novo["id"])
        atual = existentes.get(novo["id"])
        if atual is None:
            sessao.add(ItemPublicacao(publicacao_id=pub.id, chave=novo["id"], ordem=ordem, dados=novo))
            continue
        if tipo_de(novo).eh_questao and muda_a_correcao(atual.dados, novo):
            atual.versao += 1
            novas_versoes.append({"item_id": atual.id, "titulo": novo["titulo"], "versao": atual.versao,
                                  "alunos_que_responderam": respondidos.get(atual.id, 0)})
        atual.dados, atual.ordem, atual.escondido = novo, ordem, False
    for chave, item in existentes.items():
        if chave in chaves:
            continue
        if respondidos.get(item.id):
            item.escondido = True
            item.ordem = 10_000 + item.ordem
        else:
            sessao.delete(item)
    pub.titulo, pub.xp_padrao = doc["titulo"], doc["xp_padrao"]
    sessao.flush()
    return {"novas_versoes": novas_versoes}


def copiar_para_biblioteca(sessao: Session, professor: Usuario, pub: Publicacao) -> Atividade:
    """"Aplicar esta correção também na biblioteca?": o conteúdo da publicação vira o da atividade de origem
    (ou uma atividade nova, se a de origem foi apagada)."""
    doc = documento(sessao, pub)
    atividade = biblioteca.da_biblioteca(sessao, professor, pub.atividade_id) if pub.atividade_id else None
    if atividade is None:
        atividade = biblioteca.criar(sessao, professor, doc, origem="zero")
        pub.atividade_id = atividade.id
    else:
        biblioteca.salvar(sessao, atividade, doc)
    sessao.flush()
    return atividade


# ---------- Cancelar, arquivar e excluir de vez ----------

def _apagar_tudo(sessao: Session, pub: Publicacao) -> None:
    """Apaga a publicação e tudo o que é dela. O SQLite daqui não liga as chaves estrangeiras, então é na mão.
    As fases seguintes acrescentam aqui o extrato do XP da turma e as conquistas automáticas."""
    from app.servicos import publicacoes_apagar  # registro de quem mais guarda coisas da publicação
    ids_itens = select(ItemPublicacao.id).where(ItemPublicacao.publicacao_id == pub.id)
    for apagar in publicacoes_apagar.ANTES:
        apagar(sessao, pub)
    sessao.execute(delete(DicaExtraVista).where(DicaExtraVista.item_id.in_(ids_itens)))
    sessao.execute(delete(Verificacao).where(Verificacao.publicacao_id == pub.id))
    sessao.execute(delete(TentativaExtra).where(TentativaExtra.publicacao_id == pub.id))
    sessao.execute(delete(SituacaoNaPublicacao).where(SituacaoNaPublicacao.publicacao_id == pub.id))
    sessao.execute(delete(ItemPublicacao).where(ItemPublicacao.publicacao_id == pub.id))
    sessao.delete(pub)
    sessao.flush()


def cancelar(sessao: Session, pub: Publicacao) -> None:
    if alunos_que_responderam(sessao, pub):
        raise PublicacaoRecusada("Já tem aluno que respondeu: não dá para cancelar. Você pode arquivar "
                                 "(esconde dos alunos) ou, na área de perigo, excluir de vez.", status=409)
    _apagar_tudo(sessao, pub)


def arquivar(pub: Publicacao) -> None:
    pub.estado = "arquivada"


def previa_da_exclusao(sessao: Session, pub: Publicacao) -> dict:
    """O que some com "Excluir de vez", com números reais."""
    from app.servicos import publicacoes_apagar
    previa = {"alunos_que_responderam": alunos_que_responderam(sessao, pub),
              "verificacoes": sessao.scalar(select(func.count()).select_from(Verificacao)
                                            .where(Verificacao.publicacao_id == pub.id)) or 0}
    avisos = []
    for contar in publicacoes_apagar.PREVIA:
        numeros = contar(sessao, pub)
        avisos += numeros.pop("avisos", [])
        previa.update(numeros)
    previa["avisos"] = avisos
    return previa


def excluir_de_vez(sessao: Session, pub: Publicacao, confirmacao: str) -> None:
    if (confirmacao or "").strip() != pub.titulo.strip():
        raise PublicacaoRecusada("Para excluir de vez, digite o nome da atividade exatamente como ele é.")
    _apagar_tudo(sessao, pub)


# ---------- Telas do professor ----------

def resumo_professor(sessao: Session, pub: Publicacao) -> dict:
    visiveis = itens(sessao, pub)
    questoes = [i for i in visiveis if tipo_de(i.dados).eh_questao]
    return {"id": pub.id, "titulo": pub.titulo, "turma_id": pub.turma_id, "atividade_id": pub.atividade_id,
            "estado": pub.estado, "status": status(pub), "rotulo_status": rotulo_status(pub),
            "abre_em": iso(pub.abre_em), "fecha_em": iso(pub.fecha_em), "questoes": len(questoes),
            "xp_total": sum(xp_do_item(pub, i) for i in questoes),
            "alunos_que_responderam": alunos_que_responderam(sessao, pub), "tem_pdf": pub.arquivo is not None}


def detalhe_professor(sessao: Session, pub: Publicacao) -> dict:
    respondidos = respostas_por_item(sessao, pub)
    return {**resumo_professor(sessao, pub), "regras": pub.regras, "conteudo": documento(sessao, pub),
            "itens": [{"id": i.id, "chave": i.chave, "versao": i.versao, "alunos_que_responderam": respondidos.get(i.id, 0)}
                      for i in itens(sessao, pub)],
            "ja_abriu": pub.abre_em <= agora(), **dados_de_xp(sessao, pub)}


def valores_base(sessao: Session, pub: Publicacao) -> list[int]:
    return [xp_do_item(pub, i) for i in itens(sessao, pub) if tipo_de(i.dados).eh_questao]


def dados_de_xp(sessao: Session, pub: Publicacao) -> dict:
    """Descritivo do XP, totais e travas (fase 7)."""
    from app.servicos import conquistas_professor, xp_turma
    base = valores_base(sessao, pub)
    return {"totais": xp_turma.totais(pub.regras, base), "travas": xp_turma.travas(sessao, pub),
            "descritivo": xp_turma.descritivo(pub.regras, pub.fecha_em, base, conquistas_professor.nome_ligada(sessao, pub.regras))}


def publicacoes_da_turma(sessao: Session, turma: Turma) -> list[dict]:
    pubs = sessao.scalars(select(Publicacao).where(Publicacao.turma_id == turma.id)
                          .order_by(Publicacao.abre_em.desc(), Publicacao.id.desc())).all()
    return [resumo_professor(sessao, p) for p in pubs]


# ---------- O que o aluno vê ----------

def _situacao(sessao: Session, pub: Publicacao, aluno_id: int, criar: bool = False) -> SituacaoNaPublicacao | None:
    s = sessao.scalar(select(SituacaoNaPublicacao).where(SituacaoNaPublicacao.publicacao_id == pub.id,
                                                         SituacaoNaPublicacao.aluno_id == aluno_id))
    if s is None and criar:
        s = SituacaoNaPublicacao(publicacao_id=pub.id, aluno_id=aluno_id)
        sessao.add(s)
        sessao.flush()
    return s


def visiveis_para_aluno(sessao: Session, aluno: Usuario):
    """Só da turma do aluno, publicadas e já abertas (no ar ou encerradas pelo prazo)."""
    turma = turma_do_aluno(sessao, aluno.id)
    if turma is None:
        return []
    return list(sessao.scalars(select(Publicacao).where(Publicacao.turma_id == turma.id, Publicacao.estado == "publicada",
                                                        Publicacao.abre_em <= agora())
                               .order_by(Publicacao.abre_em.desc(), Publicacao.id.desc())))


def do_aluno(sessao: Session, aluno: Usuario, publicacao_id: int) -> Publicacao | None:
    """A publicação, se o aluno pode ver. Escondida (agendada, arquivada, de outra turma) e inexistente: None."""
    return next((p for p in visiveis_para_aluno(sessao, aluno) if p.id == publicacao_id), None)


def lista_do_aluno(sessao: Session, aluno: Usuario) -> list[dict]:
    pubs = visiveis_para_aluno(sessao, aluno)
    vistas = set(sessao.scalars(select(SituacaoNaPublicacao.publicacao_id).where(
        SituacaoNaPublicacao.aluno_id == aluno.id, SituacaoNaPublicacao.vista_em.is_not(None))))
    linhas = []
    for p in pubs:
        questoes = [i for i in itens(sessao, p) if tipo_de(i.dados).eh_questao]
        linhas.append({"id": p.id, "titulo": p.titulo, "status": status(p), "rotulo_status": rotulo_status(p),
                       "fecha_em": iso(p.fecha_em), "nova": p.id not in vistas, "questoes": len(questoes),
                       "xp_total": sum(xp_do_item(p, i) for i in questoes)})
    return linhas


def marcar_vista(sessao: Session, pub: Publicacao, aluno: Usuario) -> None:
    s = _situacao(sessao, pub, aluno.id, criar=True)
    if s.vista_em is None:
        s.vista_em = agora()
        sessao.flush()


def item_para_aluno(sessao: Session, pub: Publicacao, item: ItemPublicacao, aluno_id: int) -> dict:
    tipo = tipo_de(item.dados)
    dados = {**tipo.para_aluno(item.dados), "id": item.id, "nome_tipo": NOME_DO_TIPO[tipo.nome]}
    if tipo.eh_questao:
        vistas = sessao.scalar(select(func.count()).select_from(DicaExtraVista).where(
            DicaExtraVista.item_id == item.id, DicaExtraVista.aluno_id == aluno_id)) or 0
        dados.update(xp=xp_do_item(pub, item), dicas=(item.dados.get("dicas") or [])[:vistas])
    return dados

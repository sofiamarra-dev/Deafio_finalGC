"""Rotas para automações de fora do site (o n8n, por exemplo). Só professores e o administrador recebem o que sai daqui.

Proteção: um token fixo, guardado no .env (INTEGRACAO_TOKEN), mandado no cabeçalho
    Authorization: Bearer <token>
Sem token no .env, as rotas ficam desligadas. Em produção o token precisa ter pelo menos 32 caracteres
(gere um com: python -c "import secrets; print(secrets.token_urlsafe(32))").

O que sai: só nomes e números da turma. Nunca o código que o aluno enviou nem o e-mail de aluno.
O e-mail que aparece é o do professor, para a automação saber para quem mandar o resumo."""
import secrets
from collections import Counter
from datetime import timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import obter_configuracao
from app.db import obter_sessao
from app.modelos import Envio, Matricula, Modulo, ProgressoModulo, Turma, Usuario
from app.modelos.publicacoes import Publicacao, Verificacao
from app.modelos.tempo import agora
from app.servicos.painel import erros_comuns, exercicios_dificeis
from app.servicos.publicacoes import iso, status as status_da_publicacao

rotas = APIRouter(prefix="/api/integracao", tags=["integração (n8n)"])
TAMANHO_MINIMO_PRODUCAO = 32


def exigir_token(authorization: str | None = Header(default=None)) -> None:
    config = obter_configuracao()
    token = config.integracao_token.strip()
    if not token or (config.ambiente == "producao" and len(token) < TAMANHO_MINIMO_PRODUCAO):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE,
                            "Integração desligada: defina INTEGRACAO_TOKEN no .env (em produção, 32 caracteres ou mais).")
    enviado = (authorization or "").removeprefix("Bearer ").strip()
    if not enviado or not secrets.compare_digest(enviado.encode(), token.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token de integração inválido.",
                            headers={"WWW-Authenticate": "Bearer"})


def _professor(sessao: Session, turma: Turma) -> dict:
    professor = sessao.get(Usuario, turma.professor_id)
    return {"nome": professor.nome, "email": professor.email}


def _alunos(sessao: Session, turma_id: int) -> list[Usuario]:
    return list(sessao.scalars(select(Usuario).join(Matricula, Matricula.aluno_id == Usuario.id)
                               .where(Matricula.turma_id == turma_id).order_by(Usuario.nome)))


@rotas.get("/turmas", dependencies=[Depends(exigir_token)])
def turmas(sessao: Session = Depends(obter_sessao)) -> list[dict]:
    """As turmas ativas, com o professor de cada uma (para a automação saber para quem mandar)."""
    linhas = []
    for turma in sessao.scalars(select(Turma).where(Turma.encerrada_em.is_(None)).order_by(Turma.id)):
        alunos = sessao.scalar(select(func.count()).select_from(Matricula).where(Matricula.turma_id == turma.id)) or 0
        linhas.append({"id": turma.id, "nome": turma.nome, "alunos": alunos, "professor": _professor(sessao, turma)})
    return linhas


@rotas.get("/turmas/{turma_id}/resumo", dependencies=[Depends(exigir_token)])
def resumo_da_turma(turma_id: int, dias: int = Query(7, ge=1, le=60), sessao: Session = Depends(obter_sessao)) -> dict:
    """O resumo do período (padrão: os últimos 7 dias) para o e-mail semanal do professor:
    quem está parado, os erros mais comuns, onde a turma trava e quem concluiu cada sala."""
    turma = sessao.get(Turma, turma_id)
    if turma is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Turma não encontrada.")
    fim = agora()
    inicio = fim - timedelta(days=dias)
    alunos = _alunos(sessao, turma_id)
    ids = [a.id for a in alunos]
    envios = sessao.execute(select(Envio.aluno_id, Envio.exercicio_id, Envio.correto, Envio.tipo_erro, Envio.criado_em)
                            .where(Envio.aluno_id.in_(ids))).all() if ids else []
    do_periodo = [e for e in envios if e.criado_em >= inicio]
    ultimo = {}
    for e in envios:
        ultimo[e.aluno_id] = max(ultimo.get(e.aluno_id, e.criado_em), e.criado_em)

    parados = []
    for a in alunos:
        if a.id not in ultimo:
            parados.append({"nome": a.nome, "dias_sem_estudar": None, "situacao": "ainda não começou"})
        elif ultimo[a.id] < inicio:
            parados.append({"nome": a.nome, "dias_sem_estudar": (fim - ultimo[a.id]).days,
                            "situacao": f"sem estudar há {(fim - ultimo[a.id]).days} dias"})
    parados.sort(key=lambda p: -(p["dias_sem_estudar"] if p["dias_sem_estudar"] is not None else 10_000))

    nomes = {a.id: a.nome for a in alunos}
    salas = []
    concluidas = sessao.execute(select(ProgressoModulo.modulo_id, ProgressoModulo.aluno_id, ProgressoModulo.concluido_em)
                                .where(ProgressoModulo.aluno_id.in_(ids))).all() if ids else []
    for modulo in sessao.scalars(select(Modulo).order_by(Modulo.ordem)):
        desta = [c for c in concluidas if c.modulo_id == modulo.id]
        salas.append({"ordem": modulo.ordem, "titulo": modulo.titulo, "concluiram": len(desta), "alunos": len(ids),
                      "concluiram_no_periodo": sorted(nomes[c.aluno_id] for c in desta if c.concluido_em >= inicio)})

    acertos = sum(e.correto for e in do_periodo)
    ativos = Counter(e.aluno_id for e in do_periodo)
    return {
        "turma": {"id": turma.id, "nome": turma.nome}, "professor": _professor(sessao, turma),
        "periodo": {"dias": dias, "de": iso(inicio), "ate": iso(fim)},
        "alunos": len(ids), "ativos_no_periodo": len(ativos), "envios_no_periodo": len(do_periodo),
        "taxa_acerto_no_periodo": round(100 * acertos / len(do_periodo)) if do_periodo else None,
        "parados": parados,
        "erros_comuns_no_periodo": erros_comuns(do_periodo),
        "exercicios_dificeis": exercicios_dificeis(sessao, ids),
        "salas": salas,
    }


@rotas.get("/prazos", dependencies=[Depends(exigir_token)])
def prazos(horas: int = Query(48, ge=1, le=24 * 14), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    """Atividades no ar que fecham nas próximas `horas` (padrão: 48), com quem ainda não respondeu nada."""
    momento = agora()
    limite = momento + timedelta(hours=horas)
    linhas = []
    candidatas = sessao.scalars(select(Publicacao).where(Publicacao.fecha_em.is_not(None), Publicacao.fecha_em > momento,
                                                         Publicacao.fecha_em <= limite).order_by(Publicacao.fecha_em))
    for pub in candidatas:
        if status_da_publicacao(pub, momento) != "no_ar":
            continue
        turma = sessao.get(Turma, pub.turma_id)
        alunos = _alunos(sessao, pub.turma_id)
        responderam = set(sessao.scalars(select(Verificacao.aluno_id).where(Verificacao.publicacao_id == pub.id).distinct()))
        faltam = [a.nome for a in alunos if a.id not in responderam]
        linhas.append({
            "publicacao_id": pub.id, "titulo": pub.titulo, "fecha_em": iso(pub.fecha_em),
            "horas_restantes": round((pub.fecha_em - momento) / timedelta(hours=1), 1),
            "turma": {"id": turma.id, "nome": turma.nome}, "professor": _professor(sessao, turma),
            "alunos": len(alunos), "responderam": len(alunos) - len(faltam), "faltam": faltam,
        })
    return linhas

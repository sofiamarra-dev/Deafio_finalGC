"""Rotas do professor: as turmas dele (listar, criar, encerrar), o painel de cada turma e tirar aluno da turma.
O professor só enxerga as próprias turmas: turma de outro professor responde igual a turma que não existe (404)."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import obter_sessao
from app.esquemas.contas import NovaTurma
from app.modelos import Matricula, Turma, Usuario
from app.servicos.autenticacao import exigir_professor
from app.servicos.criatura import ovo_da_turma
from app.servicos.painel import aluno_no_painel, painel_da_turma
from app.servicos.retencao import dados_apagados
from app.servicos.turmas import criar_turma, encerrar_turma, tirar_da_turma, turma_do_professor

rotas = APIRouter(prefix="/api/professor", tags=["professor"])


def _turma_ou_404(sessao: Session, professor: Usuario, turma_id: int) -> Turma:
    turma = turma_do_professor(sessao, professor.id, turma_id)
    if turma is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Turma não encontrada.")
    return turma


def _dados_turma(turma: Turma) -> dict:
    return {"id": turma.id, "nome": turma.nome, "codigo_convite": turma.codigo_convite,
            "encerrada": turma.encerrada_em is not None, "dados_apagados": dados_apagados(turma),
            "encerrada_em": turma.encerrada_em.isoformat() + "Z" if turma.encerrada_em else None}


@rotas.get("/turmas")
def minhas_turmas(professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    linhas = sessao.execute(
        select(Turma, func.count(Matricula.id)).outerjoin(Matricula, Matricula.turma_id == Turma.id)
        .where(Turma.professor_id == professor.id).group_by(Turma.id)
        .order_by(Turma.encerrada_em.is_not(None), Turma.criada_em.desc())).all()
    return [{**_dados_turma(t), "alunos": n, "ovo": ovo_da_turma(sessao, t.id)} for t, n in linhas]


@rotas.post("/turmas", status_code=status.HTTP_201_CREATED)
def nova_turma(dados: NovaTurma, professor: Usuario = Depends(exigir_professor),
               sessao: Session = Depends(obter_sessao)) -> dict:
    turma = criar_turma(sessao, professor.id, dados.nome)
    if dados.copiar_conquistas_de is not None:
        from app.servicos.conquistas_professor import copiar_ativas
        copiar_ativas(sessao, _turma_ou_404(sessao, professor, dados.copiar_conquistas_de), turma)
    sessao.commit()
    return {**_dados_turma(turma), "alunos": 0}


@rotas.post("/turmas/{turma_id}/encerrar")
def encerrar(turma_id: int, professor: Usuario = Depends(exigir_professor),
             sessao: Session = Depends(obter_sessao)) -> dict:
    """Fim do semestre: os alunos ficam livres para entrar em outra turma; nada do que foi gravado é apagado."""
    turma = _turma_ou_404(sessao, professor, turma_id)
    encerrar_turma(sessao, turma)
    sessao.commit()
    return _dados_turma(turma)


@rotas.delete("/turmas/{turma_id}/alunos/{aluno_id}")
def tirar_aluno(turma_id: int, aluno_id: int, professor: Usuario = Depends(exigir_professor),
                sessao: Session = Depends(obter_sessao)) -> dict:
    """Só o professor tira um aluno da turma. O que o aluno ganhou continua gravado."""
    turma = _turma_ou_404(sessao, professor, turma_id)
    if not tirar_da_turma(sessao, turma, aluno_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Esse aluno não está nesta turma.")
    sessao.commit()
    return {"ok": True}


@rotas.get("/turmas/{turma_id}/painel")
def painel(turma_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    turma = _turma_ou_404(sessao, professor, turma_id)
    return {"turma": _dados_turma(turma), "ovo": ovo_da_turma(sessao, turma.id), **painel_da_turma(sessao, turma.id)}


@rotas.get("/turmas/{turma_id}/alunos/{aluno_id}")
def aluno_da_turma(turma_id: int, aluno_id: int, professor: Usuario = Depends(exigir_professor),
                   sessao: Session = Depends(obter_sessao)) -> dict:
    """Visão detalhada de um aluno. O professor só vê alunos das próprias turmas."""
    turma = _turma_ou_404(sessao, professor, turma_id)
    dados = aluno_no_painel(sessao, turma.id, aluno_id)
    if dados is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Aluno não encontrado nesta turma.")
    from app.servicos.tentativas import aluno_nas_publicacoes
    from app.servicos.conquistas_professor import do_aluno
    from app.servicos.xp_turma import extrato
    return {**dados, "publicacoes": aluno_nas_publicacoes(sessao, turma.id, aluno_id),
            "xp_turma": extrato(sessao, aluno_id, turma.id), "conquistas_turma": do_aluno(sessao, aluno_id)}

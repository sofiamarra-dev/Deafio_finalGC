"""Arena: duelos ao vivo entre colegas da turma. A tela consulta o estado a cada segundo (sem WebSocket)."""
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import obter_sessao
from app.modelos import Usuario
from app.servicos import duelo as servico
from app.servicos.autenticacao import exigir_aluno
from app.servicos.batalha import BatalhaRecusada

rotas = APIRouter(prefix="/api/arena", tags=["arena"])


def _duelo(sessao: Session, aluno: Usuario, duelo_id: int):
    duelo = servico.duelo_do_aluno(sessao, aluno, duelo_id)
    if duelo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Duelo não encontrado.")
    return duelo


def _executar(sessao: Session, acao):
    """Ações que mudam um duelo passam uma de cada vez (TRAVA_ARENA) e já gravadas: a próxima vê o estado novo."""
    with servico.TRAVA_ARENA:
        try:
            resultado = acao()
        except (servico.DueloRecusado, BatalhaRecusada) as erro:
            sessao.rollback()
            raise HTTPException(status.HTTP_409_CONFLICT, str(erro)) from erro
        sessao.commit()
    return resultado


@rotas.get("")
def ver_arena(aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    dados = servico.arena(sessao, aluno)
    sessao.commit()  # convites vencidos
    return dados


class Desafio(BaseModel):
    aluno_id: int


@rotas.post("/desafiar")
def desafiar(dados: Desafio, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    duelo = _executar(sessao, lambda: servico.desafiar(sessao, aluno, dados.aluno_id))
    return {"id": duelo.id}


@rotas.post("/duelos/{duelo_id}/aceitar")
def aceitar(duelo_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    duelo = _duelo(sessao, aluno, duelo_id)
    _executar(sessao, lambda: servico.responder_convite(sessao, aluno, duelo, True))
    return servico.estado_do_duelo(sessao, aluno, duelo)


@rotas.post("/duelos/{duelo_id}/recusar")
def recusar(duelo_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    duelo = _duelo(sessao, aluno, duelo_id)
    _executar(sessao, lambda: servico.responder_convite(sessao, aluno, duelo, False))
    return {"ok": True}


@rotas.post("/duelos/{duelo_id}/cancelar")
def cancelar(duelo_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    duelo = _duelo(sessao, aluno, duelo_id)
    _executar(sessao, lambda: servico.cancelar(sessao, aluno, duelo))
    return {"ok": True}


@rotas.get("/duelos/{duelo_id}")
def ver_duelo(duelo_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    duelo = _duelo(sessao, aluno, duelo_id)
    servico.marcar_presenca(aluno.id)
    servico.avancar(sessao, duelo)
    sessao.commit()
    return servico.estado_do_duelo(sessao, aluno, duelo)


class Resposta(BaseModel):
    rodada: int
    resposta: str = Field(max_length=2000)


@rotas.post("/duelos/{duelo_id}/responder")
def responder(duelo_id: int, dados: Resposta, aluno: Usuario = Depends(exigir_aluno),
              sessao: Session = Depends(obter_sessao)) -> dict:
    duelo = _duelo(sessao, aluno, duelo_id)
    _executar(sessao, lambda: servico.responder(sessao, aluno, duelo, dados.rodada, dados.resposta))
    return servico.estado_do_duelo(sessao, aluno, duelo)


@rotas.post("/duelos/{duelo_id}/desistir")
def desistir(duelo_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    duelo = _duelo(sessao, aluno, duelo_id)
    _executar(sessao, lambda: servico.desistir(sessao, aluno, duelo))
    return servico.estado_do_duelo(sessao, aluno, duelo)

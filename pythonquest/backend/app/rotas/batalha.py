"""Batalha contra o treinador da sala. Vida, dano e respostas ficam no servidor; a tela só mostra."""
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import obter_sessao
from app.modelos import Modulo, Usuario
from app.servicos import batalha as servico
from app.servicos.autenticacao import exigir_aluno, trava_do_aluno
from app.servicos.progressao import estado_da_trilha

rotas = APIRouter(prefix="/api/batalha", tags=["batalha"])


def _modulo_aberto(sessao: Session, aluno: Usuario, modulo_id: str) -> Modulo:
    estado = next((m.estado for m in estado_da_trilha(sessao, aluno.id) if m.modulo.id == modulo_id), None)
    if estado is None or estado == "em_producao":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sala não encontrada.")
    if estado == "bloqueado":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Esta sala ainda está trancada.")
    return sessao.get(Modulo, modulo_id)


@rotas.get("/{modulo_id}")
def ver(modulo_id: str, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    modulo = _modulo_aberto(sessao, aluno, modulo_id)
    return servico.situacao(sessao, aluno, modulo, servico.batalha_em_andamento(sessao, aluno.id, modulo.id))


@rotas.post("/{modulo_id}/iniciar")
def iniciar(modulo_id: str, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    modulo = _modulo_aberto(sessao, aluno, modulo_id)
    with trava_do_aluno(aluno.id):
        try:
            batalha = servico.iniciar(sessao, aluno, modulo)
        except servico.BatalhaRecusada as erro:
            raise HTTPException(status.HTTP_409_CONFLICT, str(erro)) from erro
        sessao.commit()
    return servico.situacao(sessao, aluno, modulo, batalha)


class Resposta(BaseModel):
    resposta: str = Field(max_length=2000)


@rotas.post("/{modulo_id}/responder")
def responder(modulo_id: str, dados: Resposta, aluno: Usuario = Depends(exigir_aluno),
              sessao: Session = Depends(obter_sessao)) -> dict:
    modulo = _modulo_aberto(sessao, aluno, modulo_id)
    with trava_do_aluno(aluno.id):
        batalha = servico.batalha_em_andamento(sessao, aluno.id, modulo.id)
        if batalha is None:
            raise HTTPException(status.HTTP_409_CONFLICT, "Nenhuma batalha em andamento nesta sala.")
        primeira_vitoria = modulo.id not in servico.salas_vencidas(sessao, aluno.id)
        try:
            evento = servico.responder(sessao, aluno, batalha, dados.resposta)
        except servico.BatalhaRecusada as erro:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(erro)) from erro
        sessao.commit()
    evento["bytes_ganhos"] = servico.BYTES_PRIMEIRA_VITORIA if batalha.estado == "vencida" and primeira_vitoria else 0
    return {"evento": evento, **servico.situacao(sessao, aluno, modulo, batalha)}

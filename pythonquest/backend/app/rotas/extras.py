"""Atividades extras: o professor importa (PDF ou JSON) para uma turma; os alunos dela veem, fazem e são corrigidos."""
import base64
import binascii
import re

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.correcao.corretor import RespostaInvalida
from app.correcao.sandbox import CorretorIndisponivel
from app.db import obter_sessao
from app.modelos import Usuario
from app.modelos.extras import AtividadeExtra
from app.servicos import extras as servico
from app.servicos.autenticacao import exigir_aluno, exigir_professor, trava_do_aluno, usuario_atual

rotas = APIRouter(prefix="/api", tags=["atividades extras"])


class Importacao(BaseModel):
    turma_id: int
    nome_arquivo: str = Field(max_length=200)
    conteudo_base64: str = Field(max_length=14_000_000)  # 10 MB em base64
    titulo: str = Field(default="", max_length=100)


@rotas.get("/professor/extras")
def listar_do_professor(professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    return servico.extras_do_professor(sessao, professor)


@rotas.get("/professor/extras/exemplo")
def exemplo(professor: Usuario = Depends(exigir_professor)) -> dict:
    return servico.EXEMPLO_JSON


@rotas.post("/professor/extras", status_code=status.HTTP_201_CREATED)
def importar(dados: Importacao, professor: Usuario = Depends(exigir_professor),
             sessao: Session = Depends(obter_sessao)) -> dict:
    try:
        conteudo = base64.b64decode(dados.conteudo_base64, validate=True)
    except (binascii.Error, ValueError) as erro:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "O arquivo chegou corrompido. Tente de novo.") from erro
    try:
        criadas = servico.importar_arquivo(sessao, professor, dados.turma_id, dados.nome_arquivo, conteudo, dados.titulo)
    except servico.ImportacaoRecusada as erro:
        sessao.rollback()
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(erro)) from erro
    sessao.commit()
    return {"criadas": [servico.resumo_para_professor(sessao, a) for a in criadas]}


@rotas.delete("/professor/extras/{atividade_id}", status_code=status.HTTP_204_NO_CONTENT)
def apagar(atividade_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> None:
    try:
        servico.apagar(sessao, professor, atividade_id)
    except servico.ImportacaoRecusada as erro:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(erro)) from erro
    sessao.commit()


@rotas.get("/extras")
def listar_do_aluno(aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    return servico.extras_do_aluno(sessao, aluno)


def _do_aluno(sessao: Session, aluno: Usuario, atividade_id: int) -> AtividadeExtra:
    atividade = servico.atividade_do_aluno(sessao, aluno, atividade_id)
    if atividade is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Atividade não encontrada.")
    return atividade


@rotas.get("/extras/{atividade_id}")
def abrir(atividade_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    return servico.abrir_para_aluno(sessao, aluno, _do_aluno(sessao, aluno, atividade_id))


class Resposta(BaseModel):
    resposta: str = Field(default="", max_length=20_000)


@rotas.post("/extras/{atividade_id}/responder")
def responder(atividade_id: int, dados: Resposta, aluno: Usuario = Depends(exigir_aluno),
              sessao: Session = Depends(obter_sessao)) -> dict:
    atividade = _do_aluno(sessao, aluno, atividade_id)
    with trava_do_aluno(aluno.id):
        try:
            resultado = servico.responder(sessao, aluno, atividade, dados.resposta)
        except RespostaInvalida as erro:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(erro)) from erro
        except CorretorIndisponivel as erro:
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE,
                                "O corretor está fora do ar agora (o Docker está aberto?). Seu envio não foi contado.") from erro
        sessao.commit()
    return resultado


@rotas.get("/extras/{atividade_id}/pdf")
def baixar_pdf(atividade_id: int, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)) -> Response:
    """O PDF original: para os alunos da turma e para o professor que importou."""
    atividade = sessao.get(AtividadeExtra, atividade_id)
    pode = atividade is not None and (atividade.professor_id == usuario.id if usuario.papel == "professor"
                                      else servico.atividade_do_aluno(sessao, usuario, atividade_id) is not None)
    if not pode or atividade.arquivo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PDF não encontrado.")
    nome = re.sub(r"[^\w.\- ]", "_", atividade.arquivo_nome or "material.pdf")
    return Response(atividade.arquivo, media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="{nome}"', "X-Content-Type-Options": "nosniff"})

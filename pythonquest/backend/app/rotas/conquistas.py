"""Conquistas do professor (seção 11): biblioteca, ativas por turma, dar manual, imagem e a parte do perfil do aluno."""
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import obter_sessao
from app.modelos import ConquistaProfessor, Turma, Usuario
from app.servicos import conquistas_professor as servico
from app.servicos.autenticacao import exigir_aluno, exigir_professor, usuario_atual

rotas = APIRouter(prefix="/api", tags=["conquistas do professor"])


class DadosConquista(BaseModel):
    nome: str = Field(default="", max_length=200)
    descricao: str = Field(default="", max_length=1000)
    imagem_base64: str | None = Field(default=None, max_length=400_000)  # 256 KB viram uns 350 mil caracteres
    tirar_imagem: bool = False


class Destaque(BaseModel):
    ids: list[int] = Field(default_factory=list, max_length=20)


def _erro(erro: servico.ConquistaRecusada) -> HTTPException:
    return HTTPException(erro.status, str(erro))


def _minha(sessao: Session, professor: Usuario, conquista_id: int) -> ConquistaProfessor:
    c = servico.do_professor(sessao, professor, conquista_id)
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conquista não encontrada.")
    return c


def _turma(sessao: Session, professor: Usuario, turma_id: int) -> Turma:
    turma = sessao.get(Turma, turma_id)
    if turma is None or turma.professor_id != professor.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Turma não encontrada.")
    return turma


@rotas.get("/professor/conquistas")
def biblioteca(arquivadas: bool = Query(False), professor: Usuario = Depends(exigir_professor),
               sessao: Session = Depends(obter_sessao)) -> list[dict]:
    return servico.biblioteca(sessao, professor, arquivadas)


@rotas.post("/professor/conquistas", status_code=status.HTTP_201_CREATED)
def criar(dados: DadosConquista, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    try:
        c = servico.criar(sessao, professor, dados.nome, dados.descricao, dados.imagem_base64)
    except servico.ConquistaRecusada as erro:
        sessao.rollback()
        raise _erro(erro) from erro
    sessao.commit()
    return servico.resumo(sessao, c)


@rotas.put("/professor/conquistas/{conquista_id}")
def editar(conquista_id: int, dados: DadosConquista, professor: Usuario = Depends(exigir_professor),
           sessao: Session = Depends(obter_sessao)) -> dict:
    c = _minha(sessao, professor, conquista_id)
    try:
        servico.editar(sessao, c, dados.nome, dados.descricao, dados.imagem_base64, dados.tirar_imagem)
    except servico.ConquistaRecusada as erro:
        sessao.rollback()
        raise _erro(erro) from erro
    sessao.commit()
    return servico.resumo(sessao, c)


@rotas.delete("/professor/conquistas/{conquista_id}")
def excluir(conquista_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    resultado = servico.excluir(sessao, _minha(sessao, professor, conquista_id))
    sessao.commit()
    return {"resultado": resultado}


@rotas.post("/professor/conquistas/{conquista_id}/restaurar")
def restaurar(conquista_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    c = _minha(sessao, professor, conquista_id)
    servico.restaurar(sessao, c)
    sessao.commit()
    return servico.resumo(sessao, c)


@rotas.get("/professor/turmas/{turma_id}/conquistas")
def da_turma(turma_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    turma = _turma(sessao, professor, turma_id)
    return servico.biblioteca(sessao, professor, turma_id=turma.id)


@rotas.post("/professor/turmas/{turma_id}/conquistas/{conquista_id}")
def ativar(turma_id: int, conquista_id: int, professor: Usuario = Depends(exigir_professor),
           sessao: Session = Depends(obter_sessao)) -> dict:
    turma, c = _turma(sessao, professor, turma_id), _minha(sessao, professor, conquista_id)
    try:
        servico.ligar_na_turma(sessao, c, turma)
    except servico.ConquistaRecusada as erro:
        raise _erro(erro) from erro
    sessao.commit()
    return servico.resumo(sessao, c, turma.id)


@rotas.delete("/professor/turmas/{turma_id}/conquistas/{conquista_id}")
def desativar(turma_id: int, conquista_id: int, confirmar: bool = Query(False), professor: Usuario = Depends(exigir_professor),
              sessao: Session = Depends(obter_sessao)) -> dict:
    turma, c = _turma(sessao, professor, turma_id), _minha(sessao, professor, conquista_id)
    try:
        servico.desligar_na_turma(sessao, c, turma, confirmar)
    except servico.ConquistaRecusada as erro:
        raise _erro(erro) from erro
    sessao.commit()
    return servico.resumo(sessao, c, turma.id)


@rotas.post("/professor/turmas/{turma_id}/alunos/{aluno_id}/conquistas/{conquista_id}", status_code=status.HTTP_201_CREATED)
def dar(turma_id: int, aluno_id: int, conquista_id: int, professor: Usuario = Depends(exigir_professor),
        sessao: Session = Depends(obter_sessao)) -> dict:
    turma, c = _turma(sessao, professor, turma_id), _minha(sessao, professor, conquista_id)
    try:
        servico.dar_manual(sessao, c, turma, aluno_id)
    except servico.ConquistaRecusada as erro:
        sessao.rollback()
        raise _erro(erro) from erro
    sessao.commit()
    return {"ok": True, "conquistas": servico.do_aluno(sessao, aluno_id)}


@rotas.get("/conquistas/{conquista_id}/imagem")
def imagem(conquista_id: int, usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)) -> Response:
    c = sessao.get(ConquistaProfessor, conquista_id)
    if c is None or c.imagem is None or not servico.pode_ver_imagem(sessao, usuario, c):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Imagem não encontrada.")
    return Response(c.imagem, media_type=c.imagem_tipo,
                    headers={"Content-Disposition": f'inline; filename="{c.imagem_nome}"', "X-Content-Type-Options": "nosniff",
                             "Content-Security-Policy": "default-src 'none'", "Cache-Control": "private, max-age=300"})


@rotas.get("/perfil/conquistas-turma")
def minhas(aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    return servico.do_aluno(sessao, aluno.id)


@rotas.put("/perfil/conquistas-turma")
def escolher(dados: Destaque, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    try:
        servico.escolher_destaque(sessao, aluno.id, dados.ids)
    except servico.ConquistaRecusada as erro:
        sessao.rollback()
        raise _erro(erro) from erro
    sessao.commit()
    return servico.do_aluno(sessao, aluno.id)

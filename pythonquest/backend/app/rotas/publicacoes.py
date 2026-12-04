"""Publicações: o professor publica uma atividade da biblioteca numa turma e cuida dela; o aluno vê e responde.

Toda rota de aluno filtra: publicação da turma dele, publicada e já aberta. Qualquer outra (rascunho, agendada,
arquivada, de outra turma) responde 404 com a mesma mensagem de um id que não existe."""
import re

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.correcao.corretor import RespostaInvalida
from app.correcao.sandbox import CorretorIndisponivel
from app.db import obter_sessao
from app.modelos import Publicacao, Turma, Usuario
from app.servicos import biblioteca, publicacoes as servico
from app.servicos import respostas_extras
from app.servicos.autenticacao import exigir_aluno, exigir_professor, trava_do_aluno

rotas = APIRouter(prefix="/api", tags=["publicações"])
NAO_ENCONTRADA = "Atividade não encontrada."


def _recusa(erro: servico.PublicacaoRecusada) -> HTTPException:
    if len(erro.problemas) == 1 and erro.problemas[0] == str(erro):
        return HTTPException(erro.status, str(erro))
    return HTTPException(erro.status, [{"msg": p} for p in erro.problemas])


def _minha(sessao: Session, professor: Usuario, publicacao_id: int) -> Publicacao:
    pub = servico.do_professor(sessao, professor, publicacao_id)
    if pub is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Publicação não encontrada.")
    return pub


# ---------- Professor ----------

class NovaPublicacao(BaseModel):
    turma_id: int
    abre_em: str | None = None
    fecha_em: str | None = None
    regras: dict = Field(default_factory=dict)


class Datas(BaseModel):
    model_config = {"extra": "forbid"}
    abre_em: str | None = None
    fecha_em: str | None = None


class Conteudo(BaseModel):
    conteudo: dict


class Confirmacao(BaseModel):
    confirmacao: str = Field(max_length=200)


@rotas.post("/professor/atividades/{atividade_id}/publicar", status_code=status.HTTP_201_CREATED)
def publicar(atividade_id: int, dados: NovaPublicacao, professor: Usuario = Depends(exigir_professor),
             sessao: Session = Depends(obter_sessao)) -> dict:
    atividade = biblioteca.da_biblioteca(sessao, professor, atividade_id)
    if atividade is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Atividade não encontrada.")
    try:
        pub = servico.publicar(sessao, professor, atividade, sessao.get(Turma, dados.turma_id), dados.abre_em,
                               dados.fecha_em, dados.regras)
    except servico.PublicacaoRecusada as erro:
        sessao.rollback()
        raise _recusa(erro) from erro
    sessao.commit()
    return servico.detalhe_professor(sessao, pub)


@rotas.get("/professor/turmas/{turma_id}/publicacoes")
def da_turma(turma_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    turma = sessao.get(Turma, turma_id)
    if turma is None or turma.professor_id != professor.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Turma não encontrada.")
    return servico.publicacoes_da_turma(sessao, turma)


@rotas.get("/professor/publicacoes/{publicacao_id}")
def detalhe(publicacao_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    return servico.detalhe_professor(sessao, _minha(sessao, professor, publicacao_id))


@rotas.patch("/professor/publicacoes/{publicacao_id}/datas")
def mudar_datas(publicacao_id: int, dados: Datas, professor: Usuario = Depends(exigir_professor),
                sessao: Session = Depends(obter_sessao)) -> dict:
    pub = _minha(sessao, professor, publicacao_id)
    try:
        servico.editar_datas(pub, dados.model_dump(exclude_unset=True))
    except servico.PublicacaoRecusada as erro:
        sessao.rollback()
        raise _recusa(erro) from erro
    sessao.commit()
    return servico.detalhe_professor(sessao, pub)


@rotas.patch("/professor/publicacoes/{publicacao_id}/regras")
def mudar_regras(publicacao_id: int, dados: dict, professor: Usuario = Depends(exigir_professor),
                 sessao: Session = Depends(obter_sessao)) -> dict:
    pub = _minha(sessao, professor, publicacao_id)
    try:
        servico.editar_regras(pub, dados)
    except servico.PublicacaoRecusada as erro:
        sessao.rollback()
        raise _recusa(erro) from erro
    sessao.commit()
    return servico.detalhe_professor(sessao, pub)


@rotas.put("/professor/publicacoes/{publicacao_id}/conteudo")
def mudar_conteudo(publicacao_id: int, dados: Conteudo, professor: Usuario = Depends(exigir_professor),
                   sessao: Session = Depends(obter_sessao)) -> dict:
    pub = _minha(sessao, professor, publicacao_id)
    try:
        mudancas = servico.editar_conteudo(sessao, pub, dados.conteudo)
    except servico.PublicacaoRecusada as erro:
        sessao.rollback()
        raise _recusa(erro) from erro
    sessao.commit()
    return {**servico.detalhe_professor(sessao, pub), **mudancas}


@rotas.post("/professor/publicacoes/{publicacao_id}/para-biblioteca")
def para_biblioteca(publicacao_id: int, professor: Usuario = Depends(exigir_professor),
                    sessao: Session = Depends(obter_sessao)) -> dict:
    atividade = servico.copiar_para_biblioteca(sessao, professor, _minha(sessao, professor, publicacao_id))
    sessao.commit()
    return biblioteca.resumo(atividade)


@rotas.post("/professor/publicacoes/{publicacao_id}/arquivar")
def arquivar(publicacao_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    pub = _minha(sessao, professor, publicacao_id)
    servico.arquivar(pub)
    sessao.commit()
    return servico.detalhe_professor(sessao, pub)


@rotas.delete("/professor/publicacoes/{publicacao_id}", status_code=status.HTTP_204_NO_CONTENT)
def cancelar(publicacao_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> None:
    try:
        servico.cancelar(sessao, _minha(sessao, professor, publicacao_id))
    except servico.PublicacaoRecusada as erro:
        sessao.rollback()
        raise _recusa(erro) from erro
    sessao.commit()


@rotas.get("/professor/publicacoes/{publicacao_id}/exclusao")
def previa_exclusao(publicacao_id: int, professor: Usuario = Depends(exigir_professor),
                    sessao: Session = Depends(obter_sessao)) -> dict:
    return servico.previa_da_exclusao(sessao, _minha(sessao, professor, publicacao_id))


@rotas.post("/professor/publicacoes/{publicacao_id}/excluir", status_code=status.HTTP_204_NO_CONTENT)
def excluir(publicacao_id: int, dados: Confirmacao, professor: Usuario = Depends(exigir_professor),
            sessao: Session = Depends(obter_sessao)) -> None:
    try:
        servico.excluir_de_vez(sessao, _minha(sessao, professor, publicacao_id), dados.confirmacao)
    except servico.PublicacaoRecusada as erro:
        sessao.rollback()
        raise _recusa(erro) from erro
    sessao.commit()


@rotas.get("/professor/publicacoes/{publicacao_id}/pdf")
def pdf_professor(publicacao_id: int, professor: Usuario = Depends(exigir_professor),
                  sessao: Session = Depends(obter_sessao)) -> Response:
    return _pdf(_minha(sessao, professor, publicacao_id))


# ---------- Aluno ----------

def _do_aluno(sessao: Session, aluno: Usuario, publicacao_id: int) -> Publicacao:
    pub = servico.do_aluno(sessao, aluno, publicacao_id)
    if pub is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, NAO_ENCONTRADA)
    return pub


def _pdf(pub: Publicacao) -> Response:
    if pub.arquivo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PDF não encontrado.")
    nome = re.sub(r"[^A-Za-z0-9.\-]+", "_", pub.arquivo_nome or "material.pdf")
    return Response(pub.arquivo, media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="{nome}"', "X-Content-Type-Options": "nosniff"})


@rotas.get("/extras")
def lista_do_aluno(aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    return servico.lista_do_aluno(sessao, aluno)


@rotas.get("/extras/{publicacao_id}")
def abrir(publicacao_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    from app.servicos import tentativas  # fase 6: tentativa, situação e resumo
    pub = _do_aluno(sessao, aluno, publicacao_id)
    servico.marcar_vista(sessao, pub, aluno)
    dados = tentativas.tela_do_aluno(sessao, pub, aluno)
    sessao.commit()
    return dados


@rotas.get("/extras/{publicacao_id}/pdf")
def pdf_aluno(publicacao_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> Response:
    return _pdf(_do_aluno(sessao, aluno, publicacao_id))


class Resposta(BaseModel):
    resposta: str = Field(default="", max_length=20_000)


@rotas.post("/extras/{publicacao_id}/itens/{item_id}/verificar")
def verificar(publicacao_id: int, item_id: int, dados: Resposta, aluno: Usuario = Depends(exigir_aluno),
              sessao: Session = Depends(obter_sessao)) -> dict:
    from app.servicos import tentativas
    pub = _do_aluno(sessao, aluno, publicacao_id)
    item = respostas_extras.item_da_publicacao(sessao, pub, item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Questão não encontrada.")
    with trava_do_aluno(aluno.id):  # dois "Verificar" juntos não podem pagar duas vezes
        try:
            r = tentativas.verificar(sessao, pub, item, aluno, dados.resposta)
        except respostas_extras.VerificarRecusado as erro:
            sessao.rollback()
            raise HTTPException(erro.status, str(erro)) from erro
        except RespostaInvalida as erro:
            sessao.rollback()
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(erro)) from erro
        except CorretorIndisponivel as erro:
            sessao.rollback()
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE,
                                "O corretor está fora do ar agora (o Docker está aberto?). Sua resposta não foi contada.") from erro
        sessao.commit()
    return r


@rotas.post("/extras/{publicacao_id}/itens/{item_id}/dica")
def dica(publicacao_id: int, item_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    from app.servicos import tentativas
    pub = _do_aluno(sessao, aluno, publicacao_id)
    item = respostas_extras.item_da_publicacao(sessao, pub, item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Questão não encontrada.")
    try:
        r = tentativas.abrir_dica(sessao, pub, item, aluno)
    except respostas_extras.VerificarRecusado as erro:
        raise HTTPException(erro.status, str(erro)) from erro
    sessao.commit()
    return r


# ---------- Tentativas (fase 6) ----------

def _acao_do_aluno(publicacao_id: int, aluno: Usuario, sessao: Session, acao) -> dict:
    from app.servicos import tentativas
    pub = _do_aluno(sessao, aluno, publicacao_id)
    with trava_do_aluno(aluno.id):
        try:
            r = acao(tentativas, sessao, pub, aluno)
        except respostas_extras.VerificarRecusado as erro:
            sessao.rollback()
            raise HTTPException(erro.status, str(erro)) from erro
        sessao.commit()
    return r


@rotas.post("/extras/{publicacao_id}/tentativas")
def tentar_de_novo(publicacao_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    return _acao_do_aluno(publicacao_id, aluno, sessao, lambda t, s, p, a: t.comecar_tentativa(s, p, a))


@rotas.post("/extras/{publicacao_id}/terminar")
def terminar(publicacao_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    return _acao_do_aluno(publicacao_id, aluno, sessao, lambda t, s, p, a: t.terminar_tentativa(s, p, a))


@rotas.post("/extras/{publicacao_id}/gabarito")
def ver_gabarito(publicacao_id: int, aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    return _acao_do_aluno(publicacao_id, aluno, sessao, lambda t, s, p, a: t.ver_gabarito(s, p, a))


@rotas.get("/professor/publicacoes/{publicacao_id}/respostas")
def respostas(publicacao_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    from app.servicos import tentativas
    return tentativas.respostas_da_publicacao(sessao, _minha(sessao, professor, publicacao_id))


def _aluno_da_publicacao(sessao: Session, pub: Publicacao, aluno_id: int) -> None:
    from app.modelos import Verificacao
    from app.servicos.turmas import alunos_da_turma
    respondeu = sessao.query(Verificacao.id).filter_by(publicacao_id=pub.id, aluno_id=aluno_id).first() is not None
    if aluno_id not in alunos_da_turma(sessao, pub.turma_id) and not respondeu:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Aluno não encontrado nesta turma.")


@rotas.post("/professor/publicacoes/{publicacao_id}/alunos/{aluno_id}/trancar")
def trancar(publicacao_id: int, aluno_id: int, professor: Usuario = Depends(exigir_professor),
            sessao: Session = Depends(obter_sessao)) -> dict:
    from app.servicos import tentativas
    pub = _minha(sessao, professor, publicacao_id)
    _aluno_da_publicacao(sessao, pub, aluno_id)
    with trava_do_aluno(aluno_id):
        tentativas.trancar(sessao, pub, aluno_id)
        sessao.commit()
    return tentativas.respostas_da_publicacao(sessao, pub)


@rotas.post("/professor/publicacoes/{publicacao_id}/alunos/{aluno_id}/destrancar")
def destrancar(publicacao_id: int, aluno_id: int, professor: Usuario = Depends(exigir_professor),
               sessao: Session = Depends(obter_sessao)) -> dict:
    from app.servicos import tentativas
    pub = _minha(sessao, professor, publicacao_id)
    _aluno_da_publicacao(sessao, pub, aluno_id)
    with trava_do_aluno(aluno_id):
        tentativas.destrancar(sessao, pub, aluno_id)
        sessao.commit()
    return tentativas.respostas_da_publicacao(sessao, pub)


class Liberar(BaseModel):
    item_ids: list[int] = Field(default_factory=list, max_length=100)


@rotas.post("/professor/publicacoes/{publicacao_id}/liberar-tentativa")
def liberar(publicacao_id: int, dados: Liberar, professor: Usuario = Depends(exigir_professor),
            sessao: Session = Depends(obter_sessao)) -> dict:
    from app.servicos import tentativas
    n = tentativas.liberar_tentativa(sessao, _minha(sessao, professor, publicacao_id), dados.item_ids or None)
    sessao.commit()
    return {"alunos": n}


# ---------- XP da turma (fase 7) ----------

class Previa(BaseModel):
    regras: dict = Field(default_factory=dict)
    fecha_em: str | None = None


@rotas.post("/professor/atividades/{atividade_id}/previa")
def previa(atividade_id: int, dados: Previa, professor: Usuario = Depends(exigir_professor),
           sessao: Session = Depends(obter_sessao)) -> dict:
    """ "Como o aluno vai ver": o descritivo e os totais com as opções escolhidas, antes de publicar."""
    from app.servicos import xp_turma
    from app.servicos.tipos_questao import tipo_de
    atividade = biblioteca.da_biblioteca(sessao, professor, atividade_id)
    if atividade is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Atividade não encontrada.")
    try:
        regras = servico.validar_regras(dados.regras)
        fecha = servico.ler_data(dados.fecha_em)
    except servico.PublicacaoRecusada as erro:
        raise _recusa(erro) from erro
    doc = atividade.conteudo
    base = [i["xp"] if i.get("xp") is not None else doc.get("xp_padrao", 100)
            for i in doc.get("itens", []) if tipo_de(i).eh_questao]
    from app.servicos.conquistas_professor import nome_ligada
    return {"totais": xp_turma.totais(regras, base), "descritivo": xp_turma.descritivo(regras, fecha, base, nome_ligada(sessao, regras, professor.id)),
            "padroes": servico.REGRAS_PADRAO}


@rotas.get("/extras-xp")
def meu_xp_da_turma(aluno: Usuario = Depends(exigir_aluno), sessao: Session = Depends(obter_sessao)) -> dict:
    """De onde veio o meu XP da turma (seção 9.5)."""
    from app.servicos import xp_turma
    from app.servicos.turmas import turma_do_aluno
    turma = turma_do_aluno(sessao, aluno.id)
    if turma is None:
        return {"total": 0, "linhas": [], "sem_turma": True}
    return {**xp_turma.extrato(sessao, aluno.id, turma.id), "sem_turma": False}

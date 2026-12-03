"""Biblioteca do professor: criar, importar (JSON ou PDF), editar, marcar como pronta e apagar atividades.
Tudo fica na biblioteca do professor, sem turma; a turma só entra na hora de publicar (fase 5).
Atividade de outro professor responde igual a atividade que não existe (404)."""
import base64
import binascii
import re

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import obter_sessao
from app.modelos import Atividade, Usuario
from app.servicos import biblioteca
from app.servicos.autenticacao import exigir_professor

rotas = APIRouter(prefix="/api/professor/atividades", tags=["biblioteca do professor"])


def _recusa(problemas: list[str], status_code=status.HTTP_422_UNPROCESSABLE_CONTENT) -> HTTPException:
    """Erro com a lista de problemas: o frontend mostra um por linha (formato {detail: [{msg}]})."""
    return HTTPException(status_code, [{"msg": p} for p in problemas])


def _nome_de_arquivo(nome: str, extensao: str) -> str:
    """Nome seguro para o cabeçalho do download: sem acento, só letras, números e hífen."""
    import unicodedata
    sem_acento = unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode()
    return (re.sub(r"[^A-Za-z0-9\-]+", "-", sem_acento).strip("-").lower() or "atividade") + extensao


def _minha(sessao: Session, professor: Usuario, atividade_id: int) -> Atividade:
    atividade = biblioteca.da_biblioteca(sessao, professor, atividade_id)
    if atividade is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Atividade não encontrada.")
    return atividade


class Importacao(BaseModel):
    nome_arquivo: str = Field(max_length=200)
    conteudo_base64: str = Field(max_length=14_000_000)  # 10 MB em base64
    titulo: str = Field(default="", max_length=100)
    usar_ia: bool = False  # PDF → IA → rascunho (só com IA_GERAR_ATIVIDADES ligada)


class Edicao(BaseModel):
    conteudo: dict


@rotas.get("")
def listar(professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> list[dict]:
    return biblioteca.biblioteca_do_professor(sessao, professor)


@rotas.get("/exemplo")
def exemplo(professor: Usuario = Depends(exigir_professor)) -> dict:
    return biblioteca.EXEMPLO_JSON


@rotas.get("/tipos")
def tipos(professor: Usuario = Depends(exigir_professor)) -> list[dict]:
    return biblioteca.tipos_para_o_editor()


@rotas.post("", status_code=status.HTTP_201_CREATED)
def criar_do_zero(professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    atividade = biblioteca.criar(sessao, professor)
    sessao.commit()
    return biblioteca.completa(atividade)


@rotas.post("/importar", status_code=status.HTTP_201_CREATED)
def importar(dados: Importacao, professor: Usuario = Depends(exigir_professor),
             sessao: Session = Depends(obter_sessao)) -> dict:
    try:
        conteudo = base64.b64decode(dados.conteudo_base64, validate=True)
    except (binascii.Error, ValueError) as erro:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "O arquivo chegou corrompido. Tente de novo.") from erro
    info = None
    try:
        if dados.usar_ia:
            atividade, info = biblioteca.importar_com_ia(sessao, professor, dados.nome_arquivo, conteudo, dados.titulo)
        else:
            atividade = biblioteca.importar_arquivo(sessao, professor, dados.nome_arquivo, conteudo, dados.titulo)
    except biblioteca.ImportacaoRecusada as erro:
        sessao.rollback()
        raise _recusa(erro.problemas) from erro
    except biblioteca.IaRecusada as erro:
        sessao.rollback()
        raise HTTPException(erro.status, str(erro)) from erro
    sessao.commit()
    return {**biblioteca.completa(atividade), "ia": info}


@rotas.get("/ia")
def situacao_da_ia(professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    """Se a geração por IA está ligada e quanto ainda dá para usar hoje (para a tela mostrar a opção)."""
    return biblioteca.situacao_da_ia(sessao, professor)


@rotas.get("/{atividade_id}")
def abrir(atividade_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> dict:
    return biblioteca.completa(_minha(sessao, professor, atividade_id))


@rotas.put("/{atividade_id}")
def salvar(atividade_id: int, dados: Edicao, professor: Usuario = Depends(exigir_professor),
           sessao: Session = Depends(obter_sessao)) -> dict:
    """Salva o rascunho, mesmo incompleto. A resposta traz o que ainda falta ("problemas")."""
    atividade = biblioteca.salvar(sessao, _minha(sessao, professor, atividade_id), dados.conteudo)
    sessao.commit()
    return biblioteca.completa(atividade)


@rotas.post("/{atividade_id}/pronta")
def marcar_pronta(atividade_id: int, professor: Usuario = Depends(exigir_professor),
                  sessao: Session = Depends(obter_sessao)) -> dict:
    atividade = _minha(sessao, professor, atividade_id)
    problemas = biblioteca.marcar_pronta(sessao, atividade)
    if problemas:
        raise _recusa(problemas)
    sessao.commit()
    return biblioteca.completa(atividade)


@rotas.delete("/{atividade_id}", status_code=status.HTTP_204_NO_CONTENT)
def apagar(atividade_id: int, professor: Usuario = Depends(exigir_professor), sessao: Session = Depends(obter_sessao)) -> None:
    sessao.delete(_minha(sessao, professor, atividade_id))
    sessao.commit()


@rotas.get("/{atividade_id}/json")
def baixar_json(atividade_id: int, professor: Usuario = Depends(exigir_professor),
                sessao: Session = Depends(obter_sessao)) -> Response:
    """O conteúdo no formato da importação, para guardar ou mandar para outro professor."""
    atividade = _minha(sessao, professor, atividade_id)
    import json
    return Response(json.dumps(atividade.conteudo, ensure_ascii=False, indent=2), media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="{_nome_de_arquivo(atividade.titulo, ".json")}"'})


@rotas.get("/{atividade_id}/pdf")
def baixar_pdf(atividade_id: int, professor: Usuario = Depends(exigir_professor),
               sessao: Session = Depends(obter_sessao)) -> Response:
    atividade = _minha(sessao, professor, atividade_id)
    if atividade.arquivo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Esta atividade não veio de um PDF.")
    nome = _nome_de_arquivo(re.sub(r"\.pdf$", "", atividade.arquivo_nome or "material", flags=re.IGNORECASE), ".pdf")
    return Response(atividade.arquivo, media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="{nome}"', "X-Content-Type-Options": "nosniff"})

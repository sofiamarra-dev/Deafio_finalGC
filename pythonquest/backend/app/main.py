"""Cria o app: rotas da API em /api e os arquivos do frontend no resto."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import OperationalError

from app.config import obter_configuracao
from app.diagnostico import conferir_banco
from app.rotas import arena, batalha, contas, exercicios, loja, perfil, professor, saude, trilha

log = logging.getLogger("uvicorn.error")


class FrontendSempreAtual(StaticFiles):
    """Arquivos do frontend com "no-cache": o navegador pode guardar, mas confere com o servidor (pelo ETag)
    antes de usar. Sem isso ele reaproveita JS e CSS antigos e a página não mostra as mudanças."""

    async def get_response(self, path, scope):
        resposta = await super().get_response(path, scope)
        resposta.headers["Cache-Control"] = "no-cache"
        return resposta


@asynccontextmanager
async def ciclo_de_vida(_app: FastAPI):
    for aviso in conferir_banco():
        log.warning("\n\n  >>> %s\n", aviso)
    yield


def criar_app() -> FastAPI:
    app = FastAPI(title="PythonQuest", docs_url="/api/docs", openapi_url="/api/openapi.json", lifespan=ciclo_de_vida)
    for modulo in (saude, contas, trilha, exercicios, perfil, loja, batalha, arena, professor):
        app.include_router(modulo.rotas)

    @app.exception_handler(OperationalError)
    async def banco_nao_preparado(_request: Request, erro: OperationalError):
        log.error("Erro no banco: %s", erro.orig)
        detalhe = "O banco de dados não está preparado. No terminal do servidor, rode: python -m alembic upgrade head"
        if "no such table" not in str(erro.orig) and "does not exist" not in str(erro.orig):
            detalhe = "Erro no banco de dados. Veja o terminal onde o servidor está rodando."
        return JSONResponse(status_code=503, content={"detail": detalhe})

    # O frontend vem por último para não esconder as rotas da API.
    app.mount("/", FrontendSempreAtual(directory=obter_configuracao().pasta_frontend, html=True), name="frontend")
    return app


app = criar_app()

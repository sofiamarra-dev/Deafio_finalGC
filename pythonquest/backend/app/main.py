"""Cria o app: rotas da API em /api e os arquivos do frontend no resto."""
import logging
import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
from sqlalchemy.exc import OperationalError

from app.config import obter_configuracao
from app.diagnostico import conferir_banco
import app.servicos.xp_turma  # noqa: F401  (liga o XP da turma nos ganchos das tentativas)
import app.servicos.conquistas_professor  # noqa: F401  (liga as conquistas automáticas)
from app.rotas import (arena, atividades, conquistas, batalha, contas, exercicios, integracao, loja, perfil, professor,
                       publicacoes, saude, trilha)

log = logging.getLogger("uvicorn.error")

# Aumente VERSAO_CACHE se um dia precisar mandar todos os navegadores apagarem o cache deste site de novo.
COOKIE_CACHE = "pq_cache"
VERSAO_CACHE = "1"

# Maior pedido aceito. O maior uso legítimo é importar um PDF de 10 MB, que chega em base64 (~13,4 MB).
TAMANHO_MAXIMO_PEDIDO = 16 * 1024 * 1024

# Cabeçalhos de segurança de todas as respostas.
# - CSP: só roda script deste site. 'unsafe-eval' é exigido pelo Skulpt (o Python do botão "Executar" compila para JS);
#   as fontes vêm do Google Fonts. Estilos inline são usados pelos desenhos (cores das criaturas, posições).
# - frame-ancestors 'none' / X-Frame-Options: o site não pode ser aberto dentro de outro (clickjacking).
CSP = ("default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; "
       "base-uri 'self'; form-action 'self'; frame-ancestors 'none'")
CABECALHOS_SEGURANCA = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}


class FrontendSempreAtual(StaticFiles):
    """Arquivos do frontend com "no-cache": o navegador pode guardar, mas confere com o servidor (pelo ETag)
    antes de usar. Sem isso ele reaproveita JS e CSS antigos e a página não mostra as mudanças."""

    async def get_response(self, path, scope):
        resposta = await super().get_response(path, scope)
        resposta.headers["Cache-Control"] = "no-cache"
        return resposta


def versao_do_frontend(pasta: Path) -> str:
    """Muda sempre que algum JS ou CSS muda (é a data de modificação mais recente deles)."""
    ultima = max((a.stat().st_mtime_ns for sub in ("js", "css") for a in (pasta / sub).rglob("*") if a.is_file()), default=0)
    return format(ultima // 1_000_000, "x")


def pagina_com_versao(pasta: Path) -> str:
    """O index.html com o app e os CSS carregados por /v/<versão>/... Como o endereço muda a cada edição,
    o navegador sempre baixa a versão nova, mesmo que tenha cópias antigas guardadas.
    Os outros módulos JS vêm junto, porque são importados com caminho relativo ao app.js."""
    v = versao_do_frontend(pasta)
    html = (pasta / "index.html").read_text(encoding="utf-8")
    html = html.replace('src="js/app.js"', f'src="v/{v}/js/app.js"')
    return re.sub(r'href="(css/[^"]+)"', lambda m: f'href="v/{v}/{m.group(1)}"', html)


@asynccontextmanager
async def ciclo_de_vida(_app: FastAPI):
    avisos = conferir_banco()
    for aviso in avisos:
        log.warning("\n\n  >>> %s\n", aviso)
    if not avisos:  # banco pronto: apaga os dados de turmas encerradas há mais de 6 meses (LGPD)
        try:
            from app.db import FabricaSessao
            from app.servicos.retencao import limpar_turmas_antigas
            with FabricaSessao() as sessao:
                limpas = limpar_turmas_antigas(sessao)
            if limpas:
                log.info("Retenção: dados dos alunos apagados em %d turma(s) encerrada(s) há mais de 6 meses.", len(limpas))
        except Exception:  # noqa: BLE001 - a limpeza nunca impede o servidor de ligar
            log.warning("Retenção: não consegui limpar as turmas antigas.", exc_info=True)
    yield


def criar_app() -> FastAPI:
    producao = obter_configuracao().ambiente == "producao"
    # Em produção a documentação automática da API fica desligada: ela lista todas as rotas para qualquer visitante.
    app = FastAPI(title="PythonQuest", docs_url=None if producao else "/api/docs",
                  openapi_url=None if producao else "/api/openapi.json", lifespan=ciclo_de_vida)
    for modulo in (saude, contas, trilha, exercicios, conquistas, perfil, loja, batalha, arena, professor, atividades, publicacoes, integracao):
        app.include_router(modulo.rotas)

    @app.middleware("http")
    async def protecoes(request: Request, chamar_proximo):
        """Recusa pedidos grandes demais antes de ler o corpo e põe os cabeçalhos de segurança em toda resposta."""
        tamanho = request.headers.get("content-length")
        if tamanho and (not tamanho.isdigit() or int(tamanho) > TAMANHO_MAXIMO_PEDIDO):
            return JSONResponse(status_code=413, content={"detail": "O envio é grande demais."})
        resposta = await chamar_proximo(request)
        for nome, valor in CABECALHOS_SEGURANCA.items():
            resposta.headers.setdefault(nome, valor)
        if not request.url.path.startswith("/api/docs"):  # a página de documentação carrega scripts de fora
            resposta.headers.setdefault("Content-Security-Policy", CSP)
        if producao:
            resposta.headers.setdefault("Strict-Transport-Security", "max-age=31536000")
        return resposta

    @app.middleware("http")
    async def limpar_cache_antigo(request: Request, chamar_proximo):
        """Uma vez por navegador, manda apagar o cache deste site (Clear-Site-Data). Navegadores que guardaram
        páginas antes do no-cache e das URLs com versão continuariam mostrando a versão velha; a página velha
        ainda chama a API (que nunca fica em cache), então é por ela que o aviso chega."""
        resposta = await chamar_proximo(request)
        if request.url.path.startswith("/api/") and request.cookies.get(COOKIE_CACHE) != VERSAO_CACHE:
            resposta.headers["Clear-Site-Data"] = '"cache"'
            resposta.set_cookie(COOKIE_CACHE, VERSAO_CACHE, max_age=10 * 365 * 86400, samesite="lax", path="/")
        return resposta

    @app.exception_handler(OperationalError)
    async def banco_nao_preparado(_request: Request, erro: OperationalError):
        log.error("Erro no banco: %s", erro.orig)
        detalhe = "O banco de dados não está preparado. No terminal do servidor, rode: python -m alembic upgrade head"
        if "no such table" not in str(erro.orig) and "does not exist" not in str(erro.orig):
            detalhe = "Erro no banco de dados. Veja o terminal onde o servidor está rodando."
        return JSONResponse(status_code=503, content={"detail": detalhe})

    @app.get("/", include_in_schema=False)
    @app.get("/index.html", include_in_schema=False)
    def pagina_inicial() -> HTMLResponse:
        return HTMLResponse(pagina_com_versao(obter_configuracao().pasta_frontend), headers={"Cache-Control": "no-cache"})

    @app.get("/v/{versao}/{caminho:path}", include_in_schema=False)
    def arquivo_com_versao(versao: str, caminho: str) -> FileResponse:
        """Arquivo do frontend num endereço com versão: pode ficar guardado no navegador "para sempre",
        porque qualquer mudança gera outro endereço."""
        pasta = obter_configuracao().pasta_frontend.resolve()
        alvo = (pasta / caminho).resolve()
        if not alvo.is_relative_to(pasta) or not alvo.is_file():
            raise HTTPException(404, "Arquivo não encontrado.")
        return FileResponse(alvo, headers={"Cache-Control": "public, max-age=31536000, immutable"})

    # O IP real do visitante (usado nos limites de tentativas) vem do X-Forwarded-For, mas só quando o pedido chega
    # de um proxy confiável (o Tailscale Funnel, no próprio PC). Fica aqui, e não só na linha de comando do uvicorn,
    # para valer de qualquer jeito que o servidor seja ligado. Adicionado por último, roda antes de todos.
    app.add_middleware(ProxyHeadersMiddleware, trusted_hosts=obter_configuracao().proxies_confiaveis)

    # O frontend vem por último para não esconder as rotas da API.
    app.mount("/", FrontendSempreAtual(directory=obter_configuracao().pasta_frontend, html=True), name="frontend")
    return app


app = criar_app()

"""O index.html carrega o app e os CSS por /v/<versão>/..., para o navegador nunca usar cópia velha."""
import os
import re

from app.main import versao_do_frontend


def test_pagina_aponta_para_arquivos_com_versao(cliente):
    r = cliente.get("/")
    assert r.status_code == 200 and r.headers["cache-control"] == "no-cache"
    app_js = re.search(r'src="(v/[0-9a-f]+/js/app\.js)"', r.text)
    assert app_js, "o app.js deveria vir por /v/<versão>/"
    assert re.search(r'href="v/[0-9a-f]+/css/base\.css"', r.text)
    assert 'href="css/' not in r.text

    arquivo = cliente.get("/" + app_js.group(1))
    assert arquivo.status_code == 200 and "registrarRota" in arquivo.text
    assert "immutable" in arquivo.headers["cache-control"]
    # os módulos importados pelo app.js vêm pelo mesmo caminho com versão
    versao = app_js.group(1).split("/")[1]
    assert cliente.get(f"/v/{versao}/js/paginas/conta.js").status_code == 200


def test_versao_muda_quando_um_arquivo_muda(tmp_path):
    (tmp_path / "js").mkdir()
    (tmp_path / "css").mkdir()
    arquivo = tmp_path / "js" / "app.js"
    arquivo.write_text("// 1")
    os.utime(arquivo, ns=(1_700_000_000_000_000_000, 1_700_000_000_000_000_000))
    antes = versao_do_frontend(tmp_path)
    os.utime(arquivo, ns=(1_700_000_005_000_000_000, 1_700_000_005_000_000_000))
    assert versao_do_frontend(tmp_path) != antes


def test_caminho_com_versao_nao_sai_da_pasta_do_frontend(cliente):
    assert cliente.get("/v/abc/..%2F..%2Fbackend%2F.env.exemplo").status_code == 404
    assert cliente.get("/v/abc/js/nao-existe.js").status_code == 404


def test_manda_limpar_o_cache_antigo_uma_vez_por_navegador(cliente):
    primeira = cliente.get("/api/saude")
    assert primeira.headers.get("clear-site-data") == '"cache"'
    segunda = cliente.get("/api/saude")  # o cookie já veio na primeira
    assert "clear-site-data" not in segunda.headers
    assert "clear-site-data" not in cliente.get("/").headers  # só pela API

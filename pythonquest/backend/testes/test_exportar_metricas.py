"""Exportação em CSV para a análise das métricas (app/exportar_metricas.py): sem nada que identifique o aluno."""
import csv
import random

from sqlalchemy import func, select

from app import turma_simulada
from app.exportar_metricas import exportar
from app.modelos import Envio, Matricula, Turma, Usuario

ARQUIVOS = ["alunos.csv", "exercicios.csv", "envios.csv", "progresso.csv", "salas.csv", "dicas.csv", "aberturas.csv",
            "batalhas.csv"]


def _ler(pasta, nome):
    with open(pasta / nome, encoding="utf-8", newline="") as arquivo:
        return list(csv.DictReader(arquivo))


def _simulada(fabrica):
    with fabrica() as sessao:
        turma = turma_simulada.criar(sessao)
        sessao.commit()
        return turma.id


def test_gera_todos_os_arquivos_e_o_dicionario(fabrica, tmp_path):
    turma_id = _simulada(fabrica)
    with fabrica() as sessao:
        contagem = exportar(sessao, tmp_path, turma_id)
        envios = sessao.scalar(select(func.count()).select_from(Envio).join(Matricula, Matricula.aluno_id == Envio.aluno_id)
                               .where(Matricula.turma_id == turma_id))
    assert set(contagem) == set(ARQUIVOS)
    assert (tmp_path / "DICIONARIO.md").exists()
    assert contagem["alunos.csv"] == 20 and contagem["envios.csv"] == envios
    for nome in ARQUIVOS:
        assert (tmp_path / nome).exists()


def test_nada_identifica_o_aluno(fabrica, tmp_path):
    turma_id = _simulada(fabrica)
    with fabrica() as sessao:
        exportar(sessao, tmp_path, turma_id)
        alunos = sessao.scalars(select(Usuario).join(Matricula, Matricula.aluno_id == Usuario.id)
                                .where(Matricula.turma_id == turma_id)).all()
        proibidos = {a.email for a in alunos} | {a.nome for a in alunos} | {a.apelido for a in alunos if a.apelido}
    tudo = "".join((tmp_path / nome).read_text(encoding="utf-8") for nome in ARQUIVOS)
    for texto in proibidos:
        assert texto not in tudo
    assert turma_simulada.RESPOSTA not in tudo  # o código enviado não sai
    assert "@" not in tudo
    codigos = {linha["aluno"] for linha in _ler(tmp_path, "alunos.csv")}
    assert codigos == {f"A{n:02d}" for n in range(1, 21)}


def test_codigos_mudam_a_cada_exportacao(fabrica, tmp_path):
    turma_id = _simulada(fabrica)
    with fabrica() as sessao:
        exportar(sessao, tmp_path / "um", turma_id, random.Random(1))
        exportar(sessao, tmp_path / "dois", turma_id, random.Random(2))
    um = {l["aluno"]: l["xp"] for l in _ler(tmp_path / "um", "alunos.csv")}
    dois = {l["aluno"]: l["xp"] for l in _ler(tmp_path / "dois", "alunos.csv")}
    assert sorted(um.values()) == sorted(dois.values())  # os mesmos alunos...
    assert um != dois                                    # ...com outros códigos


def test_envios_batem_com_o_aluno(fabrica, tmp_path):
    """O XP de cada aluno em alunos.csv é a soma do xp_ganho dele em envios.csv, e a tentativa conta em ordem."""
    turma_id = _simulada(fabrica)
    with fabrica() as sessao:
        exportar(sessao, tmp_path, turma_id)
    envios = _ler(tmp_path, "envios.csv")
    soma = {}
    for e in envios:
        soma[e["aluno"]] = soma.get(e["aluno"], 0) + int(e["xp_ganho"])
    for aluno in _ler(tmp_path, "alunos.csv"):
        assert int(aluno["xp"]) == soma.get(aluno["aluno"], 0)
    vistos = {}
    for e in envios:
        chave = (e["aluno"], e["exercicio"])
        vistos[chave] = vistos.get(chave, 0) + 1
        assert int(e["tentativa"]) == vistos[chave]


def test_sem_turma_exporta_todos_os_alunos(fabrica, tmp_path):
    _simulada(fabrica)
    with fabrica() as sessao:
        total = sessao.scalar(select(func.count()).select_from(Usuario).where(Usuario.papel == "aluno"))
        turmas = sessao.scalar(select(func.count()).select_from(Turma))
        contagem = exportar(sessao, tmp_path)
    assert contagem["alunos.csv"] == total
    assert {l["turma"] for l in _ler(tmp_path, "alunos.csv")} <= {f"T{n:02d}" for n in range(1, turmas + 1)} | {""}


def test_banco_vazio_gera_arquivos_so_com_o_cabecalho(fabrica, tmp_path):
    with fabrica() as sessao:
        contagem = exportar(sessao, tmp_path)
    assert contagem["alunos.csv"] == 0 and contagem["envios.csv"] == 0
    assert (tmp_path / "envios.csv").read_text(encoding="utf-8").startswith("envio,aluno,exercicio")

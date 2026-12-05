"""Retenção (LGPD): 6 meses depois de encerrada, a turma perde os dados dos alunos; a conta e a trilha deles ficam."""
from datetime import timedelta

from sqlalchemy import func, select

from app.modelos import (ConquistaDada, Matricula, Publicacao, SituacaoNaPublicacao, Turma, Usuario, Verificacao,
                         XpDaTurma)
from app.modelos.tempo import agora
from app.servicos.retencao import DIAS_RETENCAO, limpar_turmas_antigas
from testes.test_xp_turma import QUATRO, _cenario, _v


def _contar(fabrica, modelo, *condicoes):
    with fabrica() as s:
        return s.scalar(select(func.count()).select_from(modelo).where(*condicoes))


def _encerrada_ha(fabrica, dias):
    with fabrica() as s:
        s.get(Turma, 1).encerrada_em = agora() - timedelta(days=dias)
        s.commit()


def _turma_com_respostas(fabrica):
    prof, ana, pub, ids, resp, _ = _cenario(QUATRO, {})
    _v(ana, pub, ids, resp, "A")
    _v(ana, pub, ids, resp, "B", certa=False)
    assert _contar(fabrica, Verificacao) and _contar(fabrica, XpDaTurma) and _contar(fabrica, Matricula)
    return prof, ana


def test_turma_encerrada_ha_menos_de_6_meses_continua_com_tudo(fabrica):
    _turma_com_respostas(fabrica)
    _encerrada_ha(fabrica, DIAS_RETENCAO - 1)
    with fabrica() as s:
        assert limpar_turmas_antigas(s) == []
    assert _contar(fabrica, Verificacao) and _contar(fabrica, Matricula)


def test_turma_aberta_nunca_e_limpa(fabrica):
    _turma_com_respostas(fabrica)
    with fabrica() as s:
        assert limpar_turmas_antigas(s, hoje=agora() + timedelta(days=3650)) == []
    assert _contar(fabrica, Verificacao)


def test_depois_de_6_meses_apaga_os_dados_dos_alunos_da_turma(fabrica):
    prof, ana = _turma_com_respostas(fabrica)
    _encerrada_ha(fabrica, DIAS_RETENCAO + 1)
    with fabrica() as s:
        assert limpar_turmas_antigas(s) == [1]
    for modelo in (Verificacao, SituacaoNaPublicacao, XpDaTurma, Matricula):
        assert _contar(fabrica, modelo) == 0, modelo.__tablename__
    # fica: a publicação (do professor), a conta do aluno e o login dele
    assert _contar(fabrica, Publicacao) == 1
    assert _contar(fabrica, Usuario, Usuario.email == "ana@x.com") == 1
    assert ana.get("/api/contas/eu").status_code == 200
    # o professor vê a turma marcada como "dados apagados", sem alunos
    turma = next(t for t in prof.get("/api/professor/turmas").json() if t["id"] == 1)
    assert turma["dados_apagados"] is True and turma["alunos"] == 0
    # rodar de novo não quebra nada
    with fabrica() as s:
        assert limpar_turmas_antigas(s) == [1]


def test_conquista_dada_fica_com_o_aluno(fabrica):
    from testes.test_conquistas_professor import _conquista, _dar
    prof, ana = _turma_com_respostas(fabrica)
    c = _conquista(prof)
    ana_id = ana.get("/api/contas/eu").json()["id"]
    assert _dar(prof, ana_id, c["id"]).status_code == 201
    _encerrada_ha(fabrica, DIAS_RETENCAO + 1)
    with fabrica() as s:
        limpar_turmas_antigas(s)
    assert _contar(fabrica, ConquistaDada) == 1

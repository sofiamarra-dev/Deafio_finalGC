"""Turma simulada (app/turma_simulada.py): 20 alunos falsos para desenvolver o n8n e a análise das métricas."""
from datetime import datetime, timedelta

import pytest
from sqlalchemy import func, select

from app import turma_simulada
from app.modelos import Envio, Exercicio, Matricula, ProgressoExercicio, ProgressoModulo, Turma, Usuario
from app.servicos.jogador import calcular_xp
from app.servicos.painel import painel_da_turma

FIM = datetime(2026, 12, 5, 18, 0)


def _criar(fabrica, **extra):
    with fabrica() as sessao:
        turma = turma_simulada.criar(sessao, fim=FIM, **extra)
        sessao.commit()
        return turma.id


def _alunos(sessao, turma_id):
    return list(sessao.scalars(select(Matricula.aluno_id).where(Matricula.turma_id == turma_id)))


def test_cria_20_alunos_na_turma_do_professor_de_teste(fabrica):
    turma_id = _criar(fabrica)
    with fabrica() as sessao:
        turma = sessao.get(Turma, turma_id)
        assert turma.codigo_convite == "SIMULA"
        assert sessao.get(Usuario, turma.professor_id).email == "professor@teste.com"
        alunos = _alunos(sessao, turma_id)
        assert len(alunos) == 20
        emails = set(sessao.scalars(select(Usuario.email).where(Usuario.id.in_(alunos))))
        assert emails == {f"simulado{n:02d}@teste.com" for n in range(1, 21)}
        assert sessao.scalar(select(func.count()).select_from(Envio).where(Envio.aluno_id.in_(alunos))) > 300


def test_envios_ficam_dentro_das_semanas_simuladas(fabrica):
    turma_id = _criar(fabrica, semanas=3)
    with fabrica() as sessao:
        alunos = _alunos(sessao, turma_id)
        primeiro, ultimo = sessao.execute(select(func.min(Envio.criado_em), func.max(Envio.criado_em))
                                          .where(Envio.aluno_id.in_(alunos))).one()
        assert ultimo <= FIM
        assert primeiro >= FIM - timedelta(weeks=3, days=1)


def test_xp_segue_a_regra_do_servidor(fabrica):
    """Só o primeiro acerto de cada exercício dá XP, e o valor é o de calcular_xp (com o bônus da sala, se concluiu)."""
    turma_id = _criar(fabrica)
    with fabrica() as sessao:
        for aluno_id in _alunos(sessao, turma_id):
            com_xp = sessao.scalars(select(Envio).where(Envio.aluno_id == aluno_id, Envio.xp_ganho > 0)).all()
            assert all(e.correto for e in com_xp)
            assert len({e.exercicio_id for e in com_xp}) == len(com_xp)  # um por exercício
            for envio in com_xp:
                ex = sessao.get(Exercicio, envio.exercicio_id)
                progresso = sessao.scalar(select(ProgressoExercicio).where(
                    ProgressoExercicio.aluno_id == aluno_id, ProgressoExercicio.exercicio_id == ex.id))
                sala = sessao.scalar(select(ProgressoModulo).where(ProgressoModulo.aluno_id == aluno_id,
                                                                    ProgressoModulo.modulo_id == ex.modulo_id))
                fechou_a_sala = sala is not None and sala.concluido_em == envio.criado_em
                esperado = calcular_xp(ex.xp_base, progresso.tentativas_ate_acertar, envio.dicas_vistas, fechou_a_sala)
                assert envio.xp_ganho == esperado.total


def test_turma_tem_perfis_diferentes(fabrica):
    """Tem quem terminou as salas, quem está no meio e quem parou cedo: senão o painel e a análise não mostram nada."""
    turma_id = _criar(fabrica)
    with fabrica() as sessao:
        concluidos = [sessao.scalar(select(func.count()).select_from(ProgressoExercicio).where(
            ProgressoExercicio.aluno_id == a, ProgressoExercicio.concluido_em.is_not(None))) for a in _alunos(sessao, turma_id)]
        assert min(concluidos) < 10 < max(concluidos)
        parados = sessao.scalar(select(func.count()).select_from(Usuario).where(
            Usuario.email.like("simulado%"), Usuario.ultimo_acesso_em < FIM - timedelta(days=7)))
        assert parados >= 2


def test_mesma_semente_gera_a_mesma_turma(fabrica):
    def resumo():
        with fabrica() as sessao:
            alunos = _alunos(sessao, sessao.scalar(select(Turma.id).where(Turma.codigo_convite == "SIMULA")))
            return sorted(sessao.execute(select(Envio.correto, Envio.tipo_erro, Envio.xp_ganho)
                                         .where(Envio.aluno_id.in_(alunos))).all(), key=str)
    _criar(fabrica, semente=7)
    antes = resumo()
    with fabrica() as sessao:
        turma_simulada.apagar(sessao)
        sessao.commit()
    _criar(fabrica, semente=7)
    assert resumo() == antes


def test_nao_cria_duas_vezes_e_apagar_tira_tudo(fabrica):
    _criar(fabrica)
    with pytest.raises(SystemExit):
        _criar(fabrica)
    with fabrica() as sessao:
        assert turma_simulada.apagar(sessao) == 20
        sessao.commit()
    with fabrica() as sessao:
        assert sessao.scalar(select(Turma).where(Turma.codigo_convite == "SIMULA")) is None
        assert sessao.scalar(select(func.count()).select_from(Usuario).where(Usuario.email.like("simulado%"))) == 0
        assert sessao.scalar(select(func.count()).select_from(Envio)) == 0
        # o professor de teste continua (ele não é da simulação)
        assert sessao.scalar(select(Usuario).where(Usuario.email == "professor@teste.com")) is not None


def test_painel_do_professor_funciona_com_a_turma_simulada(fabrica):
    turma_id = _criar(fabrica)
    with fabrica() as sessao:
        painel = painel_da_turma(sessao, turma_id)
    assert painel  # monta sem erro e com dados


def test_recusa_fora_do_desenvolvimento(monkeypatch):
    class Producao:
        ambiente = "producao"
    monkeypatch.setattr(turma_simulada, "obter_configuracao", lambda: Producao())
    with pytest.raises(SystemExit):
        turma_simulada.main()

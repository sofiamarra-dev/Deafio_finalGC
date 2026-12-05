"""Rotas para o n8n (/api/integracao): protegidas por token e só com nomes e números."""
from datetime import timedelta

import pytest
from sqlalchemy import select

from app import turma_simulada
from app.config import Configuracao
from app.modelos import Matricula, Turma, Usuario
from app.modelos.publicacoes import ItemPublicacao, Publicacao, Verificacao
from app.modelos.tempo import agora
from app.rotas import integracao

TOKEN = "t" * 40
CABECALHO = {"Authorization": f"Bearer {TOKEN}"}


@pytest.fixture()
def com_token(monkeypatch):
    def ligar(token=TOKEN, ambiente="desenvolvimento"):
        config = Configuracao(integracao_token=token, ambiente=ambiente)
        monkeypatch.setattr(integracao, "obter_configuracao", lambda: config)
    ligar()
    return ligar


@pytest.fixture()
def simulada(fabrica):
    with fabrica() as sessao:
        turma = turma_simulada.criar(sessao)
        sessao.commit()
        return turma.id


def test_sem_token_no_env_a_integracao_fica_desligada(cliente, com_token):
    com_token("")
    assert cliente.get("/api/integracao/turmas", headers=CABECALHO).status_code == 503


def test_token_errado_ou_faltando_e_recusado(cliente, com_token):
    assert cliente.get("/api/integracao/turmas").status_code == 401
    assert cliente.get("/api/integracao/turmas", headers={"Authorization": "Bearer errado"}).status_code == 401
    assert cliente.get("/api/integracao/turmas", headers=CABECALHO).status_code == 200


def test_em_producao_token_curto_nao_vale(cliente, com_token):
    com_token("curto-demais", ambiente="producao")
    assert cliente.get("/api/integracao/turmas", headers={"Authorization": "Bearer curto-demais"}).status_code == 503


def test_login_de_professor_nao_abre_a_integracao(cliente, com_token):
    """A rota é só para o token: a sessão de um professor logado no site não basta."""
    assert cliente.post("/api/contas/entrar", json={"email": "prof@escola.br", "senha": "senha-prof"}).status_code == 200
    assert cliente.get("/api/integracao/turmas").status_code == 401


def test_lista_turmas_com_o_professor(cliente, com_token, simulada):
    turmas = cliente.get("/api/integracao/turmas", headers=CABECALHO).json()
    simulada_ = next(t for t in turmas if t["id"] == simulada)
    assert simulada_["alunos"] == 20
    assert simulada_["professor"]["email"] == "professor@teste.com"


def test_resumo_da_turma(cliente, com_token, simulada):
    resposta = cliente.get(f"/api/integracao/turmas/{simulada}/resumo", headers=CABECALHO)
    assert resposta.status_code == 200
    dados = resposta.json()
    assert dados["alunos"] == 20 and dados["periodo"]["dias"] == 7
    assert dados["professor"]["email"] == "professor@teste.com"
    assert dados["parados"], "a turma simulada tem alunos que desistiram"
    assert all(p["dias_sem_estudar"] is None or p["dias_sem_estudar"] >= 7 for p in dados["parados"])
    assert [s["ordem"] for s in dados["salas"]] == sorted(s["ordem"] for s in dados["salas"])
    assert dados["erros_comuns_no_periodo"] or dados["envios_no_periodo"] == 0


def test_resumo_nao_mostra_email_de_aluno_nem_codigo(cliente, com_token, simulada):
    texto = cliente.get(f"/api/integracao/turmas/{simulada}/resumo?dias=30", headers=CABECALHO).text
    assert "simulado01@teste.com" not in texto and "@teste.com" in texto  # só o e-mail do professor
    assert turma_simulada.RESPOSTA not in texto


def test_resumo_de_turma_que_nao_existe(cliente, com_token):
    assert cliente.get("/api/integracao/turmas/999/resumo", headers=CABECALHO).status_code == 404


def test_prazos_mostra_quem_ainda_nao_respondeu(cliente, com_token, fabrica):
    with fabrica() as sessao:
        turma = sessao.scalar(select(Turma).where(Turma.codigo_convite == "ABC234"))
        alunos = []
        for nome in ("Ana", "Beto"):
            aluno = Usuario(nome=nome, email=f"{nome.lower()}@x.com", senha_hash="x", papel="aluno")
            sessao.add(aluno)
            sessao.flush()
            sessao.add(Matricula(aluno_id=aluno.id, turma_id=turma.id))
            alunos.append(aluno)
        momento = agora()
        perto = Publicacao(turma_id=turma.id, professor_id=turma.professor_id, titulo="Lista 1",
                           abre_em=momento - timedelta(days=1), fecha_em=momento + timedelta(hours=20))
        longe = Publicacao(turma_id=turma.id, professor_id=turma.professor_id, titulo="Lista 2",
                           abre_em=momento - timedelta(days=1), fecha_em=momento + timedelta(days=10))
        sessao.add_all([perto, longe])
        sessao.flush()
        item = ItemPublicacao(publicacao_id=perto.id, chave="q1", ordem=1, dados={})
        sessao.add(item)
        sessao.flush()
        sessao.add(Verificacao(publicacao_id=perto.id, item_id=item.id, aluno_id=alunos[0].id, versao=1, correto=True))
        sessao.commit()

    prazos = cliente.get("/api/integracao/prazos", headers=CABECALHO).json()
    assert [p["titulo"] for p in prazos] == ["Lista 1"]
    assert prazos[0]["responderam"] == 1 and prazos[0]["faltam"] == ["Beto"]
    assert prazos[0]["professor"]["email"] == "prof@escola.br"
    assert 19 <= prazos[0]["horas_restantes"] <= 20
    assert [p["titulo"] for p in cliente.get("/api/integracao/prazos?horas=300", headers=CABECALHO).json()] == ["Lista 1", "Lista 2"]

"""Login mais fácil de testar: motivo do erro em desenvolvimento, mensagem genérica em produção e contas de teste."""
import pytest
from sqlalchemy import select

from app import contas_teste
from app.config import obter_configuracao
from app.modelos import Matricula, Turma, Usuario
from app.servicos import senhas


@pytest.fixture()
def producao(monkeypatch):
    monkeypatch.setattr(obter_configuracao(), "ambiente", "producao")


def entrar(cliente, email, senha):
    return cliente.post("/api/contas/entrar", json={"email": email, "senha": senha})


def test_em_desenvolvimento_diz_se_o_email_nao_existe(cliente):
    resposta = entrar(cliente, "ninguem@escola.br", "qualquer-senha")
    assert resposta.status_code == 401
    assert "Não existe conta com esse e-mail" in resposta.json()["detail"]


def test_em_desenvolvimento_diz_que_a_senha_esta_errada(cliente):
    resposta = entrar(cliente, "prof@escola.br", "senha-errada")
    assert resposta.status_code == 401
    assert resposta.json()["detail"].startswith("Senha errada")
    assert "app.trocar_senha prof@escola.br" in resposta.json()["detail"]


def test_em_producao_a_mensagem_e_a_mesma_nos_dois_casos(cliente, producao):
    sem_conta = entrar(cliente, "ninguem@escola.br", "qualquer-senha").json()["detail"]
    senha_errada = entrar(cliente, "prof@escola.br", "senha-errada").json()["detail"]
    assert sem_conta == senha_errada == "E-mail ou senha incorretos."


def test_entrar_de_novo_depois_de_criar_a_conta(cliente):
    """A conta criada continua entrando com a mesma senha, mesmo sem o cookie da sessão (como depois de reiniciar)."""
    assert cliente.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, "nome": "Bia", "email": "Bia@Escola.br",
                                                      "senha": "senha-da-bia"}).status_code == 201
    cliente.cookies.clear()
    assert entrar(cliente, " bia@escola.br ", "senha-da-bia").status_code == 200


def test_contas_teste_criadas_consertadas_e_mostradas(cliente, fabrica):
    assert cliente.get("/api/contas/teste").json() == []      # ainda não existem: a tela não mostra nada
    with fabrica() as sessao:
        assert contas_teste.preparar(sessao)                  # cria tudo
        assert contas_teste.preparar(sessao) == []            # na segunda vez não há nada a fazer
        aluno = sessao.scalar(select(Usuario).where(Usuario.email == "aluno@teste.com"))
        aluno.senha_hash = senhas.gerar_hash("outra-senha-qualquer")
        sessao.commit()
        assert contas_teste.preparar(sessao) == ["senha voltou a ser a de teste: aluno@teste.com"]
        turma = sessao.scalar(select(Turma).where(Turma.codigo_convite == contas_teste.CODIGO_TURMA_TESTE))
        assert sessao.scalar(select(Matricula).where(Matricula.aluno_id == aluno.id, Matricula.turma_id == turma.id))

    lista = cliente.get("/api/contas/teste").json()
    assert [c["papel"] for c in lista] == ["aluno", "professor"]
    for conta in lista:
        resposta = entrar(cliente, conta["email"], conta["senha"])
        assert resposta.status_code == 200 and resposta.json()["papel"] == conta["papel"]


def test_contas_teste_nao_aparecem_em_producao(cliente, fabrica, producao):
    with fabrica() as sessao:
        contas_teste.preparar(sessao)
    assert cliente.get("/api/contas/teste").json() == []

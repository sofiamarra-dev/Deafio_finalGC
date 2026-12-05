from fastapi.testclient import TestClient

from app.main import app
from testes.test_trilha_e_permissoes import _resolver
import random

from app.modelos import Usuario
from app.servicos.criatura import ORDEM, sortear_especie
from testes.test_trilha_e_permissoes import OBRIGATORIOS_MODULO_1


def test_sorteio_deixa_a_turma_variada(fabrica):
    """Numa sala cheia, cada ovo sorteia entre as espécies que menos aparecem: as cinco saem quase iguais."""
    with fabrica() as sessao:
        alunos = [Usuario(nome=f"Aluno {i}", email=f"a{i}@x.com", senha_hash="x", papel="aluno") for i in range(23)]
        sessao.add_all(alunos)
        sessao.flush()
        sorteio = random.Random(7)
        for aluno in alunos:
            aluno.criatura = sortear_especie(sessao, aluno.id, sorteio)
            sessao.flush()
        contagem = [sum(a.criatura == e for a in alunos) for e in ORDEM]
        assert set(contagem) <= {4, 5} and sum(contagem) == 23   # 23 alunos: 5, 5, 5, 4, 4


def test_sorteio_e_aleatorio(fabrica):
    """Sem colegas com criatura, qualquer uma das cinco pode sair."""
    with fabrica() as sessao:
        aluno = Usuario(nome="Solo", email="solo@x.com", senha_hash="x", papel="aluno")
        sessao.add(aluno)
        sessao.flush()
        saiu = {sortear_especie(sessao, aluno.id, random.Random(semente)) for semente in range(40)}
        assert saiu == set(ORDEM)


def test_ovo_e_surpresa_ate_chocar(aluno):
    criatura = aluno.get("/api/perfil").json()["criatura"]
    assert criatura["situacao"] == "ovo" and criatura["especie"] is None
    for exercicio_id in OBRIGATORIOS_MODULO_1[:3]:
        _resolver(aluno, exercicio_id)
    assert aluno.get("/api/perfil").json()["criatura"]["situacao"] == "ovo"   # estudar não revela nada antes de chocar
    for exercicio_id in OBRIGATORIOS_MODULO_1[3:]:
        _resolver(aluno, exercicio_id)
    nasceu = aluno.get("/api/perfil").json()["criatura"]
    assert nasceu["situacao"] == "nasceu" and nasceu["especie"] in ORDEM
    # a espécie fica gravada: não muda a cada visita
    assert all(aluno.get("/api/trilha").json()["criatura"]["especie"] == nasceu["especie"] for _ in range(3))


def test_criatura_nao_troca_de_cor(aluno):
    """A troca de cor saiu do jogo: toda criatura aparece com as cores do desenho e o pedido de cor é ignorado."""
    perfil = aluno.get("/api/perfil").json()
    assert "pintura" not in perfil and "cores" not in perfil
    depois = aluno.patch("/api/perfil", json={"apelido": "Bibi", "cor": "roxo"}).json()
    assert depois["nome_exibido"] == "Bibi" and depois["cor"] == perfil["cor"]  # o apelido muda, a cor não
    assert "pintura" not in aluno.get("/api/contas/eu").json()


def test_ovo_da_turma_racha_com_a_media_de_salas(cliente, fabrica):
    def novo(nome, email):
        c = TestClient(app)
        assert c.post("/api/contas/cadastro", json={"aceite_dados": True, "responsavel_ciente": True, "nome": nome, "email": email, "senha": "12345678",
                                                    "codigo_turma": "ABC234"}).status_code == 201
        return c
    ana, caio = novo("Ana Souza", "ana@x.com"), novo("Caio Lima", "caio@x.com")
    from testes.test_trilha_e_permissoes import OBRIGATORIOS_MODULO_1 as obrigatorios
    for exercicio_id in obrigatorios:
        _resolver(ana, exercicio_id)
    ovo = ana.get("/api/trilha").json()["ovos_turma"][0]
    assert ovo["alunos"] == 2 and ovo["salas"] == 1 and ovo["estagio"] == 0 and ovo["salas_para_proximo"] == 1
    for exercicio_id in obrigatorios:
        _resolver(caio, exercicio_id)
    ovo = caio.get("/api/ranking?escopo=turma").json()["ovos_turma"][0]
    assert ovo["estagio"] == 1 and ovo["especie"] in ORDEM
    especies = {v["especie"] for v in ovo["votos"]}
    assert len(especies) == 2   # na mesma turma, o sorteio evita repetir enquanto houver espécie sobrando

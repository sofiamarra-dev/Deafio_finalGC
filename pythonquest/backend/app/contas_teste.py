"""Contas de teste para desenvolver e apresentar sem precisar lembrar senha nenhuma.

    python -m app.contas_teste

Cria (ou conserta) um aluno e um professor com a senha abaixo, e uma turma do professor com o aluno dentro.
Pode rodar quantas vezes quiser: se alguém trocou a senha de uma conta de teste, ela volta a ser a de baixo.
O rodar/windows.bat e o rodar/mac.command já rodam este comando. Em produção (AMBIENTE=producao) ele se recusa,
e o site não mostra as contas de teste."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import obter_configuracao
from app.modelos import Matricula, Turma, Usuario
from app.servicos import senhas

SENHA_TESTE = "teste1234"
CODIGO_TURMA_TESTE = "TESTE2"
CONTAS_TESTE = [
    {"papel": "aluno", "nome": "Aluno Teste", "email": "aluno@teste.com"},
    {"papel": "professor", "nome": "Professor Teste", "email": "professor@teste.com"},
]


def contas_disponiveis(sessao: Session) -> list[dict]:
    """As contas de teste que existem neste banco (o site só mostra os botões delas em desenvolvimento)."""
    if obter_configuracao().ambiente != "desenvolvimento":
        return []
    emails = {c["email"] for c in CONTAS_TESTE}
    existentes = set(sessao.scalars(select(Usuario.email).where(Usuario.email.in_(emails))))
    return [{**c, "senha": SENHA_TESTE} for c in CONTAS_TESTE if c["email"] in existentes]


def preparar(sessao: Session) -> list[str]:
    """Cria ou conserta as contas de teste. Devolve o que fez, para mostrar no terminal."""
    feito = []
    usuarios = {}
    for conta in CONTAS_TESTE:
        usuario = sessao.scalar(select(Usuario).where(Usuario.email == conta["email"]))
        if usuario is None:
            usuario = Usuario(nome=conta["nome"], email=conta["email"], papel=conta["papel"],
                              senha_hash=senhas.gerar_hash(SENHA_TESTE))
            sessao.add(usuario)
            sessao.flush()
            feito.append(f"criada: {conta['email']}")
        else:
            if usuario.papel != conta["papel"]:
                raise SystemExit(f"{conta['email']} já existe e não é {conta['papel']}. Apague essa conta ou use outro banco.")
            if not senhas.conferir(SENHA_TESTE, usuario.senha_hash):
                usuario.senha_hash = senhas.gerar_hash(SENHA_TESTE)
                feito.append(f"senha voltou a ser a de teste: {conta['email']}")
        usuarios[conta["papel"]] = usuario

    turma = sessao.scalar(select(Turma).where(Turma.codigo_convite == CODIGO_TURMA_TESTE))
    if turma is None:
        turma = Turma(nome="Turma de teste", codigo_convite=CODIGO_TURMA_TESTE, professor_id=usuarios["professor"].id)
        sessao.add(turma)
        sessao.flush()
        feito.append(f"turma criada: {turma.nome} (código {CODIGO_TURMA_TESTE})")
    aluno = usuarios["aluno"]
    # só põe o aluno de teste na turma de teste se ele não estiver em nenhuma turma (um aluno, uma turma)
    from app.servicos.turmas import matricular, turma_do_aluno
    if turma_do_aluno(sessao, aluno.id) is None and turma.encerrada_em is None:
        matricular(sessao, aluno.id, turma)
    sessao.commit()
    return feito


def main() -> None:
    if obter_configuracao().ambiente != "desenvolvimento":
        raise SystemExit("Contas de teste só existem em desenvolvimento (AMBIENTE=desenvolvimento no .env).")
    from app.db import FabricaSessao
    with FabricaSessao() as sessao:
        for linha in preparar(sessao):
            print(f"    {linha}")
    print(f"    Contas de teste (senha {SENHA_TESTE}): " + ", ".join(c["email"] for c in CONTAS_TESTE))


if __name__ == "__main__":
    main()

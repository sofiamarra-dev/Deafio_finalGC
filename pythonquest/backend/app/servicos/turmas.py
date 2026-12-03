"""Criação de turmas com código de convite único."""
import secrets

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modelos import Turma

LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sem 0/O e 1/I, que confundem


def gerar_codigo() -> str:
    return "".join(secrets.choice(LETRAS) for _ in range(6))


def criar_turma(sessao: Session, professor_id: int, nome: str) -> Turma:
    codigo = gerar_codigo()
    while sessao.scalar(select(Turma).where(Turma.codigo_convite == codigo)):
        codigo = gerar_codigo()
    turma = Turma(nome=nome, codigo_convite=codigo, professor_id=professor_id)
    sessao.add(turma)
    sessao.flush()
    return turma


# ---------- Uma turma por aluno (MVP) ----------
# A "turma do aluno" é a matrícula numa turma que não foi encerrada. A matrícula numa turma encerrada continua no
# banco (o painel dela não perde a história), mas não prende o aluno: ele pode entrar em outra.

class RegraDeTurma(Exception):
    """Pedido recusado por uma regra de turma. A mensagem vai para a tela."""


def turma_do_aluno(sessao: Session, aluno_id: int) -> Turma | None:
    from app.modelos import Matricula
    return sessao.scalar(select(Turma).join(Matricula, Matricula.turma_id == Turma.id)
                         .where(Matricula.aluno_id == aluno_id, Turma.encerrada_em.is_(None))
                         .order_by(Matricula.entrou_em.desc()).limit(1))


def ids_da_turma_do_aluno(sessao: Session, aluno_id: int) -> list[int]:
    """[id da turma ativa do aluno], ou [] sem turma. Lista para quem antes aceitava várias turmas."""
    turma = turma_do_aluno(sessao, aluno_id)
    return [turma.id] if turma else []


def alunos_da_turma(sessao: Session, turma_id: int) -> list[int]:
    from app.modelos import Matricula
    return list(sessao.scalars(select(Matricula.aluno_id).where(Matricula.turma_id == turma_id)))


def matricular(sessao: Session, aluno_id: int, turma: Turma) -> None:
    """Põe o aluno na turma. Recusa turma encerrada e aluno que já está em outra turma ativa."""
    from app.modelos import Matricula
    if turma.encerrada_em is not None:
        raise RegraDeTurma("Essa turma foi encerrada. Peça ao professor o código da turma nova.")
    atual = turma_do_aluno(sessao, aluno_id)
    if atual is not None and atual.id == turma.id:
        return
    if atual is not None:
        raise RegraDeTurma(f"Você já está na turma {atual.nome}. Para entrar em outra, peça ao professor para te tirar dela.")
    antiga = sessao.scalar(select(Matricula).where(Matricula.aluno_id == aluno_id, Matricula.turma_id == turma.id))
    if antiga is None:
        sessao.add(Matricula(aluno_id=aluno_id, turma_id=turma.id))
    sessao.flush()


def tirar_da_turma(sessao: Session, turma: Turma, aluno_id: int) -> bool:
    """O professor tira o aluno. Devolve False se ele não estava na turma."""
    from app.modelos import Matricula
    matricula = sessao.scalar(select(Matricula).where(Matricula.aluno_id == aluno_id, Matricula.turma_id == turma.id))
    if matricula is None:
        return False
    sessao.delete(matricula)
    sessao.flush()
    return True


def encerrar_turma(sessao: Session, turma: Turma) -> None:
    from app.modelos.tempo import agora
    if turma.encerrada_em is None:
        turma.encerrada_em = agora()
        sessao.flush()


def turma_do_professor(sessao: Session, professor_id: int, turma_id: int) -> Turma | None:
    """A turma, se for deste professor. Turma de outro professor e turma que não existe dão o mesmo None."""
    turma = sessao.get(Turma, turma_id)
    return turma if turma is not None and turma.professor_id == professor_id else None

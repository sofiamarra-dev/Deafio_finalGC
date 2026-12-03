"""Conquistas do professor (PAINEL-PROFESSOR.md, seção 11). Separadas das 7 conquistas do sistema: não dão bytes,
não liberam títulos e não entram na contagem "x de 7"."""
from datetime import datetime

from sqlalchemy import ForeignKey, LargeBinary, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.modelos.tempo import agora


class ConquistaProfessor(Base):
    """Fica na biblioteca do professor e vale para todas as turmas dele."""
    __tablename__ = "conquistas_professor"

    id: Mapped[int] = mapped_column(primary_key=True)
    professor_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    nome: Mapped[str] = mapped_column(String(60))
    descricao: Mapped[str] = mapped_column(String(200), default="")
    imagem: Mapped[bytes | None] = mapped_column(LargeBinary)       # PNG, JPG, GIF ou WebP, conferido pelo conteúdo
    imagem_tipo: Mapped[str | None] = mapped_column(String(20))     # image/png, image/jpeg...
    imagem_nome: Mapped[str | None] = mapped_column(String(40))     # nome gerado pelo servidor
    arquivada_em: Mapped[datetime | None]
    criada_em: Mapped[datetime] = mapped_column(default=agora)


class ConquistaNaTurma(Base):
    """Quais conquistas da biblioteca estão ativas numa turma."""
    __tablename__ = "conquistas_na_turma"
    __table_args__ = (UniqueConstraint("conquista_id", "turma_id", name="uq_conquista_turma"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    conquista_id: Mapped[int] = mapped_column(ForeignKey("conquistas_professor.id", ondelete="CASCADE"), index=True)
    turma_id: Mapped[int] = mapped_column(ForeignKey("turmas.id", ondelete="CASCADE"), index=True)


class ConquistaDada(Base):
    """Um aluno ganhou uma conquista (uma vez só). `publicacao_id` preenchido = dada automaticamente por ela."""
    __tablename__ = "conquistas_dadas"
    __table_args__ = (UniqueConstraint("conquista_id", "aluno_id", name="uq_conquista_uma_vez"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    conquista_id: Mapped[int] = mapped_column(ForeignKey("conquistas_professor.id", ondelete="CASCADE"), index=True)
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    turma_id: Mapped[int] = mapped_column(ForeignKey("turmas.id", ondelete="CASCADE"), index=True)
    publicacao_id: Mapped[int | None] = mapped_column(ForeignKey("publicacoes.id", ondelete="SET NULL"), index=True)
    em_destaque: Mapped[bool] = mapped_column(default=False)  # o aluno escolhe até 3 para mostrar no perfil
    dada_em: Mapped[datetime] = mapped_column(default=agora)

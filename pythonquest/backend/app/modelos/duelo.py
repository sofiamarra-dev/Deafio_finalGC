"""Duelos ao vivo na Arena, entre colegas da mesma turma.

Cada resposta é uma linha própria (RespostaDuelo): assim, dois alunos respondendo no mesmo instante
nunca apagam a resposta um do outro."""
from datetime import datetime

from sqlalchemy import JSON, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.modelos.tempo import agora


class Duelo(Base):
    __tablename__ = "duelos"

    id: Mapped[int] = mapped_column(primary_key=True)
    desafiante_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    desafiado_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    estado: Mapped[str] = mapped_column(String(12), default="convite", index=True)  # convite | andamento | terminado | recusado | cancelado
    perguntas: Mapped[list] = mapped_column(JSON, default=list)  # ids dos exercícios sorteados
    rodada: Mapped[int] = mapped_column(default=0)
    vida_desafiante: Mapped[int] = mapped_column(default=0)
    vida_maxima_desafiante: Mapped[int] = mapped_column(default=0)
    vida_desafiado: Mapped[int] = mapped_column(default=0)
    vida_maxima_desafiado: Mapped[int] = mapped_column(default=0)
    ultimo_resultado: Mapped[dict | None] = mapped_column(JSON)  # a rodada que acabou de fechar, para a tela animar
    vencedor_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id"))
    rodada_desde: Mapped[datetime] = mapped_column(default=agora)
    criado_em: Mapped[datetime] = mapped_column(default=agora)


class RespostaDuelo(Base):
    __tablename__ = "respostas_duelo"
    __table_args__ = (UniqueConstraint("duelo_id", "rodada", "aluno_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    duelo_id: Mapped[int] = mapped_column(ForeignKey("duelos.id", ondelete="CASCADE"), index=True)
    rodada: Mapped[int]
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"))
    correta: Mapped[bool]
    ms: Mapped[int]  # tempo até responder, medido no servidor
    criado_em: Mapped[datetime] = mapped_column(default=agora)

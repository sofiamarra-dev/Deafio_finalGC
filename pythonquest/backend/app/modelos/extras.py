"""Atividades extras que o professor importa (PDF ou JSON) para as turmas dele.

Ficam fora da trilha: não abrem salas, não chocam o ovo e só aparecem para os alunos daquela turma."""
from datetime import datetime

from sqlalchemy import JSON, ForeignKey, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.modelos.tempo import agora

TIPOS_EXTRA = ("material", "multipla_escolha", "programa")


class AtividadeExtra(Base):
    __tablename__ = "atividades_extras"

    id: Mapped[int] = mapped_column(primary_key=True)
    turma_id: Mapped[int] = mapped_column(ForeignKey("turmas.id", ondelete="CASCADE"), index=True)
    professor_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"))
    tipo: Mapped[str] = mapped_column(String(20))                  # material | multipla_escolha | programa
    titulo: Mapped[str] = mapped_column(String(100))
    enunciado: Mapped[str] = mapped_column(Text, default="")       # no material: o texto (do PDF ou do JSON)
    codigo_inicial: Mapped[str] = mapped_column(Text, default="")
    alternativas: Mapped[list] = mapped_column(JSON, default=list)  # [{texto, correta, explicacao}]
    casos: Mapped[list] = mapped_column(JSON, default=list)        # [{entrada, saida, visivel}]
    dicas: Mapped[list] = mapped_column(JSON, default=list)
    arquivo_nome: Mapped[str | None] = mapped_column(String(120))  # o PDF original, para o aluno abrir
    arquivo: Mapped[bytes | None] = mapped_column(LargeBinary)
    criado_em: Mapped[datetime] = mapped_column(default=agora)


class EnvioExtra(Base):
    __tablename__ = "envios_extras"

    id: Mapped[int] = mapped_column(primary_key=True)
    atividade_id: Mapped[int] = mapped_column(ForeignKey("atividades_extras.id", ondelete="CASCADE"), index=True)
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    resposta: Mapped[str] = mapped_column(Text, default="")
    correto: Mapped[bool]
    criado_em: Mapped[datetime] = mapped_column(default=agora)

"""Biblioteca do professor: as atividades que ele monta, sem turma (PAINEL-PROFESSOR.md, seção 5).

O conteúdo fica num documento JSON no mesmo formato da importação (servicos/biblioteca.py): título, XP padrão e itens.
Para usar numa turma, o professor publica: a publicação é uma cópia (fase 5)."""
from datetime import datetime

from sqlalchemy import JSON, ForeignKey, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.modelos.tempo import agora

ESTADOS_ATIVIDADE = ("rascunho", "pronta")


class Atividade(Base):
    __tablename__ = "atividades"

    id: Mapped[int] = mapped_column(primary_key=True)
    professor_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    titulo: Mapped[str] = mapped_column(String(100))          # cópia do título do conteúdo, para listar rápido
    estado: Mapped[str] = mapped_column(String(12), default="rascunho")  # rascunho | pronta (passou no validador)
    origem: Mapped[str] = mapped_column(String(10), default="zero")      # zero | json | pdf | ia
    conteudo: Mapped[dict] = mapped_column(JSON)              # {"formato": 1, "titulo", "xp_padrao", "itens": [...]}
    arquivo_nome: Mapped[str | None] = mapped_column(String(120))  # o PDF original, quando veio de um
    arquivo: Mapped[bytes | None] = mapped_column(LargeBinary)
    criada_em: Mapped[datetime] = mapped_column(default=agora)
    atualizada_em: Mapped[datetime] = mapped_column(default=agora)


class GeracaoIA(Base):
    """Cada vez que um professor pediu à IA para gerar questões de um PDF (para o limite por dia, seção 14).
    Fica gravada mesmo se a atividade for apagada depois, e mesmo se a IA errou."""
    __tablename__ = "geracoes_ia"

    id: Mapped[int] = mapped_column(primary_key=True)
    professor_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    paginas: Mapped[int]
    deu_certo: Mapped[bool] = mapped_column(default=False)
    criada_em: Mapped[datetime] = mapped_column(default=agora)

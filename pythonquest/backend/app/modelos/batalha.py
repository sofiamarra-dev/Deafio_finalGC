"""Batalhas contra os treinadores das salas. O estado fica no servidor: o navegador só mostra e manda a resposta."""
from datetime import datetime

from sqlalchemy import JSON, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.modelos.tempo import agora


class Batalha(Base):
    __tablename__ = "batalhas"

    id: Mapped[int] = mapped_column(primary_key=True)
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    modulo_id: Mapped[str] = mapped_column(ForeignKey("modulos.id"))
    perguntas: Mapped[list] = mapped_column(JSON, default=list)  # linhas de código para digitar, na ordem
    indice: Mapped[int] = mapped_column(default=0)              # pergunta atual
    vida_aluno: Mapped[int]
    vida_maxima_aluno: Mapped[int]
    vida_treinador: Mapped[int]
    vida_maxima_treinador: Mapped[int]
    acertos_seguidos: Mapped[int] = mapped_column(default=0)
    erros: Mapped[int] = mapped_column(default=0)
    estado: Mapped[str] = mapped_column(String(12), default="andamento")  # andamento | vencida | perdida | cancelada
    pergunta_desde: Mapped[datetime] = mapped_column(default=agora)        # quando a linha aparece (depois da contagem)
    criado_em: Mapped[datetime] = mapped_column(default=agora)

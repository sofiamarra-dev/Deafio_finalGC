"""Pessoas: usuários (aluno ou professor), sessões de login, turmas e matrículas."""
from datetime import datetime

from sqlalchemy import JSON, ForeignKey, String, UniqueConstraint, false
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.modelos.tempo import agora


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(60))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    senha_hash: Mapped[str] = mapped_column(String(255))
    papel: Mapped[str] = mapped_column(String(20), default="aluno")  # aluno | professor
    apelido: Mapped[str | None] = mapped_column(String(30))  # nome que aparece no ranking
    avatar: Mapped[str] = mapped_column(String(30), default="verde")  # cor das manchas do ovo
    escolheu_cor: Mapped[bool] = mapped_column(default=False, server_default=false())  # sem uso: a troca de cor da criatura saiu do jogo (a coluna fica para não mexer no banco)
    criatura: Mapped[str | None] = mapped_column(String(20))  # espécie, gravada quando o ovo eclode
    equipados: Mapped[dict | None] = mapped_column(JSON)  # itens de visual em uso: {"cenario": "cenario-neve", ...}
    fuso: Mapped[str] = mapped_column(String(40), default="America/Sao_Paulo")
    criado_em: Mapped[datetime] = mapped_column(default=agora)
    ultimo_acesso_em: Mapped[datetime | None]
    # Aviso de dados aceito no cadastro (LGPD): quando e qual versão do texto. Contas de antes do aviso ficam vazias.
    aviso_aceito_em: Mapped[datetime | None]
    aviso_versao: Mapped[int | None]


class Sessao(Base):
    """Uma sessão de login. Guardamos só o hash do token: quem lê o banco não consegue entrar como ninguém."""
    __tablename__ = "sessoes"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    criada_em: Mapped[datetime] = mapped_column(default=agora)
    expira_em: Mapped[datetime] = mapped_column(index=True)  # índice: as vencidas são apagadas no login


class RecuperacaoSenha(Base):
    """Um pedido de "esqueci minha senha". Como nas sessões, só o hash do código do link fica no banco.
    Vale até expira_em e uma vez só (usada_em)."""
    __tablename__ = "recuperacoes_senha"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    criada_em: Mapped[datetime] = mapped_column(default=agora)
    expira_em: Mapped[datetime]
    usada_em: Mapped[datetime | None]


class Turma(Base):
    __tablename__ = "turmas"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(60))
    codigo_convite: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    professor_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    criada_em: Mapped[datetime] = mapped_column(default=agora)
    # Fim do semestre: os alunos ficam livres para entrar em outra turma e não dá mais para publicar nela.
    # O que foi gravado (respostas, XP da turma, conquistas) continua no banco.
    encerrada_em: Mapped[datetime | None]


class Matricula(Base):
    """O aluno numa turma. No MVP, cada aluno está em uma turma ativa só (regras em servicos/turmas.py).
    Quando o professor tira o aluno, a matrícula é apagada; o que ele ganhou fica nas outras tabelas."""
    __tablename__ = "matriculas"
    __table_args__ = (UniqueConstraint("aluno_id", "turma_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    turma_id: Mapped[int] = mapped_column(ForeignKey("turmas.id", ondelete="CASCADE"), index=True)
    entrou_em: Mapped[datetime] = mapped_column(default=agora)

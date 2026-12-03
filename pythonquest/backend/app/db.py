"""Conexão com o banco de dados e a base das tabelas (SQLAlchemy)."""
from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import obter_configuracao


class Base(DeclarativeBase):
    """Todas as tabelas (em app/modelos/) herdam desta classe."""


def criar_motor(url: str, *, chaves_estrangeiras: bool = True):
    """Motor do banco. No SQLite, cada conexão nova recebe:
    - foreign_keys=ON: o SQLite vem com as chaves estrangeiras DESLIGADAS. Sem isso, os ON DELETE CASCADE / SET NULL
      dos modelos não valem e dá para gravar uma linha apontando para algo que não existe.
      As migrações (migracoes/env.py) usam chaves_estrangeiras=False: o Alembic recria tabelas para alterar colunas,
      e com as chaves ligadas apagar a tabela antiga apagaria em cascata as linhas das tabelas filhas.
    - journal_mode=WAL: quem lê não espera quem escreve (vários alunos ao mesmo tempo).
    - busy_timeout: quem precisa escrever espera a vez em vez de falhar na hora com "database is locked"."""
    sqlite = url.startswith("sqlite")
    motor = create_engine(url, connect_args={"check_same_thread": False, "timeout": 15} if sqlite else {})
    if sqlite:
        @event.listens_for(motor, "connect")
        def _ao_conectar(conexao_dbapi, _registro):
            cursor = conexao_dbapi.cursor()
            cursor.execute(f"PRAGMA foreign_keys={'ON' if chaves_estrangeiras else 'OFF'}")
            if ":memory:" not in url and url not in ("sqlite://", "sqlite:///"):
                cursor.execute("PRAGMA journal_mode=WAL")
                cursor.execute("PRAGMA synchronous=NORMAL")
            cursor.execute("PRAGMA busy_timeout=15000")
            cursor.close()
    return motor


motor = criar_motor(obter_configuracao().url_banco)
FabricaSessao = sessionmaker(bind=motor, autoflush=False, expire_on_commit=False)


def obter_sessao() -> Iterator[Session]:
    """Dependência do FastAPI: uma sessão por requisição, sempre fechada no fim."""
    with FabricaSessao() as sessao:
        yield sessao

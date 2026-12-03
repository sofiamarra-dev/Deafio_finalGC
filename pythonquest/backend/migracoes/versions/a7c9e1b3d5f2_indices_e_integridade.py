"""índices para as consultas que mais se repetem (auditoria de 03/12/2026)

- duelos.estado: a Arena procura os duelos "andamento" e "convite" a cada 2 segundos, para cada aluno com a página aberta.
- sessoes.expira_em: no login, as sessões vencidas são apagadas.

Só cria índices: não muda nem apaga dado nenhum. O downgrade tira os índices.

Revision ID: a7c9e1b3d5f2
Revises: f6a7b8c9d0e1
Create Date: 2026-12-03 15:00:00

"""
from typing import Sequence, Union

from alembic import op

revision: str = 'a7c9e1b3d5f2'
down_revision: Union[str, Sequence[str], None] = 'f6a7b8c9d0e1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index('ix_duelos_estado', 'duelos', ['estado'])
    op.create_index('ix_sessoes_expira_em', 'sessoes', ['expira_em'])


def downgrade() -> None:
    op.drop_index('ix_sessoes_expira_em', table_name='sessoes')
    op.drop_index('ix_duelos_estado', table_name='duelos')

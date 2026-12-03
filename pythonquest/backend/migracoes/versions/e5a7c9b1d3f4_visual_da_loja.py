"""equipados: os itens de visual da loja que o aluno escolheu usar (cenário, golpe, comemoração, título, moldura)

Revision ID: e5a7c9b1d3f4
Revises: d2f4b6c8e0a3
Create Date: 2026-12-02 21:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e5a7c9b1d3f4'
down_revision: Union[str, Sequence[str], None] = 'd2f4b6c8e0a3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('usuarios') as tabela:
        tabela.add_column(sa.Column('equipados', sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('usuarios') as tabela:
        tabela.drop_column('equipados')

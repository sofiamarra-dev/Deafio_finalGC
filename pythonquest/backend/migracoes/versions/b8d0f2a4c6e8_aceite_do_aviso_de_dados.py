"""aceite do aviso de dados

Guarda quando a pessoa aceitou o aviso de dados no cadastro (e qual versão do aviso). Contas antigas ficam vazias.

Revision ID: b8d0f2a4c6e8
Revises: a7c9e1b3d5f2
Create Date: 2026-12-04 12:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b8d0f2a4c6e8'
down_revision: Union[str, Sequence[str], None] = 'a7c9e1b3d5f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('usuarios') as tabela:
        tabela.add_column(sa.Column('aviso_aceito_em', sa.DateTime(), nullable=True))
        tabela.add_column(sa.Column('aviso_versao', sa.Integer(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('usuarios') as tabela:
        tabela.drop_column('aviso_versao')
        tabela.drop_column('aviso_aceito_em')

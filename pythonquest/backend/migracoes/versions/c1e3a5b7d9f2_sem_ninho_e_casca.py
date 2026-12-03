"""tira ninhos e cascas da lojinha: a criatura fica só na trilha

As compras de ninho e casca são apagadas, então os bytes gastos nelas voltam para o aluno
(o saldo é sempre ganhos - compras).

Revision ID: c1e3a5b7d9f2
Revises: b8d2f4a6c0e3
Create Date: 2026-12-02 18:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'c1e3a5b7d9f2'
down_revision: Union[str, Sequence[str], None] = 'b8d2f4a6c0e3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("DELETE FROM compras WHERE item_id LIKE 'ninho-%' OR item_id LIKE 'casca-%'")
    with op.batch_alter_table('usuarios') as tabela:
        tabela.drop_column('casca')
        tabela.drop_column('ninho')


def downgrade() -> None:
    with op.batch_alter_table('usuarios') as tabela:
        tabela.add_column(sa.Column('ninho', sa.String(length=40), nullable=True))
        tabela.add_column(sa.Column('casca', sa.String(length=40), nullable=True))

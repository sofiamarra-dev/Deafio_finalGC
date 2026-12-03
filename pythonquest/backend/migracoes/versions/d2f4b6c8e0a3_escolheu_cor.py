"""escolheu_cor: a criatura só é pintada com a cor do ovo depois que o aluno escolhe uma cor

Quem já tinha trocado a cor (diferente do verde padrão) conta como quem escolheu.

Revision ID: d2f4b6c8e0a3
Revises: c1e3a5b7d9f2
Create Date: 2026-12-02 19:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'd2f4b6c8e0a3'
down_revision: Union[str, Sequence[str], None] = 'c1e3a5b7d9f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('usuarios') as tabela:
        tabela.add_column(sa.Column('escolheu_cor', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.execute("UPDATE usuarios SET escolheu_cor = 1 WHERE avatar <> 'verde'")


def downgrade() -> None:
    with op.batch_alter_table('usuarios') as tabela:
        tabela.drop_column('escolheu_cor')

"""recuperação de senha por e-mail

Revision ID: a2c4e6f8b0d1
Revises: f3c5a7e9b1d2
Create Date: 2026-12-01 20:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'a2c4e6f8b0d1'
down_revision: Union[str, Sequence[str], None] = 'f3c5a7e9b1d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'recuperacoes_senha',
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('usuario_id', sa.Integer(), nullable=False),
        sa.Column('criada_em', sa.DateTime(), nullable=False),
        sa.Column('expira_em', sa.DateTime(), nullable=False),
        sa.Column('usada_em', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('token_hash'),
    )
    op.create_index(op.f('ix_recuperacoes_senha_usuario_id'), 'recuperacoes_senha', ['usuario_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_recuperacoes_senha_usuario_id'), table_name='recuperacoes_senha')
    op.drop_table('recuperacoes_senha')

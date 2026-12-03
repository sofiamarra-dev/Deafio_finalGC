"""batalhas contra os treinadores

Revision ID: e9b2c4d6f8a1
Revises: d4e8a6b1c3f7
Create Date: 2026-11-28 17:20:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e9b2c4d6f8a1'
down_revision: Union[str, Sequence[str], None] = 'd4e8a6b1c3f7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'batalhas',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('aluno_id', sa.Integer(), nullable=False),
        sa.Column('modulo_id', sa.String(length=40), nullable=False),
        sa.Column('perguntas', sa.JSON(), nullable=False),
        sa.Column('indice', sa.Integer(), nullable=False),
        sa.Column('vida_aluno', sa.Integer(), nullable=False),
        sa.Column('vida_maxima_aluno', sa.Integer(), nullable=False),
        sa.Column('vida_treinador', sa.Integer(), nullable=False),
        sa.Column('vida_maxima_treinador', sa.Integer(), nullable=False),
        sa.Column('acertos_seguidos', sa.Integer(), nullable=False),
        sa.Column('erros', sa.Integer(), nullable=False),
        sa.Column('estado', sa.String(length=12), nullable=False),
        sa.Column('pergunta_desde', sa.DateTime(), nullable=False),
        sa.Column('criado_em', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['aluno_id'], ['usuarios.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['modulo_id'], ['modulos.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_batalhas_aluno_id'), 'batalhas', ['aluno_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_batalhas_aluno_id'), table_name='batalhas')
    op.drop_table('batalhas')

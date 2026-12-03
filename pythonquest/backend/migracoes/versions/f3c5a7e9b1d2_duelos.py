"""duelos ao vivo na arena

Revision ID: f3c5a7e9b1d2
Revises: e9b2c4d6f8a1
Create Date: 2026-11-28 17:40:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f3c5a7e9b1d2'
down_revision: Union[str, Sequence[str], None] = 'e9b2c4d6f8a1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'duelos',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('desafiante_id', sa.Integer(), nullable=False),
        sa.Column('desafiado_id', sa.Integer(), nullable=False),
        sa.Column('estado', sa.String(length=12), nullable=False),
        sa.Column('perguntas', sa.JSON(), nullable=False),
        sa.Column('rodada', sa.Integer(), nullable=False),
        sa.Column('vida_desafiante', sa.Integer(), nullable=False),
        sa.Column('vida_maxima_desafiante', sa.Integer(), nullable=False),
        sa.Column('vida_desafiado', sa.Integer(), nullable=False),
        sa.Column('vida_maxima_desafiado', sa.Integer(), nullable=False),
        sa.Column('ultimo_resultado', sa.JSON(), nullable=True),
        sa.Column('vencedor_id', sa.Integer(), nullable=True),
        sa.Column('rodada_desde', sa.DateTime(), nullable=False),
        sa.Column('criado_em', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['desafiante_id'], ['usuarios.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['desafiado_id'], ['usuarios.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['vencedor_id'], ['usuarios.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_duelos_desafiante_id'), 'duelos', ['desafiante_id'], unique=False)
    op.create_index(op.f('ix_duelos_desafiado_id'), 'duelos', ['desafiado_id'], unique=False)
    op.create_table(
        'respostas_duelo',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('duelo_id', sa.Integer(), nullable=False),
        sa.Column('rodada', sa.Integer(), nullable=False),
        sa.Column('aluno_id', sa.Integer(), nullable=False),
        sa.Column('correta', sa.Boolean(), nullable=False),
        sa.Column('ms', sa.Integer(), nullable=False),
        sa.Column('criado_em', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['duelo_id'], ['duelos.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['aluno_id'], ['usuarios.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('duelo_id', 'rodada', 'aluno_id'),
    )
    op.create_index(op.f('ix_respostas_duelo_duelo_id'), 'respostas_duelo', ['duelo_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_respostas_duelo_duelo_id'), table_name='respostas_duelo')
    op.drop_table('respostas_duelo')
    op.drop_index(op.f('ix_duelos_desafiado_id'), table_name='duelos')
    op.drop_index(op.f('ix_duelos_desafiante_id'), table_name='duelos')
    op.drop_table('duelos')

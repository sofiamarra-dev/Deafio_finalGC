"""xp da turma (extrato)

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-12-03 05:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, Sequence[str], None] = 'c3d4e5f6a7b8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('extrato_xp_turma',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('aluno_id', sa.Integer(), nullable=False),
    sa.Column('turma_id', sa.Integer(), nullable=False),
    sa.Column('publicacao_id', sa.Integer(), nullable=False),
    sa.Column('item_id', sa.Integer(), nullable=True),
    sa.Column('chave', sa.String(length=20), nullable=False),
    sa.Column('xp', sa.Integer(), nullable=False),
    sa.Column('motivo', sa.String(length=200), nullable=False),
    sa.Column('criado_em', sa.DateTime(), nullable=False),
    sa.ForeignKeyConstraint(['aluno_id'], ['usuarios.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['item_id'], ['itens_publicacao.id'], ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['publicacao_id'], ['publicacoes.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['turma_id'], ['turmas.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('publicacao_id', 'aluno_id', 'chave', name='uq_xp_turma_uma_vez')
    )
    with op.batch_alter_table('extrato_xp_turma', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_extrato_xp_turma_aluno_id'), ['aluno_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_extrato_xp_turma_turma_id'), ['turma_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_extrato_xp_turma_publicacao_id'), ['publicacao_id'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('extrato_xp_turma', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_extrato_xp_turma_publicacao_id'))
        batch_op.drop_index(batch_op.f('ix_extrato_xp_turma_turma_id'))
        batch_op.drop_index(batch_op.f('ix_extrato_xp_turma_aluno_id'))
    op.drop_table('extrato_xp_turma')

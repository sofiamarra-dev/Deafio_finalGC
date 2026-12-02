"""atividades extras do professor (PDF ou JSON), só para a turma dele

Revision ID: b8d2f4a6c0e3
Revises: a2c4e6f8b0d1
Create Date: 2026-12-02 15:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'b8d2f4a6c0e3'
down_revision: Union[str, Sequence[str], None] = 'a2c4e6f8b0d1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'atividades_extras',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('turma_id', sa.Integer(), nullable=False),
        sa.Column('professor_id', sa.Integer(), nullable=False),
        sa.Column('tipo', sa.String(length=20), nullable=False),
        sa.Column('titulo', sa.String(length=100), nullable=False),
        sa.Column('enunciado', sa.Text(), nullable=False),
        sa.Column('codigo_inicial', sa.Text(), nullable=False),
        sa.Column('alternativas', sa.JSON(), nullable=False),
        sa.Column('casos', sa.JSON(), nullable=False),
        sa.Column('dicas', sa.JSON(), nullable=False),
        sa.Column('arquivo_nome', sa.String(length=120), nullable=True),
        sa.Column('arquivo', sa.LargeBinary(), nullable=True),
        sa.Column('criado_em', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['turma_id'], ['turmas.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['professor_id'], ['usuarios.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_atividades_extras_turma_id'), 'atividades_extras', ['turma_id'], unique=False)
    op.create_table(
        'envios_extras',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('atividade_id', sa.Integer(), nullable=False),
        sa.Column('aluno_id', sa.Integer(), nullable=False),
        sa.Column('resposta', sa.Text(), nullable=False),
        sa.Column('correto', sa.Boolean(), nullable=False),
        sa.Column('criado_em', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['atividade_id'], ['atividades_extras.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['aluno_id'], ['usuarios.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_envios_extras_atividade_id'), 'envios_extras', ['atividade_id'], unique=False)
    op.create_index(op.f('ix_envios_extras_aluno_id'), 'envios_extras', ['aluno_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_envios_extras_aluno_id'), table_name='envios_extras')
    op.drop_index(op.f('ix_envios_extras_atividade_id'), table_name='envios_extras')
    op.drop_table('envios_extras')
    op.drop_index(op.f('ix_atividades_extras_turma_id'), table_name='atividades_extras')
    op.drop_table('atividades_extras')

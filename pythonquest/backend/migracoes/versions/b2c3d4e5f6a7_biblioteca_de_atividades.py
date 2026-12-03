"""biblioteca de atividades do professor; as extras antigas são descartadas

Revision ID: b2c3d4e5f6a7
Revises: a1f2c3d4e5b6
Create Date: 2026-12-04 01:00:00

As extras antigas (uma questão solta presa a uma turma) podem ser descartadas: não havia nada em produção
(PAINEL-PROFESSOR.md, seção 2).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'b2c3d4e5f6a7'
down_revision: Union[str, Sequence[str], None] = 'a1f2c3d4e5b6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_index(op.f('ix_envios_extras_aluno_id'), table_name='envios_extras')
    op.drop_index(op.f('ix_envios_extras_atividade_id'), table_name='envios_extras')
    op.drop_table('envios_extras')
    op.drop_index(op.f('ix_atividades_extras_turma_id'), table_name='atividades_extras')
    op.drop_table('atividades_extras')
    op.create_table(
        'atividades',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('professor_id', sa.Integer(), nullable=False),
        sa.Column('titulo', sa.String(length=100), nullable=False),
        sa.Column('estado', sa.String(length=12), nullable=False),
        sa.Column('origem', sa.String(length=10), nullable=False),
        sa.Column('conteudo', sa.JSON(), nullable=False),
        sa.Column('arquivo_nome', sa.String(length=120), nullable=True),
        sa.Column('arquivo', sa.LargeBinary(), nullable=True),
        sa.Column('criada_em', sa.DateTime(), nullable=False),
        sa.Column('atualizada_em', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['professor_id'], ['usuarios.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_atividades_professor_id'), 'atividades', ['professor_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_atividades_professor_id'), table_name='atividades')
    op.drop_table('atividades')
    # as extras antigas não voltam (os dados foram descartados); só as tabelas vazias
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

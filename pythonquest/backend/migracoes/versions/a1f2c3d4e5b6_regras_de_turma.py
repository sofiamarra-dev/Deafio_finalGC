"""regras de turma: turma encerrada e uma turma por aluno

Revision ID: a1f2c3d4e5b6
Revises: e5a7c9b1d3f4
Create Date: 2026-12-03 23:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'a1f2c3d4e5b6'
down_revision: Union[str, Sequence[str], None] = 'e5a7c9b1d3f4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# Um aluno em uma turma só: quem estava em várias fica só na matrícula mais recente.
APAGAR_MATRICULAS_ANTIGAS = """
    DELETE FROM matriculas WHERE id NOT IN (
        SELECT m.id FROM matriculas m WHERE NOT EXISTS (
            SELECT 1 FROM matriculas o WHERE o.aluno_id = m.aluno_id
            AND (o.entrou_em > m.entrou_em OR (o.entrou_em = m.entrou_em AND o.id > m.id))))
"""


def upgrade() -> None:
    with op.batch_alter_table('turmas') as tabela:
        tabela.add_column(sa.Column('encerrada_em', sa.DateTime(), nullable=True))
    op.execute(APAGAR_MATRICULAS_ANTIGAS)


def downgrade() -> None:
    with op.batch_alter_table('turmas') as tabela:
        tabela.drop_column('encerrada_em')

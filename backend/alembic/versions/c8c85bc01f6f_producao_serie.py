"""producao_release e producao_serie

Séries mensais de procedimentos por CNES e família, por release da API privada de produção.

Revision ID: c8c85bc01f6f
Revises: f2a3b4c5d6e7
Create Date: 2026-12-07 10:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "c8c85bc01f6f"
down_revision: Union[str, Sequence[str], None] = "f2a3b4c5d6e7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "producao_release",
        sa.Column("versao", sa.String(), nullable=False),
        sa.Column("vigente", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("carregado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("versao"),
    )
    op.create_index(
        "uq_producao_release_vigente",
        "producao_release",
        ["vigente"],
        unique=True,
        postgresql_where=sa.text("vigente"),
    )
    op.create_table(
        "producao_serie",
        sa.Column("versao", sa.String(), nullable=False),
        sa.Column("familia", sa.String(), nullable=False),
        sa.Column("cnes", sa.String(length=7), nullable=False),
        sa.Column("cobertura_inicio", sa.String(length=6), nullable=False),
        sa.Column("cobertura_fim", sa.String(length=6), nullable=False),
        sa.Column("mensal", postgresql.ARRAY(sa.Integer()), nullable=False),
        sa.ForeignKeyConstraint(["versao"], ["producao_release.versao"], onupdate="RESTRICT", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("versao", "familia", "cnes"),
    )
    op.create_index("ix_producao_serie_familia_cnes", "producao_serie", ["familia", "cnes"])


def downgrade() -> None:
    op.drop_index("ix_producao_serie_familia_cnes", table_name="producao_serie")
    op.drop_table("producao_serie")
    op.drop_index("uq_producao_release_vigente", table_name="producao_release")
    op.drop_table("producao_release")

"""habilitacao_onco

Habilitações em oncologia (rede CACON/UNACON) por CNES e mês de referência.

Revision ID: f2a3b4c5d6e7
Revises: e1f2a3b4c5d6
Create Date: 2026-12-04 11:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "f2a3b4c5d6e7"
down_revision: Union[str, Sequence[str], None] = "e1f2a3b4c5d6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

FLAGS = (
    "alta_complexidade",
    "cacon",
    "unacon",
    "serv_radio",
    "cmp_hospitalar",
    "ser_hematologia",
    "ser_radioterapia",
    "ser_oncoped",
    "ser_exclusivo_hematologia",
    "ser_exclusivo_oncoped",
    "sev_cacon_ped",
    "ser_hospgeralcironco",
)


def upgrade() -> None:
    op.create_table(
        "habilitacao_onco",
        sa.Column("dt_referencia", sa.Integer(), nullable=False),
        sa.Column("cnes", sa.String(length=7), nullable=False),
        sa.Column("estabelecimento", sa.String(length=255), nullable=False),
        sa.Column("cod_ibge", sa.Integer(), nullable=True),
        sa.Column("municipio", sa.String(length=120), nullable=True),
        sa.Column("uf", sa.String(length=2), nullable=False),
        *[sa.Column(flag, sa.Boolean(), nullable=False, server_default=sa.false()) for flag in FLAGS],
        sa.Column("ano_habilitacao", sa.SmallInteger(), nullable=True),
        sa.Column("carregado_em", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=True),
        sa.PrimaryKeyConstraint("dt_referencia", "cnes"),
    )
    op.create_index("ix_habilitacao_onco_cnes", "habilitacao_onco", ["cnes"])
    op.create_index("ix_habilitacao_onco_ref_uf", "habilitacao_onco", ["dt_referencia", "uf"])


def downgrade() -> None:
    op.drop_index("ix_habilitacao_onco_ref_uf", table_name="habilitacao_onco")
    op.drop_index("ix_habilitacao_onco_cnes", table_name="habilitacao_onco")
    op.drop_table("habilitacao_onco")

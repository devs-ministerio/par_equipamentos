"""Leitura e escrita do instantâneo mensal de habilitações em oncologia. Nunca commita."""

from __future__ import annotations

from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.db.models import HabilitacaoOnco


def linhas_do_mes(db: Session, dt_referencia: int) -> dict[str, HabilitacaoOnco]:
    return {
        h.cnes: h for h in db.scalars(select(HabilitacaoOnco).where(HabilitacaoOnco.dt_referencia == dt_referencia))
    }


def ultimo_mes_carregado(db: Session) -> int | None:
    return db.scalar(select(HabilitacaoOnco.dt_referencia).order_by(HabilitacaoOnco.dt_referencia.desc()).limit(1))


def substituir_instantaneo(db: Session, dt_referencia: int, linhas: list[dict[str, Any]]) -> None:
    """Regrava só o mês pedido (idempotente); outros meses ficam como estão."""
    db.execute(delete(HabilitacaoOnco).where(HabilitacaoOnco.dt_referencia == dt_referencia))
    if linhas:
        db.execute(pg_insert(HabilitacaoOnco), linhas)

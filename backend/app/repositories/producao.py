"""Leituras para a seção Produção do painel (entregas, habilitações, CNES com entrega). Nunca commita."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import (
    EntregaEquipamento,
    EquipamentoCatalogo,
    HabilitacaoOnco,
    InstrumentoEquipamento,
    ItemPlano,
    UnidadeEquipamento,
)
from app.repositories.convenios import instrumento_no_escopo


@dataclass(frozen=True)
class EntregaProducao:
    nr_convenio: str
    cnes: str
    uf: str | None
    familia: str
    data_entrega: date


@dataclass(frozen=True)
class HabilitacaoAtual:
    uf: str
    habilitacao: str | None  # "CACON" | "UNACON" | None


def _entrega_ativa():
    return (EntregaEquipamento.deletado_em.is_(None), EntregaEquipamento.substituido_por_id.is_(None))


def entregas_por_familia(db: Session, familias: tuple[str, ...]) -> list[EntregaProducao]:
    """Primeira entrega ativa por instrumento e família, só de instrumentos com CNES e no escopo."""
    linhas = db.execute(
        select(
            InstrumentoEquipamento.nr_convenio,
            InstrumentoEquipamento.cnes,
            InstrumentoEquipamento.uf,
            EquipamentoCatalogo.codigo,
            func.min(EntregaEquipamento.data_ocorrencia),
        )
        .join(EntregaEquipamento, EntregaEquipamento.instrumento_id == InstrumentoEquipamento.id)
        .join(UnidadeEquipamento, UnidadeEquipamento.entrega_id == EntregaEquipamento.id)
        .join(ItemPlano, ItemPlano.id == UnidadeEquipamento.item_id)
        .join(EquipamentoCatalogo, EquipamentoCatalogo.id == ItemPlano.catalogo_id)
        .where(
            *_entrega_ativa(),
            EquipamentoCatalogo.codigo.in_(familias),
            InstrumentoEquipamento.cnes.is_not(None),
            instrumento_no_escopo(),
        )
        .group_by(
            InstrumentoEquipamento.nr_convenio,
            InstrumentoEquipamento.cnes,
            InstrumentoEquipamento.uf,
            EquipamentoCatalogo.codigo,
        )
        .order_by(InstrumentoEquipamento.nr_convenio, EquipamentoCatalogo.codigo)
    ).all()
    return [EntregaProducao(n, c, uf, f, d) for n, c, uf, f, d in linhas]


def cnes_com_entrega(db: Session) -> set[str]:
    """CNES de qualquer instrumento com entrega registrada: não servem de comparação."""
    return set(
        db.scalars(
            select(InstrumentoEquipamento.cnes)
            .join(EntregaEquipamento, EntregaEquipamento.instrumento_id == InstrumentoEquipamento.id)
            .where(*_entrega_ativa(), InstrumentoEquipamento.cnes.is_not(None))
            .distinct()
        )
    )


def habilitacoes_mais_recentes(db: Session) -> dict[str, HabilitacaoAtual]:
    """Habilitação do último mês carregado. É a atual, não a vigente na data da entrega."""
    ultimo = db.scalar(select(func.max(HabilitacaoOnco.dt_referencia)))
    if ultimo is None:
        return {}
    resultado: dict[str, HabilitacaoAtual] = {}
    for h in db.scalars(select(HabilitacaoOnco).where(HabilitacaoOnco.dt_referencia == ultimo)):
        rotulo = "CACON" if h.cacon else "UNACON" if h.unacon else None
        resultado[h.cnes] = HabilitacaoAtual(uf=h.uf, habilitacao=rotulo)
    return resultado

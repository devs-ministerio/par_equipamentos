"""Leituras para a seção Produção do painel (entregas, habilitações, CNES com entrega). Nunca commita."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.db.models import (
    CnesEstabelecimento,
    EntregaEquipamento,
    EquipamentoCatalogo,
    HabilitacaoOnco,
    InstrumentoEquipamento,
    ItemPlano,
    ProducaoRelease,
    ProducaoSerie,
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
    quantidade: int


@dataclass(frozen=True)
class HabilitacaoAtual:
    uf: str
    habilitacao: str | None  # "CACON" | "UNACON" | None


def _entrega_ativa():
    return (EntregaEquipamento.deletado_em.is_(None), EntregaEquipamento.substituido_por_id.is_(None))


def entregas_por_familia(db: Session, familias: tuple[str, ...]) -> list[EntregaProducao]:
    """Uma linha por instrumento, família e data de entrega (com a quantidade de unidades), só de itens controlados por unidade, de instrumentos com CNES e no escopo."""
    linhas = db.execute(
        select(
            InstrumentoEquipamento.nr_convenio,
            InstrumentoEquipamento.cnes,
            InstrumentoEquipamento.uf,
            EquipamentoCatalogo.codigo,
            EntregaEquipamento.data_ocorrencia,
            func.count(UnidadeEquipamento.id),
        )
        .join(EntregaEquipamento, EntregaEquipamento.instrumento_id == InstrumentoEquipamento.id)
        .join(UnidadeEquipamento, UnidadeEquipamento.entrega_id == EntregaEquipamento.id)
        .join(ItemPlano, ItemPlano.id == UnidadeEquipamento.item_id)
        .join(EquipamentoCatalogo, EquipamentoCatalogo.id == ItemPlano.catalogo_id)
        .where(
            *_entrega_ativa(),
            ItemPlano.tipo_lancamento == "aquisicao",  # rendimento da aplicação não é equipamento
            ItemPlano.controla_unidade.is_(True),  # só o equipamento monitorado por unidade, como no painel
            EquipamentoCatalogo.codigo.in_(familias),
            InstrumentoEquipamento.cnes.is_not(None),
            instrumento_no_escopo(),
        )
        .group_by(
            InstrumentoEquipamento.nr_convenio,
            InstrumentoEquipamento.cnes,
            InstrumentoEquipamento.uf,
            EquipamentoCatalogo.codigo,
            EntregaEquipamento.data_ocorrencia,
        )
        .order_by(InstrumentoEquipamento.nr_convenio, EquipamentoCatalogo.codigo, EntregaEquipamento.data_ocorrencia)
    ).all()
    return [EntregaProducao(n, c, uf, f, d, q) for n, c, uf, f, d, q in linhas]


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


@dataclass(frozen=True)
class CadastroCnes:
    nome: str
    municipio: str | None


def cadastro_por_cnes(db: Session, cnes: set[str]) -> dict[str, CadastroCnes]:
    if not cnes:
        return {}
    linhas = db.execute(
        select(
            CnesEstabelecimento.cnes,
            CnesEstabelecimento.nome_estabelecimento,
            CnesEstabelecimento.municipio,
        ).where(CnesEstabelecimento.cnes.in_(cnes))
    )
    return {c: CadastroCnes(n, m) for c, n, m in linhas}


def release_vigente(db: Session) -> str | None:
    return db.scalar(select(ProducaoRelease.versao).where(ProducaoRelease.vigente.is_(True)))


def series_da_release(db: Session, versao: str) -> dict[tuple[str, str], ProducaoSerie]:
    return {(r.familia, r.cnes): r for r in db.scalars(select(ProducaoSerie).where(ProducaoSerie.versao == versao))}


def gravar_release(db: Session, versao: str, linhas: list[dict]) -> None:
    """Regrava a release (idempotente) sem torná-la vigente; `tornar_vigente` vem depois, na mesma transação."""
    db.execute(delete(ProducaoSerie).where(ProducaoSerie.versao == versao))
    db.execute(pg_insert(ProducaoRelease).values(versao=versao, vigente=False).on_conflict_do_nothing())
    for i in range(0, len(linhas), 500):
        db.execute(pg_insert(ProducaoSerie), linhas[i : i + 500])


def tornar_vigente(db: Session, versao: str) -> None:
    db.execute(update(ProducaoRelease).where(ProducaoRelease.vigente.is_(True)).values(vigente=False))
    db.execute(update(ProducaoRelease).where(ProducaoRelease.versao == versao).values(vigente=True))


def podar_releases(db: Session, manter: int = 2) -> int:
    """Mantém a vigente e as mais recentes (para voltar atrás); apaga o resto, séries em cascata."""
    versoes = list(db.scalars(select(ProducaoRelease.versao).order_by(ProducaoRelease.carregado_em.desc())))
    sobrar = [v for v in versoes[manter:] if v != release_vigente(db)]
    if sobrar:
        db.execute(delete(ProducaoRelease).where(ProducaoRelease.versao.in_(sobrar)))
    return len(sobrar)

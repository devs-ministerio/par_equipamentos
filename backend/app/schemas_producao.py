"""Contrato de GET /monitoramento/producao (séries mensais de procedimentos por CNES)."""

from __future__ import annotations

from pydantic import BaseModel


class SerieProducaoRead(BaseModel):
    id: str
    instrumento: str
    cnes: str
    estabelecimento: str | None = None
    municipio: str | None = None
    familia: str
    uf: str
    habilitacao: str | None
    entrega: str  # AAAA-MM
    quantidade: int = 1  # unidades entregues nessa data
    inicio: str  # AAAA-MM
    mensal: list[int]


class SemSerieProducaoRead(BaseModel):
    """Unidade entregue cujo CNES não tem produção na API (sem snapshot)."""

    id: str
    instrumento: str
    cnes: str
    estabelecimento: str | None = None
    familia: str
    uf: str
    habilitacao: str | None
    entrega: str  # AAAA-MM
    quantidade: int = 1


class ControleProducaoRead(BaseModel):
    id: str
    cnes: str
    familia: str
    uf: str
    habilitacao: str | None
    inicio: str
    mensal: list[int]


class ProducaoRead(BaseModel):
    """`disponivel=false`: nenhuma release carregada (a tela usa dados fictícios)."""

    disponivel: bool
    versao: str | None = None
    unidade: str = "procedimentos_associados"
    ultimo_mes_por_familia: dict[str, str] = {}
    series: list[SerieProducaoRead] = []
    controles: list[ControleProducaoRead] = []
    sem_serie: list[SemSerieProducaoRead] = []

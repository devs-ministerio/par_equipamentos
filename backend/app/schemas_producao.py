"""Contrato de GET /monitoramento/producao (séries mensais de procedimentos por CNES)."""

from __future__ import annotations

from pydantic import BaseModel


class SerieProducaoRead(BaseModel):
    id: str
    instrumento: str
    familia: str
    uf: str
    habilitacao: str | None
    entrega: str  # AAAA-MM
    inicio: str  # AAAA-MM
    mensal: list[int]


class ControleProducaoRead(BaseModel):
    id: str
    familia: str
    uf: str
    habilitacao: str | None
    inicio: str
    mensal: list[int]


class ProducaoRead(BaseModel):
    """`disponivel=false`: integração desligada ou sem credencial (a tela usa dados fictícios)."""

    disponivel: bool
    carregando: bool = False
    versao: str | None = None
    unidade: str = "procedimentos_associados"
    ultimo_mes_por_familia: dict[str, str] = {}
    series: list[SerieProducaoRead] = []
    controles: list[ControleProducaoRead] = []
    falhas: int = 0

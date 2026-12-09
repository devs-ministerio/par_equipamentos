"""Variação bruta da produção por entrega: média mensal dos meses depois contra os 12 antes.

Espelha `frontend/src/lib/producao-janelas.ts` e `producao-impacto.ts` (sem a comparação com estabelecimentos
semelhantes). Mudou a regra num lado, mude no outro: `tests/test_producao_variacao.py` fixa os casos.
"""

from dataclasses import dataclass
from typing import Literal

MESES_ANTES = 12
HORIZONTE_PADRAO = 12
TOLERANCIA_INICIO_ANTES = 3
PARADA_RECENTE = 3
PARTIDA_MINIMA = 2
LIMITE_PRODUCAO_MINIMA = 0.1
ENTREGA_MIN = 2022
ENTREGA_MAX = 2026

Situacao = Literal["calculada", "servico_novo", "sem_producao_antes", "sem_producao_depois", "aguardando"]


def _media(valores: list[int]) -> float:
    return sum(valores) / (len(valores) or 1)


def _indice(aaaa_mm: str) -> int:
    ano, mes = aaaa_mm.split("-")
    return int(ano) * 12 + int(mes) - 1


@dataclass(frozen=True)
class Variacao:
    situacao: Situacao
    media_antes: float | None
    media_depois: float | None
    variacao_pct: float | None
    retomada: bool
    meses_depois: int


def _indice_entrega(inicio: str, entrega: str) -> int:
    return _indice(entrega) - _indice(inicio)


def servico_novo(mensal: list[int], e: int) -> bool:
    limite = e - TOLERANCIA_INICIO_ANTES
    return limite > 0 and all(v == 0 for v in mensal[:limite])


def _ultima_producao_antes(mensal: list[int], limite: int) -> int:
    for i in range(min(limite, len(mensal)) - 1, -1, -1):
        if mensal[i] > 0:
            return i
    return -1


def _retomada(mensal: list[int], e: int) -> int | None:
    """Índice da última produção antes da parada, se o serviço produzia, parou e voltou depois da entrega."""
    if servico_novo(mensal, e) or e - MESES_ANTES < 0:
        return None
    primeira_depois = next((i for i, v in enumerate(mensal) if i > e and v > 0), -1)
    if primeira_depois < 0:
        return None
    ultima = _ultima_producao_antes(mensal, e - MESES_ANTES)

    def base(u: int) -> float:
        return _media(mensal[max(0, u - 11) : u + 1])

    if ultima >= 0 and _media(mensal[e - MESES_ANTES : e]) <= base(ultima) * LIMITE_PRODUCAO_MINIMA:
        return ultima
    zeros = 0
    while e - 1 - zeros >= 0 and mensal[e - 1 - zeros] == 0:
        zeros += 1
    if zeros >= PARADA_RECENTE and e - zeros - 1 >= 0:
        return e - zeros - 1
    return None


def _ancora_depois(mensal: list[int], e: int, retomada: int | None) -> int:
    primeira = next((i for i, v in enumerate(mensal) if i > e and v > 0), -1)
    if primeira < 0:
        return e
    if retomada is not None or primeira - e - 1 >= PARTIDA_MINIMA:
        return primeira - 1
    return e


def calcular_variacao(inicio: str, entrega: str, mensal: list[int], horizonte: int = HORIZONTE_PADRAO) -> Variacao:
    e = _indice_entrega(inicio, entrega)
    retomada = _retomada(mensal, e)
    ancora = _ancora_depois(mensal, e, retomada)
    fim_base = e if retomada is None else retomada + 1
    antes = _media(mensal[max(0, fim_base - MESES_ANTES) : fim_base])
    depois_valores = mensal[ancora + 1 : ancora + 1 + horizonte]
    depois = _media(depois_valores)
    apos = mensal[e + 1 :]
    if apos and all(v == 0 for v in apos):
        return Variacao("sem_producao_depois", antes, None, None, False, 0)
    if e - MESES_ANTES < 0 or ancora + horizonte >= len(mensal):
        return Variacao("aguardando", None, None, None, retomada is not None, len(depois_valores))
    if servico_novo(mensal, e):
        return Variacao("servico_novo", antes, depois, None, False, horizonte)
    if antes <= 0:
        return Variacao("sem_producao_antes", antes, depois, None, retomada is not None, horizonte)
    return Variacao("calculada", antes, depois, (depois / antes - 1) * 100, retomada is not None, horizonte)


def entrega_no_periodo(entrega: str) -> bool:
    return ENTREGA_MIN <= int(entrega[:4]) <= ENTREGA_MAX

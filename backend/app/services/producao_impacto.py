"""Séries mensais de procedimentos por CNES para a seção Produção (GET /monitoramento/producao).

Busca na API privada (um CNES por chamada) com cache em memória por (família, CNES) e concorrência
limitada. Regras: só instrumentos com CNES e entrega em família publicada; comparação só com CNES
habilitados em oncologia que nunca receberam entrega; mês sem linha dentro da cobertura vale zero e
mês depois de `cobertura_fim` não entra. `frequencia` é procedimento associado, não uso do aparelho.
"""

from __future__ import annotations

import logging
import os
import threading
import time
from collections import defaultdict
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy.orm import Session

from app.config import settings
from app.pipeline import producao_api as api
from app.repositories import producao as repo
from app.schemas_producao import ControleProducaoRead, ProducaoRead, SerieProducaoRead

log = logging.getLogger(__name__)

TTL_SEGUNDOS = 6 * 3600
CONCORRENCIA = 8
BuscaSerie = Callable[[str, str], "api.SerieProducaoApi | None"]

_cache: dict[tuple[str, str], tuple[float, api.SerieProducaoApi | None]] = {}
_trava = threading.Lock()


def integracao_disponivel() -> bool:
    return bool(
        settings.sisgeo_dados_api_base_url and os.environ.get("AWS_ACCESS_KEY_ID") and os.environ.get("AWS_SECRET_ACCESS_KEY")
    )


def _busca_padrao(familia: str, cnes: str) -> api.SerieProducaoApi | None:
    return api.buscar_serie(
        base_url=settings.sisgeo_dados_api_base_url, regiao=settings.aws_default_region, familia=familia, cnes=cnes
    )


def limpar_cache() -> None:
    with _trava:
        _cache.clear()


def _com_cache(busca: BuscaSerie, familia: str, cnes: str) -> api.SerieProducaoApi | None:
    chave = (familia, cnes)
    with _trava:
        hit = _cache.get(chave)
    if hit and time.monotonic() - hit[0] < TTL_SEGUNDOS:
        return hit[1]
    serie = busca(familia, cnes)
    with _trava:
        _cache[chave] = (time.monotonic(), serie)
    return serie


def _ym(competencia: str) -> str:
    return f"{competencia[:4]}-{competencia[4:6]}"


def mensal_da_serie(serie: api.SerieProducaoApi) -> list[int]:
    """Soma procedimentos e fontes por competência, de `cobertura_inicio` a `cobertura_fim`."""
    por_mes: dict[str, int] = defaultdict(int)
    for r in serie.registros:
        por_mes[r.competencia] += r.frequencia
    ano, mes = int(serie.cobertura_inicio[:4]), int(serie.cobertura_inicio[4:])
    fim = int(serie.cobertura_fim)
    valores: list[int] = []
    while ano * 100 + mes <= fim:
        valores.append(por_mes.get(f"{ano}{mes:02d}", 0))
        ano, mes = (ano + 1, 1) if mes == 12 else (ano, mes + 1)
    return valores


def _buscar_varias(busca: BuscaSerie, pares: list[tuple[str, str]]) -> tuple[dict[tuple[str, str], api.SerieProducaoApi], int]:
    achadas: dict[tuple[str, str], api.SerieProducaoApi] = {}
    falhas = 0

    def um(par: tuple[str, str]):
        try:
            return par, _com_cache(busca, *par), False
        except (api.ProducaoApiErro, ValueError, OSError) as exc:
            log.warning("produção: falha em %s/%s: %s", par[0], par[1], getattr(exc, "status", None) or type(exc).__name__)
            return par, None, True

    with ThreadPoolExecutor(max_workers=CONCORRENCIA) as pool:
        for par, serie, falhou in pool.map(um, pares):
            falhas += falhou
            if serie is not None:
                achadas[par] = serie
    return achadas, falhas


def montar_producao(db: Session, *, busca: BuscaSerie | None = None) -> ProducaoRead:
    if busca is None:
        if not integracao_disponivel():
            return ProducaoRead(disponivel=False)
        busca = _busca_padrao
    entregas = repo.entregas_por_familia(db, api.FAMILIAS_API)
    habilitacoes = repo.habilitacoes_mais_recentes(db)
    com_entrega = repo.cnes_com_entrega(db)
    familias = sorted({e.familia for e in entregas})
    candidatos = sorted(c for c, h in habilitacoes.items() if h.habilitacao and c not in com_entrega)

    pares = {(e.familia, e.cnes) for e in entregas} | {(f, c) for f in familias for c in candidatos}
    achadas, falhas = _buscar_varias(busca, sorted(pares))

    series: list[SerieProducaoRead] = []
    for e in entregas:
        s = achadas.get((e.familia, e.cnes))
        if s is None:
            continue
        hab = habilitacoes.get(e.cnes)
        series.append(
            SerieProducaoRead(
                id=f"{e.nr_convenio}-{e.familia}",
                instrumento=e.nr_convenio,
                familia=e.familia,
                uf=e.uf or (hab.uf if hab else ""),
                habilitacao=hab.habilitacao if hab else None,
                entrega=e.data_entrega.strftime("%Y-%m"),
                inicio=_ym(s.cobertura_inicio),
                mensal=mensal_da_serie(s),
            )
        )
    controles = [
        ControleProducaoRead(
            id=f"{f}-{c}",
            familia=f,
            uf=habilitacoes[c].uf,
            habilitacao=habilitacoes[c].habilitacao,
            inicio=_ym(achadas[(f, c)].cobertura_inicio),
            mensal=mensal_da_serie(achadas[(f, c)]),
        )
        for f in familias
        for c in candidatos
        if (f, c) in achadas
    ]
    ultimo = {s.familia: _ym(s.cobertura_fim) for s in achadas.values()}
    versoes = {s.versao for s in achadas.values()}
    return ProducaoRead(
        disponivel=True,
        versao=next(iter(versoes)) if len(versoes) == 1 else None,
        ultimo_mes_por_familia=ultimo,
        series=series,
        controles=controles,
        falhas=falhas,
    )


# A carga fria leva minutos (limite de taxa da API): roda em segundo plano e a tela consulta de novo.
_estado: dict[str, object] = {"resultado": None, "quando": 0.0, "thread": None}
TTL_RESULTADO = 6 * 3600
TTL_RESULTADO_COM_FALHA = 600


def _executar(abrir_sessao: Callable[[], Session], busca: BuscaSerie | None) -> None:
    try:
        with abrir_sessao() as db:
            resultado = montar_producao(db, busca=busca)
        with _trava:
            _estado["resultado"], _estado["quando"] = resultado, time.monotonic()
    except Exception:  # noqa: BLE001 - a thread nunca pode derrubar o processo
        log.exception("produção: carga em segundo plano falhou")
    finally:
        with _trava:
            _estado["thread"] = None


def solicitar_producao(abrir_sessao: Callable[[], Session], busca: BuscaSerie | None = None) -> ProducaoRead:
    """Devolve o resultado em cache; se vencido ou ausente, dispara a carga e responde `carregando`."""
    if busca is None and not integracao_disponivel():
        return ProducaoRead(disponivel=False)
    with _trava:
        resultado = _estado["resultado"]
        ttl = TTL_RESULTADO_COM_FALHA if isinstance(resultado, ProducaoRead) and resultado.falhas else TTL_RESULTADO
        fresco = resultado is not None and time.monotonic() - float(_estado["quando"]) < ttl  # type: ignore[arg-type]
        if fresco:
            return resultado  # type: ignore[return-value]
        if _estado["thread"] is None:
            t = threading.Thread(target=_executar, args=(abrir_sessao, busca), daemon=True)
            _estado["thread"] = t
            t.start()
        # resultado vencido ainda serve enquanto recarrega
        if isinstance(resultado, ProducaoRead):
            return resultado
    return ProducaoRead(disponivel=True, carregando=True)


def limpar_estado() -> None:
    with _trava:
        _estado.update(resultado=None, quando=0.0, thread=None)
    limpar_cache()

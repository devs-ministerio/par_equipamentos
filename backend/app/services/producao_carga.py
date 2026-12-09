"""Carga de uma release da API privada de produção para `producao_serie` (uma vez por release).

Busca a série de cada instrumento entregue e de cada CNES de comparação, 4 chamadas em paralelo (a API
limita a taxa). Falha em qualquer chamada aborta a gravação: nunca se publica release parcial. A release
só vira vigente depois de gravada por inteiro, na mesma transação; a anterior continua guardada.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.config import settings
from app.domain_errors import ValidationError
from app.pipeline import producao_api as api
from app.repositories import producao as repo
from app.services.producao_impacto import mensal_da_serie

log = logging.getLogger(__name__)

BuscaSerie = Callable[[str, str], "api.SerieProducaoApi | None"]


@dataclass(frozen=True)
class ResumoCarga:
    versao: str | None
    consultados: int
    com_snapshot: int
    sem_snapshot: int
    ja_vigente: bool
    gravado: bool


def busca_padrao(familia: str, cnes: str) -> api.SerieProducaoApi | None:
    return api.buscar_serie(
        base_url=settings.sisgeo_dados_api_base_url, regiao=settings.aws_default_region, familia=familia, cnes=cnes
    )


def pares_a_consultar(db: Session) -> list[tuple[str, str]]:
    entregas = repo.entregas_por_familia(db, api.FAMILIAS_API)
    habilitacoes = repo.habilitacoes_mais_recentes(db)
    com_entrega = repo.cnes_com_entrega(db)
    familias = sorted({e.familia for e in entregas})
    candidatos = sorted(c for c, h in habilitacoes.items() if h.habilitacao and c not in com_entrega)
    return sorted({(e.familia, e.cnes) for e in entregas} | {(f, c) for f in familias for c in candidatos})


def _buscar(busca: BuscaSerie, pares: list[tuple[str, str]], concorrencia: int):
    def um(par: tuple[str, str]):
        try:
            return par, busca(*par), None
        except (api.ProducaoApiErro, ValueError, OSError) as exc:
            return par, None, f"{par[0]}/{par[1]}: {getattr(exc, 'status', None) or type(exc).__name__}"

    with ThreadPoolExecutor(max_workers=concorrencia) as pool:
        return list(pool.map(um, pares))


SONDAGEM_MAXIMA = 5


def _versao_da_api(busca: BuscaSerie, pares: list[tuple[str, str]]) -> tuple[str | None, int]:
    """Versão da release lida em poucas consultas (a primeira com série); evita ~1.600 chamadas por rodada agendada."""
    consultados = 0
    for par in pares[:SONDAGEM_MAXIMA]:
        _, serie, erro = _buscar(busca, [par], 1)[0]
        consultados += 1
        if erro:
            raise ValidationError(f"sondagem falhou; nada foi gravado. Ex.: {erro}")
        if serie is not None:
            return serie.versao, consultados
    return None, consultados


def carregar_release(
    *,
    db: Session,
    aplicar: bool,
    busca: BuscaSerie | None = None,
    concorrencia: int = 2,
    sondar: bool = False,
) -> ResumoCarga:
    pares = pares_a_consultar(db)
    # A busca na API leva minutos; sem encerrar a transação da leitura, o banco derruba a sessão ociosa.
    db.rollback()
    if sondar:
        # Rodada agendada: só busca tudo quando a API já está numa release que ainda não foi carregada.
        versao_api, consultados = _versao_da_api(busca or busca_padrao, pares)
        if versao_api is not None and repo.release_vigente(db) == versao_api:
            return ResumoCarga(
                versao=versao_api,
                consultados=consultados,
                com_snapshot=0,
                sem_snapshot=0,
                ja_vigente=True,
                gravado=False,
            )
    db.rollback()  # a leitura da release vigente reabriu a transação
    resultados = _buscar(busca or busca_padrao, pares, concorrencia)
    erros = [e for _, _, e in resultados if e]
    if erros:
        raise ValidationError(f"{len(erros)} consulta(s) falharam; nada foi gravado. Ex.: {erros[:3]}")
    achadas = {par: s for par, s, _ in resultados if s is not None}
    versoes = {s.versao for s in achadas.values()}
    if len(versoes) > 1:
        raise ValidationError(f"respostas de releases diferentes: {sorted(versoes)}")
    versao = next(iter(versoes), None)
    resumo = dict(consultados=len(pares), com_snapshot=len(achadas), sem_snapshot=len(pares) - len(achadas))
    if versao is None:
        raise ValidationError("a API não devolveu nenhuma série")
    if repo.release_vigente(db) == versao:
        return ResumoCarga(versao=versao, ja_vigente=True, gravado=False, **resumo)
    if not aplicar:
        return ResumoCarga(versao=versao, ja_vigente=False, gravado=False, **resumo)
    linhas = [
        {
            "versao": versao,
            "familia": f,
            "cnes": c,
            "cobertura_inicio": s.cobertura_inicio,
            "cobertura_fim": s.cobertura_fim,
            "mensal": mensal_da_serie(s),
        }
        for (f, c), s in achadas.items()
    ]
    repo.gravar_release(db, versao, linhas)
    repo.tornar_vigente(db, versao)
    repo.podar_releases(db)
    db.commit()
    return ResumoCarga(versao=versao, ja_vigente=False, gravado=True, **resumo)

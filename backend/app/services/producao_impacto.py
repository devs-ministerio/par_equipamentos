"""Séries mensais de procedimentos por CNES para a seção Produção (GET /monitoramento/producao).

Lê só do banco (`producao_serie`, release vigente), carregado por `scripts/sincronizar_producao.py`.
Regras: só instrumentos com CNES e entrega em família publicada; comparação só com CNES habilitados em
oncologia que nunca receberam entrega. `frequencia` é procedimento associado, não uso do aparelho.
"""

from __future__ import annotations

from collections import defaultdict

from sqlalchemy.orm import Session

from app.pipeline import producao_api as api
from app.pipeline.texto import capitalizar_nome
from app.repositories import producao as repo
from app.schemas_producao import ControleProducaoRead, ProducaoRead, SemSerieProducaoRead, SerieProducaoRead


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


def montar_producao(db: Session) -> ProducaoRead:
    versao = repo.release_vigente(db)
    if versao is None:
        return ProducaoRead(disponivel=False)
    guardadas = repo.series_da_release(db, versao)
    entregas = repo.entregas_por_familia(db, api.FAMILIAS_API)
    habilitacoes = repo.habilitacoes_mais_recentes(db)
    com_entrega = repo.cnes_com_entrega(db)
    cadastro = repo.cadastro_por_cnes(db, {e.cnes for e in entregas})
    familias = sorted({e.familia for e in entregas})
    candidatos = sorted(c for c, h in habilitacoes.items() if h.habilitacao and c not in com_entrega)

    series: list[SerieProducaoRead] = []
    sem_serie: list[SemSerieProducaoRead] = []
    for e in entregas:
        s = guardadas.get((e.familia, e.cnes))
        hab = habilitacoes.get(e.cnes)
        uf = e.uf or (hab.uf if hab else "")
        id_unidade = f"{e.nr_convenio}-{e.familia}-{e.data_entrega.isoformat()}"
        if s is None:
            sem_serie.append(
                SemSerieProducaoRead(
                    id=id_unidade,
                    instrumento=e.nr_convenio,
                    cnes=e.cnes,
                    estabelecimento=cadastro[e.cnes].nome if e.cnes in cadastro else None,
                    familia=e.familia,
                    uf=uf,
                    habilitacao=hab.habilitacao if hab else None,
                    entrega=e.data_entrega.strftime("%Y-%m"),
                    quantidade=e.quantidade,
                )
            )
            continue
        series.append(
            SerieProducaoRead(
                id=id_unidade,
                instrumento=e.nr_convenio,
                cnes=e.cnes,
                estabelecimento=cadastro[e.cnes].nome if e.cnes in cadastro else None,
                municipio=capitalizar_nome(cadastro[e.cnes].municipio) if e.cnes in cadastro else None,
                familia=e.familia,
                uf=uf,
                habilitacao=hab.habilitacao if hab else None,
                entrega=e.data_entrega.strftime("%Y-%m"),
                quantidade=e.quantidade,
                inicio=_ym(s.cobertura_inicio),
                mensal=list(s.mensal),
            )
        )
    controles = [
        ControleProducaoRead(
            id=f"{f}-{c}",
            cnes=c,
            familia=f,
            uf=habilitacoes[c].uf,
            habilitacao=habilitacoes[c].habilitacao,
            inicio=_ym(guardadas[(f, c)].cobertura_inicio),
            mensal=list(guardadas[(f, c)].mensal),
        )
        for f in familias
        for c in candidatos
        if (f, c) in guardadas
    ]
    return ProducaoRead(
        disponivel=True,
        versao=versao,
        ultimo_mes_por_familia={
            f: _ym(max(s.cobertura_fim for (ff, _), s in guardadas.items() if ff == f))
            for f in familias
            if any(ff == f for ff, _ in guardadas)
        },
        series=series,
        controles=controles,
        sem_serie=sem_serie,
    )

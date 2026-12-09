"""Carga do instantâneo mensal de habilitações, contra PostgreSQL real."""

from __future__ import annotations

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.base import engine
from app.db.models import HabilitacaoOnco
from app.domain_errors import ValidationError
from app.pipeline.habilitacoes_onco import COLUNA_ANO, FLAGS, ler_registros
from app.services.habilitacoes_onco import carregar_instantaneo

pytestmark = pytest.mark.db


@pytest.fixture
def db():
    conexao = engine.connect()
    transacao = conexao.begin()
    sessao = Session(bind=conexao, join_transaction_mode="create_savepoint")
    try:
        yield sessao
    finally:
        sessao.close()
        transacao.rollback()
        conexao.close()


def _registros(*cnes: str, unacon: int = 1, ano: int = 2019):
    linhas = []
    for c in cnes:
        linha = {"cnes": c, "estabelecimento": f"H {c}", "cod_ibge": 1, "municipio": "X", "uf": "SP"}
        linha.update({coluna: 0 for coluna in FLAGS})
        linha["REDEONCO_03_UNACON"] = unacon
        linha[COLUNA_ANO] = ano
        linhas.append(linha)
    registros, erros = ler_registros(linhas)
    assert erros == []
    return registros


def _total(db, ref):
    return db.scalar(select(func.count()).select_from(HabilitacaoOnco).where(HabilitacaoOnco.dt_referencia == ref))


def test_simulacao_nao_grava(db):
    r = carregar_instantaneo(db=db, dt_referencia=209901, registros=_registros("1", "2"), aplicar=False)
    assert (r.no_arquivo, r.novos, r.ja_no_banco) == (2, 2, 0)
    assert _total(db, 209901) == 0


def test_aplicar_e_idempotente_e_regrava_so_o_mes(db):
    carregar_instantaneo(db=db, dt_referencia=209902, registros=_registros("1"), aplicar=True)
    carregar_instantaneo(db=db, dt_referencia=209901, registros=_registros("1", "2"), aplicar=True)
    r = carregar_instantaneo(db=db, dt_referencia=209901, registros=_registros("2", "3", ano=2020), aplicar=True)
    assert (r.removidos, r.novos, r.alterados) == (1, 1, 1)
    assert _total(db, 209901) == 2
    assert _total(db, 209902) == 1


def test_referencia_invalida_e_arquivo_vazio(db):
    with pytest.raises(ValidationError):
        carregar_instantaneo(db=db, dt_referencia=202613, registros=_registros("1"), aplicar=False)
    with pytest.raises(ValidationError):
        carregar_instantaneo(db=db, dt_referencia=209901, registros=[], aplicar=True)

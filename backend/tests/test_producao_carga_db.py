"""Carga da release de produção e leitura pelo endpoint, contra PostgreSQL real."""

from __future__ import annotations

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.base import engine
from app.db.models import HabilitacaoOnco, ProducaoRelease, ProducaoSerie
from app.domain_errors import ValidationError
from app.pipeline.producao_api import ProducaoApiErro, RegistroProducao, SerieProducaoApi
from app.repositories import producao as repo
from app.services import producao_carga as carga
from app.services.producao_impacto import montar_producao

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


def _habilitar(db, *cnes):
    for c in cnes:
        db.add(HabilitacaoOnco(dt_referencia=202611, cnes=c, estabelecimento=f"H {c}", uf="SP", unacon=True))
    db.flush()


def _busca(versao="v1", falhar=None, sem=()):
    def busca(familia, cnes):
        if cnes == falhar:
            raise ProducaoApiErro("API respondeu 429", 429)
        if cnes in sem:
            return None
        return SerieProducaoApi(
            familia, cnes, versao, "202001", "202003", (), (RegistroProducao("202002", "p", "SIA", 5),)
        )

    return busca


def _isolar(monkeypatch, pares):
    monkeypatch.setattr(carga, "pares_a_consultar", lambda db: pares)


def test_simulacao_nao_grava(db, monkeypatch):
    _isolar(monkeypatch, [("pet_ct", "1111111"), ("pet_ct", "2222222")])
    r = carga.carregar_release(db=db, aplicar=False, busca=_busca())
    assert (r.versao, r.gravado, r.com_snapshot) == ("v1", False, 2)
    assert db.scalar(select(func.count()).select_from(ProducaoSerie)) == 0


def test_aplicar_grava_torna_vigente_e_e_idempotente(db, monkeypatch):
    _isolar(monkeypatch, [("pet_ct", "1111111"), ("pet_ct", "2222222")])
    r = carga.carregar_release(db=db, aplicar=True, busca=_busca(sem=("2222222",)))
    assert r.gravado and r.com_snapshot == 1 and r.sem_snapshot == 1
    assert repo.release_vigente(db) == "v1"
    linha = db.get(ProducaoSerie, ("v1", "pet_ct", "1111111"))
    assert linha.mensal == [0, 5, 0]
    outra = carga.carregar_release(db=db, aplicar=True, busca=_busca(sem=("2222222",)))
    assert outra.ja_vigente and not outra.gravado


def test_release_nova_vira_vigente_e_a_anterior_fica(db, monkeypatch):
    _isolar(monkeypatch, [("pet_ct", "1111111")])
    carga.carregar_release(db=db, aplicar=True, busca=_busca("v1"))
    carga.carregar_release(db=db, aplicar=True, busca=_busca("v2"))
    assert repo.release_vigente(db) == "v2"
    assert db.scalar(select(func.count()).select_from(ProducaoRelease)) == 2


def test_falha_numa_consulta_nao_grava_nada(db, monkeypatch):
    _isolar(monkeypatch, [("pet_ct", "1111111"), ("pet_ct", "2222222")])
    with pytest.raises(ValidationError):
        carga.carregar_release(db=db, aplicar=True, busca=_busca(falhar="2222222"))
    assert db.scalar(select(func.count()).select_from(ProducaoRelease)) == 0


def test_sem_release_a_leitura_fica_indisponivel(db):
    assert montar_producao(db).disponivel is False


def test_leitura_devolve_controles_da_release_vigente(db, monkeypatch):
    _habilitar(db, "3333333")
    _isolar(monkeypatch, [("pet_ct", "3333333")])
    carga.carregar_release(db=db, aplicar=True, busca=_busca())
    monkeypatch.setattr(repo, "entregas_por_familia", lambda *a: [])
    monkeypatch.setattr(repo, "cnes_com_entrega", lambda *a: set())
    r = montar_producao(db)
    assert r.disponivel and r.versao == "v1"
    assert r.series == [] and r.controles == []  # sem entrega não há família para comparar

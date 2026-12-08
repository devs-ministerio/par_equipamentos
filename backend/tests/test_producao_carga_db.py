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


def test_leitura_uma_linha_por_data_de_entrega_e_aponta_cnes_sem_producao(db, monkeypatch):
    from datetime import date

    _habilitar(db, "4444444")
    _isolar(monkeypatch, [("pet_ct", "5555555")])
    carga.carregar_release(db=db, aplicar=True, busca=_busca())
    entregas = [
        repo.EntregaProducao("1", "5555555", "SP", "pet_ct", date(2024, 3, 10), 2),
        repo.EntregaProducao("1", "5555555", "SP", "pet_ct", date(2024, 5, 2), 1),
        repo.EntregaProducao("2", "9999999", "SP", "pet_ct", date(2024, 4, 1), 1),
    ]
    monkeypatch.setattr(repo, "entregas_por_familia", lambda *a: entregas)
    monkeypatch.setattr(repo, "cnes_com_entrega", lambda *a: set())
    r = montar_producao(db)
    assert [(s.id, s.quantidade) for s in r.series] == [("1-pet_ct-2024-03-10", 2), ("1-pet_ct-2024-05-02", 1)]
    assert {s.cnes for s in r.series} == {"5555555"}
    assert [(x.id, x.cnes, x.entrega) for x in r.sem_serie] == [("2-pet_ct-2024-04-01", "9999999", "2024-04")]
    assert all(c.cnes for c in r.controles)


def test_entregas_so_contam_itens_controlados_por_unidade(db):
    from datetime import date
    from uuid import uuid4

    from app.db.models import (
        CnesEstabelecimento,
        Convenio,
        EntregaEquipamento,
        EquipamentoCatalogo,
        InstrumentoEquipamento,
        ItemPlano,
        UnidadeEquipamento,
    )

    catalogo = db.scalar(select(EquipamentoCatalogo).where(EquipamentoCatalogo.codigo == "mamografo"))
    assert catalogo is not None
    marca = uuid4().hex[:6]
    numero = f"PRD{marca}"
    cnes = str(int(marca, 16) % 9_000_000 + 1_000_000)
    db.add(CnesEstabelecimento(cnes=cnes, nome_estabelecimento=f"Hospital {marca}", uf="SP"))
    db.flush()
    conv = Convenio(numero=numero, objeto="x", convenente_nome="x", uf="SP", situacao="Em execução")
    db.add(conv)
    db.flush()
    inst = InstrumentoEquipamento(
        nr_convenio=numero, nome_convenente=f"Produção {marca}", tipo_contratacao="Convênio", uf="SP", cnes=cnes
    )
    db.add(inst)
    db.flush()
    entrega = EntregaEquipamento(
        instrumento_id=inst.id, data_ocorrencia=date(2025, 3, 10), chave_idempotencia=f"prd-{marca}"
    )
    db.add(entrega)
    db.flush()
    for ordem, controlado in enumerate((True, False), start=1):
        item = ItemPlano(
            convenio_id=conv.id,
            instrumento_id=inst.id,
            origem="manual",
            id_origem=f"manual:{numero}:{ordem}",
            descricao="Mamógrafo",
            catalogo_id=catalogo.id,
            tipo_lancamento="aquisicao",
            controla_unidade=controlado,
            quantidade_planejada=1,
        )
        db.add(item)
        db.flush()
        db.add(UnidadeEquipamento(entrega_id=entrega.id, item_id=item.id, ordem=1))
    db.flush()
    meus = [e for e in repo.entregas_por_familia(db, ("mamografo",)) if e.nr_convenio == numero]
    assert [(e.familia, e.quantidade) for e in meus] == [("mamografo", 1)]


def test_sondagem_evita_buscar_tudo_quando_a_release_ja_e_a_vigente(db, monkeypatch):
    _isolar(monkeypatch, [("pet_ct", "5555555"), ("pet_ct", "6666666"), ("pet_ct", "7777777")])
    carga.carregar_release(db=db, aplicar=True, busca=_busca("v1"))
    chamadas: list[tuple[str, str]] = []
    base = _busca("v1")

    def contando(familia, cnes):
        chamadas.append((familia, cnes))
        return base(familia, cnes)

    r = carga.carregar_release(db=db, aplicar=True, busca=contando, sondar=True)
    assert r.ja_vigente and not r.gravado and r.versao == "v1"
    assert len(chamadas) == 1  # só a sondagem, não as três séries


def test_sondagem_com_release_nova_busca_tudo_e_grava(db, monkeypatch):
    _isolar(monkeypatch, [("pet_ct", "5555555"), ("pet_ct", "6666666")])
    carga.carregar_release(db=db, aplicar=True, busca=_busca("v1"))
    chamadas: list[tuple[str, str]] = []
    base = _busca("v2")

    def contando(familia, cnes):
        chamadas.append((familia, cnes))
        return base(familia, cnes)

    r = carga.carregar_release(db=db, aplicar=True, busca=contando, sondar=True)
    assert r.gravado and r.versao == "v2"
    assert len(chamadas) == 3  # sondagem + as duas séries


def test_sondagem_que_falha_nao_grava_nada(db, monkeypatch):
    _isolar(monkeypatch, [("pet_ct", "5555555")])
    with pytest.raises(ValidationError, match="sondagem"):
        carga.carregar_release(db=db, aplicar=True, busca=_busca(falhar="5555555"), sondar=True)
    assert db.scalar(select(func.count()).select_from(ProducaoRelease)) == 0

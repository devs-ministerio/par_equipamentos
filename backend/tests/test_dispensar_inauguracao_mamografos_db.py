"""Dispensa de inauguração em lote: só mamógrafo entregue, concluído e sem resposta de inauguração."""

from __future__ import annotations

from datetime import date
from uuid import uuid4

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import engine
from app.db.models import (
    ConclusaoInstrumento,
    Convenio,
    EntregaEquipamento,
    EquipamentoCatalogo,
    EventoMarco,
    InstrumentoEquipamento,
    ItemPlano,
    MarcoCatalogo,
    UnidadeEquipamento,
)
from scripts.dispensar_inauguracao_mamografos_concluidos import MARCO_DISPENSADA, MARCO_PREVISAO, executar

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


def _catalogo(db, codigo):
    return db.execute(select(EquipamentoCatalogo).where(EquipamentoCatalogo.codigo == codigo)).scalar_one()


def _marco(db, codigo):
    return db.execute(select(MarcoCatalogo).where(MarcoCatalogo.codigo == codigo)).scalar_one()


def _instrumento(db, *, familia="mamografo", concluido=True, entregue=True, tipo="aquisicao"):
    numero = f"MM{uuid4().hex[:8]}"
    convenio = Convenio(numero=numero, objeto="x", convenente_nome="x", uf="ZZ", tipo_contratacao="Convênio")
    db.add(convenio)
    inst = InstrumentoEquipamento(nr_convenio=numero, nome_convenente="x", tipo_contratacao="Convênio", uf="ZZ")
    db.add(inst)
    db.flush()
    if concluido:
        db.add(ConclusaoInstrumento(instrumento_id=inst.id, resultado="integral", data_conclusao=date(2025, 1, 1)))
    item = ItemPlano(
        convenio_id=convenio.id,
        instrumento_id=inst.id,
        origem="manual",
        id_origem=f"t:{uuid4().hex}",
        descricao=familia,
        catalogo_id=_catalogo(db, familia).id,
        quantidade_planejada=1,
        tipo_lancamento=tipo,
    )
    db.add(item)
    db.flush()
    if entregue:
        entrega = EntregaEquipamento(
            instrumento_id=inst.id, data_ocorrencia=date(2024, 5, 2), chave_idempotencia=f"k{uuid4().hex}"
        )
        db.add(entrega)
        db.flush()
        db.add(UnidadeEquipamento(entrega_id=entrega.id, item_id=item.id, ordem=1))
        db.flush()
    return inst


def _ativos(db, inst, codigo):
    marco = _marco(db, codigo)
    return (
        db.execute(
            select(EventoMarco).where(
                EventoMarco.instrumento_id == inst.id,
                EventoMarco.marco_id == marco.id,
                EventoMarco.substituido_por_id.is_(None),
                EventoMarco.deletado_em.is_(None),
            )
        )
        .scalars()
        .all()
    )


def test_so_mamografo_concluido_entregue_e_sem_resposta(db):
    alvo = _instrumento(db)
    com_previsao = _instrumento(db)
    db.add(
        EventoMarco(
            instrumento_id=com_previsao.id, marco_id=_marco(db, MARCO_PREVISAO).id, data_prevista=date(2027, 1, 1)
        )
    )
    em_aberto = _instrumento(db, concluido=False)
    sem_entrega = _instrumento(db, entregue=False)
    outra_familia = _instrumento(db, familia="tomografo")
    rendimento = _instrumento(db, tipo="rendimento_aplicacao")
    db.flush()

    assert executar(db, aplicar=False) == [alvo.nr_convenio]
    assert _ativos(db, alvo, MARCO_DISPENSADA) == []

    assert executar(db, aplicar=True) == [alvo.nr_convenio]
    db.flush()
    assert len(_ativos(db, alvo, MARCO_DISPENSADA)) == 1
    for outro in (com_previsao, em_aberto, sem_entrega, outra_familia, rendimento):
        assert _ativos(db, outro, MARCO_DISPENSADA) == []
    assert executar(db, aplicar=True) == []  # idempotente

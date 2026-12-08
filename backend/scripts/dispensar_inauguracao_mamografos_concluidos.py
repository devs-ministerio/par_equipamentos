"""Grava "Inauguração dispensada" nos instrumentos concluídos com mamógrafo entregue e sem nenhuma resposta de inauguração.

Pedido do usuário (07/12/2026): mamógrafo não tem inauguração lançada; sem essa resposta o instrumento nunca conta como
em operação. Só entra instrumento no escopo que (1) tem mamógrafo de aquisição entregue, (2) está concluído (conclusão
confirmada ou evento antigo `fase_concluido`), (3) não tem Acelerador Linear e (4) não tem previsão, realizada nem
dispensada. Lançamento append-only, com AuditLog; idempotente. Sem ``--aplicar`` apenas simula.

Uso:
    python -m scripts.dispensar_inauguracao_mamografos_concluidos
    python -m scripts.dispensar_inauguracao_mamografos_concluidos --aplicar --confirmo-host HOST
"""

from __future__ import annotations

import argparse

from sqlalchemy import select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.audit import log_action
from app.db.base import SessionLocal, engine
from app.db.models import (
    ConclusaoInstrumento,
    EntregaEquipamento,
    EquipamentoCatalogo,
    EventoMarco,
    InstrumentoEquipamento,
    ItemPlano,
    UnidadeEquipamento,
)
from app.repositories import conclusoes as conclusoes_repo
from app.repositories import etapas_instrumento as etapas_repo
from app.repositories import monitoramento as monitoramento_repo
from app.repositories.convenios import instrumento_no_escopo

MARCO_PREVISAO = "cronograma_previsao_inauguracao"
MARCO_DISPENSADA = "cronograma_inauguracao_dispensada"
OBS = "Dispensada: mamógrafo concluído sem resposta de inauguração, ajuste em lote"


def _com_mamografo_entregue(db: Session) -> set[int]:
    linhas = db.execute(
        select(ItemPlano.instrumento_id)
        .join(EquipamentoCatalogo, EquipamentoCatalogo.id == ItemPlano.catalogo_id)
        .join(UnidadeEquipamento, UnidadeEquipamento.item_id == ItemPlano.id)
        .join(EntregaEquipamento, EntregaEquipamento.id == UnidadeEquipamento.entrega_id)
        .where(
            EquipamentoCatalogo.codigo == "mamografo",
            ItemPlano.tipo_lancamento == "aquisicao",
            ItemPlano.ativo.is_(True),
            EntregaEquipamento.deletado_em.is_(None),
            EntregaEquipamento.substituido_por_id.is_(None),
        )
    )
    return {i for (i,) in linhas if i is not None}


def selecionar(db: Session) -> list[InstrumentoEquipamento]:
    previsao = monitoramento_repo.obter_marco_por_codigo(db, MARCO_PREVISAO)
    dispensada = monitoramento_repo.obter_marco_por_codigo(db, MARCO_DISPENSADA)
    if previsao is None or dispensada is None:
        raise RuntimeError("Marcos de inauguração não encontrados no catálogo.")
    candidatos = _com_mamografo_entregue(db)
    instrumentos = db.scalars(
        select(InstrumentoEquipamento)
        .where(instrumento_no_escopo(), InstrumentoEquipamento.id.in_(candidatos))
        .order_by(InstrumentoEquipamento.id)
    ).all()
    com_acelerador = etapas_repo.ids_com_acelerador_linear(db, [i.id for i in instrumentos])
    escolhidos = []
    for inst in instrumentos:
        if inst.id in com_acelerador:
            continue
        concluido = db.scalars(
            select(ConclusaoInstrumento.id).where(
                ConclusaoInstrumento.instrumento_id == inst.id, ConclusaoInstrumento.deletado_em.is_(None)
            )
        ).first() is not None or bool(conclusoes_repo.eventos_concluido_legado(db, inst.id))
        if not concluido:
            continue
        if monitoramento_repo.obter_evento_mais_recente_do_marco(db, instrumento_id=inst.id, marco_id=previsao.id):
            continue
        if monitoramento_repo.obter_evento_mais_recente_do_marco(db, instrumento_id=inst.id, marco_id=dispensada.id):
            continue
        escolhidos.append(inst)
    return escolhidos


def executar(db: Session, *, aplicar: bool) -> list[str]:
    escolhidos = selecionar(db)
    if aplicar and escolhidos:
        dispensada = monitoramento_repo.obter_marco_por_codigo(db, MARCO_DISPENSADA)
        if dispensada is None:
            raise RuntimeError(f"Marco {MARCO_DISPENSADA} não existe no catálogo; nada foi gravado.")
        for inst in escolhidos:
            novo = EventoMarco(instrumento_id=inst.id, marco_id=dispensada.id, observacao=OBS, autor_id=None)
            monitoramento_repo.adicionar_evento(db, novo)
            log_action(
                db,
                user_id=None,
                entity_name="instrumento_equipamento",
                entity_id=inst.id,
                action="inauguracao_dispensada_mamografo_em_lote",
                details={"nr_convenio": inst.nr_convenio, "evento_id": novo.id},
            )
    return [i.nr_convenio for i in escolhidos]


def main(argv: list[str] | None = None) -> int:
    analisador = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    analisador.add_argument("--aplicar", action="store_true", help="grava; sem isso só simula")
    analisador.add_argument("--confirmo-host", default="", help="host do banco, exigido com --aplicar")
    args = analisador.parse_args(argv)
    url = make_url(str(engine.url))
    host = url.host or ""
    if args.aplicar and args.confirmo_host != host:
        print(f"Destino: host={host}. Para gravar, confirme com --confirmo-host {host}.")
        return 2
    print(f"Banco: {url.database} em {host}")
    with SessionLocal() as db:
        numeros = executar(db, aplicar=args.aplicar)
        if args.aplicar:
            db.commit()
        else:
            db.rollback()
    print(("Gravado" if args.aplicar else "Simulação: nada foi alterado") + f": {len(numeros)} instrumento(s).")
    print(", ".join(numeros))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

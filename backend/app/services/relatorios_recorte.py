"""Consultas do recorte do relatório de instrumentos e repasse.

Parte do pacote de relatórios; a fachada pública é `app.services.relatorios`.
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.db.models import (
    Convenio,
    PropostaCandidata,
)
from app.domain_errors import ValidationError
from app.pipeline.texto import normalizar_texto
from app.pipeline.tipo_proposta import tipo_da_proposta
from app.repositories import convenios as convenios_repo
from app.repositories import equipamento_marcadores as equipamento_marcadores_repo
from app.repositories import itens_equipamento as itens_equipamento_repo
from app.repositories import monitoramento as monitoramento_repo
from app.repositories import propostas_candidatas_relatorio as propostas_repo
from app.repositories.limites_relatorio import LimiteConsultaExcedido
from app.services.monitoramento_instrumentos import InstrumentoComFase, listar_monitorados_para_relatorio
from app.services.relatorios_filtro import FiltroRelatorio

# ---------------------------------------------------------------------
# Instrumentos e repasse (convênios + propostas candidatas + monitoramento).
# ---------------------------------------------------------------------


def _convenios(db: Session, filtro: FiltroRelatorio) -> list[Convenio]:
    if filtro.etapa == "propostas" or filtro.situacao_origem == "proposta":
        return []
    convenios = _convenios_do_recorte(db, filtro)
    if filtro.situacao_origem == "monitoramento":
        numeros = {i.instrumento.nr_convenio for i in _instrumentos(db, filtro)}
        convenios = [c for c in convenios if c.numero in numeros]
    if filtro.etapa is None:
        return convenios
    monitorados = monitoramento_repo.numeros_com_monitoramento(db, {c.numero for c in convenios})
    duplicadas = {p.cd_parceria for p in _propostas(db, filtro) if p.tem_parceria}
    return [
        c
        for c in convenios
        if (c.numero in monitorados) == (filtro.etapa == "monitorado")
        and not (c.tipo_contratacao == "FAF" and c.numero in duplicadas)
    ]


def _convenios_do_recorte(db: Session, filtro: FiltroRelatorio) -> list[Convenio]:
    return convenios_repo.listar_convenios_filtrados(
        db,
        ufs=filtro.ufs(),
        municipio=filtro.municipio_do_escopo(),
        cnes=filtro.cnes_do_escopo(),
        ano_inicio=filtro.ano_inicio,
        ano_fim=filtro.ano_fim,
        situacao=filtro.situacao if filtro.situacao_origem in (None, "instrumento") else None,
        programa=filtro.programa,
        tipo_contratacao=filtro.tipo_contratacao,
        equipamento=filtro.equipamento,
        busca=filtro.busca,
    )


def _propostas(db: Session, filtro: FiltroRelatorio) -> list[PropostaCandidata]:
    if filtro.situacao_origem in ("instrumento", "monitoramento"):
        return []
    propostas = _propostas_do_recorte(db, filtro)
    if filtro.situacao_origem == "proposta" and filtro.situacao:
        alvo = normalizar_texto(filtro.situacao)
        propostas = [p for p in propostas if normalizar_texto(p.situacao_proposta) == alvo]
    # Os demais filtros valem para todas as seções; proposta é FAF ou PRONON.
    if filtro.tipo_contratacao:
        alvo = normalizar_texto(filtro.tipo_contratacao)
        propostas = [p for p in propostas if normalizar_texto(tipo_da_proposta(p.nm_programa)) == alvo]
    if filtro.programa:
        alvo = normalizar_texto(filtro.programa)
        propostas = [p for p in propostas if normalizar_texto(p.nm_programa) == alvo]
    if filtro.busca:
        alvo = normalizar_texto(filtro.busca)
        propostas = [
            p
            for p in propostas
            if alvo in normalizar_texto(f"{p.cd_parceria or ''} {p.id_proposta} {p.nm_proponente} {p.municipio or ''}")
        ]
    if filtro.equipamento:
        ids = equipamento_marcadores_repo.ids_com_equipamento(
            db, "proposta_candidata", {p.id for p in propostas}, filtro.equipamento
        )
        propostas = [p for p in propostas if p.id in ids]
    if filtro.etapa == "propostas":
        return [p for p in propostas if not p.tem_parceria]
    if filtro.etapa is not None:
        confirmadas = [p for p in propostas if p.tem_parceria]
        numeros = {p.cd_parceria or str(p.id_proposta) for p in confirmadas}
        monitorados = monitoramento_repo.numeros_com_monitoramento(db, numeros)
        return [
            p
            for p in confirmadas
            if ((p.cd_parceria or str(p.id_proposta)) in monitorados) == (filtro.etapa == "monitorado")
        ]
    return propostas


def _propostas_do_recorte(db: Session, filtro: FiltroRelatorio) -> list[PropostaCandidata]:
    # Geografia e período aqui; situação, programa, tipo, equipamento e busca em `_propostas`.
    return propostas_repo.listar_propostas_filtradas(
        db,
        ufs=filtro.ufs(),
        municipio=filtro.municipio_do_escopo(),
        cnes=filtro.cnes_do_escopo(),
        ano_inicio=filtro.ano_inicio,
        ano_fim=filtro.ano_fim,
    )


def previa_propostas(
    *, db: Session, filtro: FiltroRelatorio, pagina: int, limite: int
) -> tuple[int, list[tuple[str, str]]]:
    if filtro.etapa != "propostas":
        raise ValidationError("Selecione a etapa Propostas para consultar a prévia.")
    try:
        propostas = _propostas(db, filtro)
    except LimiteConsultaExcedido as exc:
        raise ValidationError("O recorte excede o limite seguro. Refine os filtros e tente novamente.") from exc
    inicio = (pagina - 1) * limite
    return len(propostas), [(str(p.id_proposta), p.nm_proponente or "") for p in propostas[inicio : inicio + limite]]


def _instrumentos(db: Session, filtro: FiltroRelatorio) -> list[InstrumentoComFase]:
    if filtro.etapa in ("sem", "propostas") or filtro.situacao_origem in ("instrumento", "proposta"):
        return []
    instrumentos = _instrumentos_do_recorte(db, filtro)
    if filtro.situacao_origem == "monitoramento" and filtro.situacao:
        alvo = normalizar_texto(filtro.situacao)
        instrumentos = [i for i in instrumentos if normalizar_texto(i.fase_atual) == alvo]
    if filtro.programa:
        alvo = normalizar_texto(filtro.programa)
        instrumentos = [i for i in instrumentos if normalizar_texto(i.instrumento.programa) == alvo]
    if filtro.busca:
        alvo = normalizar_texto(filtro.busca)
        instrumentos = [
            i
            for i in instrumentos
            if alvo
            in normalizar_texto(
                f"{i.instrumento.nr_convenio} {i.instrumento.nome_convenente or ''} {i.instrumento.municipio or ''}"
            )
        ]
    if filtro.equipamento:
        todos = {i.instrumento.id for i in instrumentos}
        # Marcador cadastrado OU item controlado da família: PERSUS I não tem marcador, só o item do plano.
        ids = equipamento_marcadores_repo.ids_com_equipamento(
            db, "instrumento_equipamento", todos, filtro.equipamento
        ) | itens_equipamento_repo.instrumentos_com_familia(db, todos, filtro.equipamento)
        instrumentos = [i for i in instrumentos if i.instrumento.id in ids]
    return instrumentos


def _instrumentos_do_recorte(db: Session, filtro: FiltroRelatorio) -> list[InstrumentoComFase]:
    # Geografia, período e tipo aqui; situação, programa, equipamento e busca em `_instrumentos`.
    return listar_monitorados_para_relatorio(
        db=db,
        ufs=filtro.ufs(),
        municipio=filtro.municipio_do_escopo(),
        cnes=filtro.cnes_do_escopo(),
        ano_inicio=filtro.ano_inicio,
        ano_fim=filtro.ano_fim,
        tipo_contratacao=filtro.tipo_contratacao,
    )

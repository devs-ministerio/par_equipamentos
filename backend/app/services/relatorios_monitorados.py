"""Recorte e linhas compartilhados pela prévia e pelas exportações do monitoramento."""

from dataclasses import replace
from datetime import date
from typing import Literal

from sqlalchemy.orm import Session

from app.domain_errors import ValidationError
from app.repositories.limites_relatorio import LimiteConsultaExcedido
from app.services.fase_acompanhamento import FaseAcompanhamento
from app.services.fatos_instrumento import carregar_etapas
from app.services.monitoramento_instrumentos import InstrumentoComFase
from app.services.relatorios_equipamentos_modelo import montar_equipamentos
from app.services.relatorios_equipamentos_resumo import SituacaoEquipamento as SituacaoEquipamento
from app.services.relatorios_filtro import FiltroRelatorio, Nivel
from app.services.relatorios_instrumentos_modelo import montar_instrumentos
from app.services.relatorios_modelo import Celula, RelatorioMonitorado  # noqa: F401
from app.services.relatorios_periodo_etapa import anos_da_referencia, no_periodo
from app.services.relatorios_producao_modelo import montar_producao_equipamentos
from app.services.relatorios_propostas_modelo import montar_propostas
from app.services.relatorios_recorte import _instrumentos

TipoMonitorado = Literal["equipamentos_monitorados", "instrumentos_monitorados", "propostas", "producao_equipamentos"]


def montar_relatorio_monitorado(
    *,
    db: Session,
    tipo: TipoMonitorado,
    nivel: Nivel,
    filtro: FiltroRelatorio,
    situacoes: tuple[SituacaoEquipamento, ...] = (),
    fases: tuple[FaseAcompanhamento, ...] = (),
    incluir_valores_unitarios: bool = False,
) -> RelatorioMonitorado:
    try:
        return _montar(db, tipo, nivel, filtro, situacoes, fases, incluir_valores_unitarios)
    except LimiteConsultaExcedido as exc:
        raise ValidationError("O recorte excede o limite seguro. Refine os filtros e tente novamente.") from exc


def situacoes_do_recorte(
    filtro: FiltroRelatorio, situacoes: tuple[SituacaoEquipamento, ...]
) -> tuple[SituacaoEquipamento, ...]:
    """Ano por início de operação só vale para equipamento em operação: planejado de instrumento já entregue fica fora."""
    if filtro.periodo_por == "inicio_operacao" and (filtro.ano_inicio is not None or filtro.ano_fim is not None):
        return ("em_operacao",)
    return situacoes


def _recorte_monitorado(
    db: Session, filtro: FiltroRelatorio, *, equipamentos: bool, fases: tuple[FaseAcompanhamento, ...]
) -> list[InstrumentoComFase]:
    candidatos = _instrumentos(
        db,
        replace(
            filtro,
            ano_inicio=None,
            ano_fim=None,
            equipamento=None if equipamentos else filtro.equipamento,
            situacao_origem="monitoramento",
        ),
    )
    ano_inicio, ano_fim = filtro.ano_inicio, filtro.ano_fim
    fases_selecionadas = {fase.value for fase in fases} if not equipamentos else set()
    por_etapa = filtro.por_etapa() and (ano_inicio is not None or ano_fim is not None)
    etapas = (
        {e.nr_convenio: e for e in carregar_etapas(db=db, instrumentos=[i.instrumento for i in candidatos])}
        if por_etapa
        else {}
    )

    def no_recorte_de_anos(i: InstrumentoComFase) -> bool:
        if por_etapa:
            anos = anos_da_referencia(etapas.get(i.instrumento.nr_convenio), filtro.periodo_por)
            return no_periodo(anos, ano_inicio, ano_fim)
        if ano_inicio is None and ano_fim is None:
            return True
        ano = i.instrumento.ano_instrumento
        return ano is not None and (ano_inicio is None or ano >= ano_inicio) and (ano_fim is None or ano <= ano_fim)

    return [
        i
        for i in candidatos
        if (not fases_selecionadas or i.fase_atual in fases_selecionadas) and no_recorte_de_anos(i)
    ]


def _montar(
    db: Session,
    tipo: TipoMonitorado,
    nivel: Nivel,
    filtro: FiltroRelatorio,
    situacoes: tuple[SituacaoEquipamento, ...],
    fases: tuple[FaseAcompanhamento, ...],
    incluir_valores_unitarios: bool,
) -> RelatorioMonitorado:
    completo = nivel == "completo"
    referencia = date.today()
    if tipo == "propostas":
        return montar_propostas(db=db, filtro=filtro, completo=completo, referencia=referencia)
    if tipo == "producao_equipamentos":
        # Por início de operação, o período recorta os instrumentos; senão vale a data de entrega (no modelo).
        por_operacao = filtro.por_etapa()
        recorte_producao = _recorte_monitorado(
            db,
            filtro if por_operacao else replace(filtro, ano_inicio=None, ano_fim=None, periodo_por="ano_instrumento"),
            equipamentos=True,
            fases=(),
        )
        # Produção só vale para equipamento em operação (a mesma regra do Painel de Gestão).
        etapas_producao = carregar_etapas(db=db, instrumentos=[i.instrumento for i in recorte_producao])
        return montar_producao_equipamentos(
            db=db,
            numeros={e.nr_convenio for e in etapas_producao if e.modo_operacao is not None},
            filtro=replace(filtro, ano_inicio=None, ano_fim=None) if por_operacao else filtro,
            completo=completo,
            referencia=referencia,
        )
    equipamentos = tipo == "equipamentos_monitorados"
    recorte = _recorte_monitorado(db, filtro, equipamentos=equipamentos, fases=fases)
    instrumentos = [i.instrumento for i in recorte]
    etapas = {e.nr_convenio: e for e in carregar_etapas(db=db, instrumentos=instrumentos)}
    if not equipamentos:
        return montar_instrumentos(
            db=db,
            recorte=recorte,
            etapas=etapas,
            filtro=filtro,
            fases=tuple(dict.fromkeys(f.value for f in fases)),
            completo=completo,
            referencia=referencia,
            incluir_valores_unitarios=incluir_valores_unitarios,
        )

    return montar_equipamentos(
        db=db,
        recorte=recorte,
        etapas=etapas,
        filtro=filtro,
        situacoes=situacoes_do_recorte(filtro, situacoes),
        completo=completo,
        referencia=referencia,
    )

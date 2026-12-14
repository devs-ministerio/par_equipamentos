"""Período por início de operação e inauguração prevista nos relatórios de monitoramento (sem banco)."""

from datetime import date

import pytest

from app.domain_errors import ValidationError
from app.schemas_monitoramento import EtapasInstrumentoRead, UnidadesEntreguesRead
from app.services.relatorios_filtro import FiltroRelatorio
from app.services.relatorios_monitorados import situacoes_do_recorte
from app.services.relatorios_periodo_etapa import anos_da_referencia, no_periodo


def _etapa(**campos) -> EtapasInstrumentoRead:
    return EtapasInstrumentoRead(nr_convenio="1", **campos)


def test_inicio_de_operacao_inaugurada_usa_o_ano_da_inauguracao() -> None:
    etapa = _etapa(modo_operacao="inaugurada", inauguracao=date(2026, 4, 12))
    assert anos_da_referencia(etapa, "inicio_operacao") == {2026}


def test_inicio_de_operacao_dispensada_usa_os_anos_das_entregas() -> None:
    etapa = _etapa(
        modo_operacao="dispensada",
        unidades_entregues=[
            UnidadesEntreguesRead(data=date(2023, 8, 29), quantidade=1),
            UnidadesEntreguesRead(data=date(2024, 1, 2), quantidade=1),
        ],
    )
    assert anos_da_referencia(etapa, "inicio_operacao") == {2023, 2024}


def test_sem_operacao_ou_sem_etapa_nao_tem_ano() -> None:
    assert anos_da_referencia(_etapa(), "inicio_operacao") == set()
    assert anos_da_referencia(None, "inicio_operacao") == set()


def test_inauguracao_prevista_usa_o_ano_da_previsao_e_ignora_a_realizada() -> None:
    assert anos_da_referencia(_etapa(previsao_inauguracao=date(2027, 2, 28)), "inauguracao_prevista") == {2027}
    realizada = _etapa(inauguracao=date(2026, 4, 12), previsao_inauguracao=date(2026, 4, 12))
    assert anos_da_referencia(realizada, "inauguracao_prevista") == set()


@pytest.mark.parametrize(
    ("anos", "inicio", "fim", "esperado"),
    [
        ({2024}, 2023, 2026, True),
        ({2022}, 2023, 2026, False),
        ({2022, 2025}, 2023, 2026, True),
        (set(), 2023, 2026, False),
        (set(), None, None, True),
    ],
)
def test_no_periodo(anos: set[int], inicio: int | None, fim: int | None, esperado: bool) -> None:
    assert no_periodo(anos, inicio, fim) is esperado


def test_referencia_de_etapa_so_vale_em_equipamentos_e_instrumentos() -> None:
    filtro = FiltroRelatorio(escopo="brasil", periodo_por="inicio_operacao", ano_inicio=2023, ano_fim=2026)
    filtro.validar_referencia_do_periodo("equipamentos_monitorados")
    filtro.validar_referencia_do_periodo("instrumentos_monitorados")
    with pytest.raises(ValidationError):
        filtro.validar_referencia_do_periodo("propostas")
    with pytest.raises(ValidationError):
        filtro.validar_referencia_do_periodo(None)


def test_rotulo_do_periodo_informa_a_referencia() -> None:
    filtro = FiltroRelatorio(escopo="brasil", periodo_por="inicio_operacao", ano_inicio=2023, ano_fim=2026)
    assert filtro.periodo_referencia() == "2023 a 2026 (início de operação)"
    assert filtro.titulo() == "Brasil -- 2023 a 2026 (início de operação)"
    padrao = FiltroRelatorio(escopo="brasil", ano_inicio=2023, ano_fim=2026)
    assert padrao.periodo_referencia() == "2023 a 2026"


def test_previa_de_encerrados_aceita_data_do_evento_e_recusa_referencia_de_etapa() -> None:
    por_data = FiltroRelatorio(escopo="brasil", periodo_por="data_do_evento", data_inicio=date(2026, 1, 1))
    assert por_data.filtro_encerrados().data_inicio == date(2026, 1, 1)
    por_etapa = FiltroRelatorio(escopo="brasil", periodo_por="inicio_operacao", ano_inicio=2023, ano_fim=2026)
    with pytest.raises(ValidationError):
        por_etapa.filtro_encerrados()


def test_ano_isolado_fica_aberto_do_outro_lado() -> None:
    so_inicio = FiltroRelatorio(escopo="brasil", ano_inicio=2023)
    assert (so_inicio.ano_inicio, so_inicio.ano_fim) == (2023, None)
    assert so_inicio.texto_do_periodo() == "2023 em diante"
    so_fim = FiltroRelatorio(escopo="brasil", ano_fim=2023)
    assert (so_fim.ano_inicio, so_fim.ano_fim) == (None, 2023)
    assert so_fim.texto_do_periodo() == "até 2023"
    assert FiltroRelatorio(escopo="brasil", ano_inicio=2023, ano_fim=2023).texto_do_periodo() == "2023"
    assert FiltroRelatorio(escopo="brasil", ano_inicio=2023, ano_fim=2025).texto_do_periodo() == "2023 a 2025"


def test_titulo_e_referencia_aceitam_limite_unico() -> None:
    filtro = FiltroRelatorio(escopo="brasil", ano_inicio=2023, periodo_por="inicio_operacao")
    assert filtro.titulo() == "Brasil -- 2023 em diante (início de operação)"
    assert filtro.periodo_referencia() == "2023 em diante (início de operação)"
    assert FiltroRelatorio(escopo="brasil", ano_fim=2024).periodo_referencia() == "até 2024"


def test_ano_por_inicio_de_operacao_so_traz_equipamento_em_operacao() -> None:
    # Instrumento com 1 acelerador em operação e outro planejado: o planejado não entra no recorte por operação.
    por_operacao = FiltroRelatorio(escopo="brasil", ano_inicio=2023, ano_fim=2026, periodo_por="inicio_operacao")
    assert situacoes_do_recorte(por_operacao, ()) == ("em_operacao",)
    assert situacoes_do_recorte(por_operacao, ("planejado", "entregue")) == ("em_operacao",)


def test_sem_ano_ou_por_outra_referencia_mantem_as_situacoes_escolhidas() -> None:
    sem_ano = FiltroRelatorio(escopo="brasil", periodo_por="inicio_operacao")
    por_instrumento = FiltroRelatorio(escopo="brasil", ano_inicio=2023, periodo_por="ano_instrumento")
    assert situacoes_do_recorte(sem_ano, ("planejado",)) == ("planejado",)
    assert situacoes_do_recorte(por_instrumento, ()) == ()

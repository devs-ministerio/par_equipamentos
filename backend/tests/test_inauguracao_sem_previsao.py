"""Inauguração realizada não pode ficar com data prevista junto (o Painel leria como previsão)."""

from datetime import date

from app.db.models import MarcoCatalogo
from app.services.monitoramento_registro_eventos import NovoEventoMonitorado, _sem_previsao_se_realizada

DIA = date(2026, 10, 17)


def _marco(codigo: str) -> MarcoCatalogo:
    return MarcoCatalogo(codigo=codigo)


def test_realizada_descarta_a_previsao_na_inauguracao() -> None:
    dados = NovoEventoMonitorado(marco_id=1, data_ocorrencia=DIA, data_prevista=DIA)
    resultado = _sem_previsao_se_realizada(_marco("cronograma_previsao_inauguracao"), dados)
    assert resultado.data_ocorrencia == DIA
    assert resultado.data_prevista is None


def test_previsao_sozinha_nao_muda() -> None:
    dados = NovoEventoMonitorado(marco_id=1, data_prevista=DIA)
    assert _sem_previsao_se_realizada(_marco("cronograma_previsao_inauguracao"), dados) is dados


def test_outros_marcos_mantem_as_duas_datas() -> None:
    dados = NovoEventoMonitorado(marco_id=1, data_ocorrencia=DIA, data_prevista=DIA)
    assert _sem_previsao_se_realizada(_marco("cronograma_licenca_operacao"), dados) is dados

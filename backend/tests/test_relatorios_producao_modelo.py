from datetime import date
from unittest.mock import MagicMock

import pytest
from sqlalchemy.orm import Session

from app.reports.monitorados import gerar_monitorados
from app.schemas_producao import ProducaoRead, SemSerieProducaoRead, SerieProducaoRead
from app.services import relatorios_producao_modelo as modelo
from app.services.relatorios_filtro import FiltroRelatorio


def _serie(instrumento: str, familia: str = "acelerador_linear", entrega: str = "2023-01") -> SerieProducaoRead:
    return SerieProducaoRead(
        id=f"{instrumento}-{familia}",
        instrumento=instrumento,
        cnes="1",
        familia=familia,
        uf="MG",
        habilitacao=None,
        entrega=entrega,
        inicio="2022-01",
        mensal=[100] * 12 + [0] + [150] * 12 + [1],  # último mês (incompleto) é descartado
    )


@pytest.fixture
def producao(monkeypatch):
    dados = ProducaoRead(
        disponivel=True,
        series=[_serie("A"), _serie("B", "pet_ct"), _serie("C"), _serie("D", entrega="2021-01")],
        sem_serie=[
            SemSerieProducaoRead(
                id="x",
                instrumento="A",
                cnes="2",
                familia="acelerador_linear",
                uf="MG",
                habilitacao=None,
                entrega="2023-02",
            )
        ],
    )
    monkeypatch.setattr(modelo, "montar_producao", lambda db: dados)


def _montar(filtro: FiltroRelatorio, numeros: set[str], completo: bool = False):
    return modelo.montar_producao_equipamentos(
        db=MagicMock(spec=Session),
        numeros=numeros,
        filtro=filtro,
        completo=completo,
        referencia=date(2026, 12, 9),
    )


def test_recorte_por_instrumento_periodo_de_entrega_e_equipamento(producao):
    r = _montar(FiltroRelatorio(escopo="brasil", equipamento="Acelerador Linear"), {"A", "B", "D"})
    assert [linha[0] for linha in r.linhas] == ["A"]  # B é PET-CT, C fora do recorte, D entregue antes de 2022
    assert r.linhas[0][10] == 50.0 and r.linhas[0][11] == "Calculada"
    assert len(r.abas[-1].linhas) == 1  # sem série


def test_ano_isolado_filtra_a_entrega(producao):
    assert _montar(FiltroRelatorio(escopo="brasil", ano_inicio=2024), {"A"}).linhas == []


@pytest.mark.parametrize("formato", ["xlsx", "docx"])
@pytest.mark.parametrize("nivel", ["simplificado", "completo"])
def test_exporta_nos_dois_formatos(producao, formato, nivel):
    r = _montar(FiltroRelatorio(escopo="brasil"), {"A", "B"}, completo=nivel == "completo")
    assert gerar_monitorados(r, formato=formato, recorte="Brasil", nivel=nivel)[:2] == b"PK"
    assert any(a.titulo == "Série mensal" for a in r.abas) == (nivel == "completo")


def test_descarta_o_ultimo_mes_como_o_painel(producao):
    r = _montar(FiltroRelatorio(escopo="brasil", equipamento="Acelerador Linear"), {"A"})
    assert r.linhas[0][9] == 150.0  # o mês final (1) não entra na média de depois

from app.services.producao_variacao import calcular_variacao


def serie(antes: list[int], depois: list[int]) -> tuple[str, str, list[int]]:
    """Série a partir de 2022-01; a entrega cai no mês logo depois dos `antes`."""
    mes = len(antes)
    entrega = f"{2022 + mes // 12}-{mes % 12 + 1:02d}"
    return "2022-01", entrega, [*antes, 0, *depois]


def test_variacao_bruta_media_depois_contra_media_antes():
    inicio, entrega, mensal = serie([100] * 12, [150] * 12)
    v = calcular_variacao(inicio, entrega, mensal)
    assert v.situacao == "calculada"
    assert v.media_antes == 100 and v.media_depois == 150
    assert round(v.variacao_pct or 0, 6) == 50.0
    assert not v.retomada


def test_aguarda_meses_quando_falta_horizonte():
    inicio, entrega, mensal = serie([100] * 12, [150] * 5)
    assert calcular_variacao(inicio, entrega, mensal).situacao == "aguardando"


def test_servico_novo_nao_tem_variacao():
    inicio, entrega, mensal = serie([0] * 12, [10] * 12)
    v = calcular_variacao(inicio, entrega, mensal)
    assert v.situacao == "servico_novo" and v.variacao_pct is None


def test_sem_producao_depois():
    inicio, entrega, mensal = serie([100] * 12, [0] * 12)
    assert calcular_variacao(inicio, entrega, mensal).situacao == "sem_producao_depois"


def test_retomada_usa_base_anterior_a_parada():
    # produzia 100, parou 12 meses antes da entrega e voltou depois: a base é a de antes da parada.
    inicio, entrega, mensal = serie([100] * 12 + [0] * 12, [120] * 12)
    v = calcular_variacao(inicio, entrega, mensal)
    assert v.retomada and v.media_antes == 100 and round(v.variacao_pct or 0) == 20

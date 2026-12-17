import inspect

from app.routers.monitoramento import listar_instrumentos


def test_teto_da_lista_de_instrumentos_cobre_o_universo_monitorado():
    """O Painel lê a lista inteira: com teto de 500 e 524 instrumentos, os últimos sumiam dos totais."""
    limite = inspect.signature(listar_instrumentos).parameters["limit"].default
    assert limite.default >= 2000

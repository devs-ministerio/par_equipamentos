"""Leitura e validação das habilitações em oncologia (funções puras)."""

from __future__ import annotations

from app.pipeline.habilitacoes_onco import COLUNA_ANO, FLAGS, ler_registros, normalizar_cnes


def _linha(**extra):
    base = {
        "cnes": "2077485",
        "estabelecimento": "HOSPITAL X",
        "cod_ibge": 355030,
        "municipio": "SAO PAULO",
        "uf": "sp",
    }
    base.update({coluna: 0 for coluna in FLAGS})
    base["REDEONCO_03_UNACON"] = 1
    base[COLUNA_ANO] = 2019
    base.update(extra)
    return base


def test_normaliza_cnes():
    assert normalizar_cnes("15644") == "0015644"
    assert normalizar_cnes(15644.0) == "0015644"
    assert normalizar_cnes("0015644") == "0015644"
    assert normalizar_cnes("abc") is None
    assert normalizar_cnes("123456789") is None
    assert normalizar_cnes(None) is None
    assert normalizar_cnes("0") is None


def test_linha_valida_vira_registro():
    registros, erros = ler_registros([_linha()])
    assert erros == []
    r = registros[0]
    assert (r.cnes, r.uf, r.ano_habilitacao) == ("2077485", "SP", 2019)
    assert r.flags["unacon"] is True and r.flags["cacon"] is False
    assert r.como_linha(202611)["dt_referencia"] == 202611


def test_aponta_cnes_repetido_e_invalido():
    _, erros = ler_registros([_linha(), _linha(), _linha(cnes="x")])
    assert any("repetido" in e for e in erros)
    assert any("CNES inválido" in e for e in erros)


def test_exige_flag_zero_ou_um_e_exclusividade():
    _, erros = ler_registros([_linha(REDEONCO_04_serv_radio=2)])
    assert any("0 ou 1" in e for e in erros)
    _, erros = ler_registros([_linha(REDEONCO_02_CACON=1)])
    assert any("CACON e UNACON" in e for e in erros)


def test_ano_implausivel_e_uf_invalida():
    _, erros = ler_registros([_linha(**{COLUNA_ANO: 1850})])
    assert any("implausível" in e for e in erros)
    _, erros = ler_registros([_linha(uf="")])
    assert any("UF inválida" in e for e in erros)


def test_ano_ausente_e_aceito():
    registros, erros = ler_registros([_linha(**{COLUNA_ANO: None})])
    assert erros == [] and registros[0].ano_habilitacao is None

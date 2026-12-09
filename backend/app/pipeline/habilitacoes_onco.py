"""Habilitações em oncologia por estabelecimento (rede CACON/UNACON).

Fonte: planilha `REDE_ONCO (DADOS).xlsx` (equipe de dados), publicada em parquet por mês de referência.
Só as habilitações `REDEONCO_01` a `13` e o ano (`14`); aceleradores (`05`, `21` a `23`) ficam de fora porque
os equipamentos vêm do monitoramento. Funções puras: leitura, normalização e validação.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

# Coluna da fonte -> campo da tabela `habilitacao_onco`. O sentido segue o DICIONÁRIO da planilha.
FLAGS: dict[str, str] = {
    "REDEONCO_01_alta_comple": "alta_complexidade",
    "REDEONCO_02_CACON": "cacon",
    "REDEONCO_03_UNACON": "unacon",
    "REDEONCO_04_serv_radio": "serv_radio",
    "REDEONCO_06_cmp_hospitalar": "cmp_hospitalar",
    "REDEONCO_07_ser_hematologia": "ser_hematologia",
    "REDEONCO_08_ser_radioterapia": "ser_radioterapia",
    "REDEONCO_09_ser_oncoped": "ser_oncoped",
    "REDEONCO_10_ser_exclusivo_hematologia": "ser_exclusivo_hematologia",
    "REDEONCO_11_ser_exclusivo_oncoped": "ser_exclusivo_oncoped",
    "REDEONCO_12_sev_CACONped": "sev_cacon_ped",
    "REDEONCO_13_ser_hospgeralcironco": "ser_hospgeralcironco",
}
COLUNA_ANO = "REDEONCO_14_ano_habilitacao"
ANO_MIN, ANO_MAX = 1990, 2100


@dataclass(frozen=True)
class RegistroHabilitacao:
    cnes: str
    estabelecimento: str
    cod_ibge: int | None
    municipio: str | None
    uf: str
    flags: Mapping[str, bool]
    ano_habilitacao: int | None

    def como_linha(self, dt_referencia: int) -> dict[str, Any]:
        return {
            "dt_referencia": dt_referencia,
            "cnes": self.cnes,
            "estabelecimento": self.estabelecimento,
            "cod_ibge": self.cod_ibge,
            "municipio": self.municipio,
            "uf": self.uf,
            "ano_habilitacao": self.ano_habilitacao,
            **self.flags,
        }


def normalizar_cnes(valor: object) -> str | None:
    """CNES com 7 dígitos e zeros à esquerda; aceita número, texto ou `15644.0`. Inválido vira None."""
    if valor is None:
        return None
    texto = str(valor).strip().replace("\xa0", "")
    if texto.endswith(".0"):
        texto = texto[:-2]
    if not texto.isdigit() or int(texto) == 0:
        return None
    return texto.zfill(7) if len(texto) <= 7 else None


def _inteiro(valor: object) -> int | None:
    if valor is None:
        return None
    texto = str(valor).strip().replace("\xa0", "")
    if texto.endswith(".0"):
        texto = texto[:-2]
    return int(texto) if texto.isdigit() else None


def _flag(valor: object) -> bool | None:
    numero = _inteiro(valor)
    return None if numero is None else {0: False, 1: True}.get(numero)


def ler_registros(linhas: Iterable[Mapping[str, Any]]) -> tuple[list[RegistroHabilitacao], list[str]]:
    """Converte linhas da fonte em registros e devolve os problemas encontrados (nenhum = fonte válida)."""
    registros: list[RegistroHabilitacao] = []
    erros: list[str] = []
    vistos: set[str] = set()
    for n, linha in enumerate(linhas, start=2):
        cnes = normalizar_cnes(linha.get("cnes"))
        if cnes is None:
            erros.append(f"linha {n}: CNES inválido ({linha.get('cnes')!r})")
            continue
        if cnes in vistos:
            erros.append(f"linha {n}: CNES {cnes} repetido")
            continue
        vistos.add(cnes)
        uf = str(linha.get("uf") or "").strip().upper()
        if len(uf) != 2:
            erros.append(f"CNES {cnes}: UF inválida ({linha.get('uf')!r})")
            continue
        flags: dict[str, bool] = {}
        for coluna, campo in FLAGS.items():
            valor = _flag(linha.get(coluna))
            if valor is None:
                erros.append(f"CNES {cnes}: {coluna} deve ser 0 ou 1 ({linha.get(coluna)!r})")
            flags[campo] = bool(valor)
        ano = _inteiro(linha.get(COLUNA_ANO))
        if ano is not None and not ANO_MIN <= ano <= ANO_MAX:
            erros.append(f"CNES {cnes}: ano de habilitação implausível ({ano})")
            ano = None
        if flags.get("cacon") and flags.get("unacon"):
            erros.append(f"CNES {cnes}: marcado como CACON e UNACON ao mesmo tempo")
        registros.append(
            RegistroHabilitacao(
                cnes=cnes,
                estabelecimento=str(linha.get("estabelecimento") or "").strip(),
                cod_ibge=_inteiro(linha.get("cod_ibge")),
                municipio=(str(linha.get("municipio")).strip() or None) if linha.get("municipio") else None,
                uf=uf,
                flags=flags,
                ano_habilitacao=ano,
            )
        )
    return registros, erros

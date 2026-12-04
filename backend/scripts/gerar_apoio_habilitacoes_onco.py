"""Gera o arquivo de apoio de habilitações em oncologia a partir da planilha `REDE_ONCO (DADOS).xlsx`.

Mantém só o que o SISGEO usa: identificação do estabelecimento, as habilitações `REDEONCO_01` a `13`
(sem aceleradores) e o ano (`14`). Valida tudo antes de gravar e não grava nada se houver problema.
É o equivalente local do parquet que a equipe vai publicar no S3.

Uso:
    python -m scripts.gerar_apoio_habilitacoes_onco CAMINHO.xlsx [--saida data/apoio/habilitacoes_onco.parquet]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

from app.pipeline.habilitacoes_onco import COLUNA_ANO, FLAGS, ler_registros

SAIDA_PADRAO = Path("data/apoio/habilitacoes_onco.parquet")
IDENTIFICACAO = ["cnes", "estabelecimento", "cod_ibge", "municipio", "uf"]
ABA = "DADOS"


def ler_planilha(caminho: Path) -> pd.DataFrame:
    df = pd.read_excel(caminho, sheet_name=ABA, dtype=object)
    df.columns = [str(c).strip() for c in df.columns]
    colunas = IDENTIFICACAO + list(FLAGS) + [COLUNA_ANO]
    faltando = [c for c in colunas if c not in df.columns]
    if faltando:
        raise SystemExit(f"Colunas ausentes na aba {ABA}: {faltando}")
    df = df[colunas].dropna(subset=["cnes"]).copy()
    df["cnes"] = df["cnes"].astype(str)
    return df


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("planilha", type=Path)
    ap.add_argument("--saida", type=Path, default=SAIDA_PADRAO)
    args = ap.parse_args()
    df = ler_planilha(args.planilha)
    registros, erros = ler_registros(df.to_dict("records"))
    if erros:
        print(f"{len(erros)} problema(s); nada foi gravado:")
        for e in erros[:30]:
            print(f"  - {e}")
        return 1
    saida = pd.DataFrame(
        [
            {
                "cnes": r.cnes,
                "estabelecimento": r.estabelecimento,
                "cod_ibge": r.cod_ibge,
                "municipio": r.municipio,
                "uf": r.uf,
                **{coluna: int(r.flags[campo]) for coluna, campo in FLAGS.items()},
                COLUNA_ANO: r.ano_habilitacao,
            }
            for r in registros
        ]
    ).astype({"cod_ibge": "Int64", COLUNA_ANO: "Int64"})
    args.saida.parent.mkdir(parents=True, exist_ok=True)
    saida.to_parquet(args.saida, index=False)
    print(f"{len(saida)} estabelecimentos gravados em {args.saida}")
    print(f"  CACON: {int(saida['REDEONCO_02_CACON'].sum())} · UNACON: {int(saida['REDEONCO_03_UNACON'].sum())}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

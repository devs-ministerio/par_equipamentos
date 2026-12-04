"""Carrega o instantâneo mensal de habilitações em oncologia em `habilitacao_onco`.

A fonte é o parquet de habilitações (arquivo de apoio local ou, depois, o S3). O mês de referência
(`--referencia AAAAMM`) é obrigatório: cada mês fica guardado separado e a carga só regrava o mês pedido.
Sem `--aplicar` apenas simula e mostra o que mudaria.

Uso:
    python -m scripts.sincronizar_habilitacoes_onco --referencia 202611
    python -m scripts.sincronizar_habilitacoes_onco --referencia 202611 --aplicar --confirmo-host HOST
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd
from sqlalchemy.engine import make_url

from app.db.base import SessionLocal, engine
from app.pipeline.habilitacoes_onco import ler_registros
from app.services.habilitacoes_onco import carregar_instantaneo

ARQUIVO_PADRAO = Path("data/apoio/habilitacoes_onco.parquet")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--referencia", type=int, required=True, help="mês do instantâneo, AAAAMM")
    ap.add_argument("--arquivo", type=Path, default=ARQUIVO_PADRAO)
    ap.add_argument("--aplicar", action="store_true")
    ap.add_argument("--confirmo-host", default=None)
    args = ap.parse_args()
    host = make_url(str(engine.url)).host
    print(f"Banco: {host}")
    if args.aplicar and args.confirmo_host != host:
        print(f"--aplicar exige --confirmo-host {host}")
        return 2
    df = pd.read_parquet(args.arquivo).astype(object).where(lambda d: d.notna(), None)
    registros, erros = ler_registros(df.to_dict("records"))
    if erros:
        print(f"Arquivo inválido ({len(erros)} problema(s)); nada foi gravado:")
        for e in erros[:30]:
            print(f"  - {e}")
        return 1
    with SessionLocal() as db:
        r = carregar_instantaneo(db=db, dt_referencia=args.referencia, registros=registros, aplicar=args.aplicar)
    print(
        f"{'Gravado' if args.aplicar else 'Simulação'}: {r.no_arquivo} no arquivo, {r.ja_no_banco} já no banco, "
        f"{r.novos} novos, {r.removidos} removidos, {r.alterados} alterados."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

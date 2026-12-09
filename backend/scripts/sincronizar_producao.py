"""Carrega a release vigente da API privada de produção mensal em `producao_serie`.

Roda uma vez por release (a fonte atualiza por competência), depois de trocar o `ReleaseId` da API. Consulta
~1.600 CNES (4 em paralelo, cerca de 4 minutos). Sem `--aplicar` só simula. Qualquer consulta que falhe
aborta sem gravar; a release anterior é mantida e a nova só vira vigente depois de gravada por inteiro.
Precisa de SISGEO_DADOS_API_BASE_URL, AWS_DEFAULT_REGION, AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY.

Uso:
    python -m scripts.sincronizar_producao
    python -m scripts.sincronizar_producao --aplicar --confirmo-host HOST
"""

from __future__ import annotations

import argparse
import sys

from sqlalchemy.engine import make_url

from app.config import settings
from app.db.base import SessionLocal, engine
from app.domain_errors import ValidationError
from app.services.producao_carga import ResumoCarga, carregar_release


def executar_carga(*, aplicar: bool, concorrencia: int = 2, sondar: bool = False) -> ResumoCarga:
    """Carga da release vigente da API; usada pelo comando manual e pelo executor agendado."""
    with SessionLocal() as db:
        return carregar_release(db=db, aplicar=aplicar, concorrencia=concorrencia, sondar=sondar)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--aplicar", action="store_true")
    ap.add_argument("--confirmo-host", default=None)
    ap.add_argument("--concorrencia", type=int, default=2)
    args = ap.parse_args()
    host = make_url(str(engine.url)).host
    print(f"Banco: {host}")
    if args.aplicar and args.confirmo_host != host:
        print(f"--aplicar exige --confirmo-host {host}")
        return 2
    if not settings.sisgeo_dados_api_base_url:
        print("SISGEO_DADOS_API_BASE_URL não definida.")
        return 2
    try:
        r = executar_carga(aplicar=args.aplicar, concorrencia=args.concorrencia)
    except ValidationError as exc:
        print(f"Abortado: {exc}")
        return 1
    estado = "já é a vigente" if r.ja_vigente else "gravada e vigente" if r.gravado else "nova (simulação)"
    print(
        f"Release {r.versao}: {estado}. {r.consultados} consultados, {r.com_snapshot} com snapshot, "
        f"{r.sem_snapshot} sem snapshot."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

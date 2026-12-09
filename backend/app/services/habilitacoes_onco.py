"""Carga do instantâneo mensal de habilitações em oncologia. Único lugar que commita."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.domain_errors import ValidationError
from app.pipeline.habilitacoes_onco import RegistroHabilitacao
from app.repositories import habilitacoes_onco as repo


@dataclass(frozen=True)
class ResumoCarga:
    dt_referencia: int
    no_arquivo: int
    ja_no_banco: int
    novos: int
    removidos: int
    alterados: int


def validar_referencia(dt_referencia: int) -> None:
    ano, mes = divmod(dt_referencia, 100)
    if not (2000 <= ano <= 2100 and 1 <= mes <= 12):
        raise ValidationError("Referência deve ser AAAAMM, por exemplo 202611.")


def carregar_instantaneo(
    *, db: Session, dt_referencia: int, registros: Sequence[RegistroHabilitacao], aplicar: bool
) -> ResumoCarga:
    """Compara o arquivo com o mês gravado e, com `aplicar`, regrava só esse mês (idempotente)."""
    validar_referencia(dt_referencia)
    linhas = [r.como_linha(dt_referencia) for r in registros]
    atuais = repo.linhas_do_mes(db, dt_referencia)
    novas = {linha["cnes"]: linha for linha in linhas}
    campos = [k for k in linhas[0] if k not in ("dt_referencia", "cnes")] if linhas else []
    alterados = sum(
        1 for cnes, nova in novas.items() if cnes in atuais and any(getattr(atuais[cnes], c) != nova[c] for c in campos)
    )
    resumo = ResumoCarga(
        dt_referencia=dt_referencia,
        no_arquivo=len(novas),
        ja_no_banco=len(atuais),
        novos=len(novas.keys() - atuais.keys()),
        removidos=len(atuais.keys() - novas.keys()),
        alterados=alterados,
    )
    if aplicar:
        if not linhas:
            raise ValidationError("Arquivo sem estabelecimentos; nada foi gravado.")
        repo.substituir_instantaneo(db, dt_referencia, linhas)
        db.commit()
    return resumo

"""Cliente da API privada de produção mensal (contrato v1).

GET {base}/{familia}/{cnes}, com base = .../v1/dados/sisgeo/equipamentos, assinado com SigV4
(serviço `execute-api`). As credenciais AWS vêm do ambiente
(`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`), nunca de código nem de log.
`frequencia` mede procedimentos associados à família, não pacientes nem uso.
"""

from __future__ import annotations

import os
import re
import time
from dataclasses import dataclass
from typing import Any

import requests
from botocore.auth import SigV4Auth
from botocore.awsrequest import AWSRequest
from botocore.credentials import Credentials

FAMILIAS_API = ("acelerador_linear", "braquiterapia", "pet_ct", "mamografo")
_CNES = re.compile(r"^\d{7}$")
_COMPETENCIA = re.compile(r"^\d{6}$")


RETENTAVEIS = {429, 500, 502, 503, 504}
# A API limita a taxa (429) na carga completa; esperas maiores deixam o limite recuperar entre as tentativas.
ESPERAS = (2.0, 4.0, 8.0, 16.0, 30.0)


class ProducaoApiErro(Exception):
    """Falha de integração (credencial, rede ou resposta fora do contrato)."""

    def __init__(self, mensagem: str, status: int | None = None):
        super().__init__(mensagem)
        self.status = status


@dataclass(frozen=True)
class RegistroProducao:
    competencia: str
    procedimento: str
    fonte: str
    frequencia: int


@dataclass(frozen=True)
class SerieProducaoApi:
    familia: str
    cnes: str
    versao: str
    cobertura_inicio: str
    cobertura_fim: str
    meses_sem_registro: tuple[str, ...]
    registros: tuple[RegistroProducao, ...]


def validar_entrada(familia: str, cnes: str) -> None:
    if familia not in FAMILIAS_API:
        raise ValueError(f"família sem snapshot publicado: {familia}")
    if not _CNES.fullmatch(cnes):
        raise ValueError("CNES deve ter 7 dígitos")


def montar_url(base: str, familia: str, cnes: str) -> str:
    validar_entrada(familia, cnes)
    return f"{base.rstrip('/')}/{familia}/{cnes}"


def assinar(url: str, regiao: str, credenciais: Credentials) -> dict[str, str]:
    req = AWSRequest(method="GET", url=url)
    SigV4Auth(credenciais, "execute-api", regiao).add_auth(req)
    return dict(req.headers.items())


def interpretar(corpo: dict[str, Any]) -> SerieProducaoApi:
    try:
        registros = tuple(
            RegistroProducao(
                competencia=str(r["competencia"]),
                procedimento=str(r["procedimento"]),
                fonte=str(r["fonte"]),
                frequencia=int(r["frequencia"]),
            )
            for r in corpo["registros"]
            if r.get("estado") == "disponivel"
        )
        serie = SerieProducaoApi(
            familia=str(corpo["familia"]),
            cnes=str(corpo["cnes"]),
            versao=str(corpo["versao"]),
            cobertura_inicio=str(corpo["cobertura_inicio"]),
            cobertura_fim=str(corpo["cobertura_fim"]),
            meses_sem_registro=tuple(str(m) for m in corpo.get("meses_sem_registro", [])),
            registros=registros,
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise ProducaoApiErro("resposta fora do contrato") from exc
    competencias = [serie.cobertura_inicio, serie.cobertura_fim, *(r.competencia for r in registros)]
    if not all(_COMPETENCIA.fullmatch(c) for c in competencias):
        raise ProducaoApiErro("competência fora do formato AAAAMM")
    return serie


def buscar_serie(
    *,
    base_url: str,
    regiao: str,
    familia: str,
    cnes: str,
    credenciais: Credentials | None = None,
    sessao: requests.Session | None = None,
    timeout: float = 15.0,
) -> SerieProducaoApi | None:
    """Devolve a série, ou None se o CNES não tem snapshot (404)."""
    url = montar_url(base_url, familia, cnes)
    if credenciais is None:
        chave, segredo = os.environ.get("AWS_ACCESS_KEY_ID"), os.environ.get("AWS_SECRET_ACCESS_KEY")
        if not chave or not segredo:
            raise ProducaoApiErro("credencial AWS ausente")
        credenciais = Credentials(chave, segredo, os.environ.get("AWS_SESSION_TOKEN"))
    for tentativa in range(len(ESPERAS) + 1):
        try:
            resposta = (sessao or requests).get(url, headers=assinar(url, regiao, credenciais), timeout=timeout)
        except requests.RequestException as exc:
            if tentativa == len(ESPERAS):
                raise ProducaoApiErro("falha de rede") from exc
            time.sleep(ESPERAS[tentativa])
            continue
        if resposta.status_code in RETENTAVEIS and tentativa < len(ESPERAS):
            time.sleep(ESPERAS[tentativa])
            continue
        break
    if resposta.status_code == 404:
        return None
    if resposta.status_code != 200:
        raise ProducaoApiErro(f"API respondeu {resposta.status_code}", resposta.status_code)
    try:
        return interpretar(resposta.json())
    except ValueError as exc:
        raise ProducaoApiErro("resposta não é JSON") from exc

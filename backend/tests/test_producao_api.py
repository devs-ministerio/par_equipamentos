from typing import Any, cast

import pytest
from botocore.credentials import Credentials
from requests import Session

from app.pipeline import producao_api as api

BASE = "https://dados.exemplo.test/producao/v1/dados/sisgeo/equipamentos"
CRED = Credentials("AKIATESTE", "segredo-de-teste")
CORPO = {
    "familia": "pet_ct",
    "cnes": "0000001",
    "versao": "silver-x",
    "unidade": "procedimentos_associados",
    "cobertura_inicio": "202001",
    "cobertura_fim": "202609",
    "meses_sem_registro": ["202003"],
    "registros": [
        {
            "competencia": "202001",
            "procedimento": "0206010095",
            "fonte": "SIA",
            "estado": "disponivel",
            "frequencia": 4,
        },
        {
            "competencia": "202002",
            "procedimento": "0206010095",
            "fonte": "SIA",
            "estado": "disponivel",
            "frequencia": 0,
        },
    ],
}


@pytest.fixture(autouse=True)
def _sem_espera(monkeypatch):
    monkeypatch.setattr(api.time, "sleep", lambda _: None)


def _sessao(falsa: object) -> Session:
    """Sessão falsa tipada como a real: só o `get` é usado pela busca."""
    return cast(Session, falsa)


class Resp:
    def __init__(self, status, corpo=None):
        self.status_code, self._c = status, corpo

    def json(self):
        if self._c is None:
            raise ValueError("sem json")
        return self._c


class Sessao:
    def __init__(self, resp):
        self.resp, self.chamadas = resp, []

    def get(self, url, headers=None, timeout=None):
        self.chamadas.append((url, headers))
        return self.resp


def test_url_e_validacao():
    assert api.montar_url(BASE + "/", "pet_ct", "0000001") == f"{BASE}/pet_ct/0000001"
    for f, c in [("tomografo", "0000001"), ("pet_ct", "123"), ("pet_ct", "12/45678")]:
        with pytest.raises(ValueError):
            api.montar_url(BASE, f, c)


def test_assinatura_sigv4():
    h = api.assinar(api.montar_url(BASE, "pet_ct", "0000001"), "us-east-2", CRED)
    auth = h["Authorization"]
    assert auth.startswith("AWS4-HMAC-SHA256 Credential=AKIATESTE/")
    assert "/us-east-2/execute-api/aws4_request" in auth
    assert "segredo" not in auth


def test_serie_preserva_zero_e_meses_sem_registro():
    s = Sessao(Resp(200, CORPO))
    serie = api.buscar_serie(
        base_url=BASE, regiao="us-east-2", familia="pet_ct", cnes="0000001", credenciais=CRED, sessao=_sessao(s)
    )
    assert serie is not None
    assert [r.frequencia for r in serie.registros] == [4, 0]
    assert serie.meses_sem_registro == ("202003",)
    assert serie.cobertura_fim == "202609"


def test_404_e_sem_snapshot_e_outros_erros_levantam():
    kw: dict[str, Any] = dict(base_url=BASE, regiao="us-east-2", familia="pet_ct", cnes="0000001", credenciais=CRED)
    assert api.buscar_serie(sessao=_sessao(Sessao(Resp(404))), **kw) is None
    for status in (403, 500):
        with pytest.raises(api.ProducaoApiErro):
            api.buscar_serie(sessao=_sessao(Sessao(Resp(status))), **kw)


def test_repete_em_429_e_depois_entrega():
    class Seq:
        def __init__(self):
            self.n = 0

        def get(self, url, headers=None, timeout=None):
            self.n += 1
            return Resp(429) if self.n < 3 else Resp(200, CORPO)

    s = Seq()
    kw: dict[str, Any] = dict(base_url=BASE, regiao="us-east-2", familia="pet_ct", cnes="0000001", credenciais=CRED)
    assert api.buscar_serie(sessao=_sessao(s), **kw) is not None
    assert s.n == 3


def test_resposta_fora_do_contrato():
    ruim = {
        **CORPO,
        "registros": [
            {"competencia": "2020-01", "procedimento": "x", "fonte": "SIA", "estado": "disponivel", "frequencia": 1}
        ],
    }
    with pytest.raises(api.ProducaoApiErro):
        api.interpretar(ruim)
    with pytest.raises(api.ProducaoApiErro):
        api.interpretar({"familia": "pet_ct"})


def test_sem_credencial_no_ambiente(monkeypatch):
    monkeypatch.delenv("AWS_ACCESS_KEY_ID", raising=False)
    monkeypatch.delenv("AWS_SECRET_ACCESS_KEY", raising=False)
    with pytest.raises(api.ProducaoApiErro):
        api.buscar_serie(base_url=BASE, regiao="us-east-2", familia="pet_ct", cnes="0000001")

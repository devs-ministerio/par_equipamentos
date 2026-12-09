"""A carga encerra a transação de leitura antes da busca longa na API (o Neon derruba sessão ociosa em transação)."""

from unittest.mock import MagicMock

from app.pipeline.producao_api import SerieProducaoApi
from app.services import producao_carga as carga


def test_toda_busca_vem_depois_de_um_rollback_posterior_a_ultima_leitura(monkeypatch) -> None:
    db = MagicMock()
    eventos: list[str] = []
    db.rollback.side_effect = lambda: eventos.append("rollback")

    def ler_pares(_db):
        eventos.append("leitura")
        return [("acelerador_linear", "0000001")]

    def ler_release(_db):
        eventos.append("leitura")
        return "v0"

    monkeypatch.setattr(carga, "pares_a_consultar", ler_pares)
    monkeypatch.setattr(carga.repo, "release_vigente", ler_release)

    def busca(familia: str, cnes: str) -> SerieProducaoApi:
        eventos.append("busca")
        return SerieProducaoApi(familia, cnes, "v1", "202401", "202412", (), ())

    carga.carregar_release(db=db, aplicar=False, busca=busca, sondar=True)

    assert eventos.count("busca") == 2  # sonda e carga completa
    transacao_aberta = False
    for evento in eventos:
        if evento == "leitura":
            transacao_aberta = True
        elif evento == "rollback":
            transacao_aberta = False
        else:
            assert not transacao_aberta, f"busca com transação aberta: {eventos}"

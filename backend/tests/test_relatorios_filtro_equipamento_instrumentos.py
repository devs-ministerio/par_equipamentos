"""Filtro de Equipamento no relatório de Instrumentos: marcador cadastrado OU item controlado da família."""

from unittest.mock import MagicMock

from sqlalchemy.orm import Session

from app.db.models import InstrumentoEquipamento
from app.services import relatorios_recorte
from app.services.monitoramento_instrumentos import InstrumentoComFase
from app.services.relatorios_filtro import FiltroRelatorio


def _instrumento(id_: int) -> InstrumentoComFase:
    return InstrumentoComFase(instrumento=InstrumentoEquipamento(id=id_, nr_convenio=str(id_)), fase_atual="Concluído")


def _recorte(monkeypatch, *, marcados: set[int], com_item: set[int]) -> list[str]:
    monkeypatch.setattr(
        relatorios_recorte, "_instrumentos_do_recorte", lambda db, filtro: [_instrumento(i) for i in (1, 2, 3, 4)]
    )
    monkeypatch.setattr(
        relatorios_recorte.equipamento_marcadores_repo, "ids_com_equipamento", lambda db, origem, ids, nome: marcados
    )
    monkeypatch.setattr(
        relatorios_recorte.itens_equipamento_repo, "instrumentos_com_familia", lambda db, ids, familia: com_item
    )
    filtro = FiltroRelatorio(escopo="brasil", equipamento="Acelerador Linear")
    return [i.instrumento.nr_convenio for i in relatorios_recorte._instrumentos(MagicMock(spec=Session), filtro)]


def test_persus_sem_marcador_entra_pelo_item_do_plano(monkeypatch):
    assert _recorte(monkeypatch, marcados={1}, com_item={2, 3}) == ["1", "2", "3"]


def test_instrumento_sem_marcador_nem_item_fica_de_fora(monkeypatch):
    assert _recorte(monkeypatch, marcados=set(), com_item=set()) == []


def test_sem_filtro_de_equipamento_nao_consulta_marcador_nem_item(monkeypatch):
    monkeypatch.setattr(relatorios_recorte, "_instrumentos_do_recorte", lambda db, filtro: [_instrumento(1)])

    def falha(*args, **kwargs):
        raise AssertionError("não deveria consultar")

    monkeypatch.setattr(relatorios_recorte.equipamento_marcadores_repo, "ids_com_equipamento", falha)
    monkeypatch.setattr(relatorios_recorte.itens_equipamento_repo, "instrumentos_com_familia", falha)
    assert len(relatorios_recorte._instrumentos(MagicMock(spec=Session), FiltroRelatorio(escopo="brasil"))) == 1

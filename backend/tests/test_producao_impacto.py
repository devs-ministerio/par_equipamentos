from app.pipeline.producao_api import RegistroProducao, SerieProducaoApi
from app.services import producao_impacto as svc


def _serie(fim="202004", registros=(), sem=()):
    return SerieProducaoApi(
        familia="pet_ct",
        cnes="0000001",
        versao="v1",
        cobertura_inicio="202001",
        cobertura_fim=fim,
        meses_sem_registro=tuple(sem),
        registros=tuple(RegistroProducao(c, p, f, n) for c, p, f, n in registros),
    )


def test_mensal_soma_fontes_e_preenche_zero_dentro_da_cobertura():
    s = _serie(registros=[("202001", "a", "SIA", 3), ("202001", "b", "SIH", 2), ("202003", "a", "SIA", 7)], sem=["202002"])
    assert svc.mensal_da_serie(s) == [5, 0, 7, 0]  # 202004 está na cobertura: zero


def test_mensal_nao_passa_de_cobertura_fim_e_vira_o_ano():
    s = SerieProducaoApi("pet_ct", "0000001", "v", "202011", "202102", (), (RegistroProducao("202101", "a", "SIA", 4),))
    assert svc.mensal_da_serie(s) == [0, 0, 4, 0]


def test_integracao_desligada_devolve_indisponivel(monkeypatch):
    monkeypatch.setattr(svc.settings, "sisgeo_dados_api_base_url", "")
    assert svc.integracao_disponivel() is False


def test_cache_evita_segunda_chamada():
    svc.limpar_cache()
    chamadas = []

    def busca(f, c):
        chamadas.append((f, c))
        return None

    svc._com_cache(busca, "pet_ct", "0000001")
    svc._com_cache(busca, "pet_ct", "0000001")
    assert chamadas == [("pet_ct", "0000001")]
    svc.limpar_cache()


def test_solicitar_devolve_carregando_e_depois_o_resultado():
    import time

    svc.limpar_estado()

    class DbFalso:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    chamou = []
    original = svc.montar_producao
    svc.montar_producao = lambda db, busca=None: (chamou.append(1), svc.ProducaoRead(disponivel=True, versao="v"))[1]
    try:
        r1 = svc.solicitar_producao(DbFalso, busca=lambda f, c: None)
        assert r1.carregando is True
        for _ in range(50):
            time.sleep(0.02)
            r2 = svc.solicitar_producao(DbFalso, busca=lambda f, c: None)
            if not r2.carregando:
                break
        assert r2.carregando is False and r2.versao == "v"
        svc.solicitar_producao(DbFalso, busca=lambda f, c: None)
        assert len(chamou) == 1
    finally:
        svc.montar_producao = original
        svc.limpar_estado()

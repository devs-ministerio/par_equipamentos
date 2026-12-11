"""Entrega por item e unidade: regras do Service contra PostgreSQL real.

Cada teste roda numa transação externa com SAVEPOINT (o Service commita; nada permanece no banco de teste).
"""

from __future__ import annotations

from datetime import date, timedelta
from uuid import uuid4

import pytest
from pydantic import ValidationError as PydanticValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.db.base import engine
from app.db.models import (
    Convenio,
    EntregaEquipamento,
    EquipamentoCatalogo,
    EventoMarco,
    InstrumentoEquipamento,
    InstrumentoResponsavel,
    ItemPlano,
    MarcoCatalogo,
    RenemItem,
    UnidadeEquipamento,
    User,
    UserRole,
)
from app.domain_errors import AuthorizationError, ConflictError, NotFoundError, ValidationError
from app.schemas_entregas import (
    CorrecaoDataEntrega,
    EntregaCreate,
    InauguracaoEntrega,
    ItemEntregaCreate,
    UnidadeEntregaCreate,
    UnidadeUpdate,
)
from app.services import entregas_equipamento as svc

pytestmark = pytest.mark.db


@pytest.fixture
def db():
    conexao = engine.connect()
    transacao = conexao.begin()
    sessao = Session(bind=conexao, join_transaction_mode="create_savepoint")
    try:
        yield sessao
    finally:
        sessao.close()
        transacao.rollback()
        conexao.close()


def _usuario(db, role: UserRole) -> User:
    u = User(
        name=f"{role.value} pytest",
        email=f"pytest-entrega-{uuid4()}@example.com",
        password_hash=hash_password("senha"),
        role=role,
    )
    db.add(u)
    db.flush()
    return u


class Cenario:
    def __init__(self, db: Session):
        self.titular = _usuario(db, UserRole.colaborador)
        self.outro = _usuario(db, UserRole.colaborador)
        self.gestor = _usuario(db, UserRole.gestor)
        self.leitor = _usuario(db, UserRole.leitor)
        numero = f"PYT{uuid4().hex[:8]}"
        conv = Convenio(numero=numero, objeto="x", convenente_nome="x")
        db.add(conv)
        db.flush()
        self.inst = InstrumentoEquipamento(nr_convenio=numero, nome_convenente="x", tipo_contratacao="Convênio")
        db.add(self.inst)
        db.flush()
        db.add(InstrumentoResponsavel(instrumento_id=self.inst.id, usuario_id=self.titular.id, papel="titular"))
        self.dois = self._item(db, conv, "Mamógrafo", 2, True)
        self.um = self._item(db, conv, "Colposcópio", 1, True)
        self.livre = self._item(db, conv, "Mesa", 1, False)
        self.sem_qtd = self._item(db, conv, "Ultrassom", None, True)
        outro_conv = Convenio(numero=f"PYT{uuid4().hex[:8]}", objeto="x", convenente_nome="x")
        db.add(outro_conv)
        db.flush()
        outro_inst = InstrumentoEquipamento(
            nr_convenio=outro_conv.numero, nome_convenente="x", tipo_contratacao="Convênio"
        )
        db.add(outro_inst)
        db.flush()
        self.alheio = self._item(db, outro_conv, "Mamógrafo", 5, True, outro_inst.id)
        db.flush()

    def _item(self, db, conv, nome, qtd, controla, instrumento_id=None) -> ItemPlano:
        item = ItemPlano(
            convenio_id=conv.id,
            instrumento_id=instrumento_id or self.inst.id,
            origem="manual",
            id_origem=f"t:{uuid4().hex}",
            descricao=nome,
            controla_unidade=controla,
            quantidade_planejada=qtd,
        )
        db.add(item)
        return item


def _dados(*itens: ItemEntregaCreate, chave: str | None = None, data: date | None = None) -> EntregaCreate:
    return EntregaCreate(
        chave_idempotencia=chave or uuid4().hex, data_ocorrencia=data or date.today(), itens=list(itens)
    )


def _item(
    item: ItemPlano, quantidade: int = 1, series: list[str] | None = None, marca: str | None = None, **kw
) -> ItemEntregaCreate:
    """`quantidade` unidades; as séries preenchem as primeiras."""
    series = series or []
    unidades = [
        UnidadeEntregaCreate(marca=marca, numero_serie=series[i] if i < len(series) else None)
        for i in range(quantidade)
    ]
    return ItemEntregaCreate(item_id=item.id, unidades=unidades, **kw)


def test_entrega_cria_unidades_evento_e_atualiza_a_situacao(db):
    c = Cenario(db)
    entrega = svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio,
        dados=_dados(_item(c.dois, 2, marca="M", series=["A1"]), _item(c.um)),
        db=db,
        usuario=c.titular,
    )
    assert len(entrega.unidades) == 3
    assert entrega.evento_id is not None
    leitura = svc.listar_equipamentos_do_instrumento(nr_convenio=c.inst.nr_convenio, db=db, usuario=c.titular)
    situacoes = {i.descricao: i.situacao for i in leitura.itens}
    assert situacoes["Mamógrafo"] == "entregue" and situacoes["Colposcópio"] == "entregue"
    assert leitura.outros_itens == 1 and leitura.pode_editar is True
    mamografo = next(i for i in leitura.itens if i.descricao == "Mamógrafo")
    assert [u.numero_serie for u in mamografo.unidades] == ["A1", None]


def test_entrega_sem_item_e_bloqueada(db):
    c = Cenario(db)
    with pytest.raises(PydanticValidationError):  # 422 já na borda HTTP
        _dados()
    sem_itens = EntregaCreate.model_construct(chave_idempotencia=uuid4().hex, data_ocorrencia=date.today(), itens=[])
    with pytest.raises(ValidationError):  # e de novo no Service, para chamadas fora do HTTP
        svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=sem_itens, db=db, usuario=c.titular)


def test_nao_entrega_acima_do_planejado_nem_item_nao_controlado_nem_de_outro_instrumento(db):
    c = Cenario(db)
    for dados in (_item(c.dois, 3), _item(c.livre), _item(c.alheio)):
        with pytest.raises(ValidationError):
            svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(dados), db=db, usuario=c.titular)
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, 2)), db=db, usuario=c.titular)
    with pytest.raises(ValidationError):
        svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois)), db=db, usuario=c.titular)


def test_quantidade_desconhecida_exige_confirmacao(db):
    c = Cenario(db)
    with pytest.raises(ValidationError):
        svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.sem_qtd)), db=db, usuario=c.titular)
    svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio,
        dados=_dados(_item(c.sem_qtd, confirmar_quantidade_desconhecida=True)),
        db=db,
        usuario=c.titular,
    )


def test_serie_repetida_na_entrega_ou_no_item_e_recusada(db):
    c = Cenario(db)
    with pytest.raises(ValidationError):
        svc.registrar_entrega(
            nr_convenio=c.inst.nr_convenio,
            dados=_dados(_item(c.dois, 2, series=["X", "X"])),
            db=db,
            usuario=c.titular,
        )
    svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, series=["X"])), db=db, usuario=c.titular
    )
    with pytest.raises(ConflictError):
        svc.registrar_entrega(
            nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, series=["X"])), db=db, usuario=c.titular
        )


def test_data_futura_e_recusada(db):
    c = Cenario(db)
    with pytest.raises(ValidationError):
        svc.registrar_entrega(
            nr_convenio=c.inst.nr_convenio,
            dados=_dados(_item(c.um), data=date.today() + timedelta(days=1)),
            db=db,
            usuario=c.titular,
        )


def test_reenvio_com_a_mesma_chave_nao_duplica(db):
    c = Cenario(db)
    dados = _dados(_item(c.dois), chave="chave-fixa-0001")
    primeira = svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=dados, db=db, usuario=c.titular)
    segunda = svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=dados, db=db, usuario=c.titular)
    assert primeira.id == segunda.id
    leitura = svc.listar_equipamentos_do_instrumento(nr_convenio=c.inst.nr_convenio, db=db, usuario=c.titular)
    assert next(i for i in leitura.itens if i.descricao == "Mamógrafo").quantidade_entregue == 1


def test_autorizacao_por_titularidade(db):
    c = Cenario(db)
    dados = _dados(_item(c.um))
    for intruso in (c.outro, c.leitor):
        with pytest.raises(AuthorizationError):
            svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=dados, db=db, usuario=intruso)
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=dados, db=db, usuario=c.gestor)


def test_instrumento_inexistente_e_404(db):
    c = Cenario(db)
    with pytest.raises(NotFoundError):
        svc.registrar_entrega(nr_convenio="NAO-EXISTE", dados=_dados(_item(c.um)), db=db, usuario=c.gestor)


def test_corrigir_unidade_registra_antes_e_depois_e_protege_serie(db):
    c = Cenario(db)
    entrega = svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, 2, series=["S1", "S2"])), db=db, usuario=c.titular
    )
    primeira, segunda = entrega.unidades
    corrigida = svc.corrigir_unidade(
        unidade_id=primeira.id, dados=UnidadeUpdate(marca="Nova", numero_serie="S9"), db=db, usuario=c.titular
    )
    assert (corrigida.marca, corrigida.numero_serie) == ("Nova", "S9")
    with pytest.raises(ConflictError):
        svc.corrigir_unidade(unidade_id=segunda.id, dados=UnidadeUpdate(numero_serie="S9"), db=db, usuario=c.titular)
    with pytest.raises(AuthorizationError):
        svc.corrigir_unidade(unidade_id=segunda.id, dados=UnidadeUpdate(marca="x"), db=db, usuario=c.outro)


def test_excluir_entrega_libera_a_quantidade_e_exige_motivo(db):
    c = Cenario(db)
    entrega = svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.um)), db=db, usuario=c.titular)
    with pytest.raises(ValidationError):
        svc.excluir_entrega(entrega_id=entrega.id, motivo="  ", db=db, usuario=c.titular)
    svc.excluir_entrega(entrega_id=entrega.id, motivo="lançada por engano", db=db, usuario=c.titular)
    evento = db.get(EventoMarco, entrega.evento_id)
    assert evento is not None and evento.deletado_em is not None
    leitura = svc.listar_equipamentos_do_instrumento(nr_convenio=c.inst.nr_convenio, db=db, usuario=c.titular)
    assert next(i for i in leitura.itens if i.descricao == "Colposcópio").situacao == "pendente"
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.um)), db=db, usuario=c.titular)
    with pytest.raises(ValidationError):
        svc.excluir_entrega(entrega_id=entrega.id, motivo="de novo", db=db, usuario=c.titular)


def test_http_leitura_exige_sessao_e_devolve_contrato(headers_autenticados):
    from fastapi.testclient import TestClient

    from app.main import app

    cliente = TestClient(app)
    assert cliente.get("/monitoramento/instrumentos/948686/equipamentos").status_code == 401
    resposta = cliente.get("/monitoramento/instrumentos/948686/equipamentos", headers=headers_autenticados)
    assert resposta.status_code == 200
    assert set(resposta.json()) == {"nr_convenio", "pode_editar", "itens", "outros_itens"}
    assert (
        cliente.get("/monitoramento/instrumentos/NAO-EXISTE/equipamentos", headers=headers_autenticados).status_code
        == 404
    )
    assert cliente.post("/monitoramento/instrumentos/948686/entregas", json={}).status_code == 403  # sem CSRF/sessão


def test_cada_unidade_e_lancada_com_os_proprios_dados(db):
    c = Cenario(db)
    item = ItemEntregaCreate(
        item_id=c.dois.id,
        unidades=[
            UnidadeEntregaCreate(marca="A", modelo="M1", numero_serie="X1", vida_util_anos=10),
            UnidadeEntregaCreate(marca="B", modelo="M2", numero_serie="X2", vida_util_anos=8),
        ],
    )
    entrega = svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(item), db=db, usuario=c.titular)
    assert [(u.marca, u.modelo, u.numero_serie, u.vida_util_anos) for u in entrega.unidades] == [
        ("A", "M1", "X1", 10),
        ("B", "M2", "X2", 8),
    ]


def test_relatorio_conta_unidades_entregues_so_onde_ha_controle(db):
    from app.repositories import itens_equipamento as repo

    c = Cenario(db)
    assert repo.unidades_entregues_por_instrumento(db, {c.inst.id}) == {c.inst.id: 0}
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, 2)), db=db, usuario=c.titular)
    assert repo.unidades_entregues_por_instrumento(db, {c.inst.id}) == {c.inst.id: 2}
    sem_controle = InstrumentoEquipamento(
        nr_convenio=f"PYT{uuid4().hex[:8]}", nome_convenente="x", tipo_contratacao="Convênio"
    )
    db.add(sem_controle)
    db.flush()
    assert repo.unidades_entregues_por_instrumento(db, {sem_controle.id}) == {}


def test_resumo_planejado_x_entregue_por_familia(db):
    from app.repositories import itens_equipamento as repo

    c = Cenario(db)
    mamografo = EquipamentoCatalogo(codigo=f"fam{uuid4().hex[:6]}", nome=f"Familia {uuid4().hex[:6]}")
    db.add(mamografo)
    db.flush()
    c.dois.catalogo_id = mamografo.id
    db.flush()
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, 1)), db=db, usuario=c.titular)
    assert (c.inst.id, mamografo.nome, 2, 1) in repo.resumo_por_instrumento_e_familia(db, {c.inst.id})


def test_resumo_nao_conta_unidade_de_item_sem_controle_por_unidade(db):
    """775501: unidade pendurada na linha de rendimento (sem controle) não pode somar ao entregue do painel."""
    from app.repositories import itens_equipamento as repo

    c = Cenario(db)
    familia = EquipamentoCatalogo(codigo=f"fam{uuid4().hex[:6]}", nome=f"Familia {uuid4().hex[:6]}")
    db.add(familia)
    db.flush()
    c.um.catalogo_id = familia.id
    rendimento = c._item(db, db.get(Convenio, c.um.convenio_id), "Rendimento", 1, False)
    rendimento.catalogo_id = familia.id
    rendimento.tipo_lancamento = "rendimento_aplicacao"
    db.flush()
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.um, 1)), db=db, usuario=c.titular)
    entrega = db.scalars(select(EntregaEquipamento).where(EntregaEquipamento.instrumento_id == c.inst.id)).one()
    db.add(UnidadeEquipamento(item_id=rendimento.id, entrega_id=entrega.id, ordem=1))
    db.flush()
    linhas = [(f, p, e) for i, f, p, e in repo.resumo_por_instrumento_e_familia(db, {c.inst.id}) if f == familia.nome]
    assert linhas == [(familia.nome, 1, 1)]


def test_relatorio_de_instrumentos_traz_entregues_por_familia_do_convenio(db):
    from app.services.relatorios import _entregues_por_convenio

    c = Cenario(db)
    familia = EquipamentoCatalogo(codigo=f"fam{uuid4().hex[:6]}", nome=f"Familia {uuid4().hex[:6]}")
    db.add(familia)
    db.flush()
    c.dois.catalogo_id = familia.id
    db.flush()
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, 2)), db=db, usuario=c.titular)
    convenio = db.get(Convenio, c.dois.convenio_id)
    assert _entregues_por_convenio(db, [convenio])[convenio.id][familia.nome] == 2


def test_rendimento_aparece_como_linha_filha_e_nao_conta_como_outro_item(db):
    c = Cenario(db)
    antes = svc.listar_equipamentos_do_instrumento(nr_convenio=c.inst.nr_convenio, db=db, usuario=c.titular)
    rendimento = c._item(db, db.get(Convenio, c.dois.convenio_id), "Rendimento da aplicação", 1, False)
    rendimento.tipo_lancamento = "rendimento_aplicacao"
    rendimento.item_principal_id = c.dois.id
    rendimento.valor_total = 1500
    db.flush()
    depois = svc.listar_equipamentos_do_instrumento(nr_convenio=c.inst.nr_convenio, db=db, usuario=c.titular)
    principal = next(i for i in depois.itens if i.id == c.dois.id)
    assert [(r.descricao, r.valor_total) for r in principal.rendimentos] == [("Rendimento da aplicação", 1500.0)]
    assert depois.outros_itens == antes.outros_itens
    assert principal.quantidade_planejada == 2  # o rendimento não soma unidade


def test_item_controlado_por_valor_sem_familia_entra_no_resumo_com_rotulo_proprio(db):
    from app.repositories import itens_equipamento as repo

    c = Cenario(db)  # `dois` não tem catálogo: equivale a item controlado por valor
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, 1)), db=db, usuario=c.titular)
    linhas = {(f, p, e) for _, f, p, e in repo.resumo_por_instrumento_e_familia(db, {c.inst.id})}
    # `dois` (planejado 2, 1 entregue) e `um` (planejado 1), ambos sem família no catálogo
    assert (repo.ROTULO_FAMILIA_POR_VALOR, 3, 1) in linhas


def test_nome_exibido_e_o_da_renem_e_nunca_a_especificacao_da_api(db):
    c = Cenario(db)
    versao = f"pytest-{uuid4().hex[:6]}"
    db.add(RenemItem(codigo_item="999991", nome="Simulador/ Tomógrafo para Radioterapia", versao_lista=versao))
    db.add(RenemItem(codigo_item="999991", nome="Nome antigo", versao_lista="0000-antiga"))
    c.dois.codigo_item = "999991"
    c.dois.descricao = (
        "SIMULADOR DE TRATAMENTO PARA RADIOTERAPIA- Variação do isocentro com raio menor que 1 mm;- Isocentro"
    )
    c.um.descricao = "Colposcópio digital - Câmera de 5 MP;- Zoom óptico; especificação técnica longa"
    db.flush()
    por_id = {
        i.id: i
        for i in svc.listar_equipamentos_do_instrumento(nr_convenio=c.inst.nr_convenio, db=db, usuario=c.gestor).itens
    }
    assert por_id[c.dois.id].nome == "Simulador/ Tomógrafo para Radioterapia"
    assert por_id[c.dois.id].descricao.startswith("SIMULADOR DE TRATAMENTO")
    assert por_id[c.um.id].nome == "Colposcópio digital"


def test_entregas_em_datas_diferentes_ficam_cada_uma_com_o_proprio_registro(db):
    # Item de 2 unidades entregue em dois momentos e, depois, um item diferente: cada entrega tem o seu
    # evento ativo e a sua data (o índice único vale só para fase geral).
    from app.db.models import EventoMarco

    c = Cenario(db)
    primeira = svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, 1), data=date(2026, 3, 10)), db=db, usuario=c.titular
    )
    segunda = svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, 1), data=date(2026, 3, 20)), db=db, usuario=c.titular
    )
    terceira = svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.um, 1), data=date(2026, 3, 25)), db=db, usuario=c.titular
    )
    eventos = [db.get(EventoMarco, e.evento_id) for e in (primeira, segunda, terceira)]
    assert len({e.id for e in eventos}) == 3
    assert all(e.substituido_por_id is None and e.deletado_em is None for e in eventos)
    assert [e.data_ocorrencia for e in eventos] == [date(2026, 3, 10), date(2026, 3, 20), date(2026, 3, 25)]


def _eventos_inauguracao(db, inst, codigo):
    marco = db.query(MarcoCatalogo).filter_by(codigo=codigo).one()
    return db.query(EventoMarco).filter_by(instrumento_id=inst.id, marco_id=marco.id).order_by(EventoMarco.id).all()


def test_entrega_sem_resposta_de_inauguracao_nao_cria_evento(db):
    c = Cenario(db)
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.um)), db=db, usuario=c.titular)
    assert _eventos_inauguracao(db, c.inst, "cronograma_previsao_inauguracao") == []
    assert _eventos_inauguracao(db, c.inst, "cronograma_inauguracao_dispensada") == []


def test_inauguracao_necessaria_exige_previsao():
    with pytest.raises(PydanticValidationError):
        InauguracaoEntrega(necessaria=True)


def test_inauguracao_sim_registra_previsao_e_confirma_a_existente_sem_duplicar(db):
    c = Cenario(db)
    dados = _dados(_item(c.um))
    dados.inauguracao = InauguracaoEntrega(necessaria=True, data_prevista=date(2027, 3, 1))
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=dados, db=db, usuario=c.titular)
    eventos = _eventos_inauguracao(db, c.inst, "cronograma_previsao_inauguracao")
    assert [e.data_prevista for e in eventos] == [date(2027, 3, 1)]
    # Mesma data em outra entrega: confirmada, sem novo evento.
    dados2 = _dados(_item(c.dois, 2))
    dados2.inauguracao = InauguracaoEntrega(necessaria=True, data_prevista=date(2027, 3, 1))
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=dados2, db=db, usuario=c.titular)
    assert len(_eventos_inauguracao(db, c.inst, "cronograma_previsao_inauguracao")) == 1


def test_inauguracao_sim_com_data_nova_substitui_a_previsao_anterior(db):
    c = Cenario(db)
    marco = db.query(MarcoCatalogo).filter_by(codigo="cronograma_previsao_inauguracao").one()
    original = EventoMarco(
        instrumento_id=c.inst.id, marco_id=marco.id, data_prevista=date(2027, 1, 1), autor_id=c.titular.id
    )
    db.add(original)
    db.flush()
    dados = _dados(_item(c.um))
    dados.inauguracao = InauguracaoEntrega(necessaria=True, data_prevista=date(2027, 6, 1))
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=dados, db=db, usuario=c.titular)
    eventos = _eventos_inauguracao(db, c.inst, "cronograma_previsao_inauguracao")
    assert len(eventos) == 2 and original.substituido_por_id == eventos[1].id
    assert eventos[1].data_prevista == date(2027, 6, 1)


def test_inauguracao_nao_registra_dispensada_e_encerra_a_previsao(db):
    c = Cenario(db)
    marco = db.query(MarcoCatalogo).filter_by(codigo="cronograma_previsao_inauguracao").one()
    original = EventoMarco(
        instrumento_id=c.inst.id, marco_id=marco.id, data_prevista=date(2027, 1, 1), autor_id=c.titular.id
    )
    db.add(original)
    db.flush()
    dados = _dados(_item(c.um))
    dados.inauguracao = InauguracaoEntrega(necessaria=False)
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=dados, db=db, usuario=c.titular)
    dispensada = _eventos_inauguracao(db, c.inst, "cronograma_inauguracao_dispensada")
    assert len(dispensada) == 1 and original.substituido_por_id == dispensada[0].id


def test_inauguracao_ja_realizada_nao_e_alterada(db):
    c = Cenario(db)
    marco = db.query(MarcoCatalogo).filter_by(codigo="cronograma_previsao_inauguracao").one()
    real = EventoMarco(
        instrumento_id=c.inst.id, marco_id=marco.id, data_ocorrencia=date(2026, 10, 1), autor_id=c.titular.id
    )
    db.add(real)
    db.flush()
    dados = _dados(_item(c.um))
    dados.inauguracao = InauguracaoEntrega(necessaria=False)
    svc.registrar_entrega(nr_convenio=c.inst.nr_convenio, dados=dados, db=db, usuario=c.titular)
    assert real.substituido_por_id is None
    assert _eventos_inauguracao(db, c.inst, "cronograma_inauguracao_dispensada") == []


def _entrega_simples(db, c, data=None):
    return svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.um), data=data), db=db, usuario=c.titular
    )


def test_evento_de_entrega_nao_se_edita_nem_se_exclui_pelos_eventos(db):
    from app.schemas_monitoramento_api import EventoMarcoCreate  # noqa: F401
    from app.services import monitoramento_registro_eventos as eventos

    c = Cenario(db)
    entrega = _entrega_simples(db, c)
    with pytest.raises(ConflictError, match="vem de uma entrega"):
        eventos.excluir_evento_monitorado(evento_id=entrega.evento_id, motivo="x", db=db, usuario=c.titular)
    evento = db.get(EventoMarco, entrega.evento_id)
    assert evento.deletado_em is None
    with pytest.raises(ConflictError, match="vem de uma entrega"):
        eventos.editar_evento_monitorado(
            evento_id=entrega.evento_id,
            dados=eventos.NovoEventoMonitorado(marco_id=evento.marco_id, data_ocorrencia=date.today()),
            db=db,
            usuario=c.titular,
        )
    # Excluída a entrega, o evento (também excluído) deixa de ser protegido.
    svc.excluir_entrega(entrega_id=entrega.id, motivo="lançada por engano", db=db, usuario=c.titular)
    assert svc.repo.entregas_ativas_por_evento(db, [entrega.evento_id]) == {}


def test_corrigir_data_da_entrega_move_entrega_e_evento_juntos(db):
    c = Cenario(db)
    entrega = _entrega_simples(db, c)
    antigo_id = entrega.evento_id
    nova = date.today() - timedelta(days=10)
    atualizada = svc.corrigir_data_entrega(
        entrega_id=entrega.id,
        dados=CorrecaoDataEntrega(data_ocorrencia=nova, motivo="data lançada errada"),
        db=db,
        usuario=c.titular,
    )
    assert atualizada.data_ocorrencia == nova and atualizada.evento_id != antigo_id
    antigo, novo = db.get(EventoMarco, antigo_id), db.get(EventoMarco, atualizada.evento_id)
    assert antigo.substituido_por_id == novo.id and novo.data_ocorrencia == nova
    leitura = svc.listar_equipamentos_do_instrumento(nr_convenio=c.inst.nr_convenio, db=db, usuario=c.titular)
    colposcopio = next(i for i in leitura.itens if i.descricao == "Colposcópio")
    assert all(u.data_entrega == nova for u in colposcopio.unidades)


def test_corrigir_data_da_entrega_recusas(db):
    c = Cenario(db)
    entrega = _entrega_simples(db, c)
    ontem = date.today() - timedelta(days=1)

    def tentar(**kw):
        data = kw.get("data_ocorrencia", ontem)
        motivo = kw.get("motivo", "ajuste")
        return svc.corrigir_data_entrega(
            entrega_id=entrega.id,
            dados=CorrecaoDataEntrega(data_ocorrencia=data, motivo=motivo),
            db=db,
            usuario=kw.get("usuario", c.titular),
        )

    with pytest.raises(ValidationError, match="futuro"):
        tentar(data_ocorrencia=date.today() + timedelta(days=1))
    with pytest.raises(ValidationError, match="já está com esta data"):
        tentar(data_ocorrencia=date.today())
    with pytest.raises(ValidationError, match="motivo"):
        tentar(motivo="   ")
    with pytest.raises(AuthorizationError):
        svc.corrigir_data_entrega(
            entrega_id=entrega.id,
            dados=CorrecaoDataEntrega(data_ocorrencia=ontem, motivo="ajuste"),
            db=db,
            usuario=c.leitor,
        )
    with pytest.raises(NotFoundError):
        svc.corrigir_data_entrega(
            entrega_id=0, dados=CorrecaoDataEntrega(data_ocorrencia=ontem, motivo="ajuste"), db=db, usuario=c.titular
        )


def test_alinhar_evento_cobre_excluido_corrigido_e_data_diferente(db):
    from scripts.alinhar_eventos_das_entregas import executar

    c = Cenario(db)
    excluida = _entrega_simples(db, c)
    db.get(EventoMarco, excluida.evento_id).deletado_em = svc._agora()
    divergente = svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio,
        dados=_dados(_item(c.dois), data=date.today() - timedelta(days=3)),
        db=db,
        usuario=c.titular,
    )
    db.get(EventoMarco, divergente.evento_id).data_ocorrencia = date.today() - timedelta(days=30)
    db.flush()
    simulacao = executar(db, aplicar=False)
    assert simulacao["evento excluído: recriar"] >= 1 and simulacao["data diferente: corrigir evento"] >= 1
    assert db.get(EventoMarco, excluida.evento_id).substituido_por_id is None  # simulação não mexe
    executar(db, aplicar=True)
    for entrega_id in (excluida.id, divergente.id):
        entrega = svc.repo.obter_entrega(db, entrega_id)
        assert entrega is not None
        ativo = svc.evento_ativo_da_entrega(db, entrega)
        assert ativo is not None and ativo.id == entrega.evento_id and ativo.data_ocorrencia == entrega.data_ocorrencia
    assert executar(db, aplicar=False)["já alinhada"] >= 2  # idempotente


def test_unidades_entregues_por_data_para_o_painel_de_gestao(db):
    from app.repositories import etapas_instrumento as etapas

    c = Cenario(db)
    svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.dois, 2), data=date(2025, 3, 1)), db=db, usuario=c.titular
    )
    svc.registrar_entrega(
        nr_convenio=c.inst.nr_convenio, dados=_dados(_item(c.um), data=date(2025, 6, 1)), db=db, usuario=c.titular
    )
    assert etapas.unidades_entregues_por_data(db, [c.inst.id]) == {
        c.inst.id: [(date(2025, 3, 1), 2), (date(2025, 6, 1), 1)]
    }

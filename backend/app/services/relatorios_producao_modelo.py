"""Relatório de Produção: variação bruta da produção assistencial depois da entrega do equipamento."""

from datetime import date

from sqlalchemy.orm import Session

from app.pipeline.texto import normalizar_texto
from app.schemas_producao import SemSerieProducaoRead, SerieProducaoRead
from app.services.producao_impacto import montar_producao
from app.services.producao_variacao import (
    HORIZONTE_PADRAO,
    MESES_ANTES,
    Situacao,
    calcular_variacao,
    entrega_no_periodo,
)
from app.services.relatorios_filtro import FiltroRelatorio
from app.services.relatorios_modelo import Celula, RelatorioMonitorado, Tabela, cabecalho, descrever_filtros

ANO_TOTAL = 2026
FONTE = "SISGEO · CNES · Produção ambulatorial (procedimentos associados)"
ROTULO_FAMILIA = {
    "acelerador_linear": "Acelerador Linear",
    "braquiterapia": "Braquiterapia",
    "pet_ct": "PET-CT",
    "mamografo": "Mamógrafo",
}
ROTULO_SITUACAO: dict[Situacao, str] = {
    "calculada": "Calculada",
    "servico_novo": "Serviço novo (sem produção antes)",
    "sem_producao_antes": "Sem produção antes",
    "sem_producao_depois": "Sem produção depois",
    "aguardando": "Aguardando meses",
}
COLUNAS = (
    "Instrumento",
    "CNES",
    "Estabelecimento de Saúde",
    "Município",
    "UF",
    "Equipamento",
    "Mês da Entrega",
    "Unidades",
    "Média Mensal Antes",
    "Média Mensal Depois",
    "Variação Bruta (%)",
    f"Produção Total {ANO_TOTAL}",
    "Situação",
    "Observação",
)
LEGENDA = (
    ("Média Mensal Antes", f"Média dos {MESES_ANTES} meses anteriores à entrega (ou à parada, na retomada)."),
    ("Média Mensal Depois", f"Média dos {HORIZONTE_PADRAO} meses seguintes à entrega, sem contar o mês da entrega."),
    ("Variação Bruta (%)", "Depois ÷ antes − 1, sem comparação com estabelecimentos semelhantes."),
    (
        f"Produção Total {ANO_TOTAL}",
        f"Soma dos procedimentos associados do CNES em {ANO_TOTAL}, nos meses já carregados (o último ainda pode estar incompleto).",
    ),
    ("Frequência", "Procedimento associado ao equipamento, não o uso do aparelho."),
    ("Sem produção", "Entrega do recorte cujo CNES não tem produção carregada; por isso não há variação a calcular."),
)
COLUNAS_SEM_SERIE = (
    "Instrumento",
    "CNES",
    "Estabelecimento de Saúde",
    "UF",
    "Equipamento",
    "Mês da Entrega",
    "Unidades",
)
COLUNAS_MENSAL = ("Instrumento", "Equipamento", "Mês", "Procedimentos")


def _mes(inicio: str, i: int) -> str:
    ano, mes = inicio.split("-")
    total = int(ano) * 12 + int(mes) - 1 + i
    return f"{total // 12}-{total % 12 + 1:02d}"


def _total_no_ano(inicio: str, mensal: list[int]) -> int | None:
    """Soma dos meses de ANO_TOTAL; sem nenhum mês carregado nesse ano, não há total."""
    valores = [v for i, v in enumerate(mensal) if _mes(inicio, i).startswith(f"{ANO_TOTAL}-")]
    return sum(valores) if valores else None


def _passa(filtro: FiltroRelatorio, numeros: set[str], familia: str, instrumento: str, entrega: str) -> bool:
    if instrumento not in numeros or not entrega_no_periodo(entrega):
        return False
    ano = int(entrega[:4])
    if (filtro.ano_inicio is not None and ano < filtro.ano_inicio) or (
        filtro.ano_fim is not None and ano > filtro.ano_fim
    ):
        return False
    if filtro.equipamento:
        alvo = normalizar_texto(filtro.equipamento)
        return alvo in (normalizar_texto(ROTULO_FAMILIA.get(familia, familia)), normalizar_texto(familia))
    return True


def _linha(s: SerieProducaoRead, total_ano: int | None) -> tuple[Celula, ...]:
    v = calcular_variacao(s.inicio, s.entrega, s.mensal)
    observacao = "Retomada após parada" if v.retomada else None
    return (
        s.instrumento,
        s.cnes,
        s.estabelecimento,
        s.municipio,
        s.uf,
        ROTULO_FAMILIA.get(s.familia, s.familia),
        s.entrega,
        s.quantidade,
        None if v.media_antes is None else round(v.media_antes, 1),
        None if v.media_depois is None else round(v.media_depois, 1),
        None if v.variacao_pct is None else round(v.variacao_pct, 1),
        total_ano,
        ROTULO_SITUACAO[v.situacao],
        observacao,
    )


def _resumo(series: list[SerieProducaoRead]) -> tuple[Tabela, tuple[tuple[str, Celula], ...]]:
    por_familia: dict[str, list[float]] = {}
    contagem: dict[str, int] = {}
    for s in series:
        rotulo = ROTULO_FAMILIA.get(s.familia, s.familia)
        contagem[rotulo] = contagem.get(rotulo, 0) + 1
        v = calcular_variacao(s.inicio, s.entrega, s.mensal)
        if v.variacao_pct is not None:
            por_familia.setdefault(rotulo, []).append(v.variacao_pct)
    linhas: list[tuple[Celula, ...]] = []
    for rotulo in sorted(contagem):
        valores = sorted(por_familia.get(rotulo, []))
        n = len(valores)
        mediana = None if n == 0 else (valores[n // 2] if n % 2 else (valores[n // 2 - 1] + valores[n // 2]) / 2)
        linhas.append((rotulo, contagem[rotulo], n, None if mediana is None else round(mediana, 1)))
    tabela = Tabela(
        "Por equipamento", ("Equipamento", "Entregas", "Com variação calculada", "Mediana da Variação (%)"), linhas
    )
    total_calculadas = sum(len(v) for v in por_familia.values())
    return tabela, (("Entregas com série", len(series)), ("Variações calculadas", total_calculadas))


def montar_producao_equipamentos(
    *, db: Session, numeros: set[str], filtro: FiltroRelatorio, referencia: date
) -> RelatorioMonitorado:
    producao = montar_producao(db)
    # O último mês carregado ainda decai (processamento incompleto): como no Painel, vale até o penúltimo.
    # O total do ano usa todos os meses carregados; só a variação descarta o último.
    totais = {
        s.id: _total_no_ano(s.inicio, s.mensal)
        for s in producao.series
        if _passa(filtro, numeros, s.familia, s.instrumento, s.entrega)
    }
    series = [
        s.model_copy(update={"mensal": s.mensal[:-1]})
        for s in producao.series
        if _passa(filtro, numeros, s.familia, s.instrumento, s.entrega)
    ]
    sem_serie: list[SemSerieProducaoRead] = [
        s for s in producao.sem_serie if _passa(filtro, numeros, s.familia, s.instrumento, s.entrega)
    ]
    series.sort(key=lambda s: (s.instrumento, s.familia, s.entrega))
    tabela_resumo, indicadores = _resumo(series)
    abas = [
        Tabela(
            "Sem produção",
            COLUNAS_SEM_SERIE,
            [
                (
                    s.instrumento,
                    s.cnes,
                    s.estabelecimento,
                    s.uf,
                    ROTULO_FAMILIA.get(s.familia, s.familia),
                    s.entrega,
                    s.quantidade,
                )
                for s in sem_serie
            ],
        )
    ]
    # Produção só tem o nível completo: a série mensal sempre acompanha o relatório.
    abas.insert(
        0,
        Tabela(
            "Série mensal",
            COLUNAS_MENSAL,
            [
                (s.instrumento, ROTULO_FAMILIA.get(s.familia, s.familia), _mes(s.inicio, i), v)
                for s in series
                for i, v in enumerate(s.mensal)
            ],
        ),
    )
    aviso = () if producao.disponivel else ("Produção ainda não carregada: nenhuma release vigente.",)
    return RelatorioMonitorado(
        "Produção",
        COLUNAS,
        [_linha(s, totais[s.id]) for s in series],
        len(series),
        "entregas",
        aviso,
        cabecalho(filtro, referencia=referencia, fonte=FONTE, filtros=descrever_filtros(filtro)),
        (*indicadores, ("Entregas sem produção", len(sem_serie))),
        (tabela_resumo,),
        tuple(abas),
        LEGENDA,
        (),
        (),
        "producao",
    )

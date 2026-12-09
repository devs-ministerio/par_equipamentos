"""Período dos relatórios de monitoramento por etapa: ano de início de operação ou da inauguração prevista.

Mesma regra do Painel de gestão (`anosEmOperacao` e `anosPorReferencia` no frontend): dispensada e concluído pela
entrega contam o ano das entregas, inaugurada conta o ano da inauguração, e a previsão conta o ano da data prevista.
Instrumento sem a data da referência fica fora do período.
"""

from collections.abc import Collection

from app.schemas_monitoramento import EtapasInstrumentoRead


def anos_da_referencia(etapa: EtapasInstrumentoRead | None, referencia: str) -> set[int]:
    if etapa is None:
        return set()
    if referencia == "inicio_operacao":
        if etapa.modo_operacao in ("dispensada", "pela_entrega"):
            return {u.data.year for u in etapa.unidades_entregues}
        if etapa.modo_operacao == "inaugurada" and etapa.inauguracao:
            return {etapa.inauguracao.year}
        return set()
    if referencia == "inauguracao_prevista" and etapa.previsao_inauguracao and not etapa.inauguracao:
        return {etapa.previsao_inauguracao.year}
    return set()


def no_periodo(anos: Collection[int], ano_inicio: int | None, ano_fim: int | None) -> bool:
    """Sem período informado, todo instrumento passa; com período, basta um dos anos dentro dele."""
    if ano_inicio is None and ano_fim is None:
        return True
    return any((ano_inicio is None or ano >= ano_inicio) and (ano_fim is None or ano <= ano_fim) for ano in anos)

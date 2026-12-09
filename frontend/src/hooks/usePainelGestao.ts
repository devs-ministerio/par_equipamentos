import { useMemo, useState } from "react";
import { useMonitoramentoResumo } from "@/hooks/useMonitoramentoResumo";
import { useMonitoramentoInstrumentos } from "@/hooks/useInstrumentosMonitorados";
import { useConveniosLista } from "@/hooks/useConveniosLista";
import { useMonitoramentoInternoFiltros } from "@/hooks/use-monitoramento-interno-filtros";
import { filtroDeFamilia } from "@/lib/painel-gestao-familia";
import { rotulosEquipamentoDoInstrumento } from "@/lib/monitoramento-filtro-equipamentos";
import {
  aplicarFiltrosLocais,
  derivarPainel,
  type FiltroLocal,
  type FiltrosLocais,
} from "@/lib/painel-gestao-derivados";
import type { ReferenciaPeriodo } from "@/lib/referencia-periodo-painel";

/** Dados, filtros e derivados do Painel de gestão; a página só compõe as seções. */
export function usePainelGestao() {
  const [locais, setLocais] = useState<FiltrosLocais>({});
  const alternarLocal = (campo: FiltroLocal, valor: string) =>
    setLocais((atual) => {
      const proximo = { ...atual };
      if (atual[campo] === valor) delete proximo[campo];
      else proximo[campo] = valor;
      return proximo;
    });
  const resumoQuery = useMonitoramentoResumo();
  const instrumentosQuery = useMonitoramentoInstrumentos();
  const conveniosQuery = useConveniosLista();
  const resumo = resumoQuery.data;
  const instrumentos = instrumentosQuery.data;
  const convenios = conveniosQuery.data?.itens;
  // O ano do firmado prevalece; cargas sem convênio usam o ano do cadastro.
  const instrumentosComAno = useMemo(() => {
    const anoPorNumero = new Map(
      convenios?.map((c) => [c.numero, c.anoInstrumento]),
    );
    return (instrumentos ?? []).map((i) => ({
      ...i,
      ano_instrumento:
        anoPorNumero.get(i.nr_convenio) ?? i.ano_instrumento ?? null,
    }));
  }, [instrumentos, convenios]);
  const filtros = useMonitoramentoInternoFiltros(
    instrumentosComAno,
    convenios ?? [],
    resumo?.inauguracoes ?? null,
    resumo?.etapas_por_instrumento ?? null,
  );
  const anoSelecionado = (referencia: ReferenciaPeriodo) =>
    filtros.referencia === referencia && filtros.anoInicio === filtros.anoFim
      ? filtros.anoInicio
      : null;
  const alternarAno = (referencia: ReferenciaPeriodo, ano: string) => {
    const valor = anoSelecionado(referencia) === ano ? null : ano;
    filtros.setPeriodo(valor, valor, valor ? referencia : "ano_instrumento");
  };
  // Filtros por equipamento valem também por item, não só pelo instrumento.
  const filtroFamilia = useMemo(
    () =>
      filtroDeFamilia({
        equipamento: filtros.equipamento,
        classe: filtros.classeEquipamento,
        familiaLocal: locais.familia ?? null,
      }),
    [filtros.equipamento, filtros.classeEquipamento, locais.familia],
  );
  const equipamentosPorNumero = useMemo(
    () =>
      new Map(
        (convenios ?? []).map((item) => [
          item.numero,
          rotulosEquipamentoDoInstrumento(item.equipamentos).filter(
            (rotulo) => !filtroFamilia || filtroFamilia(rotulo),
          ),
        ]),
      ),
    [convenios, filtroFamilia],
  );
  const resumoPorItem = useMemo(
    () =>
      resumo && filtroFamilia
        ? {
            ...resumo,
            equipamentos_por_instrumento:
              resumo.equipamentos_por_instrumento.filter((l) =>
                filtroFamilia(l.familia),
              ),
          }
        : resumo,
    [resumo, filtroFamilia],
  );

  const instrumentosFiltrados = useMemo(
    () =>
      resumo && instrumentos
        ? aplicarFiltrosLocais(filtros.filtrados, resumo, locais)
        : [],
    [filtros.filtrados, resumo, instrumentos, locais],
  );
  const numerosFiltrados = useMemo(
    () => new Set(instrumentosFiltrados.map((i) => i.nr_convenio)),
    [instrumentosFiltrados],
  );
  const d = useMemo(
    () =>
      resumo && convenios
        ? derivarPainel(
            instrumentosFiltrados,
            resumoPorItem ?? resumo,
            convenios,
          )
        : null,
    [instrumentosFiltrados, resumoPorItem, resumo, convenios],
  );
  return {
    resumoQuery,
    instrumentosQuery,
    conveniosQuery,
    resumo,
    instrumentos,
    convenios,
    locais,
    setLocais,
    alternarLocal,
    filtros,
    anoSelecionado,
    alternarAno,
    filtroFamilia,
    equipamentosPorNumero,
    instrumentosFiltrados,
    numerosFiltrados,
    d,
  };
}

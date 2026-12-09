import { useCallback } from "react";
import { useAnosPorReferencia } from "@/hooks/use-anos-por-referencia";
import { useMonitoramentoResumo } from "@/hooks/useMonitoramentoResumo";
import type { ReferenciaRelatorio } from "@/hooks/use-relatorio-instrumentos-filtros";
import type { ConvenioUnificado } from "@/types/monitoramento";

/** Período do relatório: o ano do instrumento ou, como no Painel de gestão, o início de operação / a inauguração
 * prevista. Instrumento sem monitoramento não tem essas datas e fica fora quando a referência é de etapa. */
export function useRelatorioPeriodo(
  referencia: ReferenciaRelatorio,
  anoInicio: string | null,
  anoFim: string | null,
) {
  const resumo = useMonitoramentoResumo().data;
  const { anosDe } = useAnosPorReferencia(
    referencia,
    resumo?.inauguracoes ?? null,
    resumo?.etapas_por_instrumento ?? null,
  );
  const anosDoItem = useCallback(
    (item: ConvenioUnificado) =>
      anosDe({
        nr_convenio: item.numero,
        ano_instrumento: item.anoInstrumento,
      }),
    [anosDe],
  );
  const dentroDoPeriodo = useCallback(
    (item: ConvenioUnificado) => {
      if (!anoInicio && !anoFim) return true;
      return anosDoItem(item).some(
        (ano) =>
          (!anoInicio || ano >= Number(anoInicio)) &&
          (!anoFim || ano <= Number(anoFim)),
      );
    },
    [anoInicio, anoFim, anosDoItem],
  );
  return { anosDoItem, dentroDoPeriodo };
}

import { useCallback, useMemo } from "react";
import { useConveniosLista } from "@/hooks/useConveniosLista";
import { useMonitoramentoInstrumentos } from "@/hooks/useInstrumentosMonitorados";
import { useMonitoramentoResumo } from "@/hooks/useMonitoramentoResumo";
import { useAnosPorReferencia } from "@/hooks/use-anos-por-referencia";
import { useDadosOficiaisOpcoes } from "@/hooks/use-dados-oficiais-opcoes";
import { filtrarDadosOficiais } from "@/lib/filtrar-dados-oficiais";
import { municipiosDoInstrumento } from "@/lib/municipio-filtro";
import { opcoesAgrupadas, opcoesUnicas } from "@/lib/relatorio-opcoes";
import { normalizarTexto } from "@/utils/texto";
import type { ConvenioUnificado } from "@/types/monitoramento";
import type { FiltroDadosOficiais } from "@/types/dados-oficiais";
import type { InstrumentoMonitoramentoFiltravel } from "@/lib/monitoramento-filtros-instrumento";
import type { useRelatorioInstrumentosFiltros } from "@/hooks/use-relatorio-instrumentos-filtros";
import type { SituacaoDecodificada } from "@/lib/situacao-relatorio";

const situacaoExibida = (item: ConvenioUnificado) => item.situacao;
const SEM_MONITORADOS = new Set<string>();
type IgnorarExtra = "municipio" | "cnes" | "estabelecimento" | "periodo";
type Filtros = ReturnType<typeof useRelatorioInstrumentosFiltros>;

/** Convênios do relatório: recorte em cascata por todos os filtros, opções de cada seletor e fase do monitoramento. */
export function useRelatorioConvenios(
  filtros: Filtros,
  situacaoEscolhida: SituacaoDecodificada | null,
) {
  const {
    uf,
    anoInicio,
    anoFim,
    referencia,
    programa,
    tipoContratacao,
    equipamento,
    municipio,
    cnes,
    nomeEstabelecimento,
  } = filtros;
  const origemSituacao = situacaoEscolhida?.origem ?? null;
  const situacaoInstrumento =
    origemSituacao === "instrumento" ? situacaoEscolhida!.valor : null;

  const conveniosQuery = useConveniosLista();
  const convenios = useMemo(
    () => conveniosQuery.data?.itens ?? [],
    [conveniosQuery.data],
  );
  const totalConveniosFonte = conveniosQuery.data?.total ?? 0;

  // O período olha o ano do instrumento ou, como no Painel de gestão, o início de operação / a inauguração
  // prevista. Instrumento sem monitoramento não tem essas datas e fica fora quando a referência é de etapa.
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
      } as InstrumentoMonitoramentoFiltravel),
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

  // Filtro único, cascateando TODOS os campos entre si -- achado ao vivo
  // 2026-09-26: `município`/`CNES`/`Estabelecimento` viviam fora da cascata
  // de `filtrarDadosOficiais` (não estreitavam nem eram estreitados pelos
  // demais seletores). `ignorarDO` cobre o vocabulário de Dados Oficiais
  // (uf/equipamento/situação/programa/tipo); `ignorarExtra` cobre os 3
  // campos exclusivos desta página -- cada seletor ignora só o próprio
  // critério, senão uma seleção elimina a opção necessária pra desfazê-la.
  const filtrarTudo = useCallback(
    (ignorarDO?: FiltroDadosOficiais, ignorarExtra?: IgnorarExtra) => {
      const base = filtrarDadosOficiais(
        convenios,
        {
          uf: uf ? [uf] : [],
          municipio: [],
          cnes: [],
          equipamento: equipamento ? [equipamento] : [],
          situacao: situacaoInstrumento ? [situacaoInstrumento] : [],
          anoInicio: null,
          anoFim: null,
          programa: programa ? [programa] : [],
          tipoContratacao: tipoContratacao ? [tipoContratacao] : [],
          monitorado: null,
        },
        SEM_MONITORADOS,
        situacaoExibida,
        ignorarDO,
      );
      return base.filter(
        (item) =>
          (ignorarExtra === "periodo" || dentroDoPeriodo(item)) &&
          (ignorarExtra === "municipio" ||
            !municipio ||
            municipiosDoInstrumento(item).some(
              (nome) => normalizarTexto(nome) === municipio,
            )) &&
          (ignorarExtra === "cnes" || !cnes || item.cnes === cnes) &&
          (ignorarExtra === "estabelecimento" ||
            !nomeEstabelecimento ||
            normalizarTexto(item.cnesNomeEstabelecimento ?? "") ===
              nomeEstabelecimento),
      );
    },
    [
      convenios,
      uf,
      situacaoInstrumento,
      dentroDoPeriodo,
      programa,
      tipoContratacao,
      equipamento,
      municipio,
      cnes,
      nomeEstabelecimento,
    ],
  );

  const filtrarConvenios = useCallback(
    (ignorar?: FiltroDadosOficiais) => filtrarTudo(ignorar),
    [filtrarTudo],
  );

  const {
    ufs,
    equipamentoOptions,
    anoOptions: anoOptionsInstrumento,
    situacaoOptions: situacaoInstrumentoOptions,
    programaOptions,
  } = useDadosOficiaisOpcoes({
    classeEquipamento: "prioritario",
    filtrar: filtrarConvenios,
    situacaoExibida,
  });

  // Os anos oferecidos seguem a referência: com início de operação ou inauguração prevista, são os dessas datas.
  const anoOptions = useMemo(() => {
    if (referencia === "ano_instrumento") return anoOptionsInstrumento;
    const anos = new Set<number>();
    for (const item of filtrarTudo(undefined, "periodo"))
      for (const ano of anosDoItem(item)) anos.add(ano);
    return [...anos]
      .sort((a, b) => b - a)
      .map((ano) => ({ value: String(ano), label: String(ano) }));
  }, [referencia, anoOptionsInstrumento, filtrarTudo, anosDoItem]);

  const municipioOptions = useMemo(
    () =>
      opcoesAgrupadas(filtrarTudo(undefined, "municipio"), (item) =>
        municipiosDoInstrumento(item),
      ),
    [filtrarTudo],
  );
  const cnesOptions = useMemo(
    () => opcoesUnicas(filtrarTudo(undefined, "cnes"), (item) => item.cnes),
    [filtrarTudo],
  );

  const instrumentosQuery = useMonitoramentoInstrumentos();
  const faseMonitoramento = useMemo(
    () =>
      new Map(
        (instrumentosQuery.data ?? []).map((i) => [
          i.nr_convenio,
          i.fase_atual ?? "Não iniciado",
        ]),
      ),
    [instrumentosQuery.data],
  );

  // Mesmo recorte, com ou sem o filtro de contratação (as opções de contratação
  // contam o recorte sem o próprio filtro, senão a seleção esconderia as outras).
  const recortar = useCallback(
    (ignorar?: FiltroDadosOficiais) => {
      if (origemSituacao === "proposta") return [];
      const base = filtrarTudo(ignorar);
      if (origemSituacao !== "monitoramento") return base;
      const alvo = normalizarTexto(situacaoEscolhida!.valor);
      return base.filter(
        (item) =>
          normalizarTexto(faseMonitoramento.get(item.numero) ?? "") === alvo,
      );
    },
    [filtrarTudo, origemSituacao, situacaoEscolhida, faseMonitoramento],
  );
  const conveniosFiltrados = useMemo(() => recortar(), [recortar]);
  const conveniosSemTipo = useMemo(() => recortar("tipo"), [recortar]);

  return {
    convenios,
    conveniosQuery,
    totalConveniosFonte,
    conveniosFiltrados,
    conveniosSemTipo,
    faseMonitoramento,
    ufs,
    equipamentoOptions,
    anoOptions,
    situacaoInstrumentoOptions,
    programaOptions,
    municipioOptions,
    cnesOptions,
  };
}

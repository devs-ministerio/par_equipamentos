import type { FaseAcompanhamento } from "@/lib/fases-acompanhamento";

/** Contratos do relatório (Excel/Word) de `backend/app/routers/relatorios.py`. */
export type EscopoRelatorio = "brasil" | "regiao" | "uf" | "municipio" | "cnes";
export type NivelRelatorio = "simplificado" | "completo";
export type FormatoRelatorio = "xlsx" | "docx";
// Dois relatórios INDEPENDENTES (pedido do usuário 2026-09-26: "separar o
// relatório de instrumentos e repasse do relatório de análise de mérito").
export type TipoMonitorado =
  | "equipamentos_monitorados"
  | "instrumentos_monitorados"
  | "producao_equipamentos";
export type TipoRelatorio =
  | "instrumentos_repasse"
  | "analise_merito"
  | "propostas"
  | TipoMonitorado;
export type SituacaoEquipamento =
  | "planejado"
  | "entregue"
  | "em_operacao"
  | "cancelado";
export type EtapaRelatorio = "propostas" | "sem" | "monitorado";

export interface FiltroRelatorio {
  escopo: EscopoRelatorio;
  regiao?: string;
  uf?: string;
  municipio?: string;
  cnes?: string;
  /** Período de 2 datas (Bloco 8, 2026-09-27) -- só usado por
   * `instrumentos_repasse` (cobertura não tem dimensão de ano civil, é
   * execução/competência). Substitui o antigo `ano` único. */
  anoInicio?: number;
  anoFim?: number;
  // Mesmos filtros de "Instrumentos e repasses"/Dados Oficiais (Bloco 7) --
  // só se aplicam a `instrumentos_repasse`; `situacao`/`programa` filtram
  // só a seção de Convênios (vocabulário SICONV, não bate com Propostas/
  // Monitoramento, ver app/services/relatorios.py no backend).
  situacao?: string;
  programa?: string;
  tipoContratacao?: string;
  /** Achado ao vivo 2026-09-26: faltava no filtro do backend -- Equipamento
   * era o único filtro da UI que a prévia respeitava mas o arquivo gerado
   * ignorava. Só filtra Convênios (mesmo mecanismo de `/convenios`). */
  equipamento?: string;
  busca?: string;
  etapa?: EtapaRelatorio;
  situacoesEquipamento?: SituacaoEquipamento[];
  fasesInstrumento?: FaseAcompanhamento[];
  encerramento?: "todos" | "encerrados" | "entregues";
  /** Origem do valor de `situacao` (filtro único): as demais seções ficam fora do relatório. */
  situacaoOrigem?: "instrumento" | "monitoramento" | "proposta";
  /** Referência do período: ano de origem do instrumento (padrão) ou data do evento (conclusão em Concluídos,
   * entrega em Equipamento entregue), com datas completas em ISO (aaaa-mm-dd); nos relatórios de Equipamentos e
   * Instrumentos também o ano de início de operação ou da inauguração prevista. */
  periodoPor?:
    | "ano_instrumento"
    | "data_do_evento"
    | "inicio_operacao"
    | "inauguracao_prevista";
  dataInicio?: string;
  dataFim?: string;
}

export interface ArquivoRelatorio {
  blob: Blob;
  nomeArquivo: string;
}

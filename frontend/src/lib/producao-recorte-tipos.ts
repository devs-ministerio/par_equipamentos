import type { SerieProducao, ControleProducao } from "@/lib/producao-ficticia";
import type { EntregaSemSerie } from "@/services/monitoramento-producao";
import type {
  inicioDaProducao,
  Retomada,
  Horizonte,
} from "@/lib/producao-janelas";
import type {
  CriterioPareamento,
  ImpactoInstrumento,
} from "@/lib/producao-impacto";

export type MotivoSemProducao =
  | "sem_registro"
  | "sem_producao_antes"
  | "sem_producao_depois";

/** Unidade entregue em operação que aparece sem produção, para a equipe apurar. */
export interface EntregaSemProducao {
  id: string;
  instrumento: string;
  cnes: string;
  estabelecimento?: string | null;
  familia: string;
  uf: string;
  entrega: string;
  quantidade: number;
  motivo: MotivoSemProducao;
  /** Primeiro mês com produção, quando houver. */
  inicioProducao: ReturnType<typeof inicioDaProducao>;
  /** Média mensal antes da entrega; null sem série no CNES. */
  mediaAntes: number | null;
}

/** Contagem em unidades (equipamentos), não em linhas de entrega. */
export interface ContagemUnidades {
  /** Unidades entregues em operação no período, com ou sem série. */
  entregues: number;
  /** Com série, mas ainda sem meses suficientes para o horizonte. */
  aguardando: number;
  comEfeito: number;
  semComparacao: number;
  semProducaoAntes: number;
  /** Já produziam, pararam por mais de 12 meses antes da entrega e voltaram. */
  retomada: number;
  semRegistro: number;
}

/** Produção do último mês carregado: uma série por CNES e família, estabelecimentos contados por CNES. */
export interface ProducaoUltimoMes {
  total: number;
  estabelecimentos: number;
  /** `MM/AAAA` da competência mais recente entre as séries; null sem série. */
  competencia: string | null;
}

/** Série que não cabe na curva média: serviço novo ou retomada após parada. */
export interface CasoEspecial {
  serie: SerieProducao;
  tipo: "retomada" | "servico_novo";
  retomada: Retomada | null;
  inicioProducao: ReturnType<typeof inicioDaProducao>;
}

/** Equipamento regular cuja janela de comparação ainda não fechou: faltam meses de produção depois da entrega. */
export interface AguardandoJanela {
  serie: SerieProducao;
  /** Meses que faltam chegar para completar o horizonte. */
  faltam: number;
}

export interface Recorte {
  unidades: ContagemUnidades;
  ultimoMes: ProducaoUltimoMes;
  /** Impacto das que têm janela completa. */
  itens: ImpactoInstrumento[];
  semProducao: EntregaSemProducao[];
  /** Regulares sem janela completa: aparecem na tabela como aguardando. */
  aguardando: AguardandoJanela[];
  /** Serviços novos e retomadas do recorte, com ou sem janela completa. */
  especiais: CasoEspecial[];
}

export interface EntradaRecorte {
  series: SerieProducao[];
  semSerie: EntregaSemSerie[];
  reserva: ControleProducao[];
  criterio: CriterioPareamento;
  horizonte: Horizonte;
  /** Filtros do painel, da família clicada e da operação. */
  passa: (x: {
    instrumento: string;
    cnes: string;
    familia: string;
    habilitacao: string | null;
  }) => boolean;
}

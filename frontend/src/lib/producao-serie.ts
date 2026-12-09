/** Séries mensais de produção assistencial por CNES: o contrato (`SerieProducao`, `ControleProducao`) que a seção
 * Produção consome, o calendário compartilhado (mês 0 = 01/2020) e o período das entregas analisadas. */

export type Habilitacao = "UNACON" | "CACON";

/** Estabelecimento sem entrega no período, candidato a grupo de comparação. */
export interface ControleProducao {
  id: string;
  cnes: string;
  familia: string;
  uf: string;
  habilitacao: Habilitacao | null;
  /** Mesmo calendário e mesma escala de `SerieProducao.mensal`. */
  mensal: number[];
}

export interface SerieProducao {
  id: string;
  instrumento: string;
  cnes: string;
  /** Nome do estabelecimento (CNES), quando conhecido. */
  estabelecimento?: string | null;
  municipio?: string | null;
  familia: string;
  uf: string;
  /** Mês da entrega, `AAAA-MM`. */
  entrega: string;
  /** Unidades entregues nessa data (uma linha por data de entrega). */
  quantidade: number;
  /** Produção mensal a partir de `inicio` (`AAAA-MM`), um valor por mês. */
  inicio: string;
  mensal: number[];
  habilitacao: Habilitacao | null;
}

export const ANO_PRODUCAO_INICIO = 2020;
export const ENTREGA_MIN = 2022;
export const ENTREGA_MAX = 2026;

export function indiceMes(ano: number, mes: number): number {
  return (ano - ANO_PRODUCAO_INICIO) * 12 + (mes - 1);
}
export function indiceDeAAAAMM(valor: string): number {
  const [ano, mes] = valor.split("-").map(Number);
  return indiceMes(ano, mes);
}
export function rotuloMes(indice: number): string {
  const ano = ANO_PRODUCAO_INICIO + Math.floor(indice / 12);
  return `${String((indice % 12) + 1).padStart(2, "0")}/${ano}`;
}

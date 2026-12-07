import type { SerieProducao, ControleProducao } from "@/lib/producao-ficticia";
import type { EntregaSemSerie } from "@/services/monitoramento-producao";
import {
  MESES_DESCARTADOS,
  calcularImpacto,
  entregaNoPeriodo,
  janelaCompleta,
  type CriterioPareamento,
  type Horizonte,
  type ImpactoInstrumento,
} from "@/lib/producao-impacto";
import { indiceDeAAAAMM } from "@/lib/producao-ficticia";

export type MotivoSemProducao =
  | "sem_registro"
  | "sem_producao_antes"
  | "sem_producao_depois";

/** Unidade entregue em operação que aparece sem produção, para a equipe apurar. */
export interface EntregaSemProducao {
  id: string;
  instrumento: string;
  cnes: string;
  familia: string;
  uf: string;
  entrega: string;
  quantidade: number;
  motivo: MotivoSemProducao;
}

export const ROTULO_MOTIVO: Record<MotivoSemProducao, string> = {
  sem_registro: "Sem registro de produção no CNES",
  sem_producao_antes: "Serviço novo: sem produção antes da entrega",
  sem_producao_depois: "Sem produção depois da entrega",
};

/** Contagem em unidades (equipamentos), não em linhas de entrega. */
export interface ContagemUnidades {
  /** Unidades entregues em operação no período, com ou sem série. */
  entregues: number;
  /** Com série, mas ainda sem meses suficientes para o horizonte. */
  aguardando: number;
  comEfeito: number;
  semComparacao: number;
  semProducaoAntes: number;
  semRegistro: number;
}

export interface Recorte {
  unidades: ContagemUnidades;
  /** Impacto das que têm janela completa. */
  itens: ImpactoInstrumento[];
  semProducao: EntregaSemProducao[];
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
    familia: string;
    habilitacao: string | null;
  }) => boolean;
}

function motivoDaSerie(s: SerieProducao): MotivoSemProducao | null {
  const e = indiceDeAAAAMM(s.entrega) - indiceDeAAAAMM(s.inicio);
  if (e > 0 && s.mensal.slice(0, e).every((v) => v === 0))
    return "sem_producao_antes";
  const depois = s.mensal.slice(e + 1, s.mensal.length - MESES_DESCARTADOS);
  if (depois.length > 0 && depois.every((v) => v === 0))
    return "sem_producao_depois";
  return null;
}

export function montarRecorte(r: EntradaRecorte): Recorte {
  const series = r.series.filter(
    (s) => entregaNoPeriodo(s.entrega) && r.passa(s),
  );
  const semSerie = r.semSerie.filter(
    (s) => entregaNoPeriodo(s.entrega) && r.passa(s),
  );
  const completas = series.filter((s) => janelaCompleta(s, r.horizonte));
  const semProducao: EntregaSemProducao[] = [
    ...semSerie.map((s) => ({
      id: s.id,
      instrumento: s.instrumento,
      cnes: s.cnes,
      familia: s.familia,
      uf: s.uf,
      entrega: s.entrega,
      quantidade: s.quantidade,
      motivo: "sem_registro" as const,
    })),
    ...series.flatMap((s) => {
      const motivo = motivoDaSerie(s);
      return motivo
        ? [
            {
              id: s.id,
              instrumento: s.instrumento,
              cnes: s.cnes,
              familia: s.familia,
              uf: s.uf,
              entrega: s.entrega,
              quantidade: s.quantidade,
              motivo,
            },
          ]
        : [];
    }),
  ];
  const itens = completas.map((s) =>
    calcularImpacto(s, r.reserva, r.criterio, r.horizonte),
  );
  const soma = (xs: { quantidade: number }[]) =>
    xs.reduce((t, x) => t + x.quantidade, 0);
  const dos = (f: (i: ImpactoInstrumento) => boolean) =>
    soma(itens.filter(f).map((i) => i.serie));
  return {
    unidades: {
      entregues: soma(series) + soma(semSerie),
      aguardando: soma(series) - soma(completas),
      comEfeito: dos((i) => i.efeito !== null),
      semComparacao: dos((i) => i.efeito === null && !i.semProducaoAntes),
      semProducaoAntes: dos((i) => i.semProducaoAntes),
      semRegistro: soma(semSerie),
    },
    itens,
    semProducao,
  };
}

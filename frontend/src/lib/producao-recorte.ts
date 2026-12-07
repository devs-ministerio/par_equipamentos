import type { SerieProducao, ControleProducao } from "@/lib/producao-ficticia";
import type { EntregaSemSerie } from "@/services/monitoramento-producao";
import {
  calcularImpacto,
  type CriterioPareamento,
  type ImpactoInstrumento,
} from "@/lib/producao-impacto";
import {
  entregaNoPeriodo,
  detectarRetomada,
  inicioDaProducao,
  mediaAntesDaSerie,
  type Retomada,
  janelaCompleta,
  servicoNovo,
  type Horizonte,
} from "@/lib/producao-janelas";
import { indiceDeAAAAMM, rotuloMes } from "@/lib/producao-ficticia";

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

export interface Recorte {
  unidades: ContagemUnidades;
  ultimoMes: ProducaoUltimoMes;
  /** Impacto das que têm janela completa. */
  itens: ImpactoInstrumento[];
  semProducao: EntregaSemProducao[];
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

/** Sem nenhuma produção depois da entrega (inclui quem nunca produziu). */
function semProducaoDepois(s: SerieProducao): boolean {
  const e = indiceDeAAAAMM(s.entrega) - indiceDeAAAAMM(s.inicio);
  const depois = s.mensal.slice(e + 1);
  return depois.length > 0 && depois.every((v) => v === 0);
}

function motivoDaSerie(s: SerieProducao): MotivoSemProducao | null {
  return semProducaoDepois(s) ? "sem_producao_depois" : null;
}

export function montarRecorte(r: EntradaRecorte): Recorte {
  const series = r.series.filter(
    (s) => entregaNoPeriodo(s.entrega) && r.passa(s),
  );
  const semSerie = r.semSerie.filter(
    (s) => entregaNoPeriodo(s.entrega) && r.passa(s),
  );
  // Quem não produz depois da entrega fica só na lista de sem produção, fora do efeito.
  const completas = series.filter(
    (s) => janelaCompleta(s, r.horizonte) && !semProducaoDepois(s),
  );
  const semProducao: EntregaSemProducao[] = [
    ...semSerie.map((s) => ({
      id: s.id,
      instrumento: s.instrumento,
      cnes: s.cnes,
      estabelecimento: s.estabelecimento ?? null,
      familia: s.familia,
      uf: s.uf,
      entrega: s.entrega,
      quantidade: s.quantidade,
      motivo: "sem_registro" as const,
      inicioProducao: null,
      mediaAntes: null,
    })),
    ...series.flatMap((s) => {
      const motivo = motivoDaSerie(s);
      return motivo
        ? [
            {
              id: s.id,
              instrumento: s.instrumento,
              cnes: s.cnes,
              estabelecimento: s.estabelecimento ?? null,
              familia: s.familia,
              uf: s.uf,
              entrega: s.entrega,
              quantidade: s.quantidade,
              motivo,
              inicioProducao: inicioDaProducao(s),
              mediaAntes: mediaAntesDaSerie(s),
            },
          ]
        : [];
    }),
  ];
  const especiais: CasoEspecial[] = series
    .flatMap((s): CasoEspecial[] => {
      const inicioProducao = inicioDaProducao(s);
      // Quem não produz depois da entrega já está na lista de sem produção.
      if (semProducaoDepois(s)) return [];
      if (servicoNovo(s))
        return [
          { serie: s, tipo: "servico_novo", retomada: null, inicioProducao },
        ];
      const retomada = detectarRetomada(s);
      return retomada
        ? [{ serie: s, tipo: "retomada", retomada, inicioProducao }]
        : [];
    })
    .sort(
      (a, b) =>
        Number(a.tipo === "servico_novo") - Number(b.tipo === "servico_novo") ||
        a.serie.entrega.localeCompare(b.serie.entrega),
    );
  const itens = completas.map((s) =>
    calcularImpacto(s, r.reserva, r.criterio, r.horizonte),
  );
  const soma = (xs: { quantidade: number }[]) =>
    xs.reduce((t, x) => t + x.quantidade, 0);
  const dos = (f: (i: ImpactoInstrumento) => boolean) =>
    soma(itens.filter(f).map((i) => i.serie));
  // Mesmo CNES e família com várias entregas conta uma vez só.
  const porEstabelecimento = new Map<string, SerieProducao>();
  for (const s of series) porEstabelecimento.set(`${s.cnes}-${s.familia}`, s);
  const ultimas = [...porEstabelecimento.values()];
  const fim = (s: SerieProducao) =>
    indiceDeAAAAMM(s.inicio) + s.mensal.length - 1;
  return {
    ultimoMes: {
      total: ultimas.reduce((t, s) => t + (s.mensal.at(-1) ?? 0), 0),
      estabelecimentos: new Set(ultimas.map((s) => s.cnes)).size,
      competencia: ultimas.length
        ? rotuloMes(Math.max(...ultimas.map(fim)))
        : null,
    },
    unidades: {
      entregues: soma(series) + soma(semSerie),
      aguardando: soma(series) - soma(completas),
      comEfeito: dos((i) => i.efeito !== null),
      semComparacao: dos((i) => i.efeito === null && !i.semProducaoAntes),
      retomada: dos((i) => i.retomada !== null),
      semProducaoAntes: dos((i) => i.semProducaoAntes),
      semRegistro: soma(semSerie),
    },
    itens,
    semProducao,
    especiais,
  };
}

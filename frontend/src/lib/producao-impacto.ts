import type { ControleProducao, SerieProducao } from "@/lib/producao-ficticia";
import {
  type Horizonte,
  type Retomada,
  ancoraDepois,
  detectarRetomada,
  fimDaBase,
  media,
  mediaAntes,
  servicoNovo,
} from "@/lib/producao-janelas";

/** Estabelecimentos de comparação por equipamento: mínimo para valer e máximo usado. */
export const MIN_CONTROLES = 2;
export const MAX_CONTROLES = 15;
/** Produção anterior do controle até 30% acima ou abaixo da do equipamento. */
const TOLERANCIA = 0.3;

export type CriterioPareamento = "producao" | "producao_habilitacao_uf";

export interface ImpactoInstrumento {
  serie: SerieProducao;
  /** Meses depois da entrega usados na comparação. */
  horizonte: Horizonte;
  /** Serviço novo: nenhuma produção de 2020 até 3 meses antes da entrega. */
  semProducaoAntes: boolean;
  /** Já produzia antes, mas nada nos 12 meses antes da entrega (parada). */
  retomada: Retomada | null;
  mediaAntes: number;
  mediaDepois: number;
  /** Variação percentual da média mensal; null se não havia produção antes. */
  variacao: number | null;
  /** Estabelecimentos escolhidos como comparação (vazio = sem comparação suficiente). */
  controles: ControleProducao[];
  /** Média da variação dos controles, nos mesmos meses do calendário. */
  variacaoControle: number | null;
  /** Variação do equipamento menos a dos controles, em pontos percentuais. */
  efeito: number | null;
}

function janelas(
  valores: number[],
  e: number,
  horizonte: Horizonte,
  fimBase: number = e,
) {
  const antes = mediaAntes(valores, fimBase);
  const depois = media(valores.slice(e + 1, e + 1 + horizonte));
  return {
    antes,
    depois,
    variacao: antes > 0 ? (depois / antes - 1) * 100 : null,
  };
}

/** Controles da mesma família com produção anterior parecida; os mais próximos primeiro. */
export function escolherControles(
  s: SerieProducao,
  reserva: ControleProducao[],
  criterio: CriterioPareamento,
): ControleProducao[] {
  const fim = fimDaBase(s);
  const alvo = mediaAntes(s.mensal, fim);
  if (alvo <= 0) return [];
  const candidatos = reserva
    .filter(
      (c) =>
        c.familia === s.familia &&
        (criterio === "producao" ||
          (s.habilitacao !== null &&
            c.uf === s.uf &&
            c.habilitacao === s.habilitacao)),
    )
    .map((c) => ({ c, razao: mediaAntes(c.mensal, fim) / alvo }))
    .filter((x) => x.razao > 0 && Math.abs(x.razao - 1) <= TOLERANCIA)
    .sort((a, b) => Math.abs(a.razao - 1) - Math.abs(b.razao - 1))
    .slice(0, MAX_CONTROLES)
    .map((x) => x.c);
  return candidatos.length >= MIN_CONTROLES ? candidatos : [];
}

const mediana = (v: number[]) => {
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

/** Margem mínima (em pontos percentuais) para descartar um controle fora do grupo. */
const MARGEM_MINIMA_OUTLIER = 25;

/** Variação dos semelhantes pela mediana, sem os controles muito fora do grupo (crescimento de serviço novo, por exemplo). */
function resumirControles(pares: { c: ControleProducao; v: number | null }[]): {
  controles: ControleProducao[];
  variacaoControle: number | null;
} {
  const validos = pares.filter(
    (p): p is { c: ControleProducao; v: number } => p.v !== null,
  );
  if (validos.length === 0) return { controles: [], variacaoControle: null };
  let mantidos = validos;
  if (validos.length >= 3) {
    const med = mediana(validos.map((p) => p.v));
    const mad = mediana(validos.map((p) => Math.abs(p.v - med)));
    const limite = 5 * Math.max(mad, MARGEM_MINIMA_OUTLIER);
    const dentro = validos.filter((p) => Math.abs(p.v - med) <= limite);
    if (dentro.length >= MIN_CONTROLES) mantidos = dentro;
  }
  return {
    controles: mantidos.map((p) => p.c),
    variacaoControle: mediana(mantidos.map((p) => p.v)),
  };
}

export function calcularImpacto(
  s: SerieProducao,
  reserva: ControleProducao[],
  criterio: CriterioPareamento,
  horizonte: Horizonte = 12,
): ImpactoInstrumento {
  const e = ancoraDepois(s);
  const fim = fimDaBase(s);
  const eq = janelas(s.mensal, e, horizonte, fim);
  const novo = servicoNovo(s);
  const escolhidos = novo ? [] : escolherControles(s, reserva, criterio);
  const { controles, variacaoControle } = resumirControles(
    escolhidos.map((c) => ({
      c,
      v: janelas(c.mensal, e, horizonte, fim).variacao,
    })),
  );
  return {
    serie: s,
    horizonte,
    semProducaoAntes: novo,
    retomada: detectarRetomada(s),
    mediaAntes: eq.antes,
    mediaDepois: eq.depois,
    variacao: novo ? null : eq.variacao,
    controles,
    variacaoControle,
    efeito:
      !novo && eq.variacao !== null && variacaoControle !== null
        ? eq.variacao - variacaoControle
        : null,
  };
}

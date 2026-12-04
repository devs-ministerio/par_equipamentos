import {
  ENTREGA_MAX,
  ENTREGA_MIN,
  indiceDeAAAAMM,
  type SerieProducao,
} from "@/lib/producao-ficticia";

/** Meses comparados antes e depois da entrega (a entrega fica fora das duas janelas). */
export const JANELA_MESES = 12;

export interface ImpactoInstrumento {
  serie: SerieProducao;
  mediaAntes: number;
  mediaDepois: number;
  /** Variação percentual da média mensal; null se não havia produção antes. */
  variacao: number | null;
  /** Mesma conta no grupo de comparação, nos mesmos meses do calendário. */
  variacaoControle: number | null;
  /** Variação do equipamento menos a do grupo de comparação, em pontos percentuais. */
  efeito: number | null;
}

const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);

const indiceEntrega = (s: SerieProducao) =>
  indiceDeAAAAMM(s.entrega) - indiceDeAAAAMM(s.inicio);

/** Só entram entregas de 2022 a 2026 com as duas janelas completas na produção carregada. */
export function entregaNoPeriodo(entrega: string): boolean {
  const ano = Number(entrega.slice(0, 4));
  return ano >= ENTREGA_MIN && ano <= ENTREGA_MAX;
}

export function janelaCompleta(s: SerieProducao): boolean {
  const e = indiceEntrega(s);
  return e - JANELA_MESES >= 0 && e + JANELA_MESES < s.mensal.length;
}

function mediasDasJanelas(valores: number[], e: number) {
  const antes = media(valores.slice(e - JANELA_MESES, e));
  const depois = media(valores.slice(e + 1, e + 1 + JANELA_MESES));
  return {
    antes,
    depois,
    variacao: antes > 0 ? (depois / antes - 1) * 100 : null,
  };
}

export function calcularImpacto(s: SerieProducao): ImpactoInstrumento {
  const e = indiceEntrega(s);
  const eq = mediasDasJanelas(s.mensal, e);
  const ctrl = mediasDasJanelas(s.controle, e);
  return {
    serie: s,
    mediaAntes: eq.antes,
    mediaDepois: eq.depois,
    variacao: eq.variacao,
    variacaoControle: ctrl.variacao,
    efeito:
      eq.variacao !== null && ctrl.variacao !== null
        ? eq.variacao - ctrl.variacao
        : null,
  };
}

export interface PontoRelativo {
  /** Meses desde a entrega (negativo = antes). */
  mes: number;
  /** Média dos equipamentos, com a média dos 12 meses anteriores = 100. */
  indice: number;
  /** Mesma curva do grupo de comparação, nos mesmos meses do calendário. */
  indiceControle: number;
}

/** Curvas médias alinhadas pela entrega, em índice (cada série contra a própria base). */
export function curvaRelativa(itens: ImpactoInstrumento[]): PontoRelativo[] {
  const base = itens.filter((i) => i.mediaAntes > 0);
  const pontos: PontoRelativo[] = [];
  for (let mes = -JANELA_MESES; mes <= JANELA_MESES; mes++) {
    if (base.length === 0) break;
    const indice = (serie: (i: ImpactoInstrumento) => number[]) =>
      media(
        base.map((i) => {
          const e = indiceEntrega(i.serie);
          const valores = serie(i);
          const antes = media(valores.slice(e - JANELA_MESES, e));
          return (valores[e + mes] / antes) * 100;
        }),
      );
    pontos.push({
      mes,
      indice: indice((i) => i.serie.mensal),
      indiceControle: indice((i) => i.serie.controle),
    });
  }
  return pontos;
}

export interface ImpactoFamilia {
  familia: string;
  quantidade: number;
  /** Efeito líquido médio, em pontos percentuais. */
  efeitoMedio: number;
}

export function impactoPorFamilia(
  itens: ImpactoInstrumento[],
): ImpactoFamilia[] {
  const grupos = new Map<string, number[]>();
  for (const i of itens) {
    if (i.efeito === null) continue;
    grupos.set(i.serie.familia, [
      ...(grupos.get(i.serie.familia) ?? []),
      i.efeito,
    ]);
  }
  return [...grupos]
    .map(([familia, v]) => ({
      familia,
      quantidade: v.length,
      efeitoMedio: media(v),
    }))
    .sort((a, b) => b.efeitoMedio - a.efeitoMedio);
}

export function resumirImpacto(itens: ImpactoInstrumento[]) {
  const comEfeito = itens.filter((i) => i.efeito !== null);
  return {
    analisados: itens.length,
    variacaoMedia: media(comEfeito.map((i) => i.variacao as number)),
    variacaoControleMedia: media(
      comEfeito.map((i) => i.variacaoControle as number),
    ),
    efeitoMedio: media(comEfeito.map((i) => i.efeito as number)),
    comEfeitoPositivo: comEfeito.filter((i) => (i.efeito as number) > 0).length,
    comEfeitoTotal: comEfeito.length,
  };
}

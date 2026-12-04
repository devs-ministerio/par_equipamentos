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
}

const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);

/** Só entram entregas de 2022 a 2026 com as duas janelas completas na produção carregada. */
export function entregaNoPeriodo(entrega: string): boolean {
  const ano = Number(entrega.slice(0, 4));
  return ano >= ENTREGA_MIN && ano <= ENTREGA_MAX;
}

export function janelaCompleta(s: SerieProducao): boolean {
  const e = indiceDeAAAAMM(s.entrega) - indiceDeAAAAMM(s.inicio);
  return e - JANELA_MESES >= 0 && e + JANELA_MESES < s.mensal.length;
}

export function calcularImpacto(s: SerieProducao): ImpactoInstrumento {
  const e = indiceDeAAAAMM(s.entrega) - indiceDeAAAAMM(s.inicio);
  const mediaAntes = media(s.mensal.slice(e - JANELA_MESES, e));
  const mediaDepois = media(s.mensal.slice(e + 1, e + 1 + JANELA_MESES));
  return {
    serie: s,
    mediaAntes,
    mediaDepois,
    variacao: mediaAntes > 0 ? (mediaDepois / mediaAntes - 1) * 100 : null,
  };
}

export interface PontoRelativo {
  /** Meses desde a entrega (negativo = antes). */
  mes: number;
  /** Média dos instrumentos, com a média dos 12 meses anteriores = 100. */
  indice: number;
}

/** Curva média alinhada pela entrega, em índice (cada instrumento contra a própria base). */
export function curvaRelativa(itens: ImpactoInstrumento[]): PontoRelativo[] {
  const pontos: PontoRelativo[] = [];
  for (let mes = -JANELA_MESES; mes <= JANELA_MESES; mes++) {
    const valores = itens
      .filter((i) => i.mediaAntes > 0)
      .map((i) => {
        const e =
          indiceDeAAAAMM(i.serie.entrega) - indiceDeAAAAMM(i.serie.inicio);
        return (i.serie.mensal[e + mes] / i.mediaAntes) * 100;
      });
    if (valores.length) pontos.push({ mes, indice: media(valores) });
  }
  return pontos;
}

export interface ImpactoFamilia {
  familia: string;
  quantidade: number;
  variacaoMedia: number;
}

export function impactoPorFamilia(
  itens: ImpactoInstrumento[],
): ImpactoFamilia[] {
  const grupos = new Map<string, number[]>();
  for (const i of itens) {
    if (i.variacao === null) continue;
    grupos.set(i.serie.familia, [
      ...(grupos.get(i.serie.familia) ?? []),
      i.variacao,
    ]);
  }
  return [...grupos]
    .map(([familia, v]) => ({
      familia,
      quantidade: v.length,
      variacaoMedia: media(v),
    }))
    .sort((a, b) => b.variacaoMedia - a.variacaoMedia);
}

export function resumirImpacto(itens: ImpactoInstrumento[]) {
  const comVariacao = itens.filter((i) => i.variacao !== null);
  return {
    analisados: itens.length,
    variacaoMedia: media(comVariacao.map((i) => i.variacao as number)),
    comAumento: comVariacao.filter((i) => (i.variacao as number) > 0).length,
    comVariacaoTotal: comVariacao.length,
  };
}

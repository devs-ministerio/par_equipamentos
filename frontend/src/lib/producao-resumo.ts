import {
  type Horizonte,
  MESES_ANTES,
  fimDaBase,
  indiceEntrega,
  media,
  mediaAntes,
} from "@/lib/producao-janelas";
import type { ImpactoInstrumento } from "@/lib/producao-impacto";

export interface PontoRelativo {
  /** Meses desde a entrega (negativo = antes). */
  mes: number;
  /** Média dos equipamentos, com a média dos 12 meses anteriores = 100. */
  indice: number;
  /** Mesma curva dos estabelecimentos de comparação, nos mesmos meses do calendário. */
  indiceControle: number;
}

const normalizado = (valores: number[], e: number, fim: number, mes: number) =>
  (valores[e + mes] / mediaAntes(valores, fim)) * 100;

/** Curvas médias alinhadas pela entrega, só dos equipamentos regulares com comparação (retomada e serviço novo têm gráfico próprio). */
export function curvaRelativa(
  itens: ImpactoInstrumento[],
  horizonte: Horizonte,
): PontoRelativo[] {
  const base = itens.filter(
    (i) => i.efeito !== null && i.mediaAntes > 0 && !i.retomada,
  );
  if (base.length === 0) return [];
  const pontos: PontoRelativo[] = [];
  for (let mes = -MESES_ANTES; mes <= horizonte; mes++) {
    pontos.push({
      mes,
      indice: media(
        base.map((i) =>
          normalizado(
            i.serie.mensal,
            indiceEntrega(i.serie),
            fimDaBase(i.serie),
            mes,
          ),
        ),
      ),
      indiceControle: media(
        base.map((i) =>
          media(
            i.controles.map((c) =>
              normalizado(
                c.mensal,
                indiceEntrega(i.serie),
                fimDaBase(i.serie),
                mes,
              ),
            ),
          ),
        ),
      ),
    });
  }
  return pontos;
}

/** `MM/AAAA` da entrega quando todos os equipamentos da curva foram entregues no mesmo mês; senão null. */
export function dataUnicaDaEntrega(itens: ImpactoInstrumento[]): string | null {
  const meses = new Set(
    itens
      .filter((i) => i.efeito !== null && i.mediaAntes > 0 && !i.retomada)
      .map((i) => i.serie.entrega),
  );
  if (meses.size !== 1) return null;
  const [ano, mes] = [...meses][0].split("-");
  return `${mes}/${ano}`;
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
  const comVariacao = itens.filter((i) => i.variacao !== null);
  return {
    analisados: itens.length,
    semProducaoAntes: itens.filter((i) => i.semProducaoAntes).length,
    semComparacao: itens.filter((i) => i.efeito === null && !i.semProducaoAntes)
      .length,
    /** Variação bruta não depende de comparação: vale para todo equipamento que tinha produção antes. */
    variacaoMedia: media(comVariacao.map((i) => i.variacao as number)),
    comVariacao: comVariacao.length,
    variacaoControleMedia: media(
      comEfeito.map((i) => i.variacaoControle as number),
    ),
    efeitoMedio: media(comEfeito.map((i) => i.efeito as number)),
    comEfeitoPositivo: comEfeito.filter((i) => (i.efeito as number) > 0).length,
    comEfeitoTotal: comEfeito.length,
  };
}

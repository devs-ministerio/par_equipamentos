import {
  ENTREGA_MAX,
  ENTREGA_MIN,
  indiceDeAAAAMM,
  type ControleProducao,
  type SerieProducao,
} from "@/lib/producao-ficticia";

/** Meses comparados antes e depois da entrega (a entrega fica fora das duas janelas). */
export const JANELA_MESES = 12;
/** Estabelecimentos de comparação por equipamento: mínimo para valer e máximo usado. */
export const MIN_CONTROLES = 3;
export const MAX_CONTROLES = 5;
/** Produção anterior do controle até 30% acima ou abaixo da do equipamento. */
const TOLERANCIA = 0.3;

export type CriterioPareamento = "producao" | "producao_habilitacao_uf";

export interface ImpactoInstrumento {
  serie: SerieProducao;
  /** Nenhuma produção de 2020 até o mês anterior à entrega (serviço novo). */
  semProducaoAntes: boolean;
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

function janelas(valores: number[], e: number) {
  const antes = media(valores.slice(e - JANELA_MESES, e));
  const depois = media(valores.slice(e + 1, e + 1 + JANELA_MESES));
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
  const e = indiceEntrega(s);
  const alvo = janelas(s.mensal, e).antes;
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
    .map((c) => ({ c, razao: janelas(c.mensal, e).antes / alvo }))
    .filter((x) => x.razao > 0 && Math.abs(x.razao - 1) <= TOLERANCIA)
    .sort((a, b) => Math.abs(a.razao - 1) - Math.abs(b.razao - 1))
    .slice(0, MAX_CONTROLES)
    .map((x) => x.c);
  return candidatos.length >= MIN_CONTROLES ? candidatos : [];
}

export function calcularImpacto(
  s: SerieProducao,
  reserva: ControleProducao[],
  criterio: CriterioPareamento,
): ImpactoInstrumento {
  const e = indiceEntrega(s);
  const eq = janelas(s.mensal, e);
  const controles = escolherControles(s, reserva, criterio);
  const variacoes = controles
    .map((c) => janelas(c.mensal, e).variacao)
    .filter((v): v is number => v !== null);
  const variacaoControle = variacoes.length ? media(variacoes) : null;
  return {
    serie: s,
    semProducaoAntes: s.mensal.slice(0, e).every((v) => v === 0),
    mediaAntes: eq.antes,
    mediaDepois: eq.depois,
    variacao: eq.variacao,
    controles,
    variacaoControle,
    efeito:
      eq.variacao !== null && variacaoControle !== null
        ? eq.variacao - variacaoControle
        : null,
  };
}

export interface PontoRelativo {
  /** Meses desde a entrega (negativo = antes). */
  mes: number;
  /** Média dos equipamentos, com a média dos 12 meses anteriores = 100. */
  indice: number;
  /** Mesma curva dos estabelecimentos de comparação, nos mesmos meses do calendário. */
  indiceControle: number;
}

const normalizado = (valores: number[], e: number, mes: number) =>
  (valores[e + mes] / media(valores.slice(e - JANELA_MESES, e))) * 100;

/** Curvas médias alinhadas pela entrega, só dos equipamentos que têm comparação. */
export function curvaRelativa(itens: ImpactoInstrumento[]): PontoRelativo[] {
  const base = itens.filter((i) => i.efeito !== null && i.mediaAntes > 0);
  if (base.length === 0) return [];
  const pontos: PontoRelativo[] = [];
  for (let mes = -JANELA_MESES; mes <= JANELA_MESES; mes++) {
    pontos.push({
      mes,
      indice: media(
        base.map((i) =>
          normalizado(i.serie.mensal, indiceEntrega(i.serie), mes),
        ),
      ),
      indiceControle: media(
        base.map((i) =>
          media(
            i.controles.map((c) =>
              normalizado(c.mensal, indiceEntrega(i.serie), mes),
            ),
          ),
        ),
      ),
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
    semProducaoAntes: itens.filter((i) => i.semProducaoAntes).length,
    semComparacao: itens.filter((i) => i.efeito === null && !i.semProducaoAntes)
      .length,
    variacaoMedia: media(comEfeito.map((i) => i.variacao as number)),
    variacaoControleMedia: media(
      comEfeito.map((i) => i.variacaoControle as number),
    ),
    efeitoMedio: media(comEfeito.map((i) => i.efeito as number)),
    comEfeitoPositivo: comEfeito.filter((i) => (i.efeito as number) > 0).length,
    comEfeitoTotal: comEfeito.length,
  };
}

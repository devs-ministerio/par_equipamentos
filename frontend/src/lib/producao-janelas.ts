import {
  ENTREGA_MAX,
  ENTREGA_MIN,
  indiceDeAAAAMM,
  type SerieProducao,
} from "@/lib/producao-ficticia";

/** Meses de base antes da entrega (a entrega fica fora das duas janelas). */
export const MESES_ANTES = 12;
/** Horizontes do "depois", em meses; cada entrega é medida no horizonte escolhido. */
export const HORIZONTES = [3, 6, 12] as const;
export type Horizonte = (typeof HORIZONTES)[number];
/** Produção até este nº de meses antes da entrega não tira o "serviço novo" (entrega lançada depois da instalação). */
export const TOLERANCIA_INICIO_ANTES = 3;
/** A partir deste nº de meses entre a entrega e a primeira produção, o início é sinalizado como tardio. */
export const LIMITE_INICIO_TARDIO = 4;

/** Serviço que já produzia, ficou sem produção nos 12 meses antes da entrega e voltou com o equipamento. */
export interface Retomada {
  /** Meses sem produção entre a última produção antes e a primeira depois da entrega. */
  mesesParado: number;
  /** Última produção antes da parada (`AAAA-MM`). */
  ultimaProducao: string;
  /** Média mensal dos 12 meses até a última produção antes da parada (a base da comparação). */
  mediaAntesParada: number;
}

export const media = (v: number[]) =>
  v.reduce((a, b) => a + b, 0) / (v.length || 1);

export const indiceEntrega = (s: SerieProducao) =>
  indiceDeAAAAMM(s.entrega) - indiceDeAAAAMM(s.inicio);

/** Serviço novo: sem produção em nenhum mês até `TOLERANCIA_INICIO_ANTES` meses antes da entrega. */
export function servicoNovo(s: SerieProducao): boolean {
  const limite = indiceEntrega(s) - TOLERANCIA_INICIO_ANTES;
  return limite > 0 && s.mensal.slice(0, limite).every((v) => v === 0);
}

/** Primeiro mês com produção (`AAAA-MM`) e meses até ele a partir da entrega (negativo = antes). */
export function inicioDaProducao(s: SerieProducao): {
  mes: string;
  defasagem: number;
} | null {
  const i = s.mensal.findIndex((v) => v > 0);
  if (i < 0) return null;
  const [ano, mes] = s.inicio.split("-").map(Number);
  const total = ano * 12 + (mes - 1) + i;
  const aaaa = Math.floor(total / 12);
  return {
    mes: `${aaaa}-${String((total % 12) + 1).padStart(2, "0")}`,
    defasagem: i - indiceEntrega(s),
  };
}

const somaMes = (inicio: string, i: number) => {
  const [ano, mes] = inicio.split("-").map(Number);
  const total = ano * 12 + (mes - 1) + i;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
};

/** Produção dos 12 meses antes da entrega que ainda conta como parada: até 10% da média anterior à parada. */
export const LIMITE_PRODUCAO_MINIMA = 0.1;

/** Meses seguidos sem produção logo antes da entrega que já contam como parada. */
export const PARADA_RECENTE = 3;

/** Meses zerados logo depois da entrega que indicam partida (ou troca) do equipamento. */
export const PARTIDA_MINIMA = 2;

/** Retomada após parada: produzia antes e parou, voltando depois da entrega. Para quando a janela de 12 meses antes tem quase nada (até 10% da média anterior) ou quando os últimos 3 meses antes da entrega já estavam zerados. */
export function detectarRetomada(s: SerieProducao): Retomada | null {
  const e = indiceEntrega(s);
  if (servicoNovo(s) || e - MESES_ANTES < 0) return null;
  const primeiraDepois = s.mensal.findIndex((v, i) => i > e && v > 0);
  // Sem produção depois da entrega a retomada ainda não aconteceu.
  if (primeiraDepois < 0) return null;
  let ultima = s.mensal.slice(0, e - MESES_ANTES).findLastIndex((v) => v > 0);
  const baseDe = (u: number) =>
    media(s.mensal.slice(Math.max(0, u - 11), u + 1));
  let parou =
    ultima >= 0 &&
    media(s.mensal.slice(e - MESES_ANTES, e)) <=
      baseDe(ultima) * LIMITE_PRODUCAO_MINIMA;
  if (!parou) {
    let zeros = 0;
    while (e - 1 - zeros >= 0 && s.mensal[e - 1 - zeros] === 0) zeros++;
    if (zeros >= PARADA_RECENTE && e - zeros - 1 >= 0) {
      ultima = e - zeros - 1;
      parou = true;
    }
  }
  if (!parou) return null;
  return {
    mesesParado: primeiraDepois - ultima - 1,
    ultimaProducao: somaMes(s.inicio, ultima),
    mediaAntesParada: baseDe(ultima),
  };
}

/** Mês de referência da janela de depois: a entrega; na retomada ou na partida de 2 meses ou mais zerados, o mês anterior ao primeiro com produção (a janela começa na volta, sem contar a partida ou a troca do equipamento). */
export function ancoraDepois(s: SerieProducao): number {
  const e = indiceEntrega(s);
  const primeira = s.mensal.findIndex((v, i) => i > e && v > 0);
  if (primeira < 0) return e;
  if (detectarRetomada(s) || primeira - e - 1 >= PARTIDA_MINIMA)
    return primeira - 1;
  return e;
}

/** Fim (exclusivo) da janela de base: o mês da entrega; na retomada, o mês seguinte à última produção antes da parada. */
export function fimDaBase(s: SerieProducao): number {
  const r = detectarRetomada(s);
  if (!r) return indiceEntrega(s);
  const [ano, mes] = r.ultimaProducao.split("-").map(Number);
  const [a0, m0] = s.inicio.split("-").map(Number);
  return (ano - a0) * 12 + (mes - m0) + 1;
}

/** Só entram entregas de 2022 a 2026. */
export function entregaNoPeriodo(entrega: string): boolean {
  const ano = Number(entrega.slice(0, 4));
  return ano >= ENTREGA_MIN && ano <= ENTREGA_MAX;
}

/** Tem os 12 meses antes e o horizonte depois, sem usar os meses finais incompletos. */
export function janelaCompleta(
  s: SerieProducao,
  horizonte: Horizonte,
): boolean {
  const e = indiceEntrega(s);
  return e - MESES_ANTES >= 0 && ancoraDepois(s) + horizonte < s.mensal.length;
}

/** Média dos 12 meses que terminam em `fim` (exclusivo); usa só os meses existentes. */
export const mediaAntes = (valores: number[], fim: number) =>
  media(valores.slice(Math.max(0, fim - MESES_ANTES), fim));

/** Média mensal dos 12 meses antes da entrega (ou antes da parada, na retomada). */
export const mediaAntesDaSerie = (s: SerieProducao) =>
  mediaAntes(s.mensal, fimDaBase(s));

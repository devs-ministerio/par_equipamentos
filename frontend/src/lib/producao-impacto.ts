import {
  ENTREGA_MAX,
  ENTREGA_MIN,
  indiceDeAAAAMM,
  type ControleProducao,
  type SerieProducao,
} from "@/lib/producao-ficticia";

/** Meses de base antes da entrega (a entrega fica fora das duas janelas). */
export const MESES_ANTES = 12;
/** Horizontes do "depois", em meses; cada entrega é medida no horizonte escolhido. */
export const HORIZONTES = [3, 6, 12] as const;
export type Horizonte = (typeof HORIZONTES)[number];
/** Estabelecimentos de comparação por equipamento: mínimo para valer e máximo usado. */
export const MIN_CONTROLES = 2;
export const MAX_CONTROLES = 5;
/** Produção anterior do controle até 30% acima ou abaixo da do equipamento. */
const TOLERANCIA = 0.3;

/** Produção até este nº de meses antes da entrega não tira o "serviço novo" (entrega lançada depois da instalação). */
export const TOLERANCIA_INICIO_ANTES = 3;
/** A partir deste nº de meses entre a entrega e a primeira produção, o início é sinalizado como tardio. */
export const LIMITE_INICIO_TARDIO = 4;

export type CriterioPareamento = "producao" | "producao_habilitacao_uf";

/** Serviço que já produzia, ficou sem produção nos 12 meses antes da entrega e voltou com o equipamento. */
export interface Retomada {
  /** Meses sem produção entre a última produção antes e a primeira depois da entrega. */
  mesesParado: number;
  /** Última produção antes da parada (`AAAA-MM`). */
  ultimaProducao: string;
  /** Média mensal dos 12 meses até a última produção antes da parada (a base da comparação). */
  mediaAntesParada: number;
}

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

const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);

const indiceEntrega = (s: SerieProducao) =>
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

/** Retomada após parada: produziu antes da janela de 12 meses, quase nada (até 10% da média anterior) dentro dela, e voltou depois. */
export function detectarRetomada(s: SerieProducao): Retomada | null {
  const e = indiceEntrega(s);
  if (servicoNovo(s) || e - MESES_ANTES < 0) return null;
  const ultima = s.mensal.slice(0, e - MESES_ANTES).findLastIndex((v) => v > 0);
  const naJanela = media(s.mensal.slice(e - MESES_ANTES, e));
  if (ultima < 0) return null;
  const base = media(s.mensal.slice(Math.max(0, ultima - 11), ultima + 1));
  if (naJanela > base * LIMITE_PRODUCAO_MINIMA) return null;
  const primeiraDepois = s.mensal.findIndex((v, i) => i > e && v > 0);
  // Sem produção depois da entrega a retomada ainda não aconteceu.
  if (primeiraDepois < 0) return null;
  return {
    mesesParado: primeiraDepois - ultima - 1,
    ultimaProducao: somaMes(s.inicio, ultima),
    mediaAntesParada: media(
      s.mensal.slice(Math.max(0, ultima - 11), ultima + 1),
    ),
  };
}

/** Mês de referência da janela de depois: a entrega; na retomada, o mês anterior ao primeiro com produção (a janela começa na volta, sem contar a partida do equipamento). */
export function ancoraDepois(s: SerieProducao): number {
  const e = indiceEntrega(s);
  if (!detectarRetomada(s)) return e;
  return s.mensal.findIndex((v, i) => i > e && v > 0) - 1;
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
const mediaAntes = (valores: number[], fim: number) =>
  media(valores.slice(Math.max(0, fim - MESES_ANTES), fim));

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
  const controles = novo ? [] : escolherControles(s, reserva, criterio);
  const variacoes = controles
    .map((c) => janelas(c.mensal, e, horizonte, fim).variacao)
    .filter((v): v is number => v !== null);
  const variacaoControle = variacoes.length ? media(variacoes) : null;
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

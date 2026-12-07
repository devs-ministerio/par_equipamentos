/** Dados FICTÍCIOS da produção assistencial, só para desenhar o dashboard.
 * Sai quando a API de parquets existir; o contrato (`SerieProducao`) é o que
 * o resto da tela consome. Gerador determinístico: a tela não muda a cada render. */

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
export const ANO_PRODUCAO_FIM = 2026;
/** Último mês com produção carregada (fictício). */
export const ULTIMO_MES_PRODUCAO = "2026-10";
export const ENTREGA_MIN = 2022;
export const ENTREGA_MAX = 2026;

const FAMILIAS = [
  { nome: "Mamógrafo", base: 420, ganho: 0.42 },
  { nome: "PET/CT", base: 90, ganho: 0.75 },
  { nome: "Acelerador Linear", base: 640, ganho: 0.3 },
  { nome: "Braquiterapia", base: 60, ganho: 0.5 },
];
const UFS = ["BA", "CE", "GO", "MG", "PA", "PE", "PR", "RS", "SP", "SC"];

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

function aleatorio(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tendência comum a todos os estabelecimentos (retomada pós-2020, crescimento geral). */
const tendencia = (i: number) => (i < 6 ? 0.8 : 1) * (1 + 0.009 * i);
const sazonalidade = (i: number) => 1 + 0.06 * Math.sin((i / 12) * 2 * Math.PI);

export function gerarProducaoFicticia(quantidade = 42): SerieProducao[] {
  const rnd = aleatorio(20261204);
  const total = indiceDeAAAAMM(ULTIMO_MES_PRODUCAO) + 1;
  const primeira = indiceMes(ENTREGA_MIN, 1);
  const ultima = indiceMes(ENTREGA_MAX, 10);
  return Array.from({ length: quantidade }, (_, n) => {
    const fam = FAMILIAS[n % FAMILIAS.length];
    const entrega = primeira + Math.floor(rnd() * (ultima - primeira + 1));
    const base = fam.base * (0.6 + rnd() * 0.9);
    // Alguns equipamentos não melhoram: o painel precisa mostrar também quem caiu.
    // Serviço novo: sem nenhuma produção até a entrega.
    const servicoNovo = n % 6 === 4;
    const ganho = fam.ganho * (rnd() < 0.18 ? -0.25 : 0.5 + rnd());
    const mensal = Array.from({ length: total }, (_, i) => {
      const meses = i - entrega;
      const rampa = meses < 0 ? 0 : Math.min(1, (meses + 1) / 8);
      const ruido = 0.9 + rnd() * 0.2;
      if (servicoNovo && meses < 0) return 0;
      return Math.max(
        0,
        Math.round(
          base * (1 + ganho * rampa) * sazonalidade(i) * tendencia(i) * ruido,
        ),
      );
    });
    const ano = ANO_PRODUCAO_INICIO + Math.floor(entrega / 12);
    return {
      id: `fic-${n + 1}`,
      instrumento: `${900000 + n * 137}/${ano - 1}`,
      cnes: String(2000000 + n * 31),
      quantidade: 1,
      familia: fam.nome,
      uf: UFS[Math.floor(rnd() * UFS.length)],
      entrega: `${ano}-${String((entrega % 12) + 1).padStart(2, "0")}`,
      inicio: `${ANO_PRODUCAO_INICIO}-01`,
      mensal,
      habilitacao: (rnd() < 0.7 ? "UNACON" : "CACON") as Habilitacao,
    };
  });
}

/** Reserva de estabelecimentos sem entrega, com volumes bem diferentes entre si. */
export function gerarControlesFicticios(quantidade = 900): ControleProducao[] {
  const rnd = aleatorio(20261205);
  const total = indiceDeAAAAMM(ULTIMO_MES_PRODUCAO) + 1;
  return Array.from({ length: quantidade }, (_, n) => {
    const fam = FAMILIAS[n % FAMILIAS.length];
    // Volume de 0,25x a 2,5x a base da família (distribuição logarítmica).
    const base = fam.base * 0.25 * Math.pow(10, rnd());
    const crescimento = -0.002 + rnd() * 0.004;
    return {
      id: `ctl-${n + 1}`,
      cnes: String(3000000 + n * 17),
      familia: fam.nome,
      uf: UFS[Math.floor(rnd() * UFS.length)],
      habilitacao: (rnd() < 0.7 ? "UNACON" : "CACON") as Habilitacao,
      mensal: Array.from({ length: total }, (_, i) =>
        Math.max(
          0,
          Math.round(
            base *
              (1 + crescimento * i) *
              sazonalidade(i) *
              tendencia(i) *
              (0.9 + rnd() * 0.2),
          ),
        ),
      ),
    };
  });
}

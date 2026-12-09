import type { ImpactoInstrumento } from "@/lib/producao-impacto";
import type {
  CasoEspecial,
  EntregaSemProducao,
} from "@/lib/producao-recorte-tipos";

export type Visao = "regular" | "retomada" | "servico_novo" | "sem_producao";

const soma = (xs: { quantidade: number }[]) =>
  xs.reduce((t, x) => t + x.quantidade, 0);

/** Equipamentos regulares: com efeito calculado, produção antes e sem retomada. */
export const ehRegular = (i: ImpactoInstrumento) =>
  i.efeito !== null && i.mediaAntes > 0 && !i.retomada;

/** Abas do card, só as que têm unidades, com o total de unidades de cada uma. */
export function visoesDoRecorte(
  itens: ImpactoInstrumento[],
  especiais: CasoEspecial[],
  semProducao: EntregaSemProducao[],
): Array<[Visao, string, number]> {
  const regulares = itens.filter(ehRegular);
  const retomadas = especiais.filter((c) => c.tipo === "retomada");
  const novos = especiais.filter((c) => c.tipo === "servico_novo");
  const todas: Array<[Visao, string, number]> = [
    ["regular", "Regular", soma(regulares.map((i) => i.serie))],
    ["retomada", "Retomada após parada", soma(retomadas.map((c) => c.serie))],
    ["servico_novo", "Serviço novo", soma(novos.map((c) => c.serie))],
    ["sem_producao", "Sem produção", soma(semProducao)],
  ];
  return todas.filter(([, , n]) => n > 0);
}

/** Aba em exibição: a escolhida, ou a primeira disponível. */
export function visaoAtual(
  visoes: Array<[Visao, string, number]>,
  escolhida: Visao,
): Visao | undefined {
  return visoes.find(([v]) => v === escolhida)?.[0] ?? visoes[0]?.[0];
}

/** Unidades por equipamento (família), da maior para a menor. */
export function unidadesPorFamilia(
  xs: Array<{ familia: string; quantidade: number }>,
): Array<{ familia: string; quantidade: number }> {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x.familia, (m.get(x.familia) ?? 0) + x.quantidade);
  return [...m]
    .map(([familia, quantidade]) => ({ familia, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade);
}

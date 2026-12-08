import type { Etapas } from "@/lib/painel-gestao-andamento";
import { instrumentoEmOperacao } from "@/lib/painel-gestao-andamento";
import type { ControleProducao, SerieProducao } from "@/lib/producao-ficticia";
import type {
  CriterioPareamento,
  ImpactoInstrumento,
} from "@/lib/producao-impacto";
import type { Horizonte } from "@/lib/producao-janelas";
import { montarRecorte } from "@/lib/producao-recorte";
import type { Recorte } from "@/lib/producao-recorte-tipos";
import { impactoPorFamilia } from "@/lib/producao-resumo";
import {
  unidadesPorFamilia,
  visoesDoRecorte,
  type Visao,
} from "@/lib/producao-visoes";
import type { EntregaSemSerie } from "@/services/monitoramento-producao";

export const pct = (v: number) =>
  `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

export const pp = (v: number) =>
  `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.`;

export interface DadosProducao {
  series: SerieProducao[];
  semSerie: EntregaSemSerie[];
  reserva: ControleProducao[];
}

export interface ParametrosRecorte {
  dados: DadosProducao;
  criterio: CriterioPareamento;
  horizonte: Horizonte;
  habilitacao: string | null;
  filtroFamilia: ((familia: string) => boolean) | null;
  instrumentos: ReadonlySet<string>;
  emOperacao: ReadonlySet<string>;
  /** Dado de exemplo: não filtra por instrumento nem por operação. */
  ficticio: boolean;
  /** Equipamento (família) escolhido no ranking. */
  nome: string | null;
  cnes: string | null;
}

/** Números dos instrumentos com equipamento em operação. */
export function instrumentosEmOperacao(etapas: Etapas[]): Set<string> {
  return new Set(
    etapas.filter((e) => instrumentoEmOperacao(e)).map((e) => e.nr_convenio),
  );
}

/** "OUTROS" reúne quem não é UNACON nem CACON, inclusive sem nenhuma habilitação. */
export const habilitacaoConfere = (
  filtro: string,
  habilitacao: string | null,
): boolean =>
  filtro === "OUTROS" ? habilitacao === null : habilitacao === filtro;

/** Recorte da produção com os filtros do painel, o equipamento e o estabelecimento escolhidos. */
export function recortarProducao(p: ParametrosRecorte): Recorte {
  return montarRecorte({
    ...p.dados,
    criterio: p.criterio,
    horizonte: p.horizonte,
    passa: (x) =>
      (p.ficticio ||
        (p.instrumentos.has(x.instrumento) &&
          p.emOperacao.has(x.instrumento))) &&
      (!p.habilitacao || habilitacaoConfere(p.habilitacao, x.habilitacao)) &&
      (!p.filtroFamilia || p.filtroFamilia(x.familia)) &&
      (!p.nome || x.familia === p.nome) &&
      (!p.cnes || x.cnes === p.cnes),
  });
}

export function rotuloEstabelecimento(itens: ImpactoInstrumento[]): string {
  const cnes = new Set(itens.map((i) => i.serie.cnes));
  if (cnes.size !== 1) return "Estabelecimentos com entregas";
  const { estabelecimento, cnes: codigo } = itens[0].serie;
  return `${estabelecimento ?? "Estabelecimento com entrega"} (${codigo})`;
}

/** Abas do card: as do recorte sem filtro de equipamento, com a contagem do recorte atual. */
export function montarAbas(
  geral: Recorte,
  porEquipamento: Recorte,
): Array<[Visao, string, number]> {
  const contagem = new Map(
    visoesDoRecorte(
      porEquipamento.itens,
      porEquipamento.especiais,
      porEquipamento.semProducao,
    ).map(([v, , n]) => [v, n]),
  );
  return visoesDoRecorte(geral.itens, geral.especiais, geral.semProducao).map(
    ([v, rotulo]): [Visao, string, number] => [v, rotulo, contagem.get(v) ?? 0],
  );
}

export interface LinhaRanking {
  rotulo: string;
  valor: number;
  texto: string;
  detalhe: string;
}

/** Ranking por equipamento da aba: efeito líquido (regular, retomada) ou unidades (serviço novo, sem produção). */
export function montarRanking(geral: Recorte, atual: Visao): LinhaRanking[] {
  if (atual === "regular" || atual === "retomada")
    return impactoPorFamilia(
      geral.itens.filter((i) =>
        atual === "retomada" ? i.retomada : !i.retomada,
      ),
    ).map((f) => ({
      rotulo: f.familia,
      valor: Math.max(0, f.efeitoMedio),
      texto: pp(f.efeitoMedio),
      detalhe: `${f.quantidade} com impacto`,
    }));
  return unidadesPorFamilia(
    atual === "servico_novo"
      ? geral.especiais
          .filter((c) => c.tipo === "servico_novo")
          .map((c) => c.serie)
      : geral.semProducao,
  ).map((f) => ({
    rotulo: f.familia,
    valor: f.quantidade,
    texto: String(f.quantidade),
    detalhe: atual === "servico_novo" ? "serviço novo" : "sem produção",
  }));
}

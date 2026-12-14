import type { PreviaRelatorio } from "@/services/relatorios-previa";
import type { TipoRelatorio } from "@/types/relatorios";

// A prévia confere o recorte; o arquivo gerado traz todas as colunas.
const COLUNAS_CHAVE: Partial<Record<TipoRelatorio, readonly string[]>> = {
  equipamentos_monitorados: [
    "Instrumento",
    "Estabelecimento de Saúde",
    "Município",
    "UF",
    "Equipamento",
    "Situação (Equipamento)",
    "Qtd",
    "Data de Entrega do Equipamento",
  ],
  instrumentos_monitorados: [
    "Instrumento",
    "Estabelecimento de Saúde",
    "Município",
    "UF",
    "Contratação",
    "Situação (Monitoramento)",
    "Valor Global",
    "Data de Inauguração",
  ],
  producao_equipamentos: [
    "Instrumento",
    "Estabelecimento de Saúde",
    "UF",
    "Equipamento",
    "Mês da Entrega",
    "Variação Bruta (%)",
    "Produção Total 2026",
    "Situação",
  ],
  propostas: [
    "Proponente",
    "Município",
    "UF",
    "Programa",
    "Equipamento",
    "Situação da Proposta",
    "Valor Global da Proposta",
    "Data da Proposta",
  ],
};

export type PreviaReduzida = {
  colunas: string[];
  linhas: PreviaRelatorio["linhas"];
  totalColunas: number;
};

export function reduzirColunasDaPrevia(
  tipo: TipoRelatorio,
  { colunas, linhas }: Pick<PreviaRelatorio, "colunas" | "linhas">,
): PreviaReduzida {
  const chave = COLUNAS_CHAVE[tipo];
  const indices = chave
    ? colunas.flatMap((coluna, i) => (chave.includes(coluna) ? [i] : []))
    : [];
  if (indices.length < 3) {
    return { colunas, linhas, totalColunas: colunas.length };
  }
  return {
    colunas: indices.map((i) => colunas[i]),
    linhas: linhas.map((linha) => indices.map((i) => linha[i])),
    totalColunas: colunas.length,
  };
}

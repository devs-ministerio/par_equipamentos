import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRelatorioPropostas } from "@/hooks/use-relatorio-propostas";
import type { PropostaCandidata } from "@/services/propostas-candidatas";

const carga = vi.hoisted(() => ({
  propostas: [] as unknown[],
  erro: null as unknown,
}));
vi.mock("@/hooks/use-propostas-candidatas", () => ({
  usePropostasCandidatas: () => ({
    propostas: carga.propostas,
    total: carga.propostas.length,
    carregando: false,
    erro: carga.erro,
  }),
}));

const proposta = (
  id: number,
  campos: Partial<PropostaCandidata> = {},
): PropostaCandidata =>
  ({
    id,
    uf: "MG",
    municipio: "Belo Horizonte",
    cnes: "1",
    cnes_nome_estabelecimento: "Hospital A",
    nm_programa: "Programa X",
    situacao_proposta: "Aprovada",
    data_proposta: "2024-05-10",
    tipo_contratacao: "Convênio",
    tem_parceria: false,
    equipamentos: [],
    metas_resumo: null,
    ...campos,
  }) as unknown as PropostaCandidata;

type Filtros = Parameters<typeof useRelatorioPropostas>[0];
type Situacao = Parameters<typeof useRelatorioPropostas>[1];

const filtrosVazios: Pick<
  Filtros,
  | "uf"
  | "anoInicio"
  | "anoFim"
  | "programa"
  | "tipoContratacao"
  | "equipamento"
  | "municipio"
  | "cnes"
  | "nomeEstabelecimento"
> = {
  uf: null,
  anoInicio: null,
  anoFim: null,
  programa: null,
  tipoContratacao: null,
  equipamento: null,
  municipio: null,
  cnes: null,
  nomeEstabelecimento: null,
};

function recortar(
  filtros: Partial<typeof filtrosVazios> = {},
  situacao: Situacao = null,
) {
  const { result } = renderHook(() =>
    useRelatorioPropostas(
      { ...filtrosVazios, ...filtros } as Filtros,
      situacao,
    ),
  );
  return result.current;
}

describe("useRelatorioPropostas", () => {
  beforeEach(() => {
    carga.erro = null;
    carga.propostas = [
      proposta(1),
      proposta(2, { uf: "SP", data_proposta: "2022-01-02" }),
      proposta(3, { tem_parceria: true, data_proposta: "2025-03-01" }),
      proposta(4, { data_proposta: null }),
    ];
  });

  it("sem filtro devolve todas, separadas em parcerias e tramitação", () => {
    const r = recortar();
    expect(r.propostasFiltradas).toHaveLength(4);
    expect(r.propostasConfirmadas.map((p) => p.id)).toEqual([3]);
    expect(r.propostasEmTramitacao.map((p) => p.id)).toEqual([1, 2, 4]);
  });

  it("filtra por UF", () => {
    expect(recortar({ uf: "SP" }).propostasFiltradas.map((p) => p.id)).toEqual([
      2,
    ]);
  });

  it("período vale pelo ano da proposta e deixa de fora a sem data", () => {
    const ids = recortar({
      anoInicio: "2024",
      anoFim: "2025",
    }).propostasFiltradas.map((p) => p.id);
    expect(ids).toEqual([1, 3]);
  });

  it("um limite só fica aberto do outro lado", () => {
    expect(
      recortar({ anoInicio: "2025" }).propostasFiltradas.map((p) => p.id),
    ).toEqual([3]);
    expect(
      recortar({ anoFim: "2022" }).propostasFiltradas.map((p) => p.id),
    ).toEqual([2]);
  });

  it("situação de instrumento ou de monitoramento exclui as propostas", () => {
    expect(
      recortar({}, { origem: "instrumento", valor: "x" }).propostasFiltradas,
    ).toEqual([]);
    expect(
      recortar({}, { origem: "monitoramento", valor: "x" }).propostasFiltradas,
    ).toEqual([]);
  });

  it("o recorte sem tipo ignora só a contratação", () => {
    const r = recortar({ tipoContratacao: "FAF", uf: "MG" });
    expect(r.propostasFiltradas).toEqual([]);
    expect(
      [...r.parceriasSemTipo, ...r.solicitacoesSemTipo].map((p) => p.id).sort(),
    ).toEqual([1, 3, 4]);
  });

  it("repassa o erro da carga", () => {
    carga.erro = new Error("falha");
    expect(recortar().erroPropostas).toBeInstanceOf(Error);
  });
});

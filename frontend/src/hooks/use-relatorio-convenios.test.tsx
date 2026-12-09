import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRelatorioConvenios } from "@/hooks/use-relatorio-convenios";
import type { ConvenioUnificado } from "@/types/monitoramento";

const dados = vi.hoisted(() => ({
  convenios: [] as unknown[],
  resumo: undefined as unknown,
}));

vi.mock("@/hooks/useConveniosLista", () => ({
  useConveniosLista: () => ({
    data: { itens: dados.convenios, total: dados.convenios.length },
  }),
}));
vi.mock("@/hooks/useInstrumentosMonitorados", () => ({
  useMonitoramentoInstrumentos: () => ({ data: [] }),
}));
vi.mock("@/hooks/useMonitoramentoResumo", () => ({
  useMonitoramentoResumo: () => ({ data: dados.resumo }),
}));

const convenio = (numero: string, anoInstrumento: number) =>
  ({
    numero,
    anoInstrumento,
    uf: "MG",
    situacao: "Em execução",
    municipio: "Belo Horizonte",
    cnes: "1",
    tipoContratacao: "Convênio",
    equipamentos: [],
    marcadores: [],
  }) as unknown as ConvenioUnificado;

const etapa = (nr: string, modo: string, inauguracao: string | null) => ({
  nr_convenio: nr,
  modo_operacao: modo,
  inauguracao,
  previsao_inauguracao: null,
  unidades_entregues: [],
});

function anosOferecidos(referencia: string) {
  const filtros = {
    uf: null,
    anoInicio: null,
    anoFim: null,
    referencia,
    programa: null,
    tipoContratacao: null,
    equipamento: null,
    municipio: null,
    cnes: null,
    nomeEstabelecimento: null,
  } as unknown as Parameters<typeof useRelatorioConvenios>[0];
  const { result } = renderHook(() => useRelatorioConvenios(filtros, null));
  return result.current.anoOptions.map((opcao) => opcao.value);
}

function recorte(referencia: string, anoInicio: string, anoFim: string) {
  const filtros = {
    uf: null,
    anoInicio,
    anoFim,
    referencia,
    programa: null,
    tipoContratacao: null,
    equipamento: null,
    municipio: null,
    cnes: null,
    nomeEstabelecimento: null,
  } as unknown as Parameters<typeof useRelatorioConvenios>[0];
  const { result } = renderHook(() => useRelatorioConvenios(filtros, null));
  return result.current.conveniosFiltrados.map((item) => item.numero);
}

describe("useRelatorioConvenios: período por referência", () => {
  beforeEach(() => {
    dados.convenios = [
      convenio("A", 2023),
      convenio("B", 2022),
      convenio("C", 2024),
    ];
    dados.resumo = {
      inauguracoes: [
        { nr_convenio: "C", data: "2027-02-28", realizada: false },
      ],
      etapas_por_instrumento: [
        etapa("A", "inaugurada", "2025-05-10"),
        etapa("B", "inaugurada", "2024-03-01"),
      ],
    };
  });

  it("ano do instrumento olha só o ano do convênio", () => {
    expect(recorte("ano_instrumento", "2023", "2026")).toEqual(["A", "C"]);
  });

  it("início de operação usa a inauguração e tira quem não tem a data", () => {
    expect(recorte("inicio_operacao", "2023", "2026")).toEqual(["A", "B"]);
  });

  it("inauguração prevista usa o ano da previsão", () => {
    expect(recorte("inauguracao_prevista", "2027", "2027")).toEqual(["C"]);
  });

  it("os anos oferecidos seguem a referência", () => {
    expect(anosOferecidos("ano_instrumento")).toEqual(["2024", "2023", "2022"]);
    expect(anosOferecidos("inicio_operacao")).toEqual(["2025", "2024"]);
    expect(anosOferecidos("inauguracao_prevista")).toEqual(["2027"]);
  });
});

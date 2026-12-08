import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-error";
import { fetchProducao } from "./monitoramento-producao";

afterEach(() => vi.unstubAllGlobals());

function responder(corpo: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(corpo), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}

const serie = {
  id: "10-acelerador_linear-2024-03-10",
  instrumento: "10",
  cnes: "1111111",
  estabelecimento: "Hospital Alfa",
  municipio: "Goiânia",
  familia: "acelerador_linear",
  uf: "GO",
  habilitacao: "UNACON",
  entrega: "2024-03",
  quantidade: 2,
  inicio: "2020-01",
  mensal: [5, 6, 7, 8],
};

describe("serviço de produção", () => {
  it("sem release carregada, devolve indisponível e listas vazias", async () => {
    responder({ disponivel: false });
    await expect(fetchProducao()).resolves.toEqual({
      disponivel: false,
      series: [],
      semSerie: [],
      reserva: [],
    });
  });

  it("traduz a família para o nome exibido e descarta o último mês, que ainda decai", async () => {
    responder({
      disponivel: true,
      series: [serie],
      sem_serie: [],
      controles: [
        {
          id: "c1",
          cnes: "9",
          familia: "mamografo",
          uf: "GO",
          habilitacao: null,
          inicio: "2020-01",
          mensal: [1, 2, 3],
        },
      ],
    });
    const r = await fetchProducao();
    expect(r.series[0]).toMatchObject({
      familia: "Acelerador Linear",
      mensal: [5, 6, 7],
      quantidade: 2,
    });
    expect(r.reserva[0]).toMatchObject({
      familia: "Mamógrafo",
      mensal: [1, 2],
    });
  });

  it("família desconhecida mantém o código, e campos opcionais ganham padrão", async () => {
    responder({
      disponivel: true,
      series: [],
      sem_serie: [
        {
          id: "s",
          instrumento: "1",
          cnes: "2",
          familia: "outra_familia",
          uf: "BA",
          habilitacao: null,
          entrega: "2023-05",
        },
      ],
    });
    const r = await fetchProducao();
    expect(r.semSerie[0]).toMatchObject({
      familia: "outra_familia",
      quantidade: 1,
      estabelecimento: null,
    });
  });

  it("rejeita payload fora do contrato em vez de repassar dado não confiável", async () => {
    responder({ disponivel: true, series: [{ ...serie, mensal: "inválido" }] });
    await expect(fetchProducao()).rejects.toBeInstanceOf(ApiError);
  });

  it("habilitação desconhecida também é rejeitada", async () => {
    responder({
      disponivel: true,
      series: [{ ...serie, habilitacao: "XPTO" }],
    });
    await expect(fetchProducao()).rejects.toBeInstanceOf(ApiError);
  });

  it("erro do servidor vira ApiError com mensagem segura, sem detalhe técnico", async () => {
    responder({ detail: "traceback: psycopg.errors.UndefinedTable" }, 500);
    const erro = await fetchProducao().catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).publicMessage).not.toMatch(/psycopg|traceback/);
  });
});

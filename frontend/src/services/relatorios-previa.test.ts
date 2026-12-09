import { describe, expect, it, vi } from "vitest";
import { consultarPreviaRelatorio } from "@/services/relatorios-previa";

const resposta = {
  colunas: ["Instrumento"],
  linhas: [["123"]],
  total: 1,
  total_linhas: 1,
  unidade: "entregas",
};

// Fronteira externa mockada: valida só o schema Zod que a prévia aplica à resposta da API.
vi.mock("@/lib/http-client", () => ({
  requisitar: (_url: string, schema: { parse: (dados: unknown) => unknown }) =>
    Promise.resolve(schema.parse(resposta)),
}));

describe("consultarPreviaRelatorio", () => {
  it("aceita a unidade 'entregas' da prévia de Produção", async () => {
    const dados = await consultarPreviaRelatorio(
      "producao_equipamentos",
      "simplificado",
      { escopo: "brasil" },
      1,
    );
    expect(dados.unidade).toBe("entregas");
  });
});

import { describe, expect, it } from "vitest";
import { rotuloEstabelecimento } from "@/lib/producao-painel";
import { recorteTeste } from "@/test-fixtures/producao";

describe("rótulo do estabelecimento na legenda", () => {
  const todos = recorteTeste().itens;
  const itens = todos.filter((i) => i.serie.cnes === "1111111");

  it("com um só estabelecimento, mostra o nome e o CNES ao final", () => {
    expect(rotuloEstabelecimento(itens)).toBe("Hospital Alfa (1111111)");
  });

  it("sem nome cadastrado, usa o texto genérico e o CNES", () => {
    const semNome = itens.map((i) => ({
      ...i,
      serie: { ...i.serie, estabelecimento: null },
    }));
    expect(rotuloEstabelecimento(semNome)).toBe(
      "Estabelecimento com entrega (1111111)",
    );
  });

  it("com vários estabelecimentos, mantém o rótulo geral", () => {
    const outro = {
      ...itens[0],
      serie: { ...itens[0].serie, cnes: "2222222" },
    };
    expect(rotuloEstabelecimento([itens[0], outro])).toBe(
      "Estabelecimentos com entregas",
    );
  });
});

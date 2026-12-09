import { describe, expect, it } from "vitest";
import { unidadesPorFamilia, visaoAtual } from "@/lib/producao-visoes";

describe("visões da produção", () => {
  it("usa a aba escolhida ou a primeira disponível", () => {
    const visoes: Array<["regular" | "retomada", string, number]> = [
      ["retomada", "Retomada após parada", 2],
    ];
    expect(visaoAtual(visoes, "regular")).toBe("retomada");
    expect(visaoAtual(visoes, "retomada")).toBe("retomada");
    expect(visaoAtual([], "regular")).toBeUndefined();
  });

  it("soma unidades por equipamento, da maior para a menor", () => {
    expect(
      unidadesPorFamilia([
        { familia: "A", quantidade: 1 },
        { familia: "B", quantidade: 3 },
        { familia: "A", quantidade: 1 },
      ]),
    ).toEqual([
      { familia: "B", quantidade: 3 },
      { familia: "A", quantidade: 2 },
    ]);
  });
});

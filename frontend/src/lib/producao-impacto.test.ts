import { describe, expect, it } from "vitest";
import type { SerieProducao } from "@/lib/producao-ficticia";
import {
  calcularImpacto,
  entregaNoPeriodo,
  janelaCompleta,
} from "@/lib/producao-impacto";

const serie = (
  entrega: string,
  antes: number,
  depois: number,
  controle = 100,
): SerieProducao => {
  // início 2020-01; entrega em 2022-01 = índice 24
  const mensal = Array.from({ length: 48 }, (_, i) =>
    i < 24 ? antes : i === 24 ? 0 : depois,
  );
  return {
    id: "x",
    instrumento: "1/2021",
    familia: "Mamógrafo",
    uf: "SP",
    entrega,
    inicio: "2020-01",
    mensal,
    controle: Array.from({ length: 48 }, (_, i) =>
      i < 24 ? 100 : i === 24 ? 0 : controle,
    ),
  };
};

describe("impacto da produção", () => {
  it("compara 12 meses antes e depois, deixando o mês da entrega de fora", () => {
    const r = calcularImpacto(serie("2022-01", 100, 150));
    expect(r.mediaAntes).toBe(100);
    expect(r.mediaDepois).toBe(150);
    expect(r.variacao).toBeCloseTo(50);
  });

  it("efeito líquido é a variação do equipamento menos a do grupo de comparação", () => {
    const r = calcularImpacto(serie("2022-01", 100, 150, 120));
    expect(r.variacao).toBeCloseTo(50);
    expect(r.variacaoControle).toBeCloseTo(20);
    expect(r.efeito).toBeCloseTo(30);
  });

  it("variação nula quando não havia produção antes", () => {
    expect(calcularImpacto(serie("2022-01", 0, 80)).variacao).toBeNull();
  });

  it("só aceita entregas de 2022 a 2026", () => {
    expect(entregaNoPeriodo("2021-12")).toBe(false);
    expect(entregaNoPeriodo("2022-01")).toBe(true);
    expect(entregaNoPeriodo("2026-10")).toBe(true);
  });

  it("exige 12 meses de produção antes e depois", () => {
    expect(janelaCompleta(serie("2022-01", 1, 1))).toBe(true);
    expect(janelaCompleta(serie("2020-06", 1, 1))).toBe(false);
    expect(janelaCompleta(serie("2023-12", 1, 1))).toBe(false);
  });
});

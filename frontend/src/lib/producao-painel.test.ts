import { describe, expect, it } from "vitest";
import {
  habilitacaoConfere,
  pct,
  periodoDasEntregas,
  pp,
  rotuloEstabelecimento,
} from "@/lib/producao-painel";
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

describe("filtro de habilitação", () => {
  it("UNACON e CACON só aceitam a própria habilitação", () => {
    expect(habilitacaoConfere("UNACON", "UNACON")).toBe(true);
    expect(habilitacaoConfere("UNACON", "CACON")).toBe(false);
    expect(habilitacaoConfere("CACON", null)).toBe(false);
  });

  it("Outros reúne quem não é UNACON nem CACON, inclusive sem habilitação", () => {
    expect(habilitacaoConfere("OUTROS", null)).toBe(true);
    expect(habilitacaoConfere("OUTROS", "UNACON")).toBe(false);
    expect(habilitacaoConfere("OUTROS", "CACON")).toBe(false);
  });
});

describe("formatação de variação", () => {
  it("valor que arredonda para zero não mostra sinal", () => {
    expect(pct(-0.02)).toBe("0%");
    expect(pp(-0.04)).toBe("0 p.p.");
    expect(pct(0.04)).toBe("0%");
  });

  it("mantém o sinal dos valores que não são zero", () => {
    expect(pct(12.34)).toBe("+12,3%");
    expect(pct(-3.5)).toBe("-3,5%");
    expect(pp(7)).toBe("+7 p.p.");
  });
});

describe("período da legenda das entregas", () => {
  it("sem filtro, mostra todos os anos analisados", () => {
    expect(periodoDasEntregas(null, null)).toEqual({ de: 2022, ate: 2026 });
  });

  it("segue o filtro de período do painel", () => {
    expect(periodoDasEntregas("2023", "2026")).toEqual({ de: 2023, ate: 2026 });
    expect(periodoDasEntregas("2024", null)).toEqual({ de: 2024, ate: 2026 });
    expect(periodoDasEntregas(null, "2025")).toEqual({ de: 2022, ate: 2025 });
  });

  it("limita aos anos analisados quando o filtro vai além", () => {
    expect(periodoDasEntregas("2019", "2030")).toEqual({ de: 2022, ate: 2026 });
  });
});

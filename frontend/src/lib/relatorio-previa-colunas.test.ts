import { describe, expect, it } from "vitest";
import { reduzirColunasDaPrevia } from "./relatorio-previa-colunas";

const colunas = [
  "Instrumento",
  "CNES",
  "Estabelecimento de Saúde",
  "Município",
  "UF",
  "Região",
  "Equipamento",
  "Situação (Equipamento)",
  "Qtd",
  "Marca",
];
const linhas = [colunas.map((_, i) => `v${i}`)];

describe("reduzirColunasDaPrevia", () => {
  it("mantém só as colunas-chave, na ordem do relatório", () => {
    const r = reduzirColunasDaPrevia("equipamentos_monitorados", {
      colunas,
      linhas,
    });
    expect(r.colunas).toEqual([
      "Instrumento",
      "Estabelecimento de Saúde",
      "Município",
      "UF",
      "Equipamento",
      "Situação (Equipamento)",
      "Qtd",
    ]);
    expect(r.linhas[0]).toEqual(["v0", "v2", "v3", "v4", "v6", "v7", "v8"]);
    expect(r.totalColunas).toBe(10);
  });

  it("devolve tudo quando o tipo não tem lista ou quase nada casa", () => {
    expect(
      reduzirColunasDaPrevia("analise_merito", { colunas, linhas }).colunas,
    ).toHaveLength(10);
    const poucas = ["UF", "Equipamento", "Marca", "CNES"];
    expect(
      reduzirColunasDaPrevia("propostas", {
        colunas: poucas,
        linhas: [poucas.map((_, i) => `v${i}`)],
      }).colunas,
    ).toEqual(poucas);
  });

  it("Produção mostra o total de 2026 entre as colunas-chave", () => {
    const todas = [
      "Instrumento",
      "CNES",
      "Estabelecimento de Saúde",
      "UF",
      "Equipamento",
      "Mês da Entrega",
      "Variação Bruta (%)",
      "Produção Total 2026",
      "Situação",
      "Observação",
    ];
    const r = reduzirColunasDaPrevia("producao_equipamentos", {
      colunas: todas,
      linhas: [todas.map((_, i) => `v${i}`)],
    });
    expect(r.colunas).toContain("Produção Total 2026");
    expect(r.colunas).not.toContain("CNES");
  });
});

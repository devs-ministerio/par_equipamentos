import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RelatorioMonitoradosFiltros } from "./relatorio-monitorados-filtros";

function montar(somenteEmOperacao: boolean) {
  render(
    <RelatorioMonitoradosFiltros
      equipamentos
      somenteEmOperacao={somenteEmOperacao}
      selecionadas={null}
      fases={null}
      onSituacoesChange={vi.fn()}
      onFasesChange={vi.fn()}
    />,
  );
}

describe("filtro de situação do equipamento", () => {
  it("fica desabilitado e só com Em operação marcada quando o ano é por início de operação", () => {
    montar(true);
    expect(screen.getByRole("checkbox", { name: "Em operação" })).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Planejado" }),
    ).not.toBeChecked();
    for (const caixa of screen.getAllByRole("checkbox")) {
      expect(caixa).toBeDisabled();
    }
  });

  it("segue editável nos demais casos", () => {
    montar(false);
    for (const caixa of screen.getAllByRole("checkbox")) {
      expect(caixa).toBeEnabled();
    }
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RelatorioBotoesGerar } from "./relatorio-botoes-gerar";

function montar(ocultarWord: boolean) {
  render(
    <RelatorioBotoesGerar
      nivel="completo"
      onNivelChange={vi.fn()}
      podeGerar
      gerando={null}
      erro={null}
      onGerar={vi.fn()}
      ocultarWord={ocultarWord}
    />,
  );
}

describe("botões de geração", () => {
  it("oferece Excel e Word por padrão", () => {
    montar(false);
    expect(screen.getByRole("button", { name: "Baixar Excel" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Baixar Word" })).toBeEnabled();
  });

  it("some o Word quando o relatório só existe em Excel", () => {
    montar(true);
    expect(screen.getByRole("button", { name: "Baixar Excel" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Baixar Word" })).toBeNull();
  });
});

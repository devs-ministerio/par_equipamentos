import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PainelProducaoControles } from "./painel-producao-controles";

function montar() {
  const onCriterio = vi.fn();
  const onHorizonte = vi.fn();
  render(
    <PainelProducaoControles
      criterio="producao"
      onCriterio={onCriterio}
      horizonte={6}
      onHorizonte={onHorizonte}
    />,
  );
  return { onCriterio, onHorizonte, user: userEvent.setup() };
}

describe("controles da seção Produção", () => {
  it("marca o critério e o horizonte atuais", () => {
    montar();
    expect(
      screen.getByRole("button", {
        name: "Estabelecimento com produção similar",
        pressed: true,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "6 meses", pressed: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "3 meses", pressed: false }),
    ).toBeInTheDocument();
  });

  it("troca o critério de comparação", async () => {
    const { onCriterio, user } = montar();
    await user.click(
      screen.getByRole("button", { name: /mesmo tipo de habilitação/ }),
    );
    expect(onCriterio).toHaveBeenCalledWith("producao_habilitacao_uf");
  });

  it("troca o horizonte", async () => {
    const { onHorizonte, user } = montar();
    await user.click(screen.getByRole("button", { name: "12 meses" }));
    expect(onHorizonte).toHaveBeenCalledWith(12);
  });

  it("é operável só pelo teclado: Tab chega ao botão e Enter ou Espaço aciona", async () => {
    const { onHorizonte, user } = montar();
    await user.tab();
    expect(
      screen.getByRole("button", {
        name: "Estabelecimento com produção similar",
      }),
    ).toHaveFocus();
    screen.getByRole("button", { name: "12 meses" }).focus();
    await user.keyboard("{Enter}");
    expect(onHorizonte).toHaveBeenLastCalledWith(12);
    screen.getByRole("button", { name: "3 meses" }).focus();
    await user.keyboard(" ");
    expect(onHorizonte).toHaveBeenLastCalledWith(3);
  });
});

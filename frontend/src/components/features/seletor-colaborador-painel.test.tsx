import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SeletorColaboradorPainel } from "@/components/features/seletor-colaborador-painel";

const TECNICOS = [
  { id: 1, nome: "Ana Souza", ufs: ["SP", "RJ"] },
  { id: 2, nome: "Bruno Lima", ufs: [] },
];

describe("SeletorColaboradorPainel", () => {
  it("mostra o nome escolhido e lista nome e UFs em linhas próprias", async () => {
    render(
      <SeletorColaboradorPainel
        tecnicos={TECNICOS}
        colaboradorId={1}
        onSelecionar={() => {}}
      />,
    );
    const botao = screen.getByRole("button", { name: "Colaborador" });
    expect(botao).toHaveTextContent("Ana Souza");
    await userEvent.click(botao);
    expect(screen.getByText("SP, RJ")).toBeInTheDocument();
    expect(screen.getByText("Sem região definida")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Ana Souza/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("escolhe um colaborador, volta a todos e fecha a lista", async () => {
    const onSelecionar = vi.fn();
    render(
      <SeletorColaboradorPainel
        tecnicos={TECNICOS}
        colaboradorId={undefined}
        onSelecionar={onSelecionar}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Colaborador" }));
    await userEvent.click(screen.getByRole("option", { name: /Bruno Lima/ }));
    expect(onSelecionar).toHaveBeenLastCalledWith(2);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Colaborador" }));
    await userEvent.click(
      screen.getByRole("option", { name: /Todos os colaboradores/ }),
    );
    expect(onSelecionar).toHaveBeenLastCalledWith(undefined);
  });
});

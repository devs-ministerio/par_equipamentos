import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { recorteTeste } from "@/test-fixtures/producao";
import { PainelProducaoListaCasos } from "./painel-producao-lista-casos";
import { PainelProducaoListaSemProducao } from "./painel-producao-lista-sem-producao";

describe("lista de casos de retomada e serviço novo", () => {
  const casos = recorteTeste().especiais;

  it("mostra CNES, estabelecimento e UF de cada caso, ordenados por UF", () => {
    render(<PainelProducaoListaCasos casos={casos} onEscolher={() => {}} />);
    const linhas = screen.getAllByRole("button");
    expect(linhas).toHaveLength(2);
    expect(within(linhas[0]).getByText("Hospital Beta")).toBeInTheDocument();
    expect(within(linhas[1]).getByText("Hospital Gama")).toBeInTheDocument();
  });

  it("escolhe o caso por clique e por teclado", async () => {
    const onEscolher = vi.fn();
    const user = userEvent.setup();
    render(<PainelProducaoListaCasos casos={casos} onEscolher={onEscolher} />);
    await user.click(screen.getByRole("button", { name: /Hospital Beta/ }));
    expect(onEscolher).toHaveBeenLastCalledWith("ret");
    screen.getByRole("button", { name: /Hospital Gama/ }).focus();
    await user.keyboard("{Enter}");
    expect(onEscolher).toHaveBeenLastCalledWith("novo");
  });
});

describe("lista de equipamentos sem produção", () => {
  it("mostra instrumento, CNES, estabelecimento, equipamento e entrega, sem seleção", () => {
    const { semProducao } = recorteTeste();
    render(<PainelProducaoListaSemProducao itens={semProducao} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    const linha = screen.getByText("Hospital Epsilon").closest("tr")!;
    expect(within(linha).getByText("5555555")).toBeInTheDocument();
    expect(within(linha).getByText("Mamógrafo (2 un.)")).toBeInTheDocument();
    expect(within(linha).getByText("01/2022")).toBeInTheDocument();
    expect(screen.getByText("Hospital Delta")).toBeInTheDocument();
  });
});

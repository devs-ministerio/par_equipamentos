import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { recorteTeste } from "@/test-fixtures/producao";
import { PainelProducaoTabela } from "./painel-producao-tabela";

function montar() {
  const r = recorteTeste();
  render(
    <PainelProducaoTabela
      itens={r.itens}
      especiais={r.especiais}
      semProducao={r.semProducao}
    />,
  );
  return userEvent.setup();
}
const linhaDe = (nome: string) => screen.getAllByText(nome)[0].closest("tr")!;
const estabelecimentos = () =>
  within(screen.getAllByRole("rowgroup")[1])
    .getAllByRole("row")
    .map((l) => within(l).getAllByRole("cell")[0].textContent ?? "");

describe("resultado por instrumento", () => {
  it("lista todos os casos do recorte", () => {
    montar();
    expect(screen.getByText("5", { selector: "p" })).toBeInTheDocument();
    expect(screen.queryByText(/no recorte/)).not.toBeInTheDocument();
    for (const nome of [
      "Hospital Alfa",
      "Hospital Beta",
      "Hospital Gama",
      "Hospital Delta",
      "Hospital Epsilon",
    ])
      expect(screen.getAllByText(nome).length).toBeGreaterThan(0);
  });

  it("unidades da mesma data ficam numa linha com a quantidade", () => {
    montar();
    expect(screen.getAllByText("Hospital Epsilon")).toHaveLength(1);
    expect(screen.getByText(/Mamógrafo \(2 un\.\)/)).toBeInTheDocument();
  });

  it("mostra a situação de cada caso em marcadores", () => {
    montar();
    expect(within(linhaDe("Hospital Alfa")).getByText("Regular")).toBeVisible();
    expect(
      within(linhaDe("Hospital Beta")).getByText("Retomada"),
    ).toBeVisible();
    expect(
      within(linhaDe("Hospital Gama")).getByText("Serviço novo"),
    ).toBeVisible();
    expect(
      within(linhaDe("Hospital Delta")).getByText("Sem produção"),
    ).toBeVisible();
    expect(
      within(linhaDe("Hospital Epsilon")).getByText("Sem produção"),
    ).toBeVisible();
  });

  it("sem produção depois mostra a média antes; sem registro não mostra números", () => {
    montar();
    const delta = within(linhaDe("Hospital Delta")).getAllByRole("cell");
    expect(delta.map((c) => c.textContent)).toContain("80");
    const epsilon = within(linhaDe("Hospital Epsilon")).getAllByRole("cell");
    expect(epsilon.filter((c) => c.textContent === "—")).toHaveLength(5);
  });

  it("ordena pelo efeito, do maior para o menor, deixando sem valor no fim", () => {
    montar();
    expect(estabelecimentos()[0]).toContain("Hospital Alfa");
  });

  it("reordena ao clicar no cabeçalho", async () => {
    const user = montar();
    await user.click(screen.getByRole("button", { name: /Estabelecimento/ }));
    const nomes = estabelecimentos();
    expect(nomes[0]).toContain("Hospital Alfa");
    expect(nomes.at(-1)).toContain("Hospital Gama");
    await user.click(screen.getByRole("button", { name: /Estabelecimento/ }));
    expect(estabelecimentos()[0]).toContain("Hospital Gama");
  });

  it("mostra mensagem quando o recorte está vazio", () => {
    render(<PainelProducaoTabela itens={[]} especiais={[]} semProducao={[]} />);
    expect(
      screen.getByText("Nenhum equipamento neste recorte."),
    ).toBeInTheDocument();
  });
});

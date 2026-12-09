import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { limparMonitoramentoHttp } from "@/test-fixtures/monitoramento-hooks";
import { prepararPainel } from "@/test-fixtures/monitoramento-painel";
import { MonitoramentoPainelPage } from "./monitoramento-painel-page";

afterEach(() => {
  cleanup();
  limparMonitoramentoHttp();
  vi.useRealTimers();
});

async function montar() {
  const h = prepararPainel();
  render(
    <MemoryRouter initialEntries={["/monitoramento-equipamentos/painel"]}>
      <MonitoramentoPainelPage />
    </MemoryRouter>,
    { wrapper: h.wrapper },
  );
  await screen.findByRole("heading", { name: "Visão geral" });
  return userEvent.setup();
}
const cartao = (titulo: string) =>
  within(screen.getByRole("heading", { name: titulo }).closest("section")!);
const situacao = (nome: string) =>
  cartao("Instrumentos por situação")
    .getAllByRole("button")
    .find((b) => b.textContent?.includes(nome))!;
const metrica = (rotulo: string) =>
  within(screen.getByText(rotulo, { exact: true }).parentElement!);

describe("seções do painel de gestão", () => {
  it("mostra as seis seções, cada uma com seu título", async () => {
    await montar();
    for (const nome of [
      "Visão geral",
      "Evolução",
      "Andamento",
      "Composição",
      "Produção",
      "Território",
    ])
      expect(screen.getByRole("heading", { name: nome })).toBeInTheDocument();
  });

  it("a navegação das seções aponta para cada âncora", async () => {
    await montar();
    const nav = within(
      screen.getByRole("navigation", { name: "Seções do painel" }),
    );
    expect(nav.getByRole("link", { name: "Produção" })).toHaveAttribute(
      "href",
      "#producao",
    );
    expect(nav.getByRole("link", { name: "Andamento" })).toHaveAttribute(
      "href",
      "#andamento",
    );
  });

  it("visão geral conta os instrumentos por situação", async () => {
    await montar();
    expect(situacao("Concluído")).toHaveTextContent("1");
    expect(situacao("Acompanhamento iniciado")).toHaveTextContent("1");
  });

  it("escolher uma situação filtra todo o painel e aparece nos recortes", async () => {
    const user = await montar();
    await user.click(situacao("Concluído"));
    expect(metrica("Instrumentos").getByText("1")).toBeInTheDocument();
    const remover = screen.getByRole("button", { name: /Remover filtro/ });
    await user.click(remover);
    expect(metrica("Instrumentos").getByText("2")).toBeInTheDocument();
  });

  it("composição: escolher uma UF no gráfico filtra e limpar desfaz", async () => {
    const user = await montar();
    await user.click(
      cartao("Instrumentos por UF").getByRole("button", { name: /GO/ }),
    );
    expect(metrica("Instrumentos").getByText("1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Limpar/ }));
    expect(metrica("Instrumentos").getByText("2")).toBeInTheDocument();
  });

  it("andamento mostra os instrumentos sem atualização e o prazo entre etapas", async () => {
    await montar();
    expect(
      cartao("Instrumentos sem atualizações").getByText("Sem lançamento"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Prazo médio entre etapas" }),
    ).toBeInTheDocument();
  });

  it("sem nenhum instrumento no recorte, cada seção mostra o estado vazio", async () => {
    const user = await montar();
    await user.click(screen.getByRole("button", { name: "Busca" }));
    await user.type(
      screen.getByRole("searchbox", { name: /busca/i }),
      "instrumento inexistente",
    );
    expect(metrica("Instrumentos").getByText("0")).toBeInTheDocument();
    expect(
      cartao("Instrumentos por UF").getByText(
        "Nenhum instrumento neste recorte.",
      ),
    ).toBeInTheDocument();
  });

  it("filtro de habilitação oferece Todas, UNACON, CACON e Outros e mostra o recorte escolhido", async () => {
    const user = await montar();
    await user.click(screen.getByRole("button", { name: "Habilitação" }));
    for (const nome of ["Todas as habilitações", "UNACON", "CACON", "Outros"])
      expect(screen.getByRole("button", { name: nome })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Outros" }));
    expect(
      screen.getByRole("button", {
        name: "Remover filtro Habilitação: Outros",
      }),
    ).toBeInTheDocument();
  });
});

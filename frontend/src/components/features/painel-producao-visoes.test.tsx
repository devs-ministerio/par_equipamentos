import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { curvaRelativa } from "@/lib/producao-resumo";
import { visoesDoRecorte, type Visao } from "@/lib/producao-visoes";
import { recorteTeste } from "@/test-fixtures/producao";
import { PainelProducaoVisoes } from "./painel-producao-visoes";

function montar(
  atual: Visao | undefined,
  extra: { cnesFiltrado?: string | null } = {},
) {
  const r = recorteTeste();
  const onEscolherVisao = vi.fn();
  const onFiltrarCnes = vi.fn();
  render(
    <PainelProducaoVisoes
      itens={r.itens}
      especiais={r.especiais}
      semProducao={r.semProducao}
      horizonte={6}
      rotuloEquipamento="Estabelecimentos com entregas"
      abas={visoesDoRecorte(r.itens, r.especiais, r.semProducao)}
      atual={atual}
      onEscolherVisao={onEscolherVisao}
      cnesFiltrado={extra.cnesFiltrado ?? null}
      onFiltrarCnes={onFiltrarCnes}
    />,
  );
  return { r, onEscolherVisao, onFiltrarCnes, user: userEvent.setup() };
}

describe("produção antes e depois da entrega", () => {
  it("mostra as abas com a contagem de unidades de cada tipo", () => {
    montar("regular");
    expect(screen.getByRole("button", { name: "Regular (1)" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Retomada após parada (1)" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Serviço novo (1)" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Sem produção (3)" }),
    ).toBeVisible();
  });

  it("ao escolher uma aba, avisa a escolha e limpa o estabelecimento filtrado", async () => {
    const { onEscolherVisao, onFiltrarCnes, user } = montar("regular");
    await user.click(screen.getByRole("button", { name: /Serviço novo/ }));
    expect(onEscolherVisao).toHaveBeenCalledWith("servico_novo");
    expect(onFiltrarCnes).toHaveBeenCalledWith(null);
  });

  it("aba regular desenha a curva média", () => {
    const { r } = montar("regular");
    expect(curvaRelativa(r.itens, 6).length).toBeGreaterThan(0);
    expect(
      screen.getByRole("img", { name: /Produção média antes e depois/ }),
    ).toBeInTheDocument();
  });

  it("aba sem produção lista os equipamentos, sem gráfico", () => {
    montar("sem_producao");
    expect(screen.getByText("Hospital Epsilon")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("aba com um só caso desenha direto o calendário", () => {
    const { onFiltrarCnes } = montar("retomada");
    expect(
      screen.getByRole("img", { name: /Produção mensal real/ }),
    ).toBeInTheDocument();
    expect(onFiltrarCnes).not.toHaveBeenCalled();
  });

  it("aba com vários casos mostra a lista; escolher um filtra pelo CNES dele", async () => {
    const r = recorteTeste();
    const outra = {
      ...r.especiais[0],
      serie: { ...r.especiais[0].serie, id: "ret2", cnes: "6666666" },
    };
    const onFiltrarCnes = vi.fn();
    render(
      <PainelProducaoVisoes
        itens={r.itens}
        especiais={[...r.especiais, outra]}
        semProducao={r.semProducao}
        horizonte={6}
        rotuloEquipamento="x"
        abas={[["retomada", "Retomada após parada", 2]]}
        atual="retomada"
        onEscolherVisao={() => {}}
        cnesFiltrado={null}
        onFiltrarCnes={onFiltrarCnes}
      />,
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getAllByRole("button", { name: /Ver gráfico/ })[1]);
    expect(onFiltrarCnes).toHaveBeenCalledWith(
      expect.stringMatching(/^(2222222|6666666)$/),
    );
  });

  it("com estabelecimento filtrado em retomada, oferece voltar à lista", async () => {
    const { onFiltrarCnes, user } = montar("retomada", {
      cnesFiltrado: "2222222",
    });
    await user.click(screen.getByRole("button", { name: /Voltar à lista/ }));
    expect(onFiltrarCnes).toHaveBeenCalledWith(null);
  });

  it("sem abas no recorte, não mostra o grupo de abas", () => {
    render(
      <PainelProducaoVisoes
        itens={[]}
        especiais={[]}
        semProducao={[]}
        horizonte={6}
        rotuloEquipamento="x"
        abas={[]}
        atual={undefined}
        onEscolherVisao={() => {}}
        cnesFiltrado={null}
        onFiltrarCnes={() => {}}
      />,
    );
    expect(
      screen.queryByRole("group", { name: "Tipo de equipamento" }),
    ).not.toBeInTheDocument();
  });

  it("sem nenhum equipamento no recorte, explica em vez de mostrar gráfico vazio", () => {
    render(
      <PainelProducaoVisoes
        itens={[]}
        especiais={[]}
        semProducao={[]}
        horizonte={6}
        rotuloEquipamento="x"
        abas={[]}
        atual={undefined}
        onEscolherVisao={() => {}}
        cnesFiltrado={null}
        onFiltrarCnes={() => {}}
      />,
    );
    expect(
      screen.getByText(
        "Nenhum equipamento entregue em operação neste recorte.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PainelCartao } from "./painel-gestao-cartao";
import { GraficoColunas, LegendaSegmentos } from "./painel-gestao-colunas";
import { PainelGestaoCompletude } from "./painel-gestao-completude";
import { RankingBarras } from "./painel-gestao-ranking";
import { GraficoRosca } from "./painel-gestao-rosca";

describe("cartão do painel", () => {
  it("mostra título, apoio e conteúdo", () => {
    render(
      <PainelCartao titulo="Instrumentos" apoio="12 no recorte">
        <p>conteúdo</p>
      </PainelCartao>,
    );
    expect(
      screen.getByRole("heading", { name: "Instrumentos" }),
    ).toBeInTheDocument();
    expect(screen.getByText("12 no recorte")).toBeInTheDocument();
    expect(screen.getByText("conteúdo")).toBeInTheDocument();
  });

  it("sem apoio, não cria o texto de apoio", () => {
    render(
      <PainelCartao titulo="Só título">
        <span />
      </PainelCartao>,
    );
    expect(screen.queryByText(/no recorte/)).not.toBeInTheDocument();
  });
});

describe("ranking em barras", () => {
  const itens = [
    { rotulo: "Acelerador Linear", valor: 10, detalhe: "de 12" },
    { rotulo: "Mamógrafo", valor: 5, texto: "5 un." },
  ];

  it("sem itens, mostra a mensagem de vazio", () => {
    render(<RankingBarras itens={[]} vazio="Nada por aqui." />);
    expect(screen.getByText("Nada por aqui.")).toBeInTheDocument();
  });

  it("mostra rótulo, detalhe e valor (ou o texto próprio)", () => {
    render(<RankingBarras itens={itens} />);
    expect(screen.getByText("Acelerador Linear")).toBeInTheDocument();
    expect(screen.getByText("de 12")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("5 un.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("com seleção, cada linha é um botão e o escolhido fica marcado", async () => {
    const onSelecionar = vi.fn();
    render(
      <RankingBarras
        itens={itens}
        selecionado="Mamógrafo"
        onSelecionar={onSelecionar}
      />,
    );
    expect(
      screen.getByRole("button", { name: /Mamógrafo/, pressed: true }),
    ).toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Acelerador Linear/ }));
    expect(onSelecionar).toHaveBeenCalledWith("Acelerador Linear");
  });

  it("acima do limite, a lista rola e é alcançável pelo teclado", () => {
    const muitos = Array.from({ length: 9 }, (_, i) => ({
      rotulo: `Item ${i}`,
      valor: i + 1,
    }));
    render(<RankingBarras itens={muitos} limite={7} />);
    const lista = screen.getByRole("list", { name: "Lista com rolagem" });
    expect(lista).toHaveAttribute("tabindex", "0");
  });
});

describe("rosca", () => {
  const fatias = [
    { rotulo: "Concluído", valor: 3, cor: "green" },
    { rotulo: "Em andamento", valor: 1, cor: "blue" },
  ];

  it("sem valores, mostra mensagem em vez do gráfico", () => {
    render(<GraficoRosca fatias={[]} rotuloTotal="instrumentos" />);
    expect(
      screen.getByText("Nenhum instrumento neste recorte."),
    ).toBeInTheDocument();
  });

  it("descreve as fatias para leitor de tela e mostra a participação", () => {
    render(<GraficoRosca fatias={fatias} rotuloTotal="instrumentos" />);
    expect(
      screen.getByRole("img", { name: "Concluído: 3; Em andamento: 1" }),
    ).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
    expect(screen.getByText("25%")).toBeInTheDocument();
  });

  it("escolher uma fatia na legenda avisa o rótulo", async () => {
    const onSelecionar = vi.fn();
    render(
      <GraficoRosca
        fatias={fatias}
        rotuloTotal="instrumentos"
        onSelecionar={onSelecionar}
      />,
    );
    await userEvent
      .setup()
      .click(screen.getAllByRole("button", { name: /Concluído/ })[0]);
    expect(onSelecionar).toHaveBeenCalledWith("Concluído");
  });
});

describe("gráfico de colunas", () => {
  const colunas = [
    {
      rotulo: "2025",
      segmentos: [
        { nome: "Firmados", valor: 4, cor: "blue" },
        { nome: "Concluídos", valor: 2, cor: "green" },
      ],
    },
    {
      rotulo: "2026",
      segmentos: [{ nome: "Firmados", valor: 1, cor: "blue" }],
    },
  ];

  it("sem colunas, mostra a mensagem recebida", () => {
    render(<GraficoColunas colunas={[]} vazio="Sem dados no período." />);
    expect(screen.getByText("Sem dados no período.")).toBeInTheDocument();
  });

  it("descreve cada coluna para leitor de tela", () => {
    render(<GraficoColunas colunas={colunas} vazio="x" />);
    expect(
      screen.getByRole("img", { name: /2025: 6 \(4 firmados, 2 concluídos\)/ }),
    ).toBeInTheDocument();
  });

  it("com seleção, cada coluna é um botão que avisa o rótulo", async () => {
    const onSelecionar = vi.fn();
    render(
      <GraficoColunas
        colunas={colunas}
        vazio="x"
        selecionado="2026"
        onSelecionar={onSelecionar}
      />,
    );
    expect(
      screen.getByRole("button", { name: /2026/, pressed: true }),
    ).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /2025/ }));
    expect(onSelecionar).toHaveBeenCalledWith("2025");
  });

  it("legenda mostra nome e valor de cada segmento", () => {
    render(
      <LegendaSegmentos
        itens={[
          { nome: "Firmados", cor: "blue", valor: 5 },
          { nome: "Concluídos", cor: "green" },
        ]}
      />,
    );
    const legenda = screen.getByRole("list", { name: "Legenda" });
    expect(within(legenda).getByText("Firmados")).toBeInTheDocument();
    expect(within(legenda).getByText("5")).toBeInTheDocument();
    expect(within(legenda).getAllByRole("listitem")).toHaveLength(2);
  });
});

describe("completude do recorte", () => {
  const base = {
    total: 10,
    semCnes: 2,
    semCoordenadas: 10,
    semTecnico: 0,
    semAno: 5,
    comPagamentoDeterminado: 10,
    cargasManuais: 0,
  };

  it("mostra quantos instrumentos têm cada campo preenchido", () => {
    render(<PainelGestaoCompletude {...base} />);
    expect(screen.getByText("CNES vinculado")).toBeInTheDocument();
    expect(screen.getByText("8/10")).toBeInTheDocument();
    expect(screen.getByText("0/10")).toBeInTheDocument();
    expect(screen.getAllByText("100%")).toHaveLength(2);
    expect(screen.queryByText(/cargas manuais/)).not.toBeInTheDocument();
  });

  it("avisa sobre cargas manuais quando existem", () => {
    render(<PainelGestaoCompletude {...base} cargasManuais={3} />);
    expect(screen.getByText(/3 cargas manuais/)).toBeInTheDocument();
  });

  it("sem instrumentos, não divide por zero", () => {
    render(
      <PainelGestaoCompletude
        {...base}
        total={0}
        semCnes={0}
        semCoordenadas={0}
        semAno={0}
        comPagamentoDeterminado={0}
      />,
    );
    expect(screen.getAllByText("0%").length).toBeGreaterThan(0);
  });
});

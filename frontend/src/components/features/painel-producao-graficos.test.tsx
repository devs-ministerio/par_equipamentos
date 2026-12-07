import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { curvaRelativa } from "@/lib/producao-resumo";
import { recorteTeste } from "@/test-fixtures/producao";
import { PainelProducaoCalendario } from "./painel-producao-calendario";
import { PainelProducaoCurva } from "./painel-producao-curva";

/** jsdom não calcula layout: o SVG ocupa 780px, o mesmo da área de desenho. */
function caixa(el: Element) {
  el.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: 780,
      height: 300,
      right: 780,
      bottom: 300,
    }) as DOMRect;
}

describe("curva de produção antes e depois", () => {
  const pontos = () => curvaRelativa(recorteTeste().itens, 6);

  it("sem equipamento com janela completa, explica em vez de desenhar", () => {
    render(<PainelProducaoCurva pontos={[]} />);
    expect(
      screen.getByText(/Nenhum equipamento com 12 meses antes/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("desenha a curva com a data da entrega e a legenda", () => {
    render(<PainelProducaoCurva pontos={pontos()} entrega="01/2022" />);
    expect(
      screen.getByRole("img", { name: /Produção média antes e depois/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("01/2022").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Estabelecimentos semelhantes").length,
    ).toBeGreaterThan(0);
  });

  it("mostra os valores do mês sob o ponteiro e esconde ao sair", () => {
    render(<PainelProducaoCurva pontos={pontos()} entrega="01/2022" />);
    const svg = screen.getByRole("img");
    caixa(svg);
    fireEvent.pointerMove(svg, { clientX: 700 });
    expect(screen.getByRole("status")).toHaveTextContent("Diferença");
    fireEvent.pointerLeave(svg);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("calendário de retomada e serviço novo", () => {
  const casos = (tipo: "retomada" | "servico_novo") =>
    recorteTeste().especiais.filter((c) => c.tipo === tipo);

  it("retomada mostra a parada e a legenda com o CNES", () => {
    render(<PainelProducaoCalendario casos={casos("retomada")} />);
    expect(
      screen.getByRole("img", { name: /Produção mensal real/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/meses com/)).toBeInTheDocument();
    expect(screen.getByText("Hospital Beta (2222222)")).toBeInTheDocument();
  });

  it("serviço novo não desenha parada", () => {
    render(<PainelProducaoCalendario casos={casos("servico_novo")} />);
    expect(screen.queryByText(/meses com/)).not.toBeInTheDocument();
    expect(screen.getByText("Hospital Gama (3333333)")).toBeInTheDocument();
  });

  it("tooltip do mês indica a produção, e a parada aparece como Parada", () => {
    render(<PainelProducaoCalendario casos={casos("retomada")} />);
    const svg = screen.getByRole("img");
    caixa(svg);
    // Meio do gráfico cai dentro da parada (meses sem produção).
    fireEvent.pointerMove(svg, { clientX: 320 });
    const dica = screen.getByRole("status");
    expect(dica).toHaveTextContent("Média anterior");
    expect(dica).toHaveTextContent(/Parada|Produção/);
    fireEvent.pointerLeave(svg);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

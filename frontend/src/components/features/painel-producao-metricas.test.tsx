import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { recorteTeste } from "@/test-fixtures/producao";
import { resumirImpacto } from "@/lib/producao-resumo";
import { PainelProducaoMetricas } from "./painel-producao-metricas";

describe("métricas da seção Produção", () => {
  it("mostra as quatro medidas do recorte", () => {
    const recorte = recorteTeste();
    render(
      <PainelProducaoMetricas
        recorte={recorte}
        resumo={resumirImpacto(recorte.itens)}
        horizonte={6}
        periodo={{ de: 2022, ate: 2026 }}
      />,
    );
    expect(screen.getByText("Equipamentos entregues")).toBeInTheDocument();
    expect(screen.getByText("Variação bruta")).toBeInTheDocument();
    expect(
      screen.getByText("Estabelecimentos semelhantes"),
    ).toBeInTheDocument();
    expect(screen.getByText("Produção do último mês")).toBeInTheDocument();
    expect(
      screen.getByText(/6 meses depois contra 12 antes/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/2 a 15 estabelecimentos sem entrega/),
    ).toBeInTheDocument();
  });

  it("sem série no recorte, mostra traços e explica", () => {
    const vazio = {
      unidades: {
        entregues: 0,
        aguardando: 0,
        comEfeito: 0,
        semComparacao: 0,
        semProducaoAntes: 0,
        retomada: 0,
        semRegistro: 0,
      },
      ultimoMes: { total: 0, estabelecimentos: 0, competencia: null },
      itens: [],
      semProducao: [],
      aguardando: [],
      especiais: [],
    };
    render(
      <PainelProducaoMetricas
        recorte={vazio}
        resumo={resumirImpacto([])}
        horizonte={3}
        periodo={{ de: 2022, ate: 2026 }}
      />,
    );
    expect(
      screen.getByText("Sem estabelecimentos suficientes para comparar"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sem produção carregada no recorte"),
    ).toBeInTheDocument();
  });

  it("a legenda das entregas mostra os anos do período filtrado", () => {
    const recorte = recorteTeste();
    render(
      <PainelProducaoMetricas
        recorte={recorte}
        resumo={resumirImpacto(recorte.itens)}
        horizonte={6}
        periodo={{ de: 2023, ate: 2026 }}
      />,
    );
    expect(screen.getByText(/^de 2023 a 2026/)).toBeInTheDocument();
    expect(screen.queryByText(/de 2022 a 2026/)).not.toBeInTheDocument();
  });
});

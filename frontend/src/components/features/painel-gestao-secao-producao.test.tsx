import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  limparMonitoramentoHttp,
  prepararMonitoramentoHttp,
} from "@/test-fixtures/monitoramento-hooks";
import { controlesTeste, regular, serieTeste } from "@/test-fixtures/producao";
import type { Etapas } from "@/lib/painel-gestao-andamento";
import { PainelSecaoProducao } from "./painel-gestao-secao-producao";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  limparMonitoramentoHttp();
});

/** O último mês da série é descartado pela tela, por isso a API manda um a mais. */
const comUltimoMes = (m: number[]) => [...m, 0];

function respostaReal() {
  const s = serieTeste("10-acelerador_linear-2022-01-15", regular(100, 150));
  return {
    disponivel: true,
    series: [
      {
        ...s,
        familia: "acelerador_linear",
        mensal: comUltimoMes(s.mensal),
      },
    ],
    sem_serie: [
      {
        id: "50-mamografo-2022-01-15",
        instrumento: "50",
        cnes: "5555555",
        estabelecimento: "Hospital Epsilon",
        familia: "mamografo",
        uf: "BA",
        habilitacao: null,
        entrega: "2022-01",
        quantidade: 1,
      },
    ],
    controles: controlesTeste().map((c) => ({
      ...c,
      familia: "acelerador_linear",
      inicio: "2020-01",
      mensal: comUltimoMes(c.mensal),
    })),
  };
}

type Resposta = { corpo: unknown; status?: number };

function montar(
  resposta: () => Resposta,
  props: Partial<Parameters<typeof PainelSecaoProducao>[0]> = {},
) {
  const h = prepararMonitoramentoHttp();
  h.fetch.mockImplementation(async () => {
    const r = resposta();
    return h.json(r.corpo, r.status ?? 200);
  });
  // Equipamento em operação, para entrar no recorte.
  const etapas = [
    { nr_convenio: "10", modo_operacao: "inaugurada" },
    { nr_convenio: "50", modo_operacao: "inaugurada" },
  ] as unknown as Etapas[];
  const tela = render(
    <PainelSecaoProducao
      habilitacao={null}
      filtroFamilia={null}
      instrumentos={new Set(["10", "50"])}
      etapas={etapas}
      cnesFiltrado={null}
      onFiltrarCnes={() => {}}
      {...props}
    />,
    { wrapper: h.wrapper },
  );
  return { h, user: userEvent.setup(), unmount: tela.unmount };
}

describe("seção Produção do painel de gestão", () => {
  it("com a release carregada, mostra abas, tabela e não marca como fictício", async () => {
    montar(() => ({ corpo: respostaReal() }));
    expect(
      await screen.findByRole("button", { name: "Regular (1)" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Sem produção (1)" }),
    ).toBeVisible();
    expect(screen.queryByText("Dados fictícios")).not.toBeInTheDocument();
    expect(screen.getByText("2", { selector: "p" })).toBeInTheDocument();
    expect(screen.getAllByText("Hospital Epsilon").length).toBeGreaterThan(0);
  });

  it("sem release no banco, avisa que os dados são fictícios", async () => {
    montar(() => ({ corpo: { disponivel: false } }));
    expect(await screen.findByText("Dados fictícios")).toBeInTheDocument();
  });

  it("falha da API mostra erro com nova tentativa, e a tentativa recarrega", async () => {
    let falhar = true;
    const { user } = montar(() =>
      falhar ? { corpo: {}, status: 503 } : { corpo: respostaReal() },
    );
    const tentar = await screen.findByRole("button", {
      name: "Tentar novamente",
    });
    expect(screen.queryByText("Dados fictícios")).not.toBeInTheDocument();
    falhar = false;
    await user.click(tentar);
    expect(
      await screen.findByRole("button", { name: "Regular (1)" }),
    ).toBeVisible();
  });

  it("só entram instrumentos que passam nos filtros do painel", async () => {
    montar(() => ({ corpo: respostaReal() }), {
      instrumentos: new Set(["50"]),
    });
    await screen.findByText("Equipamentos entregues");
    expect(
      screen.queryByRole("button", { name: /Regular/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sem produção (1)" }),
    ).toBeVisible();
  });

  it("trocar o horizonte atualiza a descrição da variação", async () => {
    const { user } = montar(() => ({ corpo: respostaReal() }));
    await screen.findByText(/6 meses depois contra 12 antes/);
    await user.click(screen.getByRole("button", { name: "3 meses" }));
    await waitFor(() =>
      expect(
        screen.getByText(/3 meses depois contra 12 antes/),
      ).toBeInTheDocument(),
    );
  });

  it("enquanto carrega, anuncia o carregamento", async () => {
    const h = prepararMonitoramentoHttp();
    h.fetch.mockImplementation(() => new Promise(() => {}));
    render(
      <PainelSecaoProducao
        habilitacao={null}
        filtroFamilia={null}
        instrumentos={new Set()}
        etapas={[]}
        cnesFiltrado={null}
        onFiltrarCnes={() => {}}
      />,
      { wrapper: h.wrapper },
    );
    expect(
      screen.getByRole("status", { name: "Carregando produção" }),
    ).toBeInTheDocument();
  });

  it("filtros que não deixam nenhum equipamento mostram o estado vazio, sem erro", async () => {
    montar(() => ({ corpo: respostaReal() }), {
      instrumentos: new Set(["999"]),
    });
    expect(
      await screen.findByText(
        "Nenhum equipamento entregue em operação neste recorte.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByText("Nenhum equipamento neste recorte."),
    ).toBeInTheDocument();
  });

  it("em produção, sem release carregada, avisa que a produção ainda não foi carregada, sem dado de exemplo", async () => {
    vi.stubEnv("DEV", false);
    montar(() => ({ corpo: { disponivel: false } }));
    expect(
      await screen.findByText("Produção ainda não carregada"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Dados fictícios")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Regular/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Resultado por instrumento"),
    ).not.toBeInTheDocument();
  });

  it("filtro de habilitação UNACON mantém o acelerador; Outros fica só com quem não tem habilitação", async () => {
    const { unmount } = montar(() => ({ corpo: respostaReal() }), {
      habilitacao: "UNACON",
    });
    expect(
      await screen.findByRole("button", { name: "Regular (1)" }),
    ).toBeVisible();
    unmount();
    cleanup();
    montar(() => ({ corpo: respostaReal() }), { habilitacao: "OUTROS" });
    // O acelerador é UNACON e sai; o mamógrafo sem registro, sem habilitação, fica.
    expect(
      await screen.findByRole("button", { name: "Sem produção (1)" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /Regular/ }),
    ).not.toBeInTheDocument();
  });
});

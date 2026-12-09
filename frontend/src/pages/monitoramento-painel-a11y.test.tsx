import { cleanup, render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PainelProducaoCalendario } from "@/components/features/painel-producao-calendario";
import { PainelProducaoCurva } from "@/components/features/painel-producao-curva";
import { PainelProducaoListaCasos } from "@/components/features/painel-producao-lista-casos";
import { PainelProducaoListaSemProducao } from "@/components/features/painel-producao-lista-sem-producao";
import { PainelProducaoTabela } from "@/components/features/painel-producao-tabela";
import { PainelProducaoVisoes } from "@/components/features/painel-producao-visoes";
import { curvaRelativa } from "@/lib/producao-resumo";
import { visoesDoRecorte } from "@/lib/producao-visoes";
import { limparMonitoramentoHttp } from "@/test-fixtures/monitoramento-hooks";
import { prepararPainel } from "@/test-fixtures/monitoramento-painel";
import { recorteTeste } from "@/test-fixtures/producao";
import { MonitoramentoPainelPage } from "./monitoramento-painel-page";

afterEach(() => {
  cleanup();
  limparMonitoramentoHttp();
  vi.useRealTimers();
});

describe("acessibilidade do painel de gestão", () => {
  it("a página inteira não tem violações do axe", async () => {
    const h = prepararPainel();
    const { container } = render(
      <MemoryRouter initialEntries={["/monitoramento-equipamentos/painel"]}>
        <MonitoramentoPainelPage />
      </MemoryRouter>,
      { wrapper: h.wrapper },
    );
    await screen.findByRole("heading", { name: "Visão geral" });
    await screen.findByRole("heading", { name: "Resultado por instrumento" });
    expect(await axe(container)).toHaveNoViolations();
  });

  it("componentes de produção, com dados de cada tipo, não têm violações", async () => {
    const r = recorteTeste();
    const { container } = render(
      <div>
        <PainelProducaoVisoes
          itens={r.itens}
          especiais={r.especiais}
          semProducao={r.semProducao}
          horizonte={6}
          rotuloEquipamento="Estabelecimentos com entregas"
          abas={visoesDoRecorte(r.itens, r.especiais, r.semProducao)}
          atual="regular"
          onEscolherVisao={() => {}}
          cnesFiltrado={null}
          onFiltrarCnes={() => {}}
        />
        <PainelProducaoCurva pontos={curvaRelativa(r.itens, 6)} />
        <PainelProducaoCalendario casos={r.especiais} />
        <PainelProducaoListaCasos casos={r.especiais} onEscolher={() => {}} />
        <PainelProducaoListaSemProducao itens={r.semProducao} />
        <PainelProducaoTabela
          itens={r.itens}
          especiais={r.especiais}
          semProducao={r.semProducao}
        />
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

import { describe, expect, it } from "vitest";
import type { ControleProducao, SerieProducao } from "@/lib/producao-serie";
import { montarRecorte } from "@/lib/producao-recorte";

// Início 2020-01; 48 meses; entrega em 2022-01 = índice 24.
const mensal = (antes: number, depois: number) =>
  Array.from({ length: 48 }, (_, i) =>
    i < 24 ? antes : i === 24 ? 0 : depois,
  );

const serie = (id: string, antes: number, depois: number, extra = {}) =>
  ({
    id,
    cnes: "1111111",
    quantidade: 1,
    instrumento: "10",
    familia: "Acelerador Linear",
    uf: "SP",
    habilitacao: "UNACON",
    entrega: "2022-01",
    inicio: "2020-01",
    mensal: mensal(antes, depois),
    ...extra,
  }) as SerieProducao;

const controles = (): ControleProducao[] =>
  [100, 105, 95].map((v, n) => ({
    id: `c${n}`,
    cnes: `9000${n}`,
    familia: "Acelerador Linear",
    uf: "SP",
    habilitacao: "UNACON",
    mensal: mensal(v, v),
  }));

const base = {
  reserva: controles(),
  criterio: "producao" as const,
  horizonte: 6 as const,
  passa: () => true,
};

describe("recorte da produção", () => {
  it("quem não produz depois da entrega fica só em sem produção, fora do efeito", () => {
    const r = montarRecorte({
      ...base,
      series: [serie("a", 100, 150), serie("z", 100, 0)],
      semSerie: [],
    });
    expect(r.itens.map((i) => i.serie.id)).toEqual(["a"]);
    expect(r.semProducao.map((s) => s.id)).toEqual(["z"]);
  });

  it("cada unidade conta, e quem não tem série entra na lista sem produção", () => {
    const r = montarRecorte({
      ...base,
      series: [serie("a", 100, 150), serie("b", 100, 150)],
      semSerie: [
        {
          id: "c",
          instrumento: "11",
          cnes: "7777777",
          estabelecimento: null,
          familia: "Acelerador Linear",
          uf: "SP",
          habilitacao: "UNACON",
          entrega: "2023-02",
          quantidade: 1,
        },
      ],
    });
    expect(r.unidades.entregues).toBe(3);
    expect(r.itens).toHaveLength(2);
    expect(r.semProducao.map((x) => [x.id, x.motivo])).toEqual([
      ["c", "sem_registro"],
    ]);
  });

  it("uma linha por data de entrega, contando as unidades", () => {
    const r = montarRecorte({
      ...base,
      series: [serie("a", 100, 150, { quantidade: 2 })],
      semSerie: [],
    });
    expect(r.itens).toHaveLength(1);
    expect(r.unidades.entregues).toBe(2);
    expect(r.unidades.comEfeito).toBe(2);
  });

  it("soma a produção do último mês uma vez por estabelecimento e família", () => {
    // 48 meses desde 2020-01: último mês = 12/2023.
    const r = montarRecorte({
      ...base,
      series: [
        serie("a", 100, 150),
        serie("b", 100, 150, { quantidade: 2 }),
        serie("c", 10, 20, { cnes: "2222222" }),
      ],
      semSerie: [],
    });
    expect(r.ultimoMes).toEqual({
      total: 150 + 20,
      estabelecimentos: 2,
      competencia: "12/2023",
    });
  });

  it("estabelecimentos contam por CNES, mesmo com duas famílias", () => {
    const r = montarRecorte({
      ...base,
      series: [
        serie("a", 100, 150),
        serie("b", 10, 20, { familia: "Mamógrafo" }),
      ],
      semSerie: [],
    });
    expect(r.ultimoMes.total).toBe(170);
    expect(r.ultimoMes.estabelecimentos).toBe(1);
  });

  it("aponta só a produção zerada depois da entrega; serviço novo tem aba própria e não repete", () => {
    const r = montarRecorte({
      ...base,
      series: [serie("novo", 0, 80), serie("parou", 100, 0)],
      semSerie: [],
    });
    expect(r.semProducao.map((x) => [x.id, x.motivo])).toEqual([
      ["parou", "sem_producao_depois"],
    ]);
    expect(r.especiais.map((c) => c.serie.id)).toEqual(["novo"]);
  });

  it("separa serviço novo e retomada em casos especiais; quem não voltou a produzir fica de fora", () => {
    const parada = (volta: number) =>
      Array.from({ length: 48 }, (_, i) => (i <= 5 ? 20 : i >= volta ? 15 : 0));
    const r = montarRecorte({
      ...base,
      series: [
        serie("regular", 100, 120),
        serie("novo", 0, 80),
        serie("retomada", 0, 0, { mensal: parada(26) }),
        serie("sem-volta", 0, 0, { mensal: parada(99) }),
      ],
      semSerie: [],
    });
    expect(r.especiais.map((c) => [c.serie.id, c.tipo])).toEqual([
      ["retomada", "retomada"],
      ["novo", "servico_novo"],
    ]);
    expect(r.especiais[0].retomada?.mesesParado).toBe(20);
  });

  it("entrega sem meses para o horizonte fica aguardando, mas conta como entregue", () => {
    const r = montarRecorte({
      ...base,
      series: [serie("recente", 100, 150, { entrega: "2023-12" })],
      semSerie: [],
    });
    expect(r.unidades.entregues).toBe(1);
    expect(r.unidades.aguardando).toBe(1);
    expect(r.itens).toHaveLength(0);
  });

  it("respeita o filtro de operação e filtros do painel", () => {
    const r = montarRecorte({
      ...base,
      series: [
        serie("a", 100, 150),
        serie("b", 100, 150, { instrumento: "20" }),
      ],
      semSerie: [],
      passa: (x) => x.instrumento === "10",
    });
    expect(r.unidades.entregues).toBe(1);
  });

  it("aguardando conta só quem espera meses; série completa sem produção depois não entra", () => {
    const r = montarRecorte({
      ...base,
      series: [serie("z", 100, 0)],
      semSerie: [],
    });
    expect(r.semProducao.map((x) => x.id)).toEqual(["z"]);
    expect(r.aguardando).toEqual([]);
    expect(r.unidades.aguardando).toBe(0);
  });

  it("série com janela aberta conta como aguardando", () => {
    const curta = {
      ...serie("c", 100, 150),
      mensal: mensal(100, 150).slice(0, 28),
    };
    const r = montarRecorte({ ...base, series: [curta], semSerie: [] });
    expect(r.unidades.aguardando).toBe(1);
  });
});

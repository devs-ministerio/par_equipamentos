import { describe, expect, it } from "vitest";
import type { ControleProducao, SerieProducao } from "@/lib/producao-ficticia";
import { calcularImpacto, escolherControles } from "@/lib/producao-impacto";
import {
  curvaRelativa,
  dataUnicaDaEntrega,
  resumirImpacto,
} from "@/lib/producao-resumo";
import {
  entregaNoPeriodo,
  ancoraDepois,
  detectarRetomada,
  inicioDaProducao,
  janelaCompleta,
  servicoNovo,
} from "@/lib/producao-janelas";

// Início 2020-01; entrega em 2022-01 = índice 24; 48 meses de produção.
const mensal = (antes: number, depois: number) =>
  Array.from({ length: 48 }, (_, i) =>
    i < 24 ? antes : i === 24 ? 0 : depois,
  );

const serie = (
  antes: number,
  depois: number,
  extra: Partial<SerieProducao> = {},
): SerieProducao => ({
  id: "x",
  cnes: "1111111",
  quantidade: 1,
  instrumento: "1/2021",
  familia: "Mamógrafo",
  uf: "SP",
  habilitacao: "UNACON",
  entrega: "2022-01",
  inicio: "2020-01",
  mensal: mensal(antes, depois),
  ...extra,
});

let n = 0;
const controle = (
  antes: number,
  depois: number,
  extra: Partial<ControleProducao> = {},
): ControleProducao => ({
  id: `c${n}`,
  cnes: `90000${n++}`,
  familia: "Mamógrafo",
  uf: "SP",
  habilitacao: "UNACON",
  mensal: mensal(antes, depois),
  ...extra,
});

const tres = () => [controle(100, 120), controle(105, 126), controle(95, 114)];

describe("impacto da produção", () => {
  it("efeito líquido é a variação do equipamento menos a dos controles", () => {
    const r = calcularImpacto(serie(100, 150), tres(), "producao");
    expect(r.mediaAntes).toBe(100);
    expect(r.mediaDepois).toBe(150);
    expect(r.variacao).toBeCloseTo(50);
    expect(r.variacaoControle).toBeCloseTo(20);
    expect(r.efeito).toBeCloseTo(30);
  });

  it("só aceita controles com produção anterior até 30% diferente", () => {
    const reserva = [...tres(), controle(200, 200), controle(60, 60)];
    expect(
      escolherControles(serie(100, 150), reserva, "producao"),
    ).toHaveLength(3);
  });

  it("escolhe no máximo 15, os mais próximos", () => {
    const reserva = Array.from({ length: 20 }, (_, i) =>
      controle(100 + i, 100 + i),
    );
    const escolhidos = escolherControles(serie(100, 150), reserva, "producao");
    expect(escolhidos).toHaveLength(15);
    expect(escolhidos.map((c) => c.mensal[0])).toEqual(
      Array.from({ length: 15 }, (_, i) => 100 + i),
    );
  });

  it("pareia pela mesma habilitação e UF quando pedido", () => {
    const reserva = [...tres(), controle(100, 120, { uf: "BA" })];
    expect(
      escolherControles(serie(100, 150), reserva, "producao"),
    ).toHaveLength(4);
    expect(
      escolherControles(serie(100, 150), reserva, "producao_habilitacao_uf"),
    ).toHaveLength(3);
    const outra = escolherControles(
      serie(100, 150, { habilitacao: "CACON" }),
      reserva,
      "producao_habilitacao_uf",
    );
    expect(outra).toEqual([]);
  });

  it("sem controles suficientes não há comparação nem efeito", () => {
    const r = calcularImpacto(serie(100, 150), tres().slice(0, 1), "producao");
    expect(r.controles).toEqual([]);
    expect(r.efeito).toBeNull();
  });

  it("com dois controles já há comparação", () => {
    const r = calcularImpacto(serie(100, 150), tres().slice(0, 2), "producao");
    expect(r.controles).toHaveLength(2);
    expect(r.efeito).not.toBeNull();
  });

  it("nunca usa controle de outra família", () => {
    const reserva = tres().map((c) => ({ ...c, familia: "PET-CT" }));
    expect(escolherControles(serie(100, 150), reserva, "producao")).toEqual([]);
  });

  it("variação nula quando não havia produção antes", () => {
    const r = calcularImpacto(serie(0, 80), tres(), "producao");
    expect(r.variacao).toBeNull();
    expect(r.efeito).toBeNull();
    expect(r.semProducaoAntes).toBe(true);
  });

  it("só é serviço novo se não houve produção em nenhum mês até a entrega", () => {
    const antigo = serie(0, 80, {
      mensal: mensal(0, 80).map((v, i) => (i === 3 ? 5 : v)),
    });
    expect(calcularImpacto(antigo, tres(), "producao").semProducaoAntes).toBe(
      false,
    );
    expect(
      calcularImpacto(serie(100, 150), tres(), "producao").semProducaoAntes,
    ).toBe(false);
  });

  it("só aceita entregas de 2022 a 2026", () => {
    expect(entregaNoPeriodo("2021-12")).toBe(false);
    expect(entregaNoPeriodo("2022-01")).toBe(true);
    expect(entregaNoPeriodo("2026-10")).toBe(true);
  });

  it("exige 12 meses de produção antes e depois", () => {
    expect(janelaCompleta(serie(1, 1), 12)).toBe(true);
    expect(janelaCompleta(serie(1, 1, { entrega: "2020-06" }), 12)).toBe(false);
    expect(janelaCompleta(serie(1, 1, { entrega: "2023-12" }), 12)).toBe(false);
  });

  it("horizonte menor aceita entrega mais recente e usa todos os meses carregados", () => {
    // 48 meses: último índice = 47; entrega em 2023-09 = índice 44.
    const recente = serie(1, 1, { entrega: "2023-09" });
    expect(janelaCompleta(recente, 12)).toBe(false);
    expect(janelaCompleta(recente, 3)).toBe(true);
    expect(janelaCompleta(serie(1, 1, { entrega: "2023-06" }), 6)).toBe(true);
    expect(janelaCompleta(serie(1, 1, { entrega: "2023-07" }), 6)).toBe(false);
  });

  it("variação bruta vale mesmo sem grupo de comparação", () => {
    const r = resumirImpacto([
      calcularImpacto(serie(100, 150), [], "producao"),
    ]);
    expect(r.comEfeitoTotal).toBe(0);
    expect(r.comVariacao).toBe(1);
    expect(r.variacaoMedia).toBeCloseTo(50);
  });

  it("data única da entrega só quando todos foram no mesmo mês", () => {
    const a = calcularImpacto(serie(100, 150), tres(), "producao");
    const b = calcularImpacto(
      serie(100, 150, { entrega: "2022-01", id: "y" }),
      tres(),
      "producao",
    );
    expect(dataUnicaDaEntrega([a, b])).toBe("01/2022");
    const c = calcularImpacto(
      serie(100, 150, { entrega: "2022-03", id: "z" }),
      tres(),
      "producao",
    );
    expect(dataUnicaDaEntrega([a, c])).toBeNull();
  });

  it("produção que começa até 3 meses antes da entrega ainda é serviço novo", () => {
    // Entrega no índice 24; produção só nos índices 21 a 23 (3 meses antes).
    const mensalTolerado = (n: number) =>
      Array.from({ length: 48 }, (_, i) => (i >= 21 && i !== 24 ? n : 0));
    const dentro = serie(0, 0, { mensal: mensalTolerado(10) });
    expect(servicoNovo(dentro)).toBe(true);
    const r = calcularImpacto(dentro, tres(), "producao");
    expect(r.semProducaoAntes).toBe(true);
    expect(r.variacao).toBeNull();
    expect(r.efeito).toBeNull();
    expect(r.controles).toEqual([]);
    // Quatro meses antes já não é.
    const fora = serie(0, 0, {
      mensal: mensalTolerado(10).map((v, i) => (i === 20 ? 10 : v)),
    });
    expect(servicoNovo(fora)).toBe(false);
  });

  it("informa o primeiro mês com produção e a defasagem da entrega", () => {
    const depois = serie(0, 0, {
      mensal: Array.from({ length: 48 }, (_, i) => (i >= 30 ? 5 : 0)),
    });
    expect(inicioDaProducao(depois)).toEqual({ mes: "2022-07", defasagem: 6 });
    const antes = serie(0, 0, {
      mensal: Array.from({ length: 48 }, (_, i) => (i >= 22 ? 5 : 0)),
    });
    expect(inicioDaProducao(antes)).toEqual({ mes: "2021-11", defasagem: -2 });
    expect(inicioDaProducao(serie(0, 0))).toBeNull();
  });

  it("retomada: produzia, ficou 12 meses sem produção antes da entrega e voltou", () => {
    // Entrega no índice 24; produção 20/mês nos índices 0 a 5, parada até 25, volta no 26 com 15/mês.
    const mensalParada = Array.from({ length: 48 }, (_, i) =>
      i <= 5 ? 20 : i >= 26 ? 15 : 0,
    );
    const s = serie(0, 0, { mensal: mensalParada });
    // Controles com a mesma produção anterior (20/mês nos meses 0 a 5) e 22/mês depois.
    const mensalControle = Array.from({ length: 48 }, (_, i) =>
      i <= 5 ? 20 : i >= 25 ? 22 : 0,
    );
    const controles = [
      controle(0, 0, { mensal: mensalControle }),
      controle(0, 0, { mensal: mensalControle }),
    ];
    const r = calcularImpacto(s, controles, "producao", 6);
    expect(r.semProducaoAntes).toBe(false);
    expect(r.retomada).toEqual({
      mesesParado: 20,
      ultimaProducao: "2020-06",
      mediaAntesParada: 20,
    });
    // A base é a produção anterior à parada, não os 12 meses antes da entrega.
    expect(r.mediaAntes).toBe(20);
    // A janela de depois começa na volta (índice 26), sem contar o mês zerado da partida.
    expect(r.mediaDepois).toBe(15);
    expect(r.variacao).toBeCloseTo(-25);
    expect(r.variacaoControle).toBeCloseTo(10);
    expect(r.efeito).toBeCloseTo(-35);
    // A retomada não entra na curva média: tem gráfico próprio.
    expect(curvaRelativa([r], 6)).toEqual([]);
  });

  it("retomada também quando a janela de 12 meses antes tem produção praticamente nula", () => {
    // Entrega no índice 24; 20/mês nos índices 0 a 5; 1 produção solta no índice 18; depois 15/mês.
    const mensal = Array.from({ length: 48 }, (_, i) =>
      i <= 5 ? 20 : i === 18 ? 1 : i >= 26 ? 15 : 0,
    );
    expect(detectarRetomada(serie(0, 0, { mensal }))).not.toBeNull();
    // Produção relevante dentro da janela (acima de 10% da média anterior) não é parada.
    const relevante = mensal.map((v, i) => (i === 18 ? 30 : i === 23 ? 1 : v));
    expect(detectarRetomada(serie(0, 0, { mensal: relevante }))).toBeNull();
  });

  it("parada recente: 3 meses zerados antes da entrega e volta depois contam como retomada", () => {
    // Entrega no índice 24; 20/mês até o 20, zero de 21 a 23, volta com 18/mês no 25.
    const mensal = Array.from({ length: 48 }, (_, i) =>
      i <= 20 ? 20 : i >= 25 ? 18 : 0,
    );
    const r = detectarRetomada(serie(0, 0, { mensal }));
    expect(r).toEqual({
      mesesParado: 4,
      ultimaProducao: "2021-09",
      mediaAntesParada: 20,
    });
  });

  it("partida: 2 ou mais meses zerados depois da entrega deslocam a janela de depois", () => {
    // Produção constante de 10, zeros nos índices 25 e 26 (troca do equipamento), volta no 27.
    const mensal = Array.from({ length: 48 }, (_, i) =>
      i === 25 || i === 26 || i === 24 ? 0 : 10,
    );
    const s = serie(0, 0, { mensal });
    expect(detectarRetomada(s)).toBeNull();
    expect(ancoraDepois(s)).toBe(26);
    expect(calcularImpacto(s, [], "producao", 6).mediaDepois).toBe(10);
    // Um único mês zerado depois da entrega não desloca.
    const um = serie(0, 0, {
      mensal: mensal.map((v, i) => (i === 26 ? 10 : v)),
    });
    expect(ancoraDepois(um)).toBe(24);
  });

  it("semelhantes pela mediana, sem o controle muito fora do grupo", () => {
    const controles = [
      controle(100, 110),
      controle(100, 112),
      controle(100, 108),
      controle(100, 800),
    ];
    const r = calcularImpacto(serie(100, 120), controles, "producao", 6);
    expect(r.controles).toHaveLength(3);
    expect(r.variacaoControle).toBeCloseTo(10);
  });

  it("não é retomada com produção dentro dos 12 meses antes nem em serviço novo", () => {
    expect(detectarRetomada(serie(100, 150))).toBeNull();
    expect(
      detectarRetomada(
        serie(0, 0, {
          mensal: Array.from({ length: 48 }, (_, i) => (i >= 30 ? 5 : 0)),
        }),
      ),
    ).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import type { ControleProducao, SerieProducao } from "@/lib/producao-ficticia";
import { montarLinhas } from "@/lib/producao-linhas";
import { montarRecorte } from "@/lib/producao-recorte";
import { recorteTeste } from "@/test-fixtures/producao";

// Início 2020-01; 48 meses; entrega em 2022-01 = índice 24.
const mensal = (antes: number, depois: number) =>
  Array.from({ length: 48 }, (_, i) =>
    i < 24 ? antes : i === 24 ? 0 : depois,
  );

const serie = (id: string, antes: number, depois: number) =>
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

describe("linhas do resultado por instrumento", () => {
  const r = montarRecorte({
    series: [serie("reg", 100, 150), serie("zero", 80, 0)],
    semSerie: [
      {
        id: "sem",
        instrumento: "11",
        cnes: "2222222",
        estabelecimento: null,
        familia: "Mamógrafo",
        uf: "MG",
        habilitacao: null,
        entrega: "2022-01",
        quantidade: 1,
      },
    ],
    reserva: controles(),
    criterio: "producao",
    horizonte: 6,
    passa: () => true,
  });
  const linhas = montarLinhas(r.itens, r.especiais, r.semProducao);
  const por = (id: string) => linhas.find((l) => l.id === id)!;

  it("lista todos os casos, sem repetir", () => {
    expect(linhas.map((l) => l.id).sort()).toEqual(["reg", "sem", "zero"]);
  });

  it("unidades entregues na mesma data ficam numa linha só, com a quantidade", () => {
    const duas = montarRecorte({
      series: [{ ...serie("duas", 100, 150), quantidade: 2 }],
      semSerie: [],
      reserva: controles(),
      criterio: "producao",
      horizonte: 6,
      passa: () => true,
    });
    const l = montarLinhas(duas.itens, duas.especiais, duas.semProducao);
    expect(l.map((x) => [x.id, x.quantidade])).toEqual([["duas", 2]]);
  });

  it("datas de entrega diferentes do mesmo equipamento são linhas separadas", () => {
    const r = montarRecorte({
      series: [
        serie("a", 100, 150),
        { ...serie("b", 100, 150), entrega: "2022-03" },
      ],
      semSerie: [],
      reserva: controles(),
      criterio: "producao",
      horizonte: 6,
      passa: () => true,
    });
    expect(
      montarLinhas(r.itens, r.especiais, r.semProducao).map((x) => x.id),
    ).toEqual(["a", "b"]);
  });

  it("caso regular tem números e efeito, sem marcador", () => {
    expect(por("reg").selos).toEqual([]);
    expect(por("reg").efeito).not.toBeNull();
  });

  it("sem produção depois mostra a média antes, zero depois e nenhum efeito", () => {
    const l = por("zero");
    expect(l.selos.map((s) => s.rotulo)).toEqual(["Sem produção"]);
    expect(l.antes).toBe(80);
    expect(l.depois).toBe(0);
    expect(l.efeito).toBeNull();
  });

  it("sem registro no CNES também aparece como sem produção, sem números", () => {
    const l = por("sem");
    expect(l.selos.map((s) => s.rotulo)).toEqual(["Sem produção"]);
    expect(l.antes).toBeNull();
    expect(l.depois).toBeNull();
  });

  it("equipamento regular com janela ainda aberta aparece como aguardando, com a média antes", () => {
    const curta = {
      ...serie("curta", 100, 150),
      mensal: mensal(100, 150).slice(0, 28),
    };
    const r = montarRecorte({
      series: [curta],
      semSerie: [],
      reserva: controles(),
      criterio: "producao",
      horizonte: 6,
      passa: () => true,
    });
    expect(r.itens).toHaveLength(0);
    expect(r.aguardando.map((a) => [a.serie.id, a.faltam])).toEqual([
      ["curta", 3],
    ]);
    const [l] = montarLinhas(r.itens, r.especiais, r.semProducao, r.aguardando);
    expect(l.selos.map((x) => x.rotulo)).toEqual(["Aguardando"]);
    expect(l.selos[0].detalhe).toContain("Faltam 3 meses");
    expect(l.antes).toBe(100);
    expect(l.depois).toBeNull();
    expect(l.efeito).toBeNull();
  });

  it("serviço novo e sem produção não são contados como aguardando", () => {
    const r = recorteTeste();
    expect(r.aguardando).toEqual([]);
  });
});

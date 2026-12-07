import type { ControleProducao, SerieProducao } from "@/lib/producao-ficticia";
import { montarRecorte } from "@/lib/producao-recorte";
import type { Recorte } from "@/lib/producao-recorte-tipos";

/** Início 2020-01, 48 meses, entrega em 2022-01 (índice 24). */
export function serieTeste(
  id: string,
  mensal: number[],
  extra: Partial<SerieProducao> = {},
): SerieProducao {
  return {
    id,
    cnes: "1111111",
    estabelecimento: "Hospital Alfa",
    municipio: "Goiânia",
    quantidade: 1,
    instrumento: "10",
    familia: "Acelerador Linear",
    uf: "GO",
    habilitacao: "UNACON",
    entrega: "2022-01",
    inicio: "2020-01",
    mensal,
    ...extra,
  };
}

const meses = (f: (i: number) => number) =>
  Array.from({ length: 48 }, (_, i) => f(i));

/** Produção estável antes e `depois` a partir do mês seguinte à entrega. */
export const regular = (antes: number, depois: number) =>
  meses((i) => (i < 24 ? antes : i === 24 ? 0 : depois));
/** Produzia, parou 12 meses antes da entrega e voltou depois. */
export const retomada = () => meses((i) => (i < 12 ? 100 : i <= 24 ? 0 : 80));
/** Nenhuma produção até a entrega. */
export const servicoNovo = () => meses((i) => (i <= 24 ? 0 : 50));

export function controlesTeste(): ControleProducao[] {
  return [100, 105, 95].map((v, n) => ({
    id: `c${n}`,
    cnes: `9000${n}`,
    familia: "Acelerador Linear",
    uf: "GO",
    habilitacao: "UNACON",
    mensal: regular(v, v),
  }));
}

/** Recorte com um caso de cada tipo: regular, retomada, serviço novo, sem produção e sem registro. */
export function recorteTeste(): Recorte {
  return montarRecorte({
    series: [
      serieTeste("reg", regular(100, 150)),
      serieTeste("ret", retomada(), {
        cnes: "2222222",
        estabelecimento: "Hospital Beta",
        instrumento: "20",
      }),
      serieTeste("novo", servicoNovo(), {
        cnes: "3333333",
        estabelecimento: "Hospital Gama",
        instrumento: "30",
        uf: "MG",
      }),
      serieTeste("zero", regular(80, 0), {
        cnes: "4444444",
        estabelecimento: "Hospital Delta",
        instrumento: "40",
      }),
    ],
    semSerie: [
      {
        id: "sem",
        instrumento: "50",
        cnes: "5555555",
        estabelecimento: "Hospital Epsilon",
        familia: "Mamógrafo",
        uf: "BA",
        habilitacao: null,
        entrega: "2022-01",
        quantidade: 2,
      },
    ],
    reserva: controlesTeste(),
    criterio: "producao",
    horizonte: 6,
    passa: () => true,
  });
}

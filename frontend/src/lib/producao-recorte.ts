import type { SerieProducao } from "@/lib/producao-serie";
import {
  calcularImpacto,
  type ImpactoInstrumento,
} from "@/lib/producao-impacto";
import {
  ancoraDepois,
  detectarRetomada,
  entregaNoPeriodo,
  inicioDaProducao,
  janelaCompleta,
  mediaAntesDaSerie,
  servicoNovo,
} from "@/lib/producao-janelas";
import { indiceDeAAAAMM, rotuloMes } from "@/lib/producao-serie";
import type {
  CasoEspecial,
  EntradaRecorte,
  EntregaSemProducao,
  MotivoSemProducao,
  Recorte,
} from "@/lib/producao-recorte-tipos";

/** Sem nenhuma produção depois da entrega (inclui quem nunca produziu). */
function semProducaoDepois(s: SerieProducao): boolean {
  const e = indiceDeAAAAMM(s.entrega) - indiceDeAAAAMM(s.inicio);
  const depois = s.mensal.slice(e + 1);
  return depois.length > 0 && depois.every((v) => v === 0);
}

function motivoDaSerie(s: SerieProducao): MotivoSemProducao | null {
  return semProducaoDepois(s) ? "sem_producao_depois" : null;
}

function entregaSemProducao(
  s: Pick<
    EntregaSemProducao,
    "id" | "instrumento" | "cnes" | "familia" | "uf" | "entrega" | "quantidade"
  > & { estabelecimento?: string | null },
  motivo: MotivoSemProducao,
  inicioProducao: EntregaSemProducao["inicioProducao"],
  mediaAntes: number | null,
): EntregaSemProducao {
  return {
    id: s.id,
    instrumento: s.instrumento,
    cnes: s.cnes,
    estabelecimento: s.estabelecimento ?? null,
    familia: s.familia,
    uf: s.uf,
    entrega: s.entrega,
    quantidade: s.quantidade,
    motivo,
    inicioProducao,
    mediaAntes,
  };
}

export function montarRecorte(r: EntradaRecorte): Recorte {
  const series = r.series.filter(
    (s) => entregaNoPeriodo(s.entrega) && r.passa(s),
  );
  const semSerie = r.semSerie.filter(
    (s) => entregaNoPeriodo(s.entrega) && r.passa(s),
  );
  // Quem não produz depois da entrega fica só na lista de sem produção, fora do efeito.
  const completas = series.filter(
    (s) => janelaCompleta(s, r.horizonte) && !semProducaoDepois(s),
  );
  const semProducao: EntregaSemProducao[] = [
    ...semSerie.map((s) => entregaSemProducao(s, "sem_registro", null, null)),
    ...series.flatMap((s) => {
      const motivo = motivoDaSerie(s);
      return motivo
        ? [
            entregaSemProducao(
              s,
              motivo,
              inicioDaProducao(s),
              mediaAntesDaSerie(s),
            ),
          ]
        : [];
    }),
  ];
  const especiais: CasoEspecial[] = series
    .flatMap((s): CasoEspecial[] => {
      const inicioProducao = inicioDaProducao(s);
      // Quem não produz depois da entrega já está na lista de sem produção.
      if (semProducaoDepois(s)) return [];
      if (servicoNovo(s))
        return [
          { serie: s, tipo: "servico_novo", retomada: null, inicioProducao },
        ];
      const retomada = detectarRetomada(s);
      return retomada
        ? [{ serie: s, tipo: "retomada", retomada, inicioProducao }]
        : [];
    })
    .sort(
      (a, b) =>
        Number(a.tipo === "servico_novo") - Number(b.tipo === "servico_novo") ||
        a.serie.entrega.localeCompare(b.serie.entrega),
    );
  const aguardando = series
    .filter(
      (s) =>
        !janelaCompleta(s, r.horizonte) &&
        !semProducaoDepois(s) &&
        !servicoNovo(s) &&
        !detectarRetomada(s),
    )
    .map((s) => ({
      serie: s,
      faltam: Math.max(1, ancoraDepois(s) + r.horizonte + 1 - s.mensal.length),
    }));
  const itens = completas.map((s) =>
    calcularImpacto(s, r.reserva, r.criterio, r.horizonte),
  );
  const soma = (xs: { quantidade: number }[]) =>
    xs.reduce((t, x) => t + x.quantidade, 0);
  const dos = (f: (i: ImpactoInstrumento) => boolean) =>
    soma(itens.filter(f).map((i) => i.serie));
  // Mesmo CNES e família com várias entregas conta uma vez só.
  const porEstabelecimento = new Map<string, SerieProducao>();
  for (const s of series) porEstabelecimento.set(`${s.cnes}-${s.familia}`, s);
  const ultimas = [...porEstabelecimento.values()];
  const fim = (s: SerieProducao) =>
    indiceDeAAAAMM(s.inicio) + s.mensal.length - 1;
  return {
    ultimoMes: {
      total: ultimas.reduce((t, s) => t + (s.mensal.at(-1) ?? 0), 0),
      estabelecimentos: new Set(ultimas.map((s) => s.cnes)).size,
      competencia: ultimas.length
        ? rotuloMes(Math.max(...ultimas.map(fim)))
        : null,
    },
    unidades: {
      entregues: soma(series) + soma(semSerie),
      // Só quem espera meses para fechar a janela; sem produção depois da entrega já está na lista própria.
      aguardando: soma(
        series.filter(
          (s) => !janelaCompleta(s, r.horizonte) && !semProducaoDepois(s),
        ),
      ),
      comEfeito: dos((i) => i.efeito !== null),
      semComparacao: dos((i) => i.efeito === null && !i.semProducaoAntes),
      retomada: dos((i) => i.retomada !== null),
      semProducaoAntes: dos((i) => i.semProducaoAntes),
      semRegistro: soma(semSerie),
    },
    itens,
    semProducao,
    aguardando,
    especiais,
  };
}

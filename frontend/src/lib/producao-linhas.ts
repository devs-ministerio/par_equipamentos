import { type ImpactoInstrumento } from "@/lib/producao-impacto";
import { mediaAntesDaSerie } from "@/lib/producao-janelas";
import type {
  AguardandoJanela,
  CasoEspecial,
  EntregaSemProducao,
} from "@/lib/producao-recorte-tipos";

export const num = (v: number) =>
  Math.round(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 });
const fmt = (v: number) =>
  v.toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
export const pct = (v: number) => `${fmt(v)}%`;
export const pp = (v: number) => `${fmt(v)} p.p.`;
export const mesAno = (aaaaMm: string) => aaaaMm.split("-").reverse().join("/");

/** Limite da média mensal antes da entrega abaixo do qual a variação pode exagerar. */
const BASE_BAIXA = 5;

export type Chave =
  | "estabelecimento"
  | "equipamento"
  | "uf"
  | "entrega"
  | "antes"
  | "depois"
  | "variacao"
  | "semelhantes"
  | "efeito";

export interface Selo {
  rotulo: string;
  detalhe: string;
}

export interface Linha {
  id: string;
  estabelecimento: string | null;
  cnes: string;
  familia: string;
  quantidade: number;
  uf: string;
  instrumento: string;
  entrega: string;
  selos: Selo[];
  antes: number | null;
  depois: number | null;
  variacao: number | null;
  semelhantes: number | null;
  efeito: number | null;
}

export const valorDe = (l: Linha, chave: Chave): string | number | null => {
  switch (chave) {
    case "estabelecimento":
      return l.estabelecimento ?? l.cnes;
    case "equipamento":
      return l.familia;
    case "uf":
      return l.uf;
    case "entrega":
      return l.entrega;
    case "antes":
      return l.antes;
    case "depois":
      return l.depois;
    case "variacao":
      return l.variacao;
    case "semelhantes":
      return l.semelhantes;
    case "efeito":
      return l.efeito;
  }
};

const SELO_SEM_PRODUCAO: Selo = {
  rotulo: "Sem produção",
  detalhe: "Nenhuma produção registrada no CNES depois da entrega.",
};

/** Marcadores da linha, todos na coluna Situação; vazio quando é um caso regular. */
function selosDe(i: ImpactoInstrumento): Selo[] {
  const selos: Selo[] = [];
  if (i.retomada)
    selos.push({
      rotulo: "Retomada",
      detalhe: `Produção mínima ou nula por ${i.retomada.mesesParado} meses; última produção em ${mesAno(i.retomada.ultimaProducao)}. A variação é contra a média de ${num(i.retomada.mediaAntesParada)} por mês antes da parada.`,
    });
  else if (i.semProducaoAntes)
    selos.push({
      rotulo: "Serviço novo",
      detalhe: "Sem produção antes da entrega; não há variação a medir.",
    });
  else if (i.efeito === null && i.variacao !== null)
    selos.push({
      rotulo: "Sem comparação",
      detalhe:
        "Não há estabelecimentos semelhantes suficientes; vale só a variação bruta.",
    });
  if (i.mediaAntes > 0 && i.mediaAntes < BASE_BAIXA && !i.semProducaoAntes)
    selos.push({
      rotulo: "Base baixa",
      detalhe: `Menos de ${BASE_BAIXA} por mês antes da entrega: a variação pode exagerar.`,
    });
  return selos;
}

/** Uma linha por equipamento do recorte: com impacto, serviço novo, retomada ou sem produção. */
export function montarLinhas(
  itens: ImpactoInstrumento[],
  especiais: CasoEspecial[],
  semProducao: EntregaSemProducao[],
  aguardando: AguardandoJanela[] = [],
): Linha[] {
  const idsSemProducao = new Set(semProducao.map((s) => s.id));
  const vistos = new Set<string>();
  const linhas: Linha[] = [];
  for (const i of itens) {
    vistos.add(i.serie.id);
    const selos = selosDe(i);
    if (idsSemProducao.has(i.serie.id)) selos.unshift(SELO_SEM_PRODUCAO);
    linhas.push({
      id: i.serie.id,
      estabelecimento: i.serie.estabelecimento ?? null,
      cnes: i.serie.cnes,
      familia: i.serie.familia,
      quantidade: i.serie.quantidade,
      uf: i.serie.uf,
      instrumento: i.serie.instrumento,
      entrega: i.serie.entrega,
      selos,
      antes: i.mediaAntes,
      depois: i.mediaDepois,
      variacao: i.variacao,
      semelhantes: i.variacaoControle,
      efeito: i.efeito,
    });
  }
  for (const c of especiais) {
    if (vistos.has(c.serie.id)) continue;
    vistos.add(c.serie.id);
    const r = c.retomada;
    linhas.push({
      id: c.serie.id,
      estabelecimento: c.serie.estabelecimento ?? null,
      cnes: c.serie.cnes,
      familia: c.serie.familia,
      quantidade: c.serie.quantidade,
      uf: c.serie.uf,
      instrumento: c.serie.instrumento,
      entrega: c.serie.entrega,
      selos: [
        r
          ? {
              rotulo: "Retomada",
              detalhe: `Produção mínima ou nula por ${r.mesesParado} meses; última produção em ${mesAno(r.ultimaProducao)}. Janela de comparação ainda incompleta.`,
            }
          : {
              rotulo: "Serviço novo",
              detalhe:
                "Sem produção antes da entrega; janela de comparação ainda incompleta.",
            },
      ],
      antes: null,
      depois: null,
      variacao: null,
      semelhantes: null,
      efeito: null,
    });
  }
  for (const s of semProducao) {
    if (vistos.has(s.id)) continue;
    vistos.add(s.id);
    linhas.push({
      id: s.id,
      estabelecimento: s.estabelecimento ?? null,
      cnes: s.cnes,
      familia: s.familia,
      quantidade: s.quantidade,
      uf: s.uf,
      instrumento: s.instrumento,
      entrega: s.entrega,
      selos: [
        s.motivo === "sem_registro"
          ? {
              rotulo: SELO_SEM_PRODUCAO.rotulo,
              detalhe:
                "O CNES não tem série de produção para este equipamento; não há observação depois da entrega.",
            }
          : SELO_SEM_PRODUCAO,
      ],
      antes: s.mediaAntes !== null && s.mediaAntes > 0 ? s.mediaAntes : null,
      depois: s.mediaAntes === null ? null : 0,
      variacao: null,
      semelhantes: null,
      efeito: null,
    });
  }
  for (const a of aguardando) {
    if (vistos.has(a.serie.id)) continue;
    vistos.add(a.serie.id);
    const antes = mediaAntesDaSerie(a.serie);
    linhas.push({
      id: a.serie.id,
      estabelecimento: a.serie.estabelecimento ?? null,
      cnes: a.serie.cnes,
      familia: a.serie.familia,
      quantidade: a.serie.quantidade,
      uf: a.serie.uf,
      instrumento: a.serie.instrumento,
      entrega: a.serie.entrega,
      selos: [
        {
          rotulo: "Aguardando",
          detalhe: `Faltam ${a.faltam} ${a.faltam === 1 ? "mês" : "meses"} de produção depois da entrega para fechar a comparação.`,
        },
      ],
      antes: antes > 0 ? antes : null,
      depois: null,
      variacao: null,
      semelhantes: null,
      efeito: null,
    });
  }
  return linhas;
}

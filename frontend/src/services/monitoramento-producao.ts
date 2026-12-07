import { z } from "zod";
import type {
  ControleProducao,
  Habilitacao,
  SerieProducao,
} from "@/lib/producao-ficticia";
import { apiGetAuthed } from "./monitoramento-client";

/** Séries mensais de procedimentos por CNES (API privada de produção). */

const habilitacaoSchema = z.enum(["UNACON", "CACON"]).nullable();

const serieSchema = z.object({
  id: z.string(),
  instrumento: z.string(),
  cnes: z.string(),
  estabelecimento: z.string().nullable().default(null),
  municipio: z.string().nullable().default(null),
  familia: z.string(),
  uf: z.string(),
  habilitacao: habilitacaoSchema,
  entrega: z.string(),
  quantidade: z.number().default(1),
  inicio: z.string(),
  mensal: z.array(z.number()),
});

const semSerieSchema = z.object({
  id: z.string(),
  instrumento: z.string(),
  cnes: z.string(),
  estabelecimento: z.string().nullable().default(null),
  familia: z.string(),
  uf: z.string(),
  habilitacao: habilitacaoSchema,
  entrega: z.string(),
  quantidade: z.number().default(1),
});

const controleSchema = z.object({
  id: z.string(),
  cnes: z.string(),
  familia: z.string(),
  uf: z.string(),
  habilitacao: habilitacaoSchema,
  inicio: z.string(),
  mensal: z.array(z.number()),
});

const producaoSchema = z.object({
  disponivel: z.boolean(),
  versao: z.string().nullable().optional(),
  ultimo_mes_por_familia: z.record(z.string(), z.string()).default({}),
  series: z.array(serieSchema).default([]),
  controles: z.array(controleSchema).default([]),
  sem_serie: z.array(semSerieSchema).default([]),
});

export const NOME_FAMILIA: Record<string, string> = {
  acelerador_linear: "Acelerador Linear",
  braquiterapia: "Braquiterapia",
  pet_ct: "PET/CT",
  mamografo: "Mamógrafo",
};
const nomeFamilia = (codigo: string) => NOME_FAMILIA[codigo] ?? codigo;

/** Unidade entregue cujo CNES não tem produção na API. */
export interface EntregaSemSerie {
  id: string;
  instrumento: string;
  cnes: string;
  estabelecimento?: string | null;
  familia: string;
  uf: string;
  habilitacao: Habilitacao | null;
  entrega: string;
  quantidade: number;
}

export interface ProducaoReal {
  disponivel: boolean;
  series: SerieProducao[];
  semSerie: EntregaSemSerie[];
  reserva: ControleProducao[];
}

/** O último mês carregado ainda decai (processamento incompleto): usa sempre até o penúltimo. */
const semUltimoMes = (mensal: number[]) => mensal.slice(0, -1);

export async function fetchProducao(): Promise<ProducaoReal> {
  const r = await apiGetAuthed("/monitoramento/producao", producaoSchema);
  return {
    disponivel: r.disponivel,
    series: r.series.map((s) => ({
      ...s,
      mensal: semUltimoMes(s.mensal),
      familia: nomeFamilia(s.familia),
      habilitacao: s.habilitacao as Habilitacao | null,
    })),
    semSerie: r.sem_serie.map((x) => ({
      ...x,
      familia: nomeFamilia(x.familia),
      habilitacao: x.habilitacao as Habilitacao | null,
    })),
    reserva: r.controles.map((c) => ({
      id: c.id,
      cnes: c.cnes,
      familia: nomeFamilia(c.familia),
      uf: c.uf,
      habilitacao: c.habilitacao as Habilitacao | null,
      mensal: semUltimoMes(c.mensal),
    })),
  };
}

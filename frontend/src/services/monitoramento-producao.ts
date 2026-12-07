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
  familia: z.string(),
  uf: z.string(),
  habilitacao: habilitacaoSchema,
  entrega: z.string(),
  inicio: z.string(),
  mensal: z.array(z.number()),
});

const controleSchema = z.object({
  id: z.string(),
  familia: z.string(),
  uf: z.string(),
  habilitacao: habilitacaoSchema,
  inicio: z.string(),
  mensal: z.array(z.number()),
});

const producaoSchema = z.object({
  disponivel: z.boolean(),
  carregando: z.boolean().default(false),
  versao: z.string().nullable().optional(),
  ultimo_mes_por_familia: z.record(z.string(), z.string()).default({}),
  series: z.array(serieSchema).default([]),
  controles: z.array(controleSchema).default([]),
  falhas: z.number().default(0),
});

export const NOME_FAMILIA: Record<string, string> = {
  acelerador_linear: "Acelerador Linear",
  braquiterapia: "Braquiterapia",
  pet_ct: "PET/CT",
  mamografo: "Mamógrafo",
};
const nomeFamilia = (codigo: string) => NOME_FAMILIA[codigo] ?? codigo;

export interface ProducaoReal {
  disponivel: boolean;
  carregando: boolean;
  series: SerieProducao[];
  reserva: ControleProducao[];
  falhas: number;
}

export async function fetchProducao(): Promise<ProducaoReal> {
  const r = await apiGetAuthed("/monitoramento/producao", producaoSchema);
  return {
    disponivel: r.disponivel,
    carregando: r.carregando,
    falhas: r.falhas,
    series: r.series.map((s) => ({
      ...s,
      familia: nomeFamilia(s.familia),
      habilitacao: s.habilitacao as Habilitacao | null,
    })),
    reserva: r.controles.map((c) => ({
      id: c.id,
      familia: nomeFamilia(c.familia),
      uf: c.uf,
      habilitacao: c.habilitacao as Habilitacao | null,
      mensal: c.mensal,
    })),
  };
}

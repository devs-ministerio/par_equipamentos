import { MetricStrip } from "@/components/common/metric-strip";
import { MAX_CONTROLES, MIN_CONTROLES } from "@/lib/producao-impacto";
import { MESES_ANTES, type Horizonte } from "@/lib/producao-janelas";
import { pct } from "@/lib/producao-painel";
import type { Recorte } from "@/lib/producao-recorte-tipos";
import type { resumirImpacto } from "@/lib/producao-resumo";

/** Quatro números da seção Produção: entregues, variação bruta, semelhantes e produção do último mês. */
export function PainelProducaoMetricas({
  recorte,
  resumo,
  horizonte,
  periodo,
}: {
  recorte: Recorte;
  resumo: ReturnType<typeof resumirImpacto>;
  horizonte: Horizonte;
  /** Anos da legenda das entregas (filtro de período do painel). */
  periodo: { de: number; ate: number };
}) {
  const u = recorte.unidades;
  const detalheEntregues = [
    `de ${periodo.de} a ${periodo.ate}`,
    u.aguardando > 0 ? `${u.aguardando} aguardando ${horizonte} meses` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const ultimo = recorte.ultimoMes;
  return (
    <MetricStrip
      items={[
        {
          key: "analisados",
          label: "Equipamentos entregues",
          value: u.entregues,
          detail: detalheEntregues,
        },
        {
          key: "variacao",
          label: "Variação bruta",
          value: resumo.comVariacao ? pct(resumo.variacaoMedia) : "—",
          detail: `${horizonte} meses depois contra ${MESES_ANTES} antes`,
        },
        {
          key: "comparacao",
          label: "Estabelecimentos semelhantes",
          value: resumo.comEfeitoTotal
            ? pct(resumo.variacaoControleMedia)
            : "—",
          detail: resumo.comEfeitoTotal
            ? `${MIN_CONTROLES} a ${MAX_CONTROLES} estabelecimentos sem entrega`
            : "Sem estabelecimentos suficientes para comparar",
        },
        {
          key: "ultimo-mes",
          label: "Produção do último mês",
          value: ultimo.competencia
            ? ultimo.total.toLocaleString("pt-BR")
            : "—",
          detail: ultimo.competencia
            ? `Competência ${ultimo.competencia} · ${ultimo.estabelecimentos} ${ultimo.estabelecimentos === 1 ? "estabelecimento" : "estabelecimentos"}`
            : "Sem produção carregada no recorte",
        },
      ]}
    />
  );
}

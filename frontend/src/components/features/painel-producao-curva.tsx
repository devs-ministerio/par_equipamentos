import type { PontoRelativo } from "@/lib/producao-impacto";

const L = 720;
const A = 280;
const MARGEM = { e: 44, d: 12, t: 12, b: 30 };

/** Produção média por mês relativo à entrega (índice 100 = média dos 12 meses anteriores). */
export function PainelProducaoCurva({ pontos }: { pontos: PontoRelativo[] }) {
  if (pontos.length === 0)
    return (
      <p className="m-0 text-sm text-muted-foreground">
        Nenhum equipamento com 12 meses antes e depois da entrega neste recorte.
      </p>
    );
  const valores = pontos.flatMap((p) => [p.indice, p.indiceControle]);
  const min = Math.floor(Math.min(...valores, 100) / 10) * 10 - 10;
  const max = Math.ceil(Math.max(...valores, 100) / 10) * 10 + 10;
  const mesMin = pontos[0].mes;
  const mesMax = pontos[pontos.length - 1].mes;
  const x = (m: number) =>
    MARGEM.e + ((m - mesMin) / (mesMax - mesMin)) * (L - MARGEM.e - MARGEM.d);
  const y = (v: number) =>
    MARGEM.t + (1 - (v - min) / (max - min)) * (A - MARGEM.t - MARGEM.b);
  const linha = (v: (p: PontoRelativo) => number) =>
    pontos.map((p, i) => `${i ? "L" : "M"}${x(p.mes)},${y(v(p))}`).join(" ");
  const grade = [min, 100, max].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <div className="space-y-3">
      <svg
        viewBox={`0 0 ${L} ${A}`}
        className="h-auto w-full"
        role="img"
        aria-label="Produção média antes e depois da entrega do equipamento"
      >
        {grade.map((v) => (
          <g key={v}>
            <line
              x1={MARGEM.e}
              x2={L - MARGEM.d}
              y1={y(v)}
              y2={y(v)}
              stroke="currentColor"
              strokeOpacity={v === 100 ? 0.35 : 0.12}
              strokeDasharray={v === 100 ? "4 4" : undefined}
            />
            <text
              x={MARGEM.e - 6}
              y={y(v) + 4}
              textAnchor="end"
              className="fill-muted-foreground text-[11px]"
            >
              {v}
            </text>
          </g>
        ))}
        <line
          x1={x(0)}
          x2={x(0)}
          y1={MARGEM.t}
          y2={A - MARGEM.b}
          stroke="var(--painel-chart-ambar)"
          strokeWidth={2}
        />
        <text
          x={x(0) + 6}
          y={MARGEM.t + 10}
          className="fill-foreground text-[11px] font-medium"
        >
          Entrega
        </text>
        <path
          d={linha((p) => p.indiceControle)}
          fill="none"
          stroke="var(--painel-chart-ardosia)"
          strokeWidth={2.5}
          strokeDasharray="6 4"
        />
        <path
          d={linha((p) => p.indice)}
          fill="none"
          stroke="var(--painel-chart-azul)"
          strokeWidth={2.5}
        />
        {[-12, -6, 6, 12].map((m) => (
          <text
            key={m}
            x={x(m)}
            y={A - 8}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            {m > 0 ? `+${m}` : m} m
          </text>
        ))}
      </svg>
      <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm text-muted-foreground">
        <li className="flex items-center gap-2">
          <span className="h-0.5 w-6 bg-[var(--painel-chart-azul)]" />
          Equipamento entregue
        </li>
        <li className="flex items-center gap-2">
          <span className="h-0 w-6 border-t-2 border-dashed border-[var(--painel-chart-ardosia)]" />
          Grupo de comparação
        </li>
      </ul>
    </div>
  );
}

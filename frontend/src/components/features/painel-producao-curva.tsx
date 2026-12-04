import type { PontoRelativo } from "@/lib/producao-impacto";

const L = 780;
const A = 300;
const MARGEM = { e: 44, d: 16, t: 28, b: 30 };
const MESES_EIXO = [-12, -9, -6, -3, 0, 3, 6, 9, 12];

/** Produção média por mês relativo à entrega (índice 100 = média dos 12 meses anteriores). */
export function PainelProducaoCurva({ pontos }: { pontos: PontoRelativo[] }) {
  if (pontos.length === 0)
    return (
      <p className="m-0 text-sm text-muted-foreground">
        Nenhum equipamento com 12 meses antes e depois da entrega neste recorte.
      </p>
    );
  const valores = pontos.flatMap((p) => [p.indice, p.indiceControle]);
  const min = Math.floor((Math.min(...valores, 100) - 5) / 20) * 20;
  const max = Math.ceil((Math.max(...valores, 100) + 5) / 20) * 20;
  const passo = max - min > 140 ? 40 : 20;
  const grade: number[] = [];
  for (let v = min; v <= max; v += passo) grade.push(v);
  const mesMin = pontos[0].mes;
  const mesMax = pontos[pontos.length - 1].mes;
  const x = (m: number) =>
    MARGEM.e + ((m - mesMin) / (mesMax - mesMin)) * (L - MARGEM.e - MARGEM.d);
  const y = (v: number) =>
    MARGEM.t + (1 - (v - min) / (max - min)) * (A - MARGEM.t - MARGEM.b);
  const linha = (v: (p: PontoRelativo) => number) =>
    pontos.map((p, i) => `${i ? "L" : "M"}${x(p.mes)},${y(v(p))}`).join(" ");

  const aposEntrega = pontos.filter((p) => p.mes >= 0);
  const area =
    aposEntrega
      .map((p, i) => `${i ? "L" : "M"}${x(p.mes)},${y(p.indice)}`)
      .join(" ") +
    " " +
    [...aposEntrega]
      .reverse()
      .map((p) => `L${x(p.mes)},${y(p.indiceControle)}`)
      .join(" ") +
    " Z";

  const naEntrega = pontos.find((p) => p.mes === 0);

  return (
    <div className="space-y-3">
      <svg
        viewBox={`0 0 ${L} ${A}`}
        className="h-auto w-full"
        role="img"
        aria-label="Produção média antes e depois da entrega do equipamento, com o grupo de comparação"
      >
        {grade.map((v) => (
          <g key={v}>
            <line
              x1={MARGEM.e}
              x2={L - MARGEM.d}
              y1={y(v)}
              y2={y(v)}
              stroke="currentColor"
              strokeOpacity={v === 100 ? 0.3 : 0.1}
              strokeWidth={v === 100 ? 1.5 : 1}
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
        <path d={area} className="fill-primary/10" />
        <line
          x1={x(0)}
          x2={x(0)}
          y1={MARGEM.t}
          y2={A - MARGEM.b}
          stroke="var(--painel-chart-ambar)"
          strokeWidth={2}
        />
        <text
          x={x(0)}
          y={MARGEM.t - 10}
          textAnchor="middle"
          className="fill-foreground text-xs font-medium"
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
        {naEntrega && (
          <circle
            cx={x(0)}
            cy={y(naEntrega.indice)}
            r={5.5}
            fill="var(--painel-chart-azul)"
            stroke="var(--card)"
            strokeWidth={2}
          />
        )}
        {MESES_EIXO.map((m) => (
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

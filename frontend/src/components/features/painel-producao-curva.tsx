import type { PontoRelativo } from "@/lib/producao-impacto";

const L = 780;
const A = 300;
const MARGEM = { e: 44, d: 150, t: 14, b: 30 };
const SEPARACAO_MIN = 15;
const MESES_EIXO = [-12, -9, -6, -3, 0, 3, 6, 9, 12];

const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
const sinal = (v: number) =>
  `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}`;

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

  // A entrega fica fora das duas janelas: o efeito é a média dos 12 meses seguintes.
  const depois = pontos.filter((p) => p.mes > 0);
  const variacaoEquipamento = media(depois.map((p) => p.indice)) - 100;
  const variacaoComparacao = media(depois.map((p) => p.indiceControle)) - 100;
  const efeito = variacaoEquipamento - variacaoComparacao;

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

  const fim = pontos[pontos.length - 1];
  const naEntrega = pontos.find((p) => p.mes === 0);
  // Rótulos no fim das linhas, afastados quando as duas terminam perto.
  let yEquip = y(fim.indice);
  let yComp = y(fim.indiceControle);
  if (Math.abs(yEquip - yComp) < SEPARACAO_MIN) {
    const centro = (yEquip + yComp) / 2;
    const metade = SEPARACAO_MIN / 2;
    yEquip = yEquip <= yComp ? centro - metade : centro + metade;
    yComp = yEquip <= centro ? centro + metade : centro - metade;
  }
  const xFim = x(fim.mes) + 8;
  const meioArea = x(9);
  const yMeioArea =
    (y(depois.find((p) => p.mes === 9)?.indice ?? fim.indice) +
      y(
        depois.find((p) => p.mes === 9)?.indiceControle ?? fim.indiceControle,
      )) /
    2;
  const halo = {
    paintOrder: "stroke",
    stroke: "var(--card)",
    strokeWidth: 4,
  } as const;

  return (
    <svg
      viewBox={`0 0 ${L} ${A}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Produção média antes e depois da entrega do equipamento. Efeito líquido de ${sinal(efeito)} pontos percentuais sobre o grupo de comparação.`}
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
      <text
        x={meioArea}
        y={yMeioArea + 4}
        textAnchor="middle"
        className="fill-foreground text-xs font-semibold"
        style={halo}
      >
        Efeito {sinal(efeito)} p.p.
      </text>
      <text
        x={xFim}
        y={yEquip + 4}
        className="fill-foreground text-xs font-medium"
      >
        Equipamento {sinal(variacaoEquipamento)}%
      </text>
      <text x={xFim} y={yComp + 4} className="fill-muted-foreground text-xs">
        Comparação {sinal(variacaoComparacao)}%
      </text>
    </svg>
  );
}

import type { PontoRelativo } from "@/lib/producao-resumo";

export const L = 780;
export const A = 300;
export const MARGEM = { e: 44, d: 16, t: 28, b: 30 };
const MESES_EIXO = [-12, -9, -6, -3, 0, 3, 6, 9, 12];

type Escala = (v: number) => number;

/** Faixas de antes e depois da entrega e a grade horizontal com os valores do eixo. */
export function CurvaFundo({
  x,
  y,
  grade,
  mesMax,
}: {
  x: Escala;
  y: Escala;
  grade: number[];
  mesMax: number;
}) {
  return (
    <>
      {[
        { de: -12, ate: -1, rotulo: "12 meses antes", fim: false },
        { de: 1, ate: mesMax, rotulo: `${mesMax} meses depois`, fim: true },
      ].map((f) => (
        <g key={f.rotulo}>
          <rect
            x={x(f.de)}
            y={MARGEM.t}
            width={x(f.ate) - x(f.de)}
            height={A - MARGEM.t - MARGEM.b}
            className="fill-muted/50"
          />
          <text
            x={f.fim ? x(0) + 34 : x(0) - 34}
            y={MARGEM.t - 10}
            textAnchor={f.fim ? "start" : "end"}
            className="fill-muted-foreground text-[11px]"
          >
            {f.rotulo}
          </text>
        </g>
      ))}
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
    </>
  );
}

/** Rótulos dos meses no eixo horizontal; o mês 0 mostra a data da entrega quando é única. */
export function CurvaEixoMeses({
  x,
  mesMax,
  entrega,
}: {
  x: Escala;
  mesMax: number;
  entrega: string | null;
}) {
  return (
    <>
      {MESES_EIXO.filter((m) => m <= mesMax).map((m) => (
        <text
          key={m}
          x={x(m)}
          y={A - 8}
          textAnchor="middle"
          className="fill-muted-foreground text-[11px]"
        >
          {m === 0 && entrega ? entrega : `${m > 0 ? `+${m}` : m} m`}
        </text>
      ))}
    </>
  );
}

const numero = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Valores do mês sob o cursor: estabelecimento, semelhantes e a diferença depois da entrega. */
export function CurvaTooltip({
  ponto,
  esquerdaPct,
  titulo,
}: {
  ponto: PontoRelativo;
  esquerdaPct: number;
  titulo: string;
}) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-1 z-10 w-48 rounded-md border bg-card p-2.5 text-xs shadow-md"
      style={{
        left: `${esquerdaPct}%`,
        transform: `translateX(${ponto.mes > 2 ? "calc(-100% - 12px)" : "12px"})`,
      }}
    >
      <p className="m-0 mb-1.5 font-semibold">{titulo}</p>
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">Estabelecimento</dt>
        <dd className="m-0 text-right font-medium">{numero(ponto.indice)}</dd>
        <dt className="text-muted-foreground">Estabelecimentos semelhantes</dt>
        <dd className="m-0 text-right font-medium">
          {numero(ponto.indiceControle)}
        </dd>
        {ponto.mes > 0 && (
          <>
            <dt className="text-muted-foreground">Diferença</dt>
            <dd className="m-0 text-right font-semibold text-primary">
              {ponto.indice - ponto.indiceControle > 0 ? "+" : ""}
              {numero(ponto.indice - ponto.indiceControle)}
            </dd>
          </>
        )}
      </dl>
    </div>
  );
}

/** Legenda das duas curvas. */
export function CurvaLegenda({
  rotuloEquipamento,
}: {
  rotuloEquipamento: string;
}) {
  return (
    <ul className="m-0 flex list-none flex-wrap justify-center gap-x-5 gap-y-1 p-0 text-sm text-muted-foreground">
      <li className="flex items-center gap-2">
        <span className="h-0.5 w-6 bg-[var(--painel-chart-azul)]" />
        {rotuloEquipamento}
      </li>
      <li className="flex items-center gap-2">
        <span className="h-0 w-6 border-t-2 border-dashed border-[var(--painel-chart-ardosia)]" />
        Estabelecimentos semelhantes
      </li>
    </ul>
  );
}

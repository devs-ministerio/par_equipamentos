import { useState, type PointerEvent } from "react";
import type { PontoRelativo } from "@/lib/producao-impacto";

const L = 780;
const A = 300;
const MARGEM = { e: 44, d: 16, t: 28, b: 30 };
const MESES_EIXO = [-12, -9, -6, -3, 0, 3, 6, 9, 12];

/** Produção média por mês relativo à entrega (índice 100 = média dos 12 meses anteriores). */
export function PainelProducaoCurva({
  pontos,
  entrega = null,
  rotuloEquipamento = "Estabelecimentos com entregas",
}: {
  pontos: PontoRelativo[];
  /** Data (`MM/AAAA`) quando há uma única entrega na curva; vira o rótulo do mês 0. */
  entrega?: string | null;
  /** Nome do estabelecimento quando o recorte tem só um; senão, o rótulo geral. */
  rotuloEquipamento?: string;
}) {
  const [mesAtivo, setMesAtivo] = useState<number | null>(null);
  if (pontos.length === 0)
    return (
      <p className="m-0 text-sm text-muted-foreground">
        Nenhum equipamento com 12 meses antes e o horizonte depois da entrega
        neste recorte.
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
  const ativo = pontos.find((p) => p.mes === mesAtivo) ?? null;
  const aoMover = (e: PointerEvent<SVGSVGElement>) => {
    const caixa = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - caixa.left) / caixa.width) * L;
    const mes = Math.round(
      mesMin +
        ((px - MARGEM.e) / (L - MARGEM.e - MARGEM.d)) * (mesMax - mesMin),
    );
    setMesAtivo(mes < mesMin || mes > mesMax ? null : mes);
  };
  const numero = (v: number) =>
    v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const tituloMes = (m: number) =>
    m === 0
      ? entrega
        ? `Entrega · ${entrega}`
        : "Mês da entrega"
      : `${m > 0 ? "+" : "−"}${Math.abs(m)} ${Math.abs(m) === 1 ? "mês" : "meses"}`;

  return (
    <div className="space-y-3">
      <div className="relative">
        <svg
          viewBox={`0 0 ${L} ${A}`}
          className="h-auto w-full touch-pan-y"
          onPointerMove={aoMover}
          onPointerLeave={() => setMesAtivo(null)}
          role="img"
          aria-label="Produção média antes e depois da entrega do equipamento, com os estabelecimentos semelhantes"
        >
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
          {ativo && (
            <g pointerEvents="none">
              <line
                x1={x(ativo.mes)}
                x2={x(ativo.mes)}
                y1={MARGEM.t}
                y2={A - MARGEM.b}
                stroke="currentColor"
                strokeOpacity={0.35}
                strokeDasharray="3 3"
              />
              {[
                [ativo.indiceControle, "var(--painel-chart-ardosia)"],
                [ativo.indice, "var(--painel-chart-azul)"],
              ].map(([v, cor]) => (
                <circle
                  key={cor as string}
                  cx={x(ativo.mes)}
                  cy={y(v as number)}
                  r={4.5}
                  fill={cor as string}
                  stroke="var(--card)"
                  strokeWidth={2}
                />
              ))}
            </g>
          )}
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
        </svg>
        {ativo && (
          <div
            role="status"
            className="pointer-events-none absolute top-1 z-10 w-48 rounded-md border bg-card p-2.5 text-xs shadow-md"
            style={{
              left: `${(x(ativo.mes) / L) * 100}%`,
              transform: `translateX(${ativo.mes > 2 ? "calc(-100% - 12px)" : "12px"})`,
            }}
          >
            <p className="m-0 mb-1.5 font-semibold">{tituloMes(ativo.mes)}</p>
            <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">Estabelecimento</dt>
              <dd className="m-0 text-right font-medium">
                {numero(ativo.indice)}
              </dd>
              <dt className="text-muted-foreground">
                Estabelecimentos semelhantes
              </dt>
              <dd className="m-0 text-right font-medium">
                {numero(ativo.indiceControle)}
              </dd>
              {ativo.mes > 0 && (
                <>
                  <dt className="text-muted-foreground">Diferença</dt>
                  <dd className="m-0 text-right font-semibold text-primary">
                    {ativo.indice - ativo.indiceControle > 0 ? "+" : ""}
                    {numero(ativo.indice - ativo.indiceControle)}
                  </dd>
                </>
              )}
            </dl>
          </div>
        )}
      </div>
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
    </div>
  );
}

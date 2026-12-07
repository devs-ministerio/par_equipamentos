import { useState, type PointerEvent } from "react";
import {
  CurvaEixoMeses,
  CurvaFundo,
  CurvaLegenda,
  CurvaTooltip,
} from "@/components/features/painel-producao-curva-detalhes";
import { A, L, MARGEM_CURVA as MARGEM } from "@/lib/producao-grafico";
import type { PontoRelativo } from "@/lib/producao-resumo";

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
          <CurvaFundo x={x} y={y} grade={grade} mesMax={mesMax} />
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
          <CurvaEixoMeses x={x} mesMax={mesMax} entrega={entrega} />
        </svg>
        {ativo && (
          <CurvaTooltip
            ponto={ativo}
            esquerdaPct={(x(ativo.mes) / L) * 100}
            titulo={tituloMes(ativo.mes)}
          />
        )}
      </div>
      <CurvaLegenda rotuloEquipamento={rotuloEquipamento} />
    </div>
  );
}

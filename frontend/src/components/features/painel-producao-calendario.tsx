import { useState, type PointerEvent } from "react";
import {
  CalendarioAnos,
  CalendarioGrade,
  CalendarioLegenda,
  CalendarioTooltip,
} from "@/components/features/painel-producao-calendario-detalhes";
import { CalendarioSerie } from "@/components/features/painel-producao-calendario-serie";
import { CORES, absoluto, deAbsoluto, mesAno } from "@/lib/producao-calendario";
import { A, L, MARGEM_CALENDARIO as M } from "@/lib/producao-grafico";
import type { CasoEspecial } from "@/lib/producao-recorte-tipos";

/** Produção mensal real no calendário, com entrega, parada e média anterior (retomada) ou início (serviço novo) sempre visíveis. */
export function PainelProducaoCalendario({ casos }: { casos: CasoEspecial[] }) {
  const exibidos = casos;
  const [mesAtivo, setMesAtivo] = useState<number | null>(null);
  const de = Math.min(...exibidos.map((c) => absoluto(c.serie.inicio)));
  const ate = Math.max(
    ...exibidos.map(
      (c) => absoluto(c.serie.inicio) + c.serie.mensal.length - 1,
    ),
  );
  const max =
    Math.max(
      1,
      ...exibidos.flatMap((c) => [
        ...c.serie.mensal,
        c.retomada?.mediaAntesParada ?? 0,
      ]),
    ) * 1.08;
  const x = (abs: number) => M.e + ((abs - de) / (ate - de)) * (L - M.e - M.d);
  const y = (v: number) => M.t + (1 - v / max) * (A - M.t - M.b);
  const grade = [0, 0.25, 0.5, 0.75, 1].map((f) => max * f);
  const anos: number[] = [];
  for (let a = de; a <= ate; a++) if (a % 12 === 0) anos.push(a);
  const aoMover = (ev: PointerEvent<SVGSVGElement>) => {
    const caixa = ev.currentTarget.getBoundingClientRect();
    const px = ((ev.clientX - caixa.left) / caixa.width) * L;
    const abs = Math.round(de + ((px - M.e) / (L - M.e - M.d)) * (ate - de));
    setMesAtivo(abs < de || abs > ate ? null : abs);
  };
  const linhasAtivas =
    mesAtivo === null
      ? []
      : exibidos.flatMap((c, k) => {
          const i = mesAtivo - absoluto(c.serie.inicio);
          if (i < 0 || i >= c.serie.mensal.length) return [];
          const r = c.retomada;
          const emParada =
            r !== null &&
            mesAtivo >= absoluto(r.ultimaProducao) + 1 &&
            mesAtivo < absoluto(r.ultimaProducao) + 1 + r.mesesParado;
          return [{ c, k, valor: c.serie.mensal[i], emParada }];
        });
  const doEntrega =
    mesAtivo !== null && exibidos.length === 1
      ? mesAtivo - absoluto(exibidos[0].serie.entrega)
      : null;
  const tituloMes =
    mesAtivo === null
      ? ""
      : `${mesAno(deAbsoluto(mesAtivo))}${
          doEntrega === null
            ? ""
            : doEntrega === 0
              ? " · Entrega"
              : ` · ${doEntrega > 0 ? "+" : "−"}${Math.abs(doEntrega)} ${Math.abs(doEntrega) === 1 ? "mês" : "meses"}`
        }`;
  return (
    <div className="space-y-3">
      <div className="relative">
        <svg
          viewBox={`0 0 ${L} ${A}`}
          className="h-auto w-full touch-pan-y"
          onPointerMove={aoMover}
          onPointerLeave={() => setMesAtivo(null)}
          role="img"
          aria-label="Produção mensal real do equipamento no calendário, com a data da entrega"
        >
          <CalendarioGrade y={y} grade={grade} />
          {exibidos.map((c, k) => (
            <CalendarioSerie key={c.serie.id} c={c} k={k} x={x} y={y} />
          ))}
          <CalendarioAnos x={x} anos={anos} />
          {mesAtivo !== null && (
            <g pointerEvents="none">
              <line
                x1={x(mesAtivo)}
                x2={x(mesAtivo)}
                y1={M.t}
                y2={A - M.b}
                stroke="currentColor"
                strokeOpacity={0.35}
                strokeDasharray="3 3"
              />
              {linhasAtivas.map(({ c, k, valor }) => (
                <circle
                  key={c.serie.id}
                  cx={x(mesAtivo)}
                  cy={y(valor)}
                  r={4.5}
                  fill={CORES[k % CORES.length]}
                  stroke="var(--card)"
                  strokeWidth={2}
                />
              ))}
            </g>
          )}
        </svg>
        {mesAtivo !== null && linhasAtivas.length > 0 && (
          <CalendarioTooltip
            esquerdaPct={(x(mesAtivo) / L) * 100}
            naMetadeEsquerda={x(mesAtivo) < L / 2}
            titulo={tituloMes}
            linhas={linhasAtivas}
            varios={exibidos.length > 1}
          />
        )}
      </div>
      <CalendarioLegenda exibidos={exibidos} />
    </div>
  );
}

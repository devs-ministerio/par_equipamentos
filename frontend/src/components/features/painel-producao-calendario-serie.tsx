import { CORES, absoluto, mesAno } from "@/lib/producao-calendario";
import { A, L, MARGEM_CALENDARIO as M } from "@/lib/producao-grafico";
import type { CasoEspecial } from "@/lib/producao-recorte-tipos";

/** Linha de um estabelecimento: produção mensal, entrega, parada (retomada) ou início (serviço novo). */
export function CalendarioSerie({
  c,
  k,
  x,
  y,
}: {
  c: CasoEspecial;
  k: number;
  x: (abs: number) => number;
  y: (v: number) => number;
}) {
  const cor = CORES[k % CORES.length];
  const ini = absoluto(c.serie.inicio);
  const e = absoluto(c.serie.entrega);
  const fim = ini + c.serie.mensal.length - 1;
  const r = c.retomada;
  const paradaDe = r ? absoluto(r.ultimaProducao) + 1 : 0;
  const paradaAte = paradaDe + (r?.mesesParado ?? 0) - 1;
  const iniProd = c.inicioProducao ? absoluto(c.inicioProducao.mes) : null;
  const mediaNovo =
    iniProd === null
      ? 0
      : c.serie.mensal.slice(iniProd - ini).reduce((a, b) => a + b, 0) /
        (fim - iniProd + 1);
  const caminho = c.serie.mensal
    .map((v, i) => `${i ? "L" : "M"}${x(ini + i)},${y(v)}`)
    .join(" ");
  return (
    <g>
      {r && (
        <>
          <rect
            x={x(paradaDe)}
            y={M.t}
            width={Math.max(0, x(paradaAte) - x(paradaDe))}
            height={A - M.t - M.b}
            fill={cor}
            fillOpacity={0.12}
          />
          <text
            x={(x(paradaDe) + x(paradaAte)) / 2}
            y={M.t + (A - M.t - M.b) * 0.34 - k * 44}
            textAnchor="middle"
            className="text-[11px] font-medium"
            fill={cor}
          >
            <tspan x={(x(paradaDe) + x(paradaAte)) / 2} dy="0">
              {`${r.mesesParado} meses com`}
            </tspan>
            <tspan x={(x(paradaDe) + x(paradaAte)) / 2} dy="14">
              produção
            </tspan>
            <tspan x={(x(paradaDe) + x(paradaAte)) / 2} dy="14">
              mínima ou nula
            </tspan>
          </text>
          <line
            x1={x(Math.max(ini, absoluto(r.ultimaProducao) - 11))}
            x2={L - M.d}
            y1={y(r.mediaAntesParada)}
            y2={y(r.mediaAntesParada)}
            stroke={cor}
            strokeDasharray="5 4"
            strokeWidth={1.5}
          />
        </>
      )}
      {!r && iniProd !== null && (
        <line
          x1={x(iniProd)}
          x2={L - M.d}
          y1={y(mediaNovo)}
          y2={y(mediaNovo)}
          stroke={cor}
          strokeDasharray="5 4"
          strokeWidth={1.5}
        />
      )}
      <path
        d={caminho}
        fill="none"
        stroke={cor}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      {!r && iniProd !== null && (
        <circle
          cx={x(iniProd)}
          cy={y(c.serie.mensal[iniProd - ini])}
          r={4}
          fill={cor}
        />
      )}
      <line
        x1={x(e)}
        x2={x(e)}
        y1={M.t - 6 - k * 12}
        y2={A - M.b}
        stroke={cor}
        strokeWidth={1.5}
        strokeDasharray="3 3"
      />
      <text
        x={x(e)}
        y={M.t - 9 - k * 12}
        textAnchor="middle"
        className="text-[11px] font-medium"
        fill={cor}
      >
        {`Entrega · ${mesAno(c.serie.entrega)}`}
      </text>
    </g>
  );
}

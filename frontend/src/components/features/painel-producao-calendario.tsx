import { useState, type PointerEvent } from "react";
import type { CasoEspecial } from "@/lib/producao-recorte-tipos";

const L = 780;
const A = 300;
const M = { e: 44, d: 16, t: 38, b: 30 };

const CORES = [
  "var(--painel-chart-azul)",
  "var(--painel-chart-magenta)",
  "var(--painel-chart-turquesa)",
  "var(--painel-chart-ambar)",
];

const mesAno = (aaaaMm: string) => aaaaMm.split("-").reverse().join("/");
const numero = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
/** Meses corridos desde 01/2000, para alinhar séries com início diferente. */
const absoluto = (aaaaMm: string) => {
  const [a, m] = aaaaMm.split("-").map(Number);
  return a * 12 + (m - 1);
};

/** `AAAA-MM` a partir dos meses corridos. */
const deAbsoluto = (abs: number) =>
  `${Math.floor(abs / 12)}-${String((abs % 12) + 1).padStart(2, "0")}`;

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
          {grade.map((v) => (
            <g key={v}>
              <line
                x1={M.e}
                x2={L - M.d}
                y1={y(v)}
                y2={y(v)}
                stroke="currentColor"
                strokeOpacity={0.1}
              />
              <text
                x={M.e - 6}
                y={y(v) + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[11px]"
              >
                {numero(v)}
              </text>
            </g>
          ))}
          {exibidos.map((c, k) => {
            const cor = CORES[k % CORES.length];
            const ini = absoluto(c.serie.inicio);
            const e = absoluto(c.serie.entrega);
            const fim = ini + c.serie.mensal.length - 1;
            const r = c.retomada;
            const paradaDe = r ? absoluto(r.ultimaProducao) + 1 : 0;
            const paradaAte = paradaDe + (r?.mesesParado ?? 0) - 1;
            const iniProd = c.inicioProducao
              ? absoluto(c.inicioProducao.mes)
              : null;
            const mediaNovo =
              iniProd === null
                ? 0
                : c.serie.mensal
                    .slice(iniProd - ini)
                    .reduce((a, b) => a + b, 0) /
                  (fim - iniProd + 1);
            const caminho = c.serie.mensal
              .map((v, i) => `${i ? "L" : "M"}${x(ini + i)},${y(v)}`)
              .join(" ");
            return (
              <g key={c.serie.id}>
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
          })}
          {anos.map((a) => (
            <text
              key={a}
              x={x(a)}
              y={A - 8}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {a / 12}
            </text>
          ))}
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
          <div
            role="status"
            className="pointer-events-none absolute top-1 z-10 w-52 rounded-md border bg-card p-2.5 text-xs shadow-md"
            style={{
              left: `${(x(mesAtivo) / L) * 100}%`,
              transform: `translateX(${x(mesAtivo) < L / 2 ? "12px" : "calc(-100% - 12px)"})`,
            }}
          >
            <p className="m-0 mb-1.5 font-semibold">{tituloMes}</p>
            <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
              {linhasAtivas.map(({ c, valor, emParada }) => (
                <div key={c.serie.id} className="contents">
                  <dt className="text-muted-foreground">
                    {exibidos.length > 1
                      ? `${c.serie.estabelecimento ?? "Estabelecimento"} · ${c.serie.familia}`
                      : "Produção"}
                  </dt>
                  <dd className="m-0 text-right font-medium">
                    {valor === 0 && emParada ? "Parada" : numero(valor)}
                  </dd>
                  {c.retomada && (
                    <>
                      <dt className="text-muted-foreground">Média anterior</dt>
                      <dd className="m-0 text-right font-medium">
                        {numero(c.retomada.mediaAntesParada)}
                      </dd>
                    </>
                  )}
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
      <ul className="m-0 flex list-none flex-wrap justify-center gap-x-5 gap-y-1 p-0 text-sm">
        {exibidos.map((c, k) => (
          <li key={c.serie.id} className="flex items-center gap-2">
            <span
              className="h-0.5 w-6 shrink-0"
              style={{ backgroundColor: CORES[k % CORES.length] }}
            />
            <span>
              <span className="font-medium">
                {c.serie.estabelecimento ?? "Estabelecimento"}
                {exibidos.length > 1 ? ` · ${c.serie.familia}` : ""}
                {` (${c.serie.cnes})`}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

import { useState } from "react";
import type { CasoEspecial } from "@/lib/producao-recorte";
import { cn } from "@/lib/utils";

const L = 780;
const A = 300;
const M = { e: 44, d: 16, t: 38, b: 30 };
/** Acima disso, um seletor escolhe o equipamento e o gráfico mostra um só. */
const MAX_LINHAS = 4;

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
const nome = (c: CasoEspecial) =>
  `${c.serie.estabelecimento ?? "Estabelecimento"} · ${c.serie.familia}`;

function descricao(c: CasoEspecial): string {
  const r = c.retomada;
  if (r) {
    return `parou ${r.mesesParado} meses (última produção em ${mesAno(r.ultimaProducao)}) · média anterior ${numero(r.mediaAntesParada)} por mês`;
  }
  const ini = c.inicioProducao;
  if (!ini) return "sem produção desde a entrega";
  const quando =
    ini.defasagem > 0
      ? ` (${ini.defasagem} meses depois da entrega)`
      : ini.defasagem < 0
        ? ` (${-ini.defasagem} meses antes da entrega)`
        : " (no mês da entrega)";
  return `produção começou em ${mesAno(ini.mes)}${quando}`;
}

/** Produção mensal real no calendário, com entrega, parada e média anterior (retomada) ou início (serviço novo) sempre visíveis. */
export function PainelProducaoCalendario({ casos }: { casos: CasoEspecial[] }) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const seletor = casos.length > MAX_LINHAS;
  const exibidos = seletor
    ? casos.filter((c) => c.serie.id === (escolhido ?? casos[0].serie.id))
    : casos;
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
  return (
    <div className="space-y-3">
      {seletor && (
        <div
          role="group"
          aria-label="Equipamento"
          className="flex flex-wrap gap-2 text-sm"
        >
          {casos.map((c) => (
            <button
              key={c.serie.id}
              type="button"
              aria-pressed={exibidos[0].serie.id === c.serie.id}
              onClick={() => setEscolhido(c.serie.id)}
              className={cn(
                "rounded-full border px-3 py-1 transition-colors",
                exibidos[0].serie.id === c.serie.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:bg-muted",
              )}
            >
              {`${nome(c)} · ${mesAno(c.serie.entrega)}`}
            </button>
          ))}
        </div>
      )}
      <svg
        viewBox={`0 0 ${L} ${A}`}
        className="h-auto w-full"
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
              : c.serie.mensal.slice(iniProd - ini).reduce((a, b) => a + b, 0) /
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
                    y={A - M.b - 8 - k * 13}
                    textAnchor="middle"
                    className="text-[11px] font-medium"
                    fill={cor}
                  >
                    {`${r.mesesParado} meses sem produção`}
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
      </svg>
      <ul className="m-0 grid list-none gap-1.5 p-0 text-sm">
        {exibidos.map((c, k) => (
          <li key={c.serie.id} className="flex items-start gap-2">
            <span
              className="mt-2 h-0.5 w-6 shrink-0"
              style={{ backgroundColor: CORES[k % CORES.length] }}
            />
            <span>
              <span className="font-medium">{nome(c)}</span>
              <span className="text-muted-foreground">{` · ${descricao(c)}`}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

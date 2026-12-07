import type { CasoEspecial } from "@/lib/producao-recorte";

const L = 420;
const A = 170;
const M = { e: 30, d: 8, t: 22, b: 22 };

const mesAno = (aaaaMm: string) => aaaaMm.split("-").reverse().join("/");
const numero = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const indiceDoMes = (inicio: string, aaaaMm: string) => {
  const [a0, m0] = inicio.split("-").map(Number);
  const [a, m] = aaaaMm.split("-").map(Number);
  return (a - a0) * 12 + (m - m0);
};

/** Produção mensal real de um caso fora da curva média, com a entrega e a parada ou o início marcados. */
export function PainelProducaoCasoEspecial({ caso }: { caso: CasoEspecial }) {
  const { serie: s, retomada: r } = caso;
  const n = s.mensal.length;
  const e = indiceDoMes(s.inicio, s.entrega);
  const ini = caso.inicioProducao;
  const iniIdx = ini ? indiceDoMes(s.inicio, ini.mes) : null;
  const referencia = r
    ? r.mediaAntesParada
    : iniIdx !== null
      ? s.mensal.slice(iniIdx).reduce((a, b) => a + b, 0) / (n - iniIdx)
      : 0;
  const max = Math.max(...s.mensal, referencia, 1) * 1.1;
  const x = (i: number) => M.e + (i / Math.max(1, n - 1)) * (L - M.e - M.d);
  const y = (v: number) => M.t + (1 - v / max) * (A - M.t - M.b);
  const linha = s.mensal
    .map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`)
    .join(" ");
  const paradaDe = r ? indiceDoMes(s.inicio, r.ultimaProducao) + 1 : 0;
  const paradaAte = r ? paradaDe + r.mesesParado : 0;
  const [a0, m0] = s.inicio.split("-").map(Number);
  const janeiros = Array.from({ length: n }, (_, i) => i).filter(
    (i) => (m0 - 1 + i) % 12 === 0,
  );
  const titulo = `${s.estabelecimento ?? "Estabelecimento"} · ${s.familia}`;
  const legenda = r
    ? `Retomada · ${r.mesesParado} meses sem produção (última em ${mesAno(r.ultimaProducao)}) · média anterior ${numero(r.mediaAntesParada)} por mês`
    : ini
      ? `Serviço novo · produção começou em ${mesAno(ini.mes)}${ini.defasagem > 0 ? ` (${ini.defasagem} meses depois da entrega)` : ini.defasagem < 0 ? ` (${-ini.defasagem} meses antes da entrega)` : ""}`
      : "Serviço novo · sem produção desde a entrega";
  return (
    <figure className="m-0 space-y-1 rounded-lg border bg-card p-3">
      <figcaption className="text-sm font-medium">{titulo}</figcaption>
      <svg
        viewBox={`0 0 ${L} ${A}`}
        className="h-auto w-full"
        role="img"
        aria-label={`${titulo}: ${legenda}`}
      >
        {r && (
          <>
            <rect
              x={x(paradaDe)}
              y={M.t}
              width={Math.max(0, x(Math.min(paradaAte, n - 1)) - x(paradaDe))}
              height={A - M.t - M.b}
              className="fill-muted/70"
            />
            <text
              x={(x(paradaDe) + x(Math.min(paradaAte, n - 1))) / 2}
              y={A - M.b - 6}
              textAnchor="middle"
              className="fill-muted-foreground text-[10px]"
            >
              {`${r.mesesParado} meses sem produção`}
            </text>
          </>
        )}
        {referencia > 0 && (
          <line
            x1={r ? M.e : iniIdx !== null ? x(iniIdx) : M.e}
            x2={L - M.d}
            y1={y(referencia)}
            y2={y(referencia)}
            stroke="var(--painel-chart-ardosia)"
            strokeDasharray="4 3"
            strokeWidth={1.5}
          />
        )}
        <path
          d={linha}
          fill="none"
          stroke="var(--painel-chart-azul)"
          strokeWidth={1.8}
        />
        <line
          x1={x(e)}
          x2={x(e)}
          y1={M.t - 4}
          y2={A - M.b}
          stroke="var(--painel-chart-magenta)"
          strokeWidth={1.5}
          strokeDasharray="3 3"
        />
        <text
          x={x(e)}
          y={M.t - 8}
          textAnchor="middle"
          className="fill-foreground text-[10px] font-medium"
        >
          {`Entrega · ${mesAno(s.entrega)}`}
        </text>
        {iniIdx !== null && !r && (
          <circle
            cx={x(iniIdx)}
            cy={y(s.mensal[iniIdx])}
            r={3.5}
            fill="var(--painel-chart-azul)"
          />
        )}
        {[0, 0.5, 1].map((f) => (
          <text
            key={f}
            x={M.e - 4}
            y={y(max * f) + 3}
            textAnchor="end"
            className="fill-muted-foreground text-[9px]"
          >
            {numero(max * f)}
          </text>
        ))}
        {janeiros.map((i) => (
          <text
            key={i}
            x={x(i)}
            y={A - 6}
            textAnchor="middle"
            className="fill-muted-foreground text-[9px]"
          >
            {a0 + Math.floor((m0 - 1 + i) / 12)}
          </text>
        ))}
      </svg>
      <p className="m-0 text-xs text-muted-foreground">{legenda}</p>
    </figure>
  );
}

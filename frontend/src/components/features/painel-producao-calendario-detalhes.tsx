import { CORES, numero } from "@/lib/producao-calendario";
import { A, L, MARGEM_CALENDARIO as M } from "@/lib/producao-grafico";
import type { CasoEspecial } from "@/lib/producao-recorte-tipos";

type Escala = (v: number) => number;

export interface LinhaAtiva {
  c: CasoEspecial;
  k: number;
  valor: number;
  emParada: boolean;
}

/** Linhas horizontais da grade com os valores do eixo vertical. */
export function CalendarioGrade({ y, grade }: { y: Escala; grade: number[] }) {
  return (
    <>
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
    </>
  );
}

/** Rótulos dos anos no eixo horizontal. */
export function CalendarioAnos({ x, anos }: { x: Escala; anos: number[] }) {
  return (
    <>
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
    </>
  );
}

/** Valores do mês sob o cursor, por estabelecimento. */
export function CalendarioTooltip({
  esquerdaPct,
  naMetadeEsquerda,
  titulo,
  linhas,
  varios,
}: {
  esquerdaPct: number;
  naMetadeEsquerda: boolean;
  titulo: string;
  linhas: LinhaAtiva[];
  varios: boolean;
}) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-1 z-10 w-52 rounded-md border bg-card p-2.5 text-xs shadow-md"
      style={{
        left: `${esquerdaPct}%`,
        transform: `translateX(${naMetadeEsquerda ? "12px" : "calc(-100% - 12px)"})`,
      }}
    >
      <p className="m-0 mb-1.5 font-semibold">{titulo}</p>
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
        {linhas.map(({ c, valor, emParada }) => (
          <div key={c.serie.id} className="contents">
            <dt className="text-muted-foreground">
              {varios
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
  );
}

/** Legenda: cor, nome do estabelecimento e CNES. */
export function CalendarioLegenda({ exibidos }: { exibidos: CasoEspecial[] }) {
  return (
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
  );
}

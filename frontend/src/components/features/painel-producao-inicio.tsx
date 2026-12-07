import { LIMITE_INICIO_TARDIO, inicioDaProducao } from "@/lib/producao-impacto";

type Inicio = ReturnType<typeof inicioDaProducao>;

/** Primeiro mês com produção; sinaliza quando veio tarde depois da entrega. */
export function InicioProducao({ inicio }: { inicio: Inicio }) {
  if (!inicio) return <>—</>;
  const [ano, mes] = inicio.mes.split("-");
  const tardio = inicio.defasagem >= LIMITE_INICIO_TARDIO;
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
      <span className="tabular-nums">{`${mes}/${ano}`}</span>
      {tardio && (
        <span
          title={`Primeira produção ${inicio.defasagem} meses depois da entrega`}
          className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-medium"
        >
          {`${inicio.defasagem} meses depois`}
        </span>
      )}
    </span>
  );
}

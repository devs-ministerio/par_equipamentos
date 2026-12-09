import { CalendarRange } from "lucide-react";
import type { Controle } from "@/components/common/controles-filtro";
import { CampoSelect } from "./painel-gestao-filtros-campos";
import { OPCOES_REFERENCIA_GESTAO } from "@/lib/referencia-periodo-painel";
import type {
  FiltrosRelatorio,
  OpcoesRelatorio,
} from "./relatorio-filtros-controles";

/** Controle "Período": referência (as mesmas do Painel de gestão) e intervalo de anos. */
export function periodoRelatorio(
  f: FiltrosRelatorio,
  o: OpcoesRelatorio,
): Controle {
  return {
    rotulo: "Período",
    icone: CalendarRange,
    ativo: !!(f.anoInicio || f.anoFim || f.referencia !== "ano_instrumento"),
    conteudo: () => (
      <>
        <CampoSelect
          rotulo="Referência"
          value={f.referencia}
          onChange={(e) =>
            f.setReferencia(e.target.value as typeof f.referencia)
          }
        >
          {OPCOES_REFERENCIA_GESTAO.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </CampoSelect>
        <div className="grid grid-cols-2 gap-2">
          <CampoSelect
            rotulo="Ano inicial"
            value={f.anoInicio ?? ""}
            onChange={(e) => f.setAnoInicio(e.target.value || null)}
          >
            <option value="">Sem início</option>
            {o.ano
              .filter(
                ({ value }) => !f.anoFim || Number(value) <= Number(f.anoFim),
              )
              .map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
          </CampoSelect>
          <CampoSelect
            rotulo="Ano final"
            value={f.anoFim ?? ""}
            onChange={(e) => f.setAnoFim(e.target.value || null)}
          >
            <option value="">Sem fim</option>
            {o.ano
              .filter(
                ({ value }) =>
                  !f.anoInicio || Number(value) >= Number(f.anoInicio),
              )
              .map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
          </CampoSelect>
        </div>
      </>
    ),
  };
}

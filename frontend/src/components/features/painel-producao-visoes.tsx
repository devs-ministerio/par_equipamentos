import { useState } from "react";
import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import { PainelProducaoCalendario } from "@/components/features/painel-producao-calendario";
import { PainelProducaoCurva } from "@/components/features/painel-producao-curva";
import {
  curvaRelativa,
  dataUnicaDaEntrega,
  type Horizonte,
  type ImpactoInstrumento,
} from "@/lib/producao-impacto";
import type { CasoEspecial } from "@/lib/producao-recorte";
import { cn } from "@/lib/utils";

type Visao = "regular" | "retomada" | "servico_novo";

const soma = (xs: { quantidade: number }[]) =>
  xs.reduce((t, x) => t + x.quantidade, 0);

/** Produção antes e depois da entrega: curva média dos regulares ou gráficos reais de retomada e serviço novo; só aparece a visão com casos. */
export function PainelProducaoVisoes({
  itens,
  especiais,
  horizonte,
  rotuloEquipamento,
  localFiltrado,
}: {
  itens: ImpactoInstrumento[];
  especiais: CasoEspecial[];
  horizonte: Horizonte;
  rotuloEquipamento: string;
  /** Há filtro de estabelecimento ou município: libera os gráficos de retomada e serviço novo. */
  localFiltrado: boolean;
}) {
  const [escolhida, setEscolhida] = useState<Visao>("regular");
  const regulares = itens.filter(
    (i) => i.efeito !== null && i.mediaAntes > 0 && !i.retomada,
  );
  const retomadas = especiais.filter((c) => c.tipo === "retomada");
  const novos = especiais.filter((c) => c.tipo === "servico_novo");
  const visoes = (
    [
      ["regular", "Regular", soma(regulares.map((i) => i.serie))],
      ["retomada", "Retomada após parada", soma(retomadas.map((c) => c.serie))],
      ["servico_novo", "Serviço novo", soma(novos.map((c) => c.serie))],
    ] as const
  ).filter(([, , n]) => n > 0);
  const atual = visoes.find(([v]) => v === escolhida)?.[0] ?? visoes[0]?.[0];
  const casos = atual === "retomada" ? retomadas : novos;
  return (
    <PainelCartao titulo="Produção antes e depois da entrega">
      {visoes.length > 1 && (
        <div
          role="group"
          aria-label="Tipo de equipamento"
          className="mb-3 flex flex-wrap gap-2 text-sm"
        >
          {visoes.map(([v, rotulo, n]) => (
            <button
              key={v}
              type="button"
              aria-pressed={atual === v}
              onClick={() => setEscolhida(v)}
              className={cn(
                "rounded-full border px-3 py-1 transition-colors",
                atual === v
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:bg-muted",
                v !== "regular" &&
                  !localFiltrado &&
                  atual !== v &&
                  "opacity-60",
              )}
            >
              {`${rotulo} (${n})`}
            </button>
          ))}
        </div>
      )}
      {atual === "regular" || atual === undefined ? (
        <PainelProducaoCurva
          pontos={curvaRelativa(itens, horizonte)}
          entrega={dataUnicaDaEntrega(itens)}
          rotuloEquipamento={rotuloEquipamento}
        />
      ) : localFiltrado ? (
        <PainelProducaoCalendario casos={casos} />
      ) : (
        <p className="m-0 py-10 text-center text-sm text-muted-foreground">
          Filtre por estabelecimento ou município para ver o gráfico.
        </p>
      )}
    </PainelCartao>
  );
}

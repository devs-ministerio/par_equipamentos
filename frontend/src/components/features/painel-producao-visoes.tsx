import { useState } from "react";
import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import { PainelProducaoListaCasos } from "@/components/features/painel-producao-lista-casos";
import { PainelProducaoCalendario } from "@/components/features/painel-producao-calendario";
import { PainelProducaoCurva } from "@/components/features/painel-producao-curva";
import {
  curvaRelativa,
  dataUnicaDaEntrega,
  type Horizonte,
  type ImpactoInstrumento,
} from "@/lib/producao-impacto";
import { PainelProducaoListaSemProducao } from "@/components/features/painel-producao-lista-sem-producao";
import type { CasoEspecial, EntregaSemProducao } from "@/lib/producao-recorte";
import { cn } from "@/lib/utils";

type Visao = "regular" | "retomada" | "servico_novo" | "sem_producao";

const soma = (xs: { quantidade: number }[]) =>
  xs.reduce((t, x) => t + x.quantidade, 0);

/** Produção antes e depois da entrega: curva média dos regulares ou gráficos reais de retomada e serviço novo; só aparece a visão com casos. */
export function PainelProducaoVisoes({
  itens,
  especiais,
  semProducao,
  horizonte,
  rotuloEquipamento,
  cnesFiltrado,
  onFiltrarCnes,
}: {
  itens: ImpactoInstrumento[];
  especiais: CasoEspecial[];
  semProducao: EntregaSemProducao[];
  horizonte: Horizonte;
  rotuloEquipamento: string;
  cnesFiltrado: string | null;
  onFiltrarCnes: (cnes: string | null) => void;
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
      ["sem_producao", "Sem produção", soma(semProducao)],
    ] as const
  ).filter(([, , n]) => n > 0);
  const atual = visoes.find(([v]) => v === escolhida)?.[0] ?? visoes[0]?.[0];
  const todos = atual === "retomada" ? retomadas : novos;
  const doCnes = cnesFiltrado
    ? todos.filter((c) => c.serie.cnes === cnesFiltrado)
    : [];
  const exibidos = doCnes.length ? doCnes : todos.length === 1 ? todos : [];
  const voltar =
    (atual === "retomada" || atual === "servico_novo") && cnesFiltrado ? (
      <button
        type="button"
        onClick={() => onFiltrarCnes(null)}
        className="text-sm text-primary underline-offset-4 hover:underline"
      >
        ← Voltar à lista
      </button>
    ) : undefined;
  return (
    <PainelCartao titulo="Produção antes e depois da entrega" apoio={voltar}>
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
              onClick={() => {
                setEscolhida(v);
                onFiltrarCnes(null);
              }}
              className={cn(
                "rounded-full border px-3 py-1 transition-colors",
                atual === v
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:bg-muted",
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
      ) : atual === "sem_producao" ? (
        <PainelProducaoListaSemProducao itens={semProducao} />
      ) : exibidos.length ? (
        <PainelProducaoCalendario casos={exibidos} />
      ) : (
        <PainelProducaoListaCasos
          casos={todos}
          onEscolher={(id) =>
            onFiltrarCnes(
              todos.find((c) => c.serie.id === id)?.serie.cnes ?? null,
            )
          }
        />
      )}
    </PainelCartao>
  );
}

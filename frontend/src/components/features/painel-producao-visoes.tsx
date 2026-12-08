import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import { PainelProducaoListaCasos } from "@/components/features/painel-producao-lista-casos";
import { PainelProducaoCalendario } from "@/components/features/painel-producao-calendario";
import { PainelProducaoCurva } from "@/components/features/painel-producao-curva";
import { curvaRelativa, dataUnicaDaEntrega } from "@/lib/producao-resumo";
import { type Horizonte } from "@/lib/producao-janelas";
import { type ImpactoInstrumento } from "@/lib/producao-impacto";
import { PainelProducaoListaSemProducao } from "@/components/features/painel-producao-lista-sem-producao";
import type {
  CasoEspecial,
  EntregaSemProducao,
} from "@/lib/producao-recorte-tipos";
import type { Visao } from "@/lib/producao-visoes";
import { cn } from "@/lib/utils";

/** Produção antes e depois da entrega: curva média dos regulares ou gráficos reais de retomada e serviço novo; só aparece a visão com casos. */
export function PainelProducaoVisoes({
  itens,
  especiais,
  semProducao,
  horizonte,
  rotuloEquipamento,
  abas,
  atual,
  onEscolherVisao,
  cnesFiltrado,
  onFiltrarCnes,
}: {
  itens: ImpactoInstrumento[];
  especiais: CasoEspecial[];
  semProducao: EntregaSemProducao[];
  horizonte: Horizonte;
  rotuloEquipamento: string;
  /** Abas do recorte sem filtro de equipamento, com a contagem do recorte atual. */
  abas: Array<[Visao, string, number]>;
  atual: Visao | undefined;
  onEscolherVisao: (v: Visao) => void;
  cnesFiltrado: string | null;
  onFiltrarCnes: (cnes: string | null) => void;
}) {
  const retomadas = especiais.filter((c) => c.tipo === "retomada");
  const novos = especiais.filter((c) => c.tipo === "servico_novo");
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
      {abas.length > 0 && (
        <div
          role="group"
          aria-label="Tipo de equipamento"
          className="mb-3 flex flex-wrap gap-2 text-sm"
        >
          {abas.map(([v, rotulo, n]) => (
            <button
              key={v}
              type="button"
              aria-pressed={atual === v}
              onClick={() => {
                onEscolherVisao(v);
                onFiltrarCnes(null);
              }}
              className={cn(
                "rounded-full border px-3 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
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
      {(abas.find(([v]) => v === atual)?.[2] ?? 0) === 0 ? (
        <p className="m-0 py-10 text-center text-sm text-muted-foreground">
          {abas.length === 0
            ? "Nenhum equipamento entregue em operação neste recorte."
            : "Nenhum equipamento deste tipo no recorte."}
        </p>
      ) : atual === "regular" || atual === undefined ? (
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

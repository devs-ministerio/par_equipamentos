import { cn } from "@/lib/utils";
import type { CriterioPareamento } from "@/lib/producao-impacto";
import { HORIZONTES, type Horizonte } from "@/lib/producao-janelas";

const CRITERIOS = [
  ["producao", "Estabelecimento com produção similar"],
  [
    "producao_habilitacao_uf",
    "Produção similar, mesmo tipo de habilitação e mesmo estado",
  ],
] as const;

function Chip({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        ativo
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/** Critério de comparação e horizonte (meses depois da entrega) da seção Produção. */
export function PainelProducaoControles({
  criterio,
  onCriterio,
  horizonte,
  onHorizonte,
}: {
  criterio: CriterioPareamento;
  onCriterio: (c: CriterioPareamento) => void;
  horizonte: Horizonte;
  onHorizonte: (h: Horizonte) => void;
}) {
  return (
    <>
      <div
        role="group"
        aria-label="Comparar com"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="text-muted-foreground">Comparar com</span>
        {CRITERIOS.map(([valor, rotulo]) => (
          <Chip
            key={valor}
            ativo={criterio === valor}
            onClick={() => onCriterio(valor)}
          >
            {rotulo}
          </Chip>
        ))}
      </div>
      <div
        role="group"
        aria-label="Meses depois da entrega"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="text-muted-foreground">Depois da entrega</span>
        {HORIZONTES.map((h) => (
          <Chip key={h} ativo={horizonte === h} onClick={() => onHorizonte(h)}>
            {h} meses
          </Chip>
        ))}
      </div>
    </>
  );
}

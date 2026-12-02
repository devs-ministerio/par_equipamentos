import { useState } from "react";
import { Check, ChevronDown, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface Tecnico {
  id: number;
  nome: string;
  ufs: string[];
}

function Opcao({
  ativa,
  titulo,
  detalhe,
  onEscolher,
}: {
  ativa: boolean;
  titulo: string;
  detalhe?: string;
  onEscolher: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={ativa}
      onClick={onEscolher}
      className={cn(
        "flex w-full cursor-pointer items-start gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent/60",
        ativa && "bg-secondary text-primary",
      )}
    >
      <Check
        aria-hidden="true"
        className={cn("mt-0.5 size-4 shrink-0", !ativa && "invisible")}
      />
      <span className="min-w-0">
        <span className={cn("block truncate", ativa && "font-semibold")}>
          {titulo}
        </span>
        {detalhe && (
          <span className="block text-xs text-muted-foreground">{detalhe}</span>
        )}
      </span>
    </button>
  );
}

/** Escolha do colaborador (gestor/admin): lista com nome e UFs em linhas próprias. */
export function SeletorColaboradorPainel({
  tecnicos,
  colaboradorId,
  onSelecionar,
}: {
  tecnicos: Tecnico[];
  colaboradorId: number | undefined;
  onSelecionar: (id: number | undefined) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const nomeSelecionado =
    tecnicos.find((t) => t.id === colaboradorId)?.nome ??
    "Todos os colaboradores";
  const escolher = (id: number | undefined) => {
    onSelecionar(id);
    setAberto(false);
  };
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          aria-label="Colaborador"
          aria-haspopup="listbox"
          className="mt-0.5 w-full cursor-pointer"
        >
          <Users aria-hidden="true" />
          <span className="truncate">{nomeSelecionado}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        role="listbox"
        className="max-h-80 w-80 overflow-y-auto p-1.5"
      >
        <Opcao
          ativa={colaboradorId === undefined}
          titulo="Todos os colaboradores"
          onEscolher={() => escolher(undefined)}
        />
        {tecnicos.map((t) => (
          <Opcao
            key={t.id}
            ativa={t.id === colaboradorId}
            titulo={t.nome}
            detalhe={
              t.ufs.length > 0 ? t.ufs.join(", ") : "Sem região definida"
            }
            onEscolher={() => escolher(t.id)}
          />
        ))}
      </PopoverContent>
    </Popover>
  );
}

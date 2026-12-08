import { useMemo } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CasoEspecial } from "@/lib/producao-recorte-tipos";

/** Lista de casos para escolher qual gráfico ver . */
export function PainelProducaoListaCasos({
  casos,
  onEscolher,
}: {
  casos: CasoEspecial[];
  onEscolher: (id: string) => void;
}) {
  const linhas = useMemo(() => {
    return [...casos].sort(
      (a, b) =>
        a.serie.uf.localeCompare(b.serie.uf) ||
        (a.serie.estabelecimento ?? "").localeCompare(
          b.serie.estabelecimento ?? "",
        ) ||
        a.serie.entrega.localeCompare(b.serie.entrega),
    );
  }, [casos]);
  return (
    <div className="space-y-3">
      <div className="max-h-96 overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>CNES</TableHead>
              <TableHead>Estabelecimento</TableHead>
              <TableHead>Município</TableHead>
              <TableHead>UF</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map((c) => (
              <TableRow
                key={c.serie.id}
                tabIndex={0}
                role="button"
                aria-label={`Ver gráfico: ${c.serie.estabelecimento ?? c.serie.cnes}, ${c.serie.familia}`}
                onClick={() => onEscolher(c.serie.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onEscolher(c.serie.id);
                  }
                }}
                className="cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <TableCell className="tabular-nums">{c.serie.cnes}</TableCell>
                <TableCell className="whitespace-normal">
                  {c.serie.estabelecimento ?? "—"}
                </TableCell>
                <TableCell className="whitespace-normal">
                  {c.serie.municipio ?? "—"}
                </TableCell>
                <TableCell>{c.serie.uf}</TableCell>
              </TableRow>
            ))}
            {linhas.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-center text-muted-foreground"
                >
                  Nenhum caso encontrado.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

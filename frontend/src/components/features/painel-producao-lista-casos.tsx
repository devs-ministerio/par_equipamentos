import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CasoEspecial } from "@/lib/producao-recorte";

const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Lista de casos para escolher qual gráfico ver quando não há filtro de estabelecimento ou município. */
export function PainelProducaoListaCasos({
  casos,
  onEscolher,
}: {
  casos: CasoEspecial[];
  onEscolher: (id: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const linhas = useMemo(() => {
    const termo = semAcento(busca.trim());
    return casos
      .filter(
        (c) =>
          !termo ||
          semAcento(
            `${c.serie.cnes} ${c.serie.estabelecimento ?? ""} ${c.serie.municipio ?? ""}`,
          ).includes(termo),
      )
      .sort(
        (a, b) =>
          a.serie.uf.localeCompare(b.serie.uf) ||
          (a.serie.estabelecimento ?? "").localeCompare(
            b.serie.estabelecimento ?? "",
          ) ||
          a.serie.entrega.localeCompare(b.serie.entrega),
      );
  }, [casos, busca]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm text-muted-foreground">
          Escolha um estabelecimento para ver o gráfico.
        </p>
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por CNES, estabelecimento ou município"
          aria-label="Buscar caso"
          className="max-w-sm"
        />
      </div>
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
                className="cursor-pointer"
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

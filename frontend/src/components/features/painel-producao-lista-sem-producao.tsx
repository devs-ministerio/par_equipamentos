import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EntregaSemProducao } from "@/lib/producao-recorte-tipos";

/** Lista simples, sem seleção, das entregas em operação sem produção no estabelecimento. */
export function PainelProducaoListaSemProducao({
  itens,
}: {
  itens: EntregaSemProducao[];
}) {
  return (
    <div className="max-h-96 overflow-y-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Instrumento</TableHead>
            <TableHead>CNES</TableHead>
            <TableHead>Estabelecimento</TableHead>
            <TableHead>UF</TableHead>
            <TableHead>Equipamento</TableHead>
            <TableHead>Entrega</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {itens.map((i) => (
            <TableRow key={`${i.id}-${i.motivo}`}>
              <TableCell className="tabular-nums">{i.instrumento}</TableCell>
              <TableCell className="tabular-nums">{i.cnes}</TableCell>
              <TableCell className="whitespace-normal">
                {i.estabelecimento ?? "—"}
              </TableCell>
              <TableCell>{i.uf}</TableCell>
              <TableCell>
                {i.familia}
                {i.quantidade > 1 ? ` (${i.quantidade} un.)` : ""}
              </TableCell>
              <TableCell className="tabular-nums">
                {i.entrega.split("-").reverse().join("/")}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

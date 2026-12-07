import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { InicioProducao } from "@/components/features/painel-producao-inicio";
import { ROTULO_MOTIVO, type EntregaSemProducao } from "@/lib/producao-recorte";

/** Equipamentos entregues em operação cujo estabelecimento não mostra produção. */
export function PainelProducaoSemProducao({
  itens,
}: {
  itens: EntregaSemProducao[];
}) {
  if (itens.length === 0) return null;
  return (
    <PainelCartao
      titulo="Entregues sem produção"
      apoio={`${itens.length} no recorte`}
    >
      <div className="max-h-72 overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Instrumento</TableHead>
              <TableHead>CNES</TableHead>
              <TableHead>Estabelecimento</TableHead>
              <TableHead>UF</TableHead>
              <TableHead>Equipamento</TableHead>
              <TableHead>Entrega</TableHead>
              <TableHead className="text-right">Início da produção</TableHead>
              <TableHead>Situação</TableHead>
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
                <TableCell className="text-right">
                  <InicioProducao inicio={i.inicioProducao} />
                </TableCell>
                <TableCell>{ROTULO_MOTIVO[i.motivo]}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </PainelCartao>
  );
}

import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ImpactoInstrumento } from "@/lib/producao-impacto";

const num = (v: number) =>
  Math.round(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 });

const fmt = (v: number) =>
  v.toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
const pct = (v: number) => `${fmt(v)}%`;
const pp = (v: number) => `${fmt(v)} p.p.`;

/** Instrumentos com a maior e a menor variação, para ver onde a entrega rendeu. */
export function PainelProducaoTabela({
  itens,
}: {
  itens: ImpactoInstrumento[];
}) {
  const linhas = [...itens].sort(
    (a, b) => (b.efeito ?? -Infinity) - (a.efeito ?? -Infinity),
  );
  return (
    <PainelCartao
      titulo="Resultado por instrumento"
      apoio={`${linhas.length} no recorte`}
    >
      {linhas.length === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">
          Nenhum equipamento neste recorte.
        </p>
      ) : (
        <div className="max-h-96 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Instrumento</TableHead>
                <TableHead>CNES</TableHead>
                <TableHead>Equipamento</TableHead>
                <TableHead>UF</TableHead>
                <TableHead>Entrega</TableHead>
                <TableHead className="text-right">Média antes</TableHead>
                <TableHead className="text-right">Média depois</TableHead>
                <TableHead className="text-right">Variação</TableHead>
                <TableHead>Comparados (CNES)</TableHead>
                <TableHead className="text-right">Comparação</TableHead>
                <TableHead className="text-right">Efeito</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.map((i) => (
                <TableRow key={i.serie.id}>
                  <TableCell className="tabular-nums">
                    {i.serie.instrumento}
                  </TableCell>
                  <TableCell className="tabular-nums">{i.serie.cnes}</TableCell>
                  <TableCell>{i.serie.familia}</TableCell>
                  <TableCell>{i.serie.uf}</TableCell>
                  <TableCell className="tabular-nums">
                    {i.serie.entrega.split("-").reverse().join("/")}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {num(i.mediaAntes)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {num(i.mediaDepois)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {i.semProducaoAntes ? (
                      <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-medium">
                        Sem produção antes
                      </span>
                    ) : i.variacao === null ? (
                      "—"
                    ) : (
                      pct(i.variacao)
                    )}
                  </TableCell>
                  <TableCell
                    className="max-w-48 truncate tabular-nums"
                    title={i.controles
                      .map((c) => `${c.cnes} ${c.uf}`)
                      .join(", ")}
                  >
                    {i.controles.map((c) => c.cnes).join(", ") || "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {i.variacaoControle === null
                      ? "—"
                      : pct(i.variacaoControle)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {i.efeito === null ? "—" : pp(i.efeito)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </PainelCartao>
  );
}

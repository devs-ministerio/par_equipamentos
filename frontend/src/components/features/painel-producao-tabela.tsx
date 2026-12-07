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
import {
  inicioDaProducao,
  type ImpactoInstrumento,
} from "@/lib/producao-impacto";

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
                <TableHead className="text-right">Início da produção</TableHead>
                <TableHead className="text-right">Média antes</TableHead>
                <TableHead className="text-right">Média depois</TableHead>
                <TableHead className="text-right">Variação</TableHead>
                <TableHead className="text-right">
                  Estabelecimentos semelhantes
                </TableHead>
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
                  <TableCell>
                    {i.serie.familia}
                    {i.serie.quantidade > 1
                      ? ` (${i.serie.quantidade} un.)`
                      : ""}
                  </TableCell>
                  <TableCell>{i.serie.uf}</TableCell>
                  <TableCell className="tabular-nums">
                    {i.serie.entrega.split("-").reverse().join("/")}
                  </TableCell>
                  <TableCell className="text-right">
                    <InicioProducao inicio={inicioDaProducao(i.serie)} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span
                      title={
                        i.mediaAntes > 0 && i.mediaAntes < 5
                          ? "Base baixa: menos de 5 por mês antes da entrega; a variação pode exagerar"
                          : undefined
                      }
                    >
                      {num(i.mediaAntes)}
                      {i.mediaAntes > 0 && i.mediaAntes < 5 ? " ⚠" : ""}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {num(i.mediaDepois)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {i.retomada ? (
                      <span
                        title={`Última produção em ${i.retomada.ultimaProducao.split("-").reverse().join("/")}; média de ${num(i.retomada.mediaAntesParada)} por mês antes da parada`}
                        className="inline-flex flex-col items-end gap-0.5"
                      >
                        <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-medium">
                          {`Retomada · ${i.retomada.mesesParado} meses parado`}
                        </span>
                        {i.variacao !== null && (
                          <span className="text-xs text-muted-foreground">
                            {`${pct(i.variacao)} contra antes da parada`}
                          </span>
                        )}
                      </span>
                    ) : i.semProducaoAntes ? (
                      <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-medium">
                        Serviço novo
                      </span>
                    ) : i.variacao === null ? (
                      "—"
                    ) : (
                      pct(i.variacao)
                    )}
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

import { useMemo, useState } from "react";
import { SortableTableHead } from "@/components/common/sortable-table-head";
import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type ImpactoInstrumento } from "@/lib/producao-impacto";
import {
  type Chave,
  mesAno,
  montarLinhas,
  num,
  pct,
  pp,
  valorDe,
} from "@/lib/producao-linhas";
import type {
  AguardandoJanela,
  CasoEspecial,
  EntregaSemProducao,
} from "@/lib/producao-recorte-tipos";

/** Resultado de cada equipamento entregue: quem é, a situação e os números, com o efeito em destaque. */
export function PainelProducaoTabela({
  itens,
  especiais,
  semProducao,
  aguardando = [],
}: {
  itens: ImpactoInstrumento[];
  especiais: CasoEspecial[];
  semProducao: EntregaSemProducao[];
  aguardando?: AguardandoJanela[];
}) {
  const [ordem, setOrdem] = useState<{
    chave: Chave;
    direcao: "asc" | "desc";
  }>({ chave: "efeito", direcao: "desc" });
  const linhas = useMemo(() => {
    const fator = ordem.direcao === "asc" ? 1 : -1;
    return montarLinhas(itens, especiais, semProducao, aguardando).sort(
      (a, b) => {
        const va = valorDe(a, ordem.chave);
        const vb = valorDe(b, ordem.chave);
        // Sem valor vai sempre para o fim, qualquer que seja a direção.
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        if (typeof va === "number" && typeof vb === "number")
          return (va - vb) * fator;
        return String(va).localeCompare(String(vb), "pt-BR") * fator;
      },
    );
  }, [itens, especiais, semProducao, aguardando, ordem]);
  const alternar = (chave: Chave) =>
    setOrdem((atual) =>
      atual.chave === chave
        ? { chave, direcao: atual.direcao === "asc" ? "desc" : "asc" }
        : { chave, direcao: chave === "estabelecimento" ? "asc" : "desc" },
    );
  const cabecalho = (chave: Chave, rotulo: string, direita = false) => (
    <SortableTableHead
      ativo={ordem.chave === chave}
      direcao={ordem.direcao}
      onToggle={() => alternar(chave)}
      align={direita ? "right" : "left"}
      className={direita ? "text-right" : undefined}
    >
      {rotulo}
    </SortableTableHead>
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
                {cabecalho("estabelecimento", "Estabelecimento")}
                {cabecalho("equipamento", "Equipamento")}
                {cabecalho("uf", "UF")}
                <TableHead>Instrumento</TableHead>
                {cabecalho("entrega", "Entrega")}
                <TableHead className="min-w-40">Situação</TableHead>
                {cabecalho("antes", "Média antes", true)}
                {cabecalho("depois", "Média depois", true)}
                {cabecalho("variacao", "Variação", true)}
                {cabecalho("semelhantes", "Semelhantes", true)}
                {cabecalho("efeito", "Efeito", true)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-normal">
                    <span className="leading-tight">
                      {l.estabelecimento ?? "—"}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {` - ${l.cnes}`}
                    </span>
                  </TableCell>
                  <TableCell>
                    {l.familia}
                    {l.quantidade > 1 ? ` (${l.quantidade} un.)` : ""}
                  </TableCell>
                  <TableCell>{l.uf}</TableCell>
                  <TableCell className="tabular-nums">
                    {l.instrumento}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {mesAno(l.entrega)}
                  </TableCell>
                  <TableCell className="min-w-40 whitespace-normal">
                    {l.selos.length === 0 ? (
                      <span className="text-muted-foreground">Regular</span>
                    ) : (
                      <span className="flex flex-wrap gap-1">
                        {l.selos.map((x) => (
                          <span
                            key={x.rotulo}
                            title={x.detalhe}
                            className="whitespace-nowrap rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-medium"
                          >
                            {x.rotulo}
                          </span>
                        ))}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {l.antes === null ? "—" : num(l.antes)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {l.depois === null ? "—" : num(l.depois)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {l.variacao === null ? "—" : pct(l.variacao)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {l.semelhantes === null ? "—" : pct(l.semelhantes)}
                  </TableCell>
                  <TableCell
                    className={
                      l.efeito === null
                        ? "text-right tabular-nums"
                        : l.efeito > 0
                          ? "text-right font-semibold tabular-nums text-success"
                          : l.efeito < 0
                            ? "text-right font-semibold tabular-nums text-destructive"
                            : "text-right font-semibold tabular-nums"
                    }
                  >
                    {l.efeito === null ? "—" : pp(l.efeito)}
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

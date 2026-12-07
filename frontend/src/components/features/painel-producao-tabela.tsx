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
import {
  LIMITE_INICIO_TARDIO,
  inicioDaProducao,
  type ImpactoInstrumento,
} from "@/lib/producao-impacto";
import type { CasoEspecial, EntregaSemProducao } from "@/lib/producao-recorte";

const num = (v: number) =>
  Math.round(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 });

const fmt = (v: number) =>
  v.toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
const pct = (v: number) => `${fmt(v)}%`;
const pp = (v: number) => `${fmt(v)} p.p.`;
const mesAno = (aaaaMm: string) => aaaaMm.split("-").reverse().join("/");

/** Limite da média mensal antes da entrega abaixo do qual a variação pode exagerar. */
const BASE_BAIXA = 5;

type Chave =
  | "estabelecimento"
  | "equipamento"
  | "uf"
  | "entrega"
  | "antes"
  | "depois"
  | "variacao"
  | "semelhantes"
  | "efeito";

interface Selo {
  rotulo: string;
  detalhe: string;
}

interface Linha {
  id: string;
  estabelecimento: string | null;
  cnes: string;
  familia: string;
  quantidade: number;
  uf: string;
  instrumento: string;
  entrega: string;
  selos: Selo[];
  antes: number | null;
  depois: number | null;
  variacao: number | null;
  semelhantes: number | null;
  efeito: number | null;
}

const valorDe = (l: Linha, chave: Chave): string | number | null => {
  switch (chave) {
    case "estabelecimento":
      return l.estabelecimento ?? l.cnes;
    case "equipamento":
      return l.familia;
    case "uf":
      return l.uf;
    case "entrega":
      return l.entrega;
    case "antes":
      return l.antes;
    case "depois":
      return l.depois;
    case "variacao":
      return l.variacao;
    case "semelhantes":
      return l.semelhantes;
    case "efeito":
      return l.efeito;
  }
};

const SELO_SEM_PRODUCAO: Selo = {
  rotulo: "Sem produção",
  detalhe: "Nenhuma produção registrada no CNES depois da entrega.",
};

/** Marcadores da linha, todos na coluna Situação; vazio quando é um caso regular. */
function selosDe(i: ImpactoInstrumento): Selo[] {
  const selos: Selo[] = [];
  if (i.retomada)
    selos.push({
      rotulo: "Retomada",
      detalhe: `Produção mínima ou nula por ${i.retomada.mesesParado} meses; última produção em ${mesAno(i.retomada.ultimaProducao)}. A variação é contra a média de ${num(i.retomada.mediaAntesParada)} por mês antes da parada.`,
    });
  else if (i.semProducaoAntes)
    selos.push({
      rotulo: "Serviço novo",
      detalhe: "Sem produção antes da entrega; não há variação a medir.",
    });
  else if (i.efeito === null && i.variacao !== null)
    selos.push({
      rotulo: "Sem comparação",
      detalhe:
        "Não há estabelecimentos semelhantes suficientes; vale só a variação bruta.",
    });
  if (i.mediaAntes > 0 && i.mediaAntes < BASE_BAIXA && !i.semProducaoAntes)
    selos.push({
      rotulo: "Base baixa",
      detalhe: `Menos de ${BASE_BAIXA} por mês antes da entrega: a variação pode exagerar.`,
    });
  const inicio = inicioDaProducao(i.serie);
  if (inicio && inicio.defasagem >= LIMITE_INICIO_TARDIO)
    selos.push({
      rotulo: "Início tardio",
      detalhe: `Primeira produção em ${mesAno(inicio.mes)}, ${inicio.defasagem} meses depois da entrega.`,
    });
  return selos;
}

/** Uma linha por equipamento do recorte: com impacto, serviço novo, retomada ou sem produção. */
function montarLinhas(
  itens: ImpactoInstrumento[],
  especiais: CasoEspecial[],
  semProducao: EntregaSemProducao[],
): Linha[] {
  const idsSemProducao = new Set(semProducao.map((s) => s.id));
  const vistos = new Set<string>();
  const linhas: Linha[] = [];
  for (const i of itens) {
    vistos.add(i.serie.id);
    const selos = selosDe(i);
    if (idsSemProducao.has(i.serie.id)) selos.unshift(SELO_SEM_PRODUCAO);
    linhas.push({
      id: i.serie.id,
      estabelecimento: i.serie.estabelecimento ?? null,
      cnes: i.serie.cnes,
      familia: i.serie.familia,
      quantidade: i.serie.quantidade,
      uf: i.serie.uf,
      instrumento: i.serie.instrumento,
      entrega: i.serie.entrega,
      selos,
      antes: i.mediaAntes,
      depois: i.mediaDepois,
      variacao: i.variacao,
      semelhantes: i.variacaoControle,
      efeito: i.efeito,
    });
  }
  for (const c of especiais) {
    if (vistos.has(c.serie.id)) continue;
    vistos.add(c.serie.id);
    const r = c.retomada;
    linhas.push({
      id: c.serie.id,
      estabelecimento: c.serie.estabelecimento ?? null,
      cnes: c.serie.cnes,
      familia: c.serie.familia,
      quantidade: c.serie.quantidade,
      uf: c.serie.uf,
      instrumento: c.serie.instrumento,
      entrega: c.serie.entrega,
      selos: [
        r
          ? {
              rotulo: "Retomada",
              detalhe: `Produção mínima ou nula por ${r.mesesParado} meses; última produção em ${mesAno(r.ultimaProducao)}. Janela de comparação ainda incompleta.`,
            }
          : {
              rotulo: "Serviço novo",
              detalhe:
                "Sem produção antes da entrega; janela de comparação ainda incompleta.",
            },
      ],
      antes: null,
      depois: null,
      variacao: null,
      semelhantes: null,
      efeito: null,
    });
  }
  for (const s of semProducao) {
    if (vistos.has(s.id)) continue;
    vistos.add(s.id);
    linhas.push({
      id: s.id,
      estabelecimento: s.estabelecimento ?? null,
      cnes: s.cnes,
      familia: s.familia,
      quantidade: s.quantidade,
      uf: s.uf,
      instrumento: s.instrumento,
      entrega: s.entrega,
      selos: [
        s.motivo === "sem_registro"
          ? {
              rotulo: SELO_SEM_PRODUCAO.rotulo,
              detalhe:
                "O CNES não tem série de produção para este equipamento.",
            }
          : SELO_SEM_PRODUCAO,
      ],
      antes: s.mediaAntes !== null && s.mediaAntes > 0 ? s.mediaAntes : null,
      depois: s.mediaAntes === null ? null : 0,
      variacao: null,
      semelhantes: null,
      efeito: null,
    });
  }
  return linhas;
}

/** Resultado de cada equipamento entregue: quem é, a situação e os números, com o efeito em destaque. */
export function PainelProducaoTabela({
  itens,
  especiais,
  semProducao,
}: {
  itens: ImpactoInstrumento[];
  especiais: CasoEspecial[];
  semProducao: EntregaSemProducao[];
}) {
  const [ordem, setOrdem] = useState<{
    chave: Chave;
    direcao: "asc" | "desc";
  }>({ chave: "efeito", direcao: "desc" });
  const linhas = useMemo(() => {
    const fator = ordem.direcao === "asc" ? 1 : -1;
    return montarLinhas(itens, especiais, semProducao).sort((a, b) => {
      const va = valorDe(a, ordem.chave);
      const vb = valorDe(b, ordem.chave);
      // Sem valor vai sempre para o fim, qualquer que seja a direção.
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      if (typeof va === "number" && typeof vb === "number")
        return (va - vb) * fator;
      return String(va).localeCompare(String(vb), "pt-BR") * fator;
    });
  }, [itens, especiais, semProducao, ordem]);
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
                <TableHead>Situação</TableHead>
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
                    <span className="block leading-tight">
                      {l.estabelecimento ?? "—"}
                    </span>
                    <span className="block text-xs tabular-nums text-muted-foreground">
                      {l.cnes}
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
                  <TableCell className="whitespace-normal">
                    {l.selos.length === 0 ? (
                      <span className="text-muted-foreground">Regular</span>
                    ) : (
                      <span className="flex flex-wrap gap-1">
                        {l.selos.map((x) => (
                          <span
                            key={x.rotulo}
                            title={x.detalhe}
                            className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-medium"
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

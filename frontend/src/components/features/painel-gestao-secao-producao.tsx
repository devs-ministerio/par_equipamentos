import { useMemo, useState } from "react";
import { MetricStrip } from "@/components/common/metric-strip";
import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import { PainelProducaoCurva } from "@/components/features/painel-producao-curva";
import { PainelProducaoTabela } from "@/components/features/painel-producao-tabela";
import { RankingBarras } from "@/components/features/painel-gestao-ranking";
import { PainelBloco } from "@/components/features/painel-tecnico-estrutura";
import {
  ENTREGA_MAX,
  ENTREGA_MIN,
  gerarProducaoFicticia,
} from "@/lib/producao-ficticia";
import {
  JANELA_MESES,
  calcularImpacto,
  curvaRelativa,
  entregaNoPeriodo,
  impactoPorFamilia,
  janelaCompleta,
  resumirImpacto,
} from "@/lib/producao-impacto";

const pct = (v: number) =>
  `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

const pp = (v: number) =>
  `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.`;

export function PainelSecaoProducao() {
  const [familia, setFamilia] = useState<string | null>(null);
  const todos = useMemo(
    () =>
      gerarProducaoFicticia()
        .filter((s) => entregaNoPeriodo(s.entrega) && janelaCompleta(s))
        .map(calcularImpacto),
    [],
  );
  const itens = familia
    ? todos.filter((i) => i.serie.familia === familia)
    : todos;
  const resumo = resumirImpacto(itens);
  const porFamilia = impactoPorFamilia(todos);
  return (
    <PainelBloco id="producao" titulo="Produção">
      <p
        role="note"
        className="m-0 inline-block rounded-md border border-warning/40 bg-warning/10 px-3 py-1 text-sm font-medium"
      >
        Dados fictícios
      </p>
      <MetricStrip
        items={[
          {
            key: "analisados",
            label: "Equipamentos analisados",
            value: resumo.analisados,
            detail: `Entregues de ${ENTREGA_MIN} a ${ENTREGA_MAX}`,
          },
          {
            key: "variacao",
            label: "Variação bruta",
            value: resumo.comEfeitoTotal ? pct(resumo.variacaoMedia) : "—",
            detail: `${JANELA_MESES} meses depois contra ${JANELA_MESES} antes`,
          },
          {
            key: "comparacao",
            label: "Grupo de comparação",
            value: resumo.comEfeitoTotal
              ? pct(resumo.variacaoControleMedia)
              : "—",
            detail: "Mesmos meses, sem entrega",
          },
          {
            key: "efeito",
            label: "Efeito líquido",
            value: resumo.comEfeitoTotal ? pp(resumo.efeitoMedio) : "—",
            detail: `${resumo.comEfeitoPositivo} de ${resumo.comEfeitoTotal} acima do grupo`,
            variant: resumo.efeitoMedio > 0 ? "success" : "destructive",
          },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <PainelCartao
          titulo="Produção antes e depois da entrega"
          apoio="Cada curva: média dos 12 meses anteriores = 100"
        >
          <PainelProducaoCurva pontos={curvaRelativa(itens)} />
        </PainelCartao>
        <PainelCartao titulo="Efeito líquido por equipamento">
          <RankingBarras
            itens={porFamilia.map((f) => ({
              rotulo: f.familia,
              valor: Math.max(0, f.efeitoMedio),
              texto: pp(f.efeitoMedio),
              detalhe: `${f.quantidade} entregues`,
            }))}
            selecionado={familia}
            onSelecionar={(f) => setFamilia(familia === f ? null : f)}
          />
        </PainelCartao>
      </div>
      <PainelProducaoTabela itens={itens} />
    </PainelBloco>
  );
}

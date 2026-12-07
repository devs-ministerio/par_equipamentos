import { useMemo, useState } from "react";
import { MetricStrip } from "@/components/common/metric-strip";
import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import { PainelProducaoCurva } from "@/components/features/painel-producao-curva";
import { PainelProducaoTabela } from "@/components/features/painel-producao-tabela";
import { RankingBarras } from "@/components/features/painel-gestao-ranking";
import { PainelBloco } from "@/components/features/painel-tecnico-estrutura";
import { useProducao } from "@/hooks/useProducao";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  ENTREGA_MAX,
  ENTREGA_MIN,
  gerarControlesFicticios,
  gerarProducaoFicticia,
} from "@/lib/producao-ficticia";
import {
  JANELA_MESES,
  MIN_CONTROLES,
  calcularImpacto,
  type CriterioPareamento,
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

export function PainelSecaoProducao({
  habilitacao,
}: {
  habilitacao: string | null;
}) {
  const [familia, setFamilia] = useState<string | null>(null);
  const [criterio, setCriterio] = useState<CriterioPareamento>("producao");
  const real = useProducao();
  const carregando = real.isLoading || !!real.data?.carregando;
  const ficticio = !carregando && !real.data?.disponivel;
  const dados = useMemo(() => {
    if (real.data?.disponivel)
      return { series: real.data.series, reserva: real.data.reserva };
    return {
      series: gerarProducaoFicticia(),
      reserva: gerarControlesFicticios(),
    };
  }, [real.data]);
  const analisaveis = useMemo(
    () =>
      dados.series.filter(
        (s) => entregaNoPeriodo(s.entrega) && janelaCompleta(s),
      ),
    [dados],
  );
  const todos = useMemo(
    () =>
      analisaveis
        .filter((s) => !habilitacao || s.habilitacao === habilitacao)
        .map((s) => calcularImpacto(s, dados.reserva, criterio)),
    [analisaveis, dados.reserva, criterio, habilitacao],
  );
  const itens = familia
    ? todos.filter((i) => i.serie.familia === familia)
    : todos;
  const resumo = resumirImpacto(itens);
  const porFamilia = impactoPorFamilia(todos);
  if (carregando)
    return (
      <PainelBloco id="producao" titulo="Produção">
        <Skeleton className="h-64 w-full" />
        {real.data?.carregando && (
          <p className="m-0 text-sm text-muted-foreground">
            Carregando a produção. A primeira carga leva alguns minutos.
          </p>
        )}
      </PainelBloco>
    );
  return (
    <PainelBloco id="producao" titulo="Produção">
      {ficticio && (
        <p
          role="note"
          className="m-0 inline-block rounded-md border border-warning/40 bg-warning/10 px-3 py-1 text-sm font-medium"
        >
          Dados fictícios
        </p>
      )}
      <div
        role="group"
        aria-label="Comparar com estabelecimentos de"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="text-muted-foreground">Comparar com</span>
        {(
          [
            ["producao", "Produção parecida"],
            [
              "producao_habilitacao_uf",
              "Produção parecida, mesma habilitação e UF",
            ],
          ] as const
        ).map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={criterio === valor}
            onClick={() => setCriterio(valor)}
            className={cn(
              "rounded-full border px-3 py-1 transition-colors",
              criterio === valor
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card hover:bg-muted",
            )}
          >
            {rotulo}
          </button>
        ))}
      </div>
      <MetricStrip
        items={[
          {
            key: "analisados",
            label: "Equipamentos analisados",
            value: resumo.analisados,
            detail: `Entregues de ${ENTREGA_MIN} a ${ENTREGA_MAX} · ${resumo.semComparacao} sem comparação · ${resumo.semProducaoAntes} sem produção antes`,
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
            detail: `${MIN_CONTROLES} a 5 estabelecimentos por equipamento`,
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

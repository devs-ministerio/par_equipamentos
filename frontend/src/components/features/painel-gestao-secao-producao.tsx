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
  HORIZONTES,
  type Horizonte,
  MESES_ANTES,
  MESES_DESCARTADOS,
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
  instrumentos,
}: {
  habilitacao: string | null;
  /** Números dos instrumentos que passam nos filtros do painel. */
  instrumentos: ReadonlySet<string>;
}) {
  const [familia, setFamilia] = useState<string | null>(null);
  const [criterio, setCriterio] = useState<CriterioPareamento>("producao");
  const [horizonte, setHorizonte] = useState<Horizonte>(6);
  const real = useProducao();
  const ficticio = !real.isLoading && !real.data?.disponivel;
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
        (s) => entregaNoPeriodo(s.entrega) && janelaCompleta(s, horizonte),
      ),
    [dados, horizonte],
  );
  const todos = useMemo(
    () =>
      analisaveis
        .filter((s) => ficticio || instrumentos.has(s.instrumento))
        .filter((s) => !habilitacao || s.habilitacao === habilitacao)
        .map((s) => calcularImpacto(s, dados.reserva, criterio, horizonte)),
    [
      analisaveis,
      dados.reserva,
      criterio,
      horizonte,
      habilitacao,
      instrumentos,
      ficticio,
    ],
  );
  const itens = familia
    ? todos.filter((i) => i.serie.familia === familia)
    : todos;
  const resumo = resumirImpacto(itens);
  const porFamilia = impactoPorFamilia(todos);
  if (real.isLoading)
    return (
      <PainelBloco id="producao" titulo="Produção">
        <Skeleton className="h-64 w-full" />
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
        aria-label="Grupo de comparação"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="text-muted-foreground">Grupo de comparação</span>
        {(
          [
            ["producao", "Estabelecimento com produção similar"],
            [
              "producao_habilitacao_uf",
              "Produção similar, mesmo tipo de habilitação e mesmo estado",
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
      <div
        role="group"
        aria-label="Meses depois da entrega"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="text-muted-foreground">Depois da entrega</span>
        {HORIZONTES.map((h) => (
          <button
            key={h}
            type="button"
            aria-pressed={horizonte === h}
            title={`Últimos ${MESES_DESCARTADOS} meses carregados ficam de fora`}
            onClick={() => setHorizonte(h)}
            className={cn(
              "rounded-full border px-3 py-1 transition-colors",
              horizonte === h
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card hover:bg-muted",
            )}
          >
            {h} meses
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
            detail: `${horizonte} meses depois contra ${MESES_ANTES} antes`,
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
            variant: !resumo.comEfeitoTotal
              ? undefined
              : resumo.efeitoMedio > 0
                ? "success"
                : "destructive",
          },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <PainelCartao
          titulo="Produção antes e depois da entrega"
          apoio="Cada curva: média dos 12 meses anteriores = 100"
        >
          <PainelProducaoCurva pontos={curvaRelativa(itens, horizonte)} />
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

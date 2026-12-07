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
  type ImpactoInstrumento,
  MESES_ANTES,
  MIN_CONTROLES,
  type CriterioPareamento,
  curvaRelativa,
  dataUnicaDaEntrega,
  impactoPorFamilia,
  resumirImpacto,
} from "@/lib/producao-impacto";
import { montarRecorte } from "@/lib/producao-recorte";
import { instrumentoEmOperacao } from "@/lib/painel-gestao-andamento";
import type { Etapas } from "@/lib/painel-gestao-andamento";
import { PainelProducaoCasosEspeciais } from "@/components/features/painel-producao-casos-especiais";
import { PainelProducaoSemProducao } from "@/components/features/painel-producao-sem-producao";

const pct = (v: number) =>
  `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

const pp = (v: number) =>
  `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.`;

function rotuloEstabelecimento(itens: ImpactoInstrumento[]): string {
  const cnes = new Set(itens.map((i) => i.serie.cnes));
  if (cnes.size !== 1) return "Estabelecimentos com entregas";
  return itens[0].serie.estabelecimento ?? "Estabelecimento com entrega";
}

export function PainelSecaoProducao({
  habilitacao,
  instrumentos,
  etapas,
}: {
  habilitacao: string | null;
  /** Números dos instrumentos que passam nos filtros do painel. */
  instrumentos: ReadonlySet<string>;
  /** Etapas por instrumento: só entra equipamento em operação. */
  etapas: Etapas[];
}) {
  const [familia, setFamilia] = useState<string | null>(null);
  const [criterio, setCriterio] = useState<CriterioPareamento>("producao");
  const [horizonte, setHorizonte] = useState<Horizonte>(6);
  const real = useProducao();
  const ficticio = !real.isLoading && !real.data?.disponivel;
  const dados = useMemo(() => {
    if (real.data?.disponivel)
      return {
        series: real.data.series,
        semSerie: real.data.semSerie,
        reserva: real.data.reserva,
      };
    return {
      series: gerarProducaoFicticia(),
      semSerie: [],
      reserva: gerarControlesFicticios(),
    };
  }, [real.data]);
  const emOperacao = useMemo(
    () =>
      new Set(
        etapas
          .filter((e) => instrumentoEmOperacao(e))
          .map((e) => e.nr_convenio),
      ),
    [etapas],
  );
  const recortar = (nome: string | null) =>
    montarRecorte({
      ...dados,
      criterio,
      horizonte,
      passa: (x) =>
        (ficticio ||
          (instrumentos.has(x.instrumento) && emOperacao.has(x.instrumento))) &&
        (!habilitacao || x.habilitacao === habilitacao) &&
        (!nome || x.familia === nome),
    });
  const geral = useMemo(
    () => recortar(null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      dados,
      criterio,
      horizonte,
      habilitacao,
      instrumentos,
      emOperacao,
      ficticio,
    ],
  );
  const recorte = useMemo(
    () => (familia ? recortar(familia) : geral),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [geral, familia],
  );
  const itens = recorte.itens;
  const resumo = resumirImpacto(itens);
  const porFamilia = impactoPorFamilia(geral.itens);
  const u = recorte.unidades;
  const partes = [
    `de ${ENTREGA_MIN} a ${ENTREGA_MAX}`,
    `${u.semProducaoAntes} serviço novo`,
    `${u.comEfeito} com impacto${u.retomada ? ` (${u.retomada} retomada após parada)` : ""}`,
    `${u.semComparacao} sem comparação`,
    `${u.aguardando} aguardando ${horizonte} meses`,
    `${u.semRegistro} sem registro de produção`,
  ].filter((t, i) => i === 0 || !t.startsWith("0 "));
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
        aria-label="Comparar com"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="text-muted-foreground">Comparar com</span>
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
            label: "Equipamentos entregues",
            value: u.entregues,
            detail: partes.join(" · "),
          },
          {
            key: "variacao",
            label: "Variação bruta",
            value: resumo.comVariacao ? pct(resumo.variacaoMedia) : "—",
            detail: `${horizonte} meses depois contra ${MESES_ANTES} antes`,
          },
          {
            key: "comparacao",
            label: "Estabelecimentos semelhantes",
            value: resumo.comEfeitoTotal
              ? pct(resumo.variacaoControleMedia)
              : "—",
            detail: resumo.comEfeitoTotal
              ? `${MIN_CONTROLES} a 5 estabelecimentos sem entrega`
              : "Sem estabelecimentos suficientes para comparar",
          },
          {
            key: "ultimo-mes",
            label: "Produção do último mês",
            value: recorte.ultimoMes.competencia
              ? recorte.ultimoMes.total.toLocaleString("pt-BR")
              : "—",
            detail: recorte.ultimoMes.competencia
              ? `Competência ${recorte.ultimoMes.competencia} · ${recorte.ultimoMes.estabelecimentos} ${recorte.ultimoMes.estabelecimentos === 1 ? "estabelecimento" : "estabelecimentos"}`
              : "Sem produção carregada no recorte",
          },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <PainelCartao titulo="Produção antes e depois da entrega">
          <PainelProducaoCurva
            pontos={curvaRelativa(itens, horizonte)}
            entrega={dataUnicaDaEntrega(itens)}
            rotuloEquipamento={rotuloEstabelecimento(itens)}
          />
        </PainelCartao>
        <PainelCartao titulo="Efeito líquido por equipamento">
          <RankingBarras
            itens={porFamilia.map((f) => ({
              rotulo: f.familia,
              valor: Math.max(0, f.efeitoMedio),
              texto: pp(f.efeitoMedio),
              detalhe: `${f.quantidade} com impacto`,
            }))}
            selecionado={familia}
            onSelecionar={(f) => setFamilia(familia === f ? null : f)}
          />
        </PainelCartao>
      </div>
      <PainelProducaoCasosEspeciais casos={recorte.especiais} />
      <PainelProducaoSemProducao itens={recorte.semProducao} />
      <PainelProducaoTabela itens={itens} />
    </PainelBloco>
  );
}

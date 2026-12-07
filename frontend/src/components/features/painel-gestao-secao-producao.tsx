import { useMemo, useState } from "react";
import { ErrorAlert } from "@/components/common/error-alert";
import { MetricStrip } from "@/components/common/metric-strip";
import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import { PainelProducaoTabela } from "@/components/features/painel-producao-tabela";
import { RankingBarras } from "@/components/features/painel-gestao-ranking";
import { PainelBloco } from "@/components/features/painel-tecnico-estrutura";
import { useProducao } from "@/hooks/useProducao";
import { Skeleton } from "@/components/ui/skeleton";
import { mensagemSeguraDoErro } from "@/lib/api-error";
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
} from "@/lib/producao-janelas";
import {
  type ImpactoInstrumento,
  MAX_CONTROLES,
  MIN_CONTROLES,
  type CriterioPareamento,
} from "@/lib/producao-impacto";
import { impactoPorFamilia, resumirImpacto } from "@/lib/producao-resumo";
import { montarRecorte } from "@/lib/producao-recorte";
import {
  unidadesPorFamilia,
  visaoAtual,
  visoesDoRecorte,
  type Visao,
} from "@/lib/producao-visoes";
import { instrumentoEmOperacao } from "@/lib/painel-gestao-andamento";
import type { Etapas } from "@/lib/painel-gestao-andamento";
import { PainelProducaoVisoes } from "@/components/features/painel-producao-visoes";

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
  filtroFamilia,
  instrumentos,
  etapas,
  cnesFiltrado,
  onFiltrarCnes,
}: {
  habilitacao: string | null;
  /** Filtros por equipamento do painel (equipamento, classe e família do gráfico); `null` quando nenhum está ativo. */
  filtroFamilia: ((familia: string) => boolean) | null;
  /** Números dos instrumentos que passam nos filtros do painel. */
  instrumentos: ReadonlySet<string>;
  /** Etapas por instrumento: só entra equipamento em operação. */
  etapas: Etapas[];
  cnesFiltrado: string | null;
  onFiltrarCnes: (cnes: string | null) => void;
}) {
  const [familia, setFamilia] = useState<string | null>(null);
  const [criterio, setCriterio] = useState<CriterioPareamento>("producao");
  const [horizonte, setHorizonte] = useState<Horizonte>(6);
  const [visao, setVisao] = useState<Visao>("regular");
  const real = useProducao();
  // Só é fictício quando a API respondeu sem release; falha de rede é erro, nunca dado de exemplo.
  const ficticio = !real.isLoading && !real.isError && !real.data?.disponivel;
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
  const recortar = (nome: string | null, cnes: string | null = null) =>
    montarRecorte({
      ...dados,
      criterio,
      horizonte,
      passa: (x) =>
        (ficticio ||
          (instrumentos.has(x.instrumento) && emOperacao.has(x.instrumento))) &&
        (!habilitacao || x.habilitacao === habilitacao) &&
        (!filtroFamilia || filtroFamilia(x.familia)) &&
        (!nome || x.familia === nome) &&
        (!cnes || x.cnes === cnes),
    });
  const geral = useMemo(
    () => recortar(null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      dados,
      criterio,
      horizonte,
      habilitacao,
      filtroFamilia,
      instrumentos,
      emOperacao,
      ficticio,
    ],
  );
  const porEquipamento = useMemo(
    () => (familia ? recortar(familia) : geral),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [geral, familia],
  );
  const contagem = new Map(
    visoesDoRecorte(
      porEquipamento.itens,
      porEquipamento.especiais,
      porEquipamento.semProducao,
    ).map(([v, , n]) => [v, n]),
  );
  // As abas vêm do recorte sem filtro de equipamento, para não sumirem ao escolher um.
  const abas = visoesDoRecorte(
    geral.itens,
    geral.especiais,
    geral.semProducao,
  ).map(([v, rotulo]): [Visao, string, number] => [
    v,
    rotulo,
    contagem.get(v) ?? 0,
  ]);
  const atual = visaoAtual(abas, visao) ?? "regular";
  // Aba de retomada ou serviço novo com um só estabelecimento: os cards seguem esse estabelecimento.
  const casosDaAba = porEquipamento.especiais.filter((c) => c.tipo === atual);
  const unico =
    !cnesFiltrado && casosDaAba.length === 1 ? casosDaAba[0].serie.cnes : null;
  const recorte = useMemo(
    () => (unico ? recortar(familia, unico) : porEquipamento),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [porEquipamento, unico],
  );
  const itens = recorte.itens;
  const resumo = resumirImpacto(itens);
  const efeitoNaAba = atual === "regular" || atual === "retomada";
  const ranking = efeitoNaAba
    ? impactoPorFamilia(
        geral.itens.filter((i) =>
          atual === "retomada" ? i.retomada : !i.retomada,
        ),
      ).map((f) => ({
        rotulo: f.familia,
        valor: Math.max(0, f.efeitoMedio),
        texto: pp(f.efeitoMedio),
        detalhe: `${f.quantidade} com impacto`,
      }))
    : unidadesPorFamilia(
        atual === "servico_novo"
          ? geral.especiais
              .filter((c) => c.tipo === "servico_novo")
              .map((c) => c.serie)
          : geral.semProducao,
      ).map((f) => ({
        rotulo: f.familia,
        valor: f.quantidade,
        texto: String(f.quantidade),
        detalhe: atual === "servico_novo" ? "serviço novo" : "sem produção",
      }));
  const u = recorte.unidades;
  const detalheEntregues = [
    `de ${ENTREGA_MIN} a ${ENTREGA_MAX}`,
    u.aguardando > 0 ? `${u.aguardando} aguardando ${horizonte} meses` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (real.isLoading)
    return (
      <PainelBloco id="producao" titulo="Produção">
        <Skeleton className="h-64 w-full" />
      </PainelBloco>
    );
  if (real.isError)
    return (
      <PainelBloco id="producao" titulo="Produção">
        <ErrorAlert
          mensagem={mensagemSeguraDoErro(real.error)}
          onRetry={() => void real.refetch()}
        />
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
            detail: detalheEntregues,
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
              ? `${MIN_CONTROLES} a ${MAX_CONTROLES} estabelecimentos sem entrega`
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
        <PainelProducaoVisoes
          itens={itens}
          especiais={recorte.especiais}
          semProducao={recorte.semProducao}
          abas={abas}
          atual={atual}
          onEscolherVisao={setVisao}
          horizonte={horizonte}
          rotuloEquipamento={rotuloEstabelecimento(itens)}
          cnesFiltrado={cnesFiltrado}
          onFiltrarCnes={onFiltrarCnes}
        />
        <PainelCartao
          titulo={
            efeitoNaAba ? "Efeito líquido por equipamento" : "Equipamentos"
          }
        >
          <RankingBarras
            itens={ranking}
            selecionado={familia}
            onSelecionar={(f) => setFamilia(familia === f ? null : f)}
          />
        </PainelCartao>
      </div>
      <PainelProducaoTabela
        itens={porEquipamento.itens}
        especiais={porEquipamento.especiais}
        semProducao={porEquipamento.semProducao}
      />
    </PainelBloco>
  );
}

import { PainelCartao } from "@/components/features/painel-gestao-cartao";
import { PainelProducaoCasoEspecial } from "@/components/features/painel-producao-caso-especial";
import type { CasoEspecial } from "@/lib/producao-recorte";

/** Serviços novos e retomadas: produção mensal real, fora da curva média. */
export function PainelProducaoCasosEspeciais({
  casos,
}: {
  casos: CasoEspecial[];
}) {
  if (casos.length === 0) return null;
  const retomadas = casos.filter((c) => c.tipo === "retomada").length;
  return (
    <PainelCartao
      titulo="Casos especiais"
      apoio={`${casos.length - retomadas} serviço novo · ${retomadas} retomada após parada`}
    >
      <div className="grid max-h-[40rem] gap-4 overflow-y-auto md:grid-cols-2 xl:grid-cols-3">
        {casos.map((c) => (
          <PainelProducaoCasoEspecial key={c.serie.id} caso={c} />
        ))}
      </div>
    </PainelCartao>
  );
}

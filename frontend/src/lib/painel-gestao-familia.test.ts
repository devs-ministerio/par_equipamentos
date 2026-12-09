import { describe, expect, it } from "vitest";
import { filtroDeFamilia } from "@/lib/painel-gestao-familia";

const sem = { equipamento: null, classe: "todos", familiaLocal: null } as const;

describe("filtro por família do painel", () => {
  it("sem filtro por equipamento não restringe", () => {
    expect(filtroDeFamilia(sem)).toBeNull();
  });

  it("equipamento deixa só a própria família, mesmo com grafia diferente", () => {
    const f = filtroDeFamilia({ ...sem, equipamento: "PET/CT" });
    expect(f?.("PET-CT")).toBe(true);
    expect(f?.("Mamógrafo")).toBe(false);
  });

  it("classe separa prioritários dos demais", () => {
    const outros = filtroDeFamilia({ ...sem, classe: "outro" });
    expect(outros?.("Outros equipamentos (Não prioritários)")).toBe(true);
    expect(outros?.("Mamógrafo")).toBe(false);
    const prior = filtroDeFamilia({ ...sem, classe: "prioritario" });
    expect(prior?.("Mamógrafo")).toBe(true);
  });

  it("família do gráfico restringe pelo nome exato", () => {
    const f = filtroDeFamilia({ ...sem, familiaLocal: "Mamógrafo" });
    expect(f?.("Mamógrafo")).toBe(true);
    expect(f?.("PET/CT")).toBe(false);
  });
});

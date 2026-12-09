import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-error";
import { useRelatorioPrevia } from "@/hooks/use-relatorio-previa";
import { consultarPreviaRelatorio } from "@/services/relatorios-previa";

// Fronteira externa mockada: o que está sob teste é o hook (chave, habilitação, propagação de sucesso/erro).
vi.mock("@/services/relatorios-previa", () => ({
  consultarPreviaRelatorio: vi.fn(),
}));

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

const previa = {
  colunas: ["Instrumento"],
  linhas: [["123"]],
  total: 1,
  total_linhas: 1,
  unidade: "instrumentos" as const,
};

describe("useRelatorioPrevia", () => {
  it("consulta a prévia com tipo, nível, filtro e página", async () => {
    vi.mocked(consultarPreviaRelatorio).mockResolvedValue(previa);
    const filtro = { escopo: "brasil" as const, anoInicio: 2023 };
    const { result } = renderHook(
      () =>
        useRelatorioPrevia(
          "instrumentos_monitorados",
          "simplificado",
          filtro,
          2,
          true,
        ),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(previa);
    expect(consultarPreviaRelatorio).toHaveBeenCalledWith(
      "instrumentos_monitorados",
      "simplificado",
      filtro,
      2,
      expect.any(AbortSignal),
    );
  });

  it("não consulta enquanto estiver desabilitada", () => {
    vi.mocked(consultarPreviaRelatorio).mockClear();
    const { result } = renderHook(
      () =>
        useRelatorioPrevia(
          "propostas",
          "completo",
          { escopo: "brasil" },
          1,
          false,
        ),
      { wrapper },
    );
    expect(result.current.fetchStatus).toBe("idle");
    expect(consultarPreviaRelatorio).not.toHaveBeenCalled();
  });

  it("expõe o erro tipado quando a consulta falha", async () => {
    vi.mocked(consultarPreviaRelatorio).mockRejectedValue(
      new ApiError("indisponível", 500),
    );
    const { result } = renderHook(
      () =>
        useRelatorioPrevia(
          "equipamentos_monitorados",
          "simplificado",
          { escopo: "brasil" },
          1,
          true,
        ),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
  });
});

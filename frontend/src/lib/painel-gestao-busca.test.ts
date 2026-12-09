import { describe, expect, it } from "vitest";
import { cnesDaBusca } from "./painel-gestao-busca";

describe("busca pelo número do CNES", () => {
  it("aceita os 7 dígitos, com ou sem zeros à esquerda e com espaços nas pontas", () => {
    expect(cnesDaBusca("2089696")).toBe("2089696");
    expect(cnesDaBusca("0010510")).toBe("0010510");
    expect(cnesDaBusca("  2089696 ")).toBe("2089696");
  });

  it("nome, número de convênio ou texto misto não contam como CNES", () => {
    expect(cnesDaBusca("GRAACC")).toBeNull();
    expect(cnesDaBusca("954006")).toBeNull();
    expect(cnesDaBusca("20896960")).toBeNull();
    expect(cnesDaBusca("2089 696")).toBeNull();
    expect(cnesDaBusca("")).toBeNull();
  });
});

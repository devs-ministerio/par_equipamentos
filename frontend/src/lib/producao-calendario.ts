export const CORES = [
  "var(--painel-chart-azul)",
  "var(--painel-chart-magenta)",
  "var(--painel-chart-turquesa)",
  "var(--painel-chart-ambar)",
];

export const mesAno = (aaaaMm: string) => aaaaMm.split("-").reverse().join("/");
export const numero = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
/** Meses corridos desde 01/2000, para alinhar séries com início diferente. */
export const absoluto = (aaaaMm: string) => {
  const [a, m] = aaaaMm.split("-").map(Number);
  return a * 12 + (m - 1);
};

/** `AAAA-MM` a partir dos meses corridos. */
export const deAbsoluto = (abs: number) =>
  `${Math.floor(abs / 12)}-${String((abs % 12) + 1).padStart(2, "0")}`;

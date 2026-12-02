export function parsePriceToCents(value: string | null | undefined): number {
  if (!value) return 0;
  const cleaned = value.replace(/[^\d.,]/g, "").trim();
  if (!cleaned) return 0;

  let normalized = cleaned;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  if (lastComma > lastDot) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma) {
    normalized = cleaned.replace(/,/g, "");
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed * 100);
}

export function formatCentsToBrl(cents: number | null | undefined): string {
  if (typeof cents !== "number" || !Number.isFinite(cents)) return "R$ 0,00";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export function formatCaptureMethod(method: string | null | undefined, installments?: number | null): string {
  if (!method) return "";
  const lower = method.toLowerCase();
  if (lower === "pix") return "Pix";
  if (lower === "credit_card" || lower === "credit") {
    return installments && installments > 1 ? `Cartão ${installments}x` : "Cartão de crédito";
  }
  return method;
}

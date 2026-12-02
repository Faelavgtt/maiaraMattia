import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  ExternalLink,
  Home,
  Loader2,
  MessageCircle,
  Paperclip,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { getOrderStatus, verifyOrderPayment, type OrderStatusValue } from "@/lib/api";
import { formatCaptureMethod, formatCentsToBrl } from "@/lib/price";
import { saveTrackedOrder } from "@/lib/saved-orders";
import { buildWhatsappUrl } from "@/lib/whatsapp";

const statusSteps: Array<{ status: OrderStatusValue; label: string; description: string }> = [
  {
    status: "awaiting_payment",
    label: "Pedido registrado",
    description: "Seu pedido foi criado e reservado no ateliê.",
  },
  {
    status: "payment_confirmed",
    label: "Pagamento confirmado",
    description: "Pagamento aprovado! Agora seu pedido entra na fila de criação.",
  },
  {
    status: "in_production",
    label: "Em produção",
    description: "A Maiara está desenhando e preparando sua arte com carinho.",
  },
  {
    status: "awaiting_approval",
    label: "Aguardando aprovação",
    description: "Prévia enviada para você conferir os detalhes finais.",
  },
  {
    status: "finished",
    label: "Finalizado",
    description: "Tudo pronto e entregue!",
  },
];

const OrderStatus = () => {
  const { code } = useParams();
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const token = params.get("token") ?? "";
  const transactionNsu = params.get("transaction_nsu");
  const slug = params.get("slug") ?? params.get("invoice_slug");
  const receiptUrlParam = params.get("receipt_url");
  const isCheckoutReturn = params.get("checkout") === "return" || Boolean(transactionNsu || slug);
  const hasToken = Boolean(token);
  const orderCode = code ?? "";
  const autoVerifiedRef = useRef(false);
  const [verifyFeedback, setVerifyFeedback] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);

  const statusQuery = useQuery({
    queryKey: ["order-status", orderCode, token],
    queryFn: () => getOrderStatus(orderCode, token),
    enabled: Boolean(orderCode && token),
    retry: false,
  });

  const verifyMutation = useMutation({
    mutationFn: () =>
      verifyOrderPayment(orderCode, token, {
        transactionNsu,
        slug,
        receiptUrl: receiptUrlParam,
      }),
    onSuccess: (result) => {
      if (result.paid) {
        setVerifyFeedback("Pagamento confirmado com sucesso!");
      } else {
        setVerifyFeedback("Pagamento ainda pendente. Se você acabou de pagar via Pix, aguarde alguns segundos e clique em verificar novamente.");
      }
      queryClient.invalidateQueries({ queryKey: ["order-status", orderCode, token] });
    },
    onError: (error) => {
      setVerifyFeedback(error instanceof Error ? error.message : "Não foi possível consultar o pagamento agora.");
    },
  });

  useEffect(() => {
    if (!orderCode || !token || !isCheckoutReturn || autoVerifiedRef.current) return;
    if (statusQuery.data && statusQuery.data.paymentStatus === "paid") return;
    autoVerifiedRef.current = true;
    verifyMutation.mutate();
  }, [isCheckoutReturn, orderCode, statusQuery.data, token, verifyMutation]);

  const order = statusQuery.data;

  useEffect(() => {
    if (!order || !token) return;
    saveTrackedOrder({
      code: order.code,
      token,
      statusUrl: `/pedido/${order.code}?token=${token}`,
      product: order.product,
      totalCents: order.paidAmountCents ?? order.totalCents ?? undefined,
      status: order.status,
      createdAt: order.createdAt,
    });
  }, [order, token]);
  const isPaid = Boolean(
    order && (order.paymentStatus === "paid" || (order.status !== "awaiting_payment" && order.status !== "received")),
  );
  const currentStep = getCurrentStep(order?.status);
  const whatsappUrl = buildWhatsappUrl(
    order
      ? `Oi, quero falar sobre o pedido ${order.code}.`
      : `Oi, quero falar sobre meu pedido ${orderCode}.`,
  );

  const paymentMethodLabel = formatCaptureMethod(order?.captureMethod, order?.installments);
  const displayAmountCents = order?.paidAmountCents ?? order?.totalCents ?? 0;
  const showCustomerName = Boolean(order?.customerName && order.customerName !== "Cliente InfinitePay");

  const copyCode = () => {
    if (!orderCode) return;
    navigator.clipboard.writeText(orderCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#faf4ed] px-4 py-10 text-[#8b4114] sm:px-6">
      {/* Subtle Atelier Background */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(#8b4114_0.75px,transparent_0.75px)] [background-size:24px_24px] opacity-[0.06]" />
        <div className="absolute -left-20 top-12 h-72 w-72 rounded-full bg-[#f6c9b8]/35 blur-3xl" />
        <div className="absolute -right-20 bottom-12 h-80 w-80 rounded-full bg-[#dbe3c9]/40 blur-3xl" />
      </div>

      <section className="w-full max-w-2xl overflow-hidden rounded-3xl border border-[#8b4114]/15 bg-white shadow-[0_20px_50px_rgba(93,51,29,0.08)]">
        {/* Top Header */}
        <header className="border-b border-[#8b4114]/10 bg-gradient-to-br from-[#fffaf5] via-white to-[#fbf3ea] px-6 py-6 sm:px-8 sm:py-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8efda] px-3 py-1 font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5f6850]">
              <Sparkles className="h-3.5 w-3.5" />
              Acompanhamento do pedido
            </span>

            {orderCode && (
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#8b4114]/15 bg-white px-3 py-1 font-mono text-xs font-semibold text-[#8b4114] transition-colors hover:bg-[#f8f1e9]"
                title="Copiar código do pedido"
              >
                <span>{orderCode}</span>
                {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-[#76877e]" />}
              </button>
            )}
          </div>

          <h1 className="mt-3 font-sans text-3xl font-extralight tracking-tight text-[#8b4114] sm:text-4xl">
            {showCustomerName ? `Oi, ${order!.customerName.split(" ")[0]}!` : `Pedido ${orderCode || "não encontrado"}`}
          </h1>

          <p className="mt-2 font-sans text-sm font-light leading-relaxed text-[#8b4114]/75 sm:text-base">
            {!hasToken
              ? "Para proteger seu pedido, abra o link completo de acompanhamento."
              : statusQuery.isLoading
                ? "Buscando o andamento atualizado do seu pedido..."
                : statusQuery.isError
                  ? "Não foi possível abrir este acompanhamento. Confira se o link está completo."
                  : isPaid
                    ? "Seu pagamento foi confirmado e seu pedido já está com o ateliê. Acompanhe cada etapa por aqui."
                    : "Seu pedido está reservado. Conclua o pagamento para iniciarmos a produção."}
          </p>
        </header>

        {/* Body */}
        <div className="space-y-6 px-6 py-6 sm:px-8 sm:py-7">
          {statusQuery.isLoading && hasToken ? (
            <div className="flex items-center gap-3 rounded-2xl border border-[#8b4114]/10 bg-[#fffaf5] px-4 py-4 font-sans text-sm font-light">
              <Loader2 className="h-4 w-4 animate-spin text-[#7d876d]" />
              Atualizando informações do pedido...
            </div>
          ) : statusQuery.isError || !hasToken ? (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-4 font-sans text-sm font-light text-amber-950">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>Abra exatamente o link completo de acompanhamento do pedido, incluindo o código depois de `token=`.</span>
            </div>
          ) : order ? (
            <>
              {/* Payment Status Card */}
              <div
                className={`rounded-2xl border p-4 sm:p-5 font-sans text-sm ${
                  isPaid
                    ? "border-emerald-200/90 bg-emerald-50/65 text-emerald-950"
                    : "border-amber-200/90 bg-amber-50/70 text-amber-950"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isPaid ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {verifyMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isPaid ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : (
                        <Clock3 className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <p className="font-medium leading-tight">
                        {verifyMutation.isPending
                          ? "Confirmando pagamento..."
                          : isPaid
                            ? "Pagamento confirmado"
                            : "Aguardando pagamento"}
                      </p>
                      <p className="mt-1 text-xs opacity-80">
                        {displayAmountCents > 0 ? formatCentsToBrl(displayAmountCents) : ""}
                        {paymentMethodLabel ? ` • ${paymentMethodLabel}` : !isPaid ? " • Pix ou cartão" : ""}
                        {order.paidAt ? ` • ${formatShortDate(order.paidAt)}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isPaid && order.receiptUrl && (
                      <a
                        href={order.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-emerald-700 px-4 text-xs font-medium text-white shadow-xs transition-colors hover:bg-emerald-800"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Ver comprovante
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}

                    {!isPaid && order.checkoutUrl && (
                      <a
                        href={order.checkoutUrl}
                        className="inline-flex h-10 items-center gap-2 rounded-full bg-[#7d876d] px-5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#69725b]"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Comprar
                      </a>
                    )}

                    {!isPaid && (
                      <button
                        type="button"
                        disabled={verifyMutation.isPending}
                        onClick={() => verifyMutation.mutate()}
                        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-amber-400/70 bg-white px-4 text-xs font-medium text-amber-950 transition-colors hover:bg-amber-100/60 disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${verifyMutation.isPending ? "animate-spin" : ""}`} />
                        Já paguei
                      </button>
                    )}
                  </div>
                </div>

                {verifyFeedback && (
                  <p className="mt-3 border-t border-current/10 pt-2.5 text-xs font-light">{verifyFeedback}</p>
                )}
              </div>

              {/* Order Summary */}
              <div className="rounded-2xl border border-[#8b4114]/10 bg-[#fffaf5] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 border-b border-[#8b4114]/10 pb-3">
                  <div>
                    <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#76877e]">
                      Resumo do pedido
                    </p>
                    <p className="mt-0.5 font-sans text-xs font-light text-[#8b4114]/65">
                      Criado em {formatShortDate(order.createdAt)}
                    </p>
                  </div>
                  {displayAmountCents > 0 && (
                    <span className="font-sans text-base font-semibold text-[#8b4114]">
                      {formatCentsToBrl(displayAmountCents)}
                    </span>
                  )}
                </div>

                {order.items.length > 0 ? (
                  <ul className="mt-3 divide-y divide-[#8b4114]/10">
                    {order.items.map((item, idx) => (
                      <li key={idx} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                        {item.image_url && (
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#8b4114]/10 bg-[#f0dfd4]">
                            <img src={item.image_url} alt="" className="h-full w-full object-cover" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-sans text-sm font-medium text-[#8b4114]">
                            {item.quantity > 1 ? `${item.quantity}x ` : ""}
                            {item.title}
                          </p>
                          {(item.dimensions || item.category) && (
                            <p className="truncate font-sans text-xs font-light text-[#8b4114]/65">
                              {[item.dimensions, item.category].filter(Boolean).join(" • ")}
                            </p>
                          )}
                        </div>
                        {item.price && (
                          <span className="shrink-0 font-sans text-xs font-semibold text-[#8b4114]">
                            {item.price}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 font-sans text-sm font-light text-[#8b4114]/80">{order.product}</p>
                )}

                {order.files.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#8b4114]/10 pt-3 text-xs text-[#5f6850]">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8efda] px-3 py-1 font-medium">
                      <Paperclip className="h-3.5 w-3.5" />
                      {order.files.length === 1
                        ? `Arquivo anexado: ${order.files[0].file_name}`
                        : `${order.files.length} arquivos anexados`}
                    </span>
                  </div>
                )}
              </div>

              {/* Timeline Stepper */}
              <div>
                <p className="mb-4 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#76877e]">
                  Andamento no ateliê
                </p>
                <ol className="relative space-y-5 pl-2">
                  {statusSteps.map((step, index) => {
                    const done = index <= currentStep;
                    const isCurrent = index === currentStep;
                    const isLast = index === statusSteps.length - 1;
                    const matchingEvent = order.events.find(
                      (ev) => ev.status === step.status || (step.status === "awaiting_payment" && ev.status === "received"),
                    );

                    return (
                      <li key={step.status} className="relative flex items-start gap-3.5">
                        {!isLast && (
                          <span
                            aria-hidden="true"
                            className={`absolute left-[15px] top-8 h-[calc(100%+0.5rem)] w-0.5 ${
                              index < currentStep ? "bg-[#7d876d]" : "bg-[#ddb8a6]/60"
                            }`}
                          />
                        )}

                        <span
                          className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all ${
                            done
                              ? "border-[#7d876d] bg-[#7d876d] text-white"
                              : "border-[#ddb8a6] bg-[#fffaf5] text-[#8b4114]/50"
                          } ${isCurrent ? "ring-4 ring-[#7d876d]/20" : ""}`}
                        >
                          {done ? <Check className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-[#ddb8a6]" />}
                        </span>

                        <div className="min-w-0 flex-1 pt-0.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p
                              className={`font-sans text-sm sm:text-base ${
                                isCurrent
                                  ? "font-semibold text-[#8b4114]"
                                  : done
                                    ? "font-medium text-[#8b4114]/85"
                                    : "font-light text-[#8b4114]/50"
                              }`}
                            >
                              {step.label}
                            </p>
                            {matchingEvent && (
                              <span className="font-sans text-[11px] font-light text-[#76877e]">
                                {formatShortDate(matchingEvent.created_at)}
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-0.5 font-sans text-xs font-light leading-relaxed ${
                              done ? "text-[#8b4114]/70" : "text-[#8b4114]/45"
                            }`}
                          >
                            {step.description}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </>
          ) : null}

          {/* Footer Actions */}
          <div className="flex flex-col gap-2.5 border-t border-[#8b4114]/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#7d876d] px-6 font-sans text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#69725b]"
            >
              <MessageCircle className="h-4 w-4" />
              Falar no WhatsApp
            </a>
            <Link
              to="/"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[#8b4114]/25 px-6 font-sans text-sm font-light text-[#8b4114] transition-colors hover:bg-[#f8f1e9]"
            >
              <Home className="h-4 w-4" />
              Voltar ao site
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
};

function getCurrentStep(status?: OrderStatusValue) {
  if (!status) return 0;
  if (status === "received") return 0;
  return Math.max(0, statusSteps.findIndex((step) => step.status === status));
}

function formatShortDate(dateString?: string | null) {
  if (!dateString) return "";
  try {
    return new Date(dateString).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default OrderStatus;

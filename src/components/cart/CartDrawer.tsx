import { FormEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckCircle2, CreditCard, ExternalLink, Lock, Minus, PackageCheck, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import type { OrderStatusValue } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { formatCentsToBrl, parsePriceToCents } from "@/lib/price";
import { readSavedOrders, removeSavedOrder, savedOrdersUpdatedEvent, type SavedOrder } from "@/lib/saved-orders";

const savedOrderStatusLabels: Record<OrderStatusValue, string> = {
  awaiting_payment: "Aguardando pagamento",
  received: "Recebido",
  payment_confirmed: "Pagamento confirmado",
  in_production: "Em produção",
  awaiting_approval: "Aguardando aprovação",
  finished: "Finalizado",
};

export function CartDrawer() {
  const location = useLocation();
  const { items, isOpen, itemCount, totalCents, totalFormatted, openCart, closeCart, removeItem, updateQuantity, checkout } = useCart();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [statusUrl, setStatusUrl] = useState<string | null>(null);
  const [savedOrders, setSavedOrders] = useState<SavedOrder[]>(() => readSavedOrders());
  const [isTrackingOpen, setIsTrackingOpen] = useState(false);
  const trackingContainerRef = useRef<HTMLDivElement | null>(null);
  const [isMobileView, setIsMobileView] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth < 640);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const syncOrders = () => setSavedOrders(readSavedOrders());
    window.addEventListener(savedOrdersUpdatedEvent, syncOrders);
    window.addEventListener("storage", syncOrders);
    return () => {
      window.removeEventListener(savedOrdersUpdatedEvent, syncOrders);
      window.removeEventListener("storage", syncOrders);
    };
  }, []);

  useEffect(() => {
    if (!isTrackingOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (trackingContainerRef.current && !trackingContainerRef.current.contains(event.target as Node)) {
        setIsTrackingOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsTrackingOpen(false);
    };

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isTrackingOpen]);

  useEffect(() => {
    setIsTrackingOpen(false);
  }, [location.pathname, isOpen]);

  const submitCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    setErrorMessage("");
    setCheckoutUrl(null);
    setStatusUrl(null);

    const form = event.currentTarget;
    const data = new FormData(form);

    try {
      const result = await checkout({
        notes: String(data.get("notes") ?? ""),
      });

      setMessage(`Pedido ${result.code} criado! Redirecionando para o pagamento seguro...`);
      setCheckoutUrl(result.checkoutUrl);
      setStatusUrl(result.statusUrl);
      form?.reset();

      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl;
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Não foi possível iniciar o pagamento.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (location.pathname.startsWith("/admin")) return null;

  const showTrackingShortcut = savedOrders.length > 0 && !location.pathname.startsWith("/pedido/");

  return (
    <>
      <div
        ref={trackingContainerRef}
        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-4 z-40 flex items-end gap-2 sm:bottom-5 sm:right-5 sm:gap-2.5"
      >
        {showTrackingShortcut && (
          <div className="relative">
            <AnimatePresence>
              {isTrackingOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="absolute bottom-[calc(100%+0.75rem)] right-0 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[#8b4114]/15 bg-[#fffaf5] shadow-[0_20px_48px_rgba(93,51,29,0.22)]"
                >
                  <div className="flex items-center justify-between border-b border-[#8b4114]/10 bg-white px-4 py-3">
                    <div>
                      <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.16em] text-[#76877e]">
                        Meus pedidos
                      </p>
                      <p className="font-sans text-sm font-medium text-[#8b4114]">
                        Acompanhar pedido
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsTrackingOpen(false)}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[#8b4114]/10 text-[#8b4114] hover:bg-[#8b4114]/15"
                      aria-label="Fechar acompanhamento"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="max-h-72 space-y-2 overflow-y-auto p-3">
                    {savedOrders.map((saved) => {
                      const statusLabel = saved.status ? savedOrderStatusLabels[saved.status] : "Acompanhar";
                      const isPaid = Boolean(saved.status && saved.status !== "awaiting_payment" && saved.status !== "received");

                      return (
                        <div
                          key={saved.code}
                          className="rounded-xl border border-[#8b4114]/12 bg-white p-3 transition-colors hover:border-[#8b4114]/30"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-semibold text-[#8b4114]">
                                  {saved.code}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 font-sans text-[10px] font-medium ${
                                    isPaid
                                      ? "bg-emerald-50 text-emerald-800"
                                      : "bg-amber-50 text-amber-800"
                                  }`}
                                >
                                  {statusLabel}
                                </span>
                              </div>
                              {saved.product && (
                                <p className="mt-1 truncate font-sans text-xs font-light text-[#8b4114]/80">
                                  {saved.product}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                const updated = removeSavedOrder(saved.code);
                                setSavedOrders(updated);
                                if (updated.length === 0) setIsTrackingOpen(false);
                              }}
                              className="shrink-0 text-[#8b4114]/40 hover:text-[#8b4114]"
                              title="Remover da lista"
                              aria-label={`Remover ${saved.code} da lista`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#8b4114]/8 pt-2">
                            <span className="font-sans text-xs font-semibold text-[#8b4114]">
                              {saved.totalCents && saved.totalCents > 0 ? formatCentsToBrl(saved.totalCents) : ""}
                            </span>
                            <Link
                              to={saved.statusUrl}
                              onClick={() => setIsTrackingOpen(false)}
                              className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[#7d876d] hover:text-[#5f6850]"
                            >
                              Ver andamento
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              onClick={() => setIsTrackingOpen((prev) => !prev)}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              className="inline-flex h-12 items-center gap-2 rounded-full border border-[#8b4114]/20 bg-[#fffaf5] px-4 font-sans text-xs font-medium text-[#8b4114] shadow-[0_14px_30px_rgba(93,51,29,0.16)] sm:h-14 sm:px-5 sm:text-sm"
              aria-label="Acompanhar pedido"
              aria-expanded={isTrackingOpen}
            >
              <PackageCheck className="h-4 w-4 text-[#7d876d] sm:h-5 sm:w-5" />
              <span>Acompanhar</span>
              {savedOrders.length > 1 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#7d876d] px-1.5 text-[11px] text-white">
                  {savedOrders.length}
                </span>
              )}
            </motion.button>
          </div>
        )}

        <motion.button
          type="button"
          onClick={() => {
            setIsTrackingOpen(false);
            openCart();
          }}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-[#8b4114] px-4 font-sans text-xs font-medium text-white shadow-[0_18px_36px_rgba(93,51,29,0.22)] sm:h-14 sm:px-5 sm:text-sm"
          aria-label="Abrir carrinho"
        >
          <ShoppingBag className="h-5 w-5" />
          Pedido
          {itemCount > 0 && (
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-2 text-xs text-[#8b4114]">
              {itemCount}
            </span>
          )}
        </motion.button>
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
            className="fixed inset-0 z-[1000]"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24 }}
              className="absolute inset-0 bg-[#1f1713]/60 backdrop-blur-xs"
              onClick={closeCart}
              aria-label="Fechar carrinho"
            />
            <motion.aside
              initial={isMobileView ? { y: "100%" } : { x: "100%" }}
              animate={isMobileView ? { y: 0 } : { x: 0 }}
              exit={isMobileView ? { y: "100%" } : { x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              className="absolute bottom-0 right-0 flex h-[min(100svh,92vh)] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-[#fffaf5] pb-[env(safe-area-inset-bottom,0px)] shadow-2xl sm:top-0 sm:h-full sm:rounded-none sm:pb-0"
            >
            <div className="flex items-center justify-between border-b border-[#8b4114]/12 px-4 py-3 sm:px-5 sm:py-4">
              <div>
                <p className="font-sans text-xs font-light uppercase tracking-[0.18em] text-[#76877e]">Carrinho</p>
                <h2 className="font-sans text-xl font-extralight text-[#8b4114] sm:text-2xl">Seu pedido</h2>
              </div>
              <button type="button" onClick={closeCart} className="flex h-10 w-10 items-center justify-center rounded-full bg-[#8b4114]/10 text-[#8b4114]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
              {errorMessage && (
                <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 font-sans text-sm font-light text-red-800">
                  {errorMessage}
                </div>
              )}

              {message && (
                <div className="mb-4 rounded-md border border-[#7d876d]/30 bg-white p-3.5 font-sans text-sm font-light text-[#8b4114]">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#7d876d]" />
                    <div className="space-y-2">
                      <p>{message}</p>
                      <div className="flex flex-wrap gap-2">
                        {checkoutUrl && (
                          <a
                            href={checkoutUrl}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#7d876d] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#6a745b]"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Finalizar pagamento
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {statusUrl && (
                          <Link
                            to={statusUrl}
                            onClick={closeCart}
                            className="inline-flex items-center rounded-full border border-[#8b4114]/25 px-3 py-1.5 text-xs font-medium text-[#8b4114] hover:bg-[#f0dfd4]/40"
                          >
                            Acompanhar pedido
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {items.length === 0 ? (
                <div className="rounded-md border border-dashed border-[#8b4114]/20 bg-white/70 px-4 py-10 text-center font-sans text-sm font-light text-[#8b4114]/70">
                  Sua sacola está vazia. Escolha um produto na galeria ou em outros projetos para montar o pedido.
                </div>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => {
                    const unitCents = parsePriceToCents(item.price);
                    const subtotalCents = unitCents * item.quantity;

                    return (
                      <article key={item.id} className="grid grid-cols-[3.75rem_1fr] gap-3 rounded-md border border-[#8b4114]/15 bg-white p-3 sm:grid-cols-[4.5rem_1fr]">
                        <div className="aspect-square overflow-hidden rounded-md bg-[#f0dfd4]">
                          {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover" /> : null}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-sans text-sm font-medium leading-tight text-[#8b4114]">{item.title}</p>
                              <p className="mt-0.5 font-sans text-xs font-light text-[#8b4114]/70">
                                {unitCents > 0
                                  ? item.quantity > 1
                                    ? `${formatCentsToBrl(unitCents)} cada • ${formatCentsToBrl(subtotalCents)}`
                                    : formatCentsToBrl(unitCents)
                                  : item.price ?? item.category ?? "Produto personalizado"}
                              </p>
                            </div>
                            <button type="button" onClick={() => removeItem(item.id)} className="text-[#8b4114]/55 hover:text-[#8b4114]" aria-label={`Remover ${item.title}`}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                            <div className="inline-flex h-9 items-center rounded-full border border-[#ddb8a6] bg-[#fffaf5]">
                              <button type="button" onClick={() => updateQuantity(item.id, item.quantity - 1)} className="flex h-9 w-9 items-center justify-center" aria-label="Diminuir quantidade">
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-6 text-center font-sans text-sm text-[#8b4114]">{item.quantity}</span>
                              <button type="button" onClick={() => updateQuantity(item.id, item.quantity + 1)} className="flex h-9 w-9 items-center justify-center" aria-label="Aumentar quantidade">
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <span className="font-sans text-[11px] font-light text-[#8b4114]/60 sm:text-xs">{item.dimensions}</span>
                          </div>
                        </div>
                      </article>
                    );
                  })}

                  <div className="flex items-center justify-between rounded-md border border-[#8b4114]/15 bg-[#f8f1e9] px-4 py-3">
                    <div>
                      <p className="font-sans text-xs font-light uppercase tracking-[0.14em] text-[#76877e]">Total do pedido</p>
                      <p className="font-sans text-[11px] font-light text-[#8b4114]/65">Pix ou cartão</p>
                    </div>
                    <span className="font-sans text-lg font-semibold text-[#8b4114]">
                      {totalCents > 0 ? totalFormatted : "—"}
                    </span>
                  </div>
                </div>
              )}

              {items.length > 0 && (
                <form onSubmit={submitCheckout} className="mt-4 space-y-3 rounded-md border border-[#8b4114]/15 bg-white p-3.5 sm:mt-5 sm:p-4">
                  <label className="block font-sans text-xs font-light text-[#8b4114]">
                    Observações do pedido (opcional)
                    <textarea
                      name="notes"
                      rows={2}
                      maxLength={600}
                      className="mt-1 w-full resize-none rounded-xl border border-[#ddb8a6] p-3 text-base sm:text-sm outline-none focus:border-[#c68043] sm:min-h-20"
                      placeholder="Cores, nomes, prazo ou detalhes importantes."
                    />
                  </label>
                  <button
                    disabled={isSubmitting}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#7d876d] px-5 font-sans text-sm font-medium text-white transition-colors hover:bg-[#6a745b] disabled:opacity-60"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    {isSubmitting ? "Redirecionando..." : "Comprar"}
                  </button>
                  <p className="flex items-center justify-center gap-1.5 text-center font-sans text-[11px] font-light text-[#8b4114]/65">
                    <Lock className="h-3 w-3 text-[#7d876d]" />
                    Pagamento seguro • Pix ou cartão
                  </p>
                </form>
              )}
            </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

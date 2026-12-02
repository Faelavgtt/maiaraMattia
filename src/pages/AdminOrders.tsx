import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock3,
  CreditCard,
  FolderKanban,
  Kanban,
  Layers,
  List,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { AdminMetricCard } from "@/components/admin/AdminMetricCard";
import { AdminHelpTooltip } from "@/components/admin/AdminHelpTooltip";
import { AdminOrderDrawer } from "@/components/admin/AdminOrderDrawer";
import { AdminOrdersKanban } from "@/components/admin/AdminOrdersKanban";
import { AdminOrdersTable } from "@/components/admin/AdminOrdersTable";
import { AdminToolbar } from "@/components/admin/AdminToolbar";
import {
  deleteAdminOrder,
  listAdminOrders,
  updateAdminOrderStatus,
  verifyAdminOrderPayment,
  type AdminOrderRow,
  type AdminOrderSource,
  type AdminOrderStatus,
  type AdminOrderType,
} from "@/lib/admin-api";
import { formatCentsToBrl } from "@/lib/price";

type ViewMode = "list" | "kanban";
type PaymentFilter = "all" | "paid" | "pending";

const statusTabOptions: { value: AdminOrderStatus | "all"; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "awaiting_payment", label: "Aguardando pagamento" },
  { value: "payment_confirmed", label: "Pagamento ok" },
  { value: "in_production", label: "Em produção" },
  { value: "awaiting_approval", label: "Em revisão" },
  { value: "finished", label: "Finalizados" },
];

const emptyOrders: AdminOrderRow[] = [];

const AdminOrders = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlStatus = searchParams.get("status");
  const initialStatus =
    urlStatus && statusTabOptions.some((tab) => tab.value === urlStatus)
      ? (urlStatus as AdminOrderStatus | "all")
      : "all";

  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderRow | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AdminOrderStatus | "all">(initialStatus);
  const [type, setType] = useState<AdminOrderType | "all">("all");
  const [source, setSource] = useState<AdminOrderSource | "all">("all");
  const [fileState, setFileState] = useState<"all" | "with_files" | "without_files">("all");
  const queryClient = useQueryClient();

  useEffect(() => {
    if (urlStatus && statusTabOptions.some((tab) => tab.value === urlStatus)) {
      setStatus(urlStatus as AdminOrderStatus | "all");
    }
  }, [urlStatus]);

  const handleStatusChange = (nextStatus: AdminOrderStatus | "all") => {
    setStatus(nextStatus);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (nextStatus === "all") {
        p.delete("status");
      } else {
        p.set("status", nextStatus);
      }
      return p;
    });
  };

  const { data, isError, isLoading, refetch } = useQuery({
    queryKey: ["admin-orders"],
    queryFn: listAdminOrders,
    retry: false,
  });

  const orders = data?.orders ?? emptyOrders;

  const updateStatus = useMutation({
    mutationFn: ({ code, nextStatus }: { code: string; nextStatus: AdminOrderStatus }) =>
      updateAdminOrderStatus(
        code,
        nextStatus,
        nextStatus === "payment_confirmed" ? "Pagamento confirmado no painel" : undefined,
      ),
    onSuccess: (updatedData) => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      // Keep drawer updated if open
      if (selectedOrder && selectedOrder.code === updatedData.code) {
        setSelectedOrder((prev) => (prev ? { ...prev, status: updatedData.status } : null));
      }
    },
  });

  const deleteOrder = useMutation({
    mutationFn: deleteAdminOrder,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      setSelectedOrder(null);
    },
  });

  const verifyPayment = useMutation({
    mutationFn: verifyAdminOrderPayment,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      if (result.paid) {
        toast.success(`Pagamento do pedido ${result.code} confirmado pela InfinitePay!`);
      } else {
        toast.info(`Pedido ${result.code} ainda consta como pendente na InfinitePay.`);
      }
      if (selectedOrder && selectedOrder.code === result.code) {
        setSelectedOrder((prev) =>
          prev
            ? {
                ...prev,
                status: result.status,
                payment_status: result.paymentStatus,
                capture_method: result.captureMethod,
                installments: result.installments,
                paid_amount_cents: result.paidAmountCents,
                receipt_url: result.receiptUrl,
                paid_at: result.paidAt,
              }
            : null,
        );
      }
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Erro ao consultar pagamento na InfinitePay.");
    },
  });

  const isOrderPaid = (order: AdminOrderRow) =>
    order.payment_status === "paid" || (order.status !== "awaiting_payment" && order.status !== "received");

  // Calculate dynamic tab counts
  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: orders.length,
      awaiting_payment: 0,
      payment_confirmed: 0,
      in_production: 0,
      awaiting_approval: 0,
      finished: 0,
    };

    orders.forEach((order) => {
      if (counts[order.status] !== undefined) {
        counts[order.status]++;
      }
    });

    return counts;
  }, [orders]);

  const orderStats = useMemo(() => {
    const paidOrders = orders.filter(isOrderPaid);
    const awaitingPayment = orders.filter((order) => !isOrderPaid(order)).length;
    const inProgress = orders.filter((order) =>
      ["payment_confirmed", "in_production", "awaiting_approval"].includes(order.status),
    ).length;
    const paidRevenueCents = paidOrders.reduce(
      (sum, order) => sum + (order.paid_amount_cents ?? order.total_cents ?? 0),
      0,
    );

    return {
      total: orders.length,
      paidCount: paidOrders.length,
      paidRevenueCents,
      awaitingPayment,
      inProgress,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    return orders.filter((order) => {
      const paid = isOrderPaid(order);
      const matchesPayment =
        paymentFilter === "all" ||
        (paymentFilter === "paid" && paid) ||
        (paymentFilter === "pending" && !paid);
      const matchesStatus = status === "all" || order.status === status;
      const matchesType =
        type === "all" || order.order_type === type || (order.items?.some((item) => item.order_type === type) ?? false);
      const matchesSource = source === "all" || order.source === source;
      const matchesFiles =
        fileState === "all" ||
        (fileState === "with_files" && (order.files?.length ?? 0) > 0) ||
        (fileState === "without_files" && (!order.files || order.files.length === 0));
      const matchesSearch =
        searchTerm.length === 0 ||
        [
          order.code,
          order.customer_name,
          order.customer_phone,
          order.customer_email,
          order.product,
          order.colors,
          order.size,
          order.notes,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(searchTerm));

      return matchesPayment && matchesStatus && matchesType && matchesSource && matchesFiles && matchesSearch;
    });
  }, [orders, paymentFilter, search, status, type, source, fileState]);

  const clearFilters = () => {
    setSearch("");
    setPaymentFilter("all");
    handleStatusChange("all");
    setType("all");
    setSource("all");
    setFileState("all");
  };

  return (
    <section className="px-3 py-4 sm:px-5 lg:px-6">
      <div className="mx-auto flex h-full max-w-7xl flex-col gap-4">
        {/* Page Title & View Switcher */}
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#eef4f0] px-2.5 py-1 text-xs font-medium text-[#2d523a]">
              <FolderKanban className="h-3.5 w-3.5" />
              <span>Pedidos do Ateliê</span>
            </div>
            <h1 className="mt-1.5 font-sans text-2xl font-light tracking-tight text-[#8b4114] sm:text-3xl">
              Acompanhar pedidos
            </h1>
            <p className="mt-0.5 max-w-2xl font-sans text-sm font-light leading-relaxed text-[#8b4114]/70">
              Veja quem está esperando pagamento, o que está em produção e quais pedidos precisam de revisão.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/* View Mode Toggle */}
            <div className="flex items-center rounded-xl border border-[#8b4114]/15 bg-white p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-sans text-xs font-medium transition-all ${
                  viewMode === "list"
                    ? "bg-[#8b4114] text-white shadow-2xs"
                    : "text-[#76877e] hover:text-[#8b4114]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>Lista</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("kanban")}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-sans text-xs font-medium transition-all ${
                  viewMode === "kanban"
                    ? "bg-[#8b4114] text-white shadow-2xs"
                    : "text-[#76877e] hover:text-[#8b4114]"
                }`}
              >
                <Kanban className="h-3.5 w-3.5" />
                <span>Etapas</span>
              </button>
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isLoading}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#8b4114]/15 bg-white px-3.5 font-sans text-xs font-light text-[#8b4114] shadow-2xs transition-colors hover:bg-[#f0dfd4] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        {/* Stats Metrics Cards */}
        <div className="grid shrink-0 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <AdminMetricCard
            label="Pagos (InfinitePay)"
            value={orderStats.paidCount}
            icon={CheckCircle2}
            tone="sage"
            subtitle={orderStats.paidRevenueCents > 0 ? `Total confirmado: ${formatCentsToBrl(orderStats.paidRevenueCents)}` : "Confirmados via API"}
            helpText="Pedidos com pagamento confirmado pela InfinitePay ou liberados no painel."
          />
          <AdminMetricCard
            label="Aguardando pagamento"
            value={orderStats.awaitingPayment}
            icon={Clock3}
            tone="amber"
            subtitle="Pendentes na InfinitePay"
            helpText="Checkouts iniciados no site que ainda não receberam confirmação de pagamento."
          />
          <AdminMetricCard
            label="Em andamento"
            value={orderStats.inProgress}
            icon={Layers}
            tone="terracotta"
            subtitle="Produção ou revisão"
            helpText="Pedidos pagos que estão em produção ou aguardando aprovação da arte."
          />
          <AdminMetricCard
            label="Todos os pedidos"
            value={orderStats.total}
            icon={FolderKanban}
            tone="neutral"
            subtitle="Histórico completo"
            helpText="Conta todos os pedidos cadastrados, incluindo pendentes e finalizados."
          />
        </div>

        {/* Highlighted Payment Separation Bar (Paid vs Awaiting Payment) */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#8b4114]/10 bg-white p-2 shadow-2xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-[#8b4114]">
            <CreditCard className="h-3.5 w-3.5 text-[#76877e]" />
            Pagamento InfinitePay:
          </span>
          <button
            type="button"
            onClick={() => setPaymentFilter("all")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 font-sans text-xs font-medium transition-all ${
              paymentFilter === "all"
                ? "bg-[#8b4114] text-white shadow-2xs"
                : "bg-[#f8f1e9] text-[#8b4114] hover:bg-[#f0dfd4]"
            }`}
          >
            <span>Todos</span>
            <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-bold">{orderStats.total}</span>
          </button>
          <button
            type="button"
            onClick={() => setPaymentFilter("paid")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 font-sans text-xs font-medium transition-all ${
              paymentFilter === "paid"
                ? "bg-emerald-700 text-white shadow-2xs"
                : "bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Pagos</span>
            <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-bold">{orderStats.paidCount}</span>
          </button>
          <button
            type="button"
            onClick={() => setPaymentFilter("pending")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 font-sans text-xs font-medium transition-all ${
              paymentFilter === "pending"
                ? "bg-amber-600 text-white shadow-2xs"
                : "bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
            }`}
          >
            <Clock3 className="h-3.5 w-3.5" />
            <span>Aguardando pagamento</span>
            <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-bold">{orderStats.awaitingPayment}</span>
          </button>
        </div>

        {/* Status Segmented Tabs Bar (Shopify style) */}
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0 scroll-smooth">
          <div className="sticky left-0 z-10 flex shrink-0 items-center gap-1 rounded-xl border border-[#8b4114]/10 bg-[#fffaf5] px-3 py-2 text-xs font-medium text-[#8b4114] shadow-sm">
            Situação
            <AdminHelpTooltip label="Clique em uma situação para ver apenas os pedidos daquela etapa." />
          </div>
          {statusTabOptions.map((tab) => {
            const isActive = status === tab.value;
            const count = tabCounts[tab.value] ?? 0;

            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => handleStatusChange(tab.value)}
                  className={`flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-4 py-2 font-sans text-xs font-medium transition-all ${
                  isActive
                    ? "bg-[#8b4114] text-white shadow-sm ring-1 ring-[#8b4114]"
                    : "border border-[#8b4114]/10 bg-white text-[#76877e] hover:bg-[#fffaf5] hover:text-[#8b4114]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    isActive ? "bg-white/20 text-white" : "bg-[#f8f1e9] text-[#8b4114]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Advanced Filters Toolbar */}
        <AdminToolbar
          search={search}
          status={status}
          type={type}
          source={source}
          fileState={fileState}
          onSearchChange={setSearch}
          onStatusChange={handleStatusChange}
          onTypeChange={setType}
          onSourceChange={setSource}
          onFileStateChange={setFileState}
          onClearFilters={clearFilters}
        />

        {/* View Mode: List vs Kanban Board */}
        <div className="min-h-0 flex-1 pr-1.5 lg:pr-2">
          {viewMode === "list" ? (
            <AdminOrdersTable
              orders={filteredOrders}
              onSelectOrder={(order) => setSelectedOrder(order)}
              onStatusChange={(code, nextStatus) => updateStatus.mutate({ code, nextStatus })}
              onDeleteOrder={(code) => deleteOrder.mutate(code)}
              isUpdatingStatus={updateStatus.isPending}
              isDeletingOrder={deleteOrder.isPending}
            />
          ) : (
            <AdminOrdersKanban
              orders={filteredOrders}
              onSelectOrder={(order) => setSelectedOrder(order)}
              onStatusChange={(code, nextStatus) => updateStatus.mutate({ code, nextStatus })}
              isUpdatingStatus={updateStatus.isPending}
            />
          )}
        </div>

        {/* Full Order Detail Drawer */}
        <AdminOrderDrawer
          order={selectedOrder}
          isOpen={Boolean(selectedOrder)}
          onClose={() => setSelectedOrder(null)}
          onStatusChange={(code, nextStatus) => updateStatus.mutate({ code, nextStatus })}
          onDeleteOrder={(code) => deleteOrder.mutate(code)}
          onVerifyPayment={(code) => verifyPayment.mutate(code)}
          isUpdatingStatus={updateStatus.isPending}
          isDeletingOrder={deleteOrder.isPending}
          isVerifyingPayment={verifyPayment.isPending}
        />
      </div>
    </section>
  );
};

export default AdminOrders;

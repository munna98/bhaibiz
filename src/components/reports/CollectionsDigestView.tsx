import { useState, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { formatINR } from "@/lib/workers";
import { formatDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import type { ReportData, ReportWorker } from "@/lib/report-data";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { WorkerAvatar } from "@/components/workers/WorkerFields";
import {
  ReceiptText,
  Banknote,
  Smartphone,
  Building2,
  ExternalLink,
  Receipt,
  CreditCard,
} from "lucide-react";

interface CollectionsDigestViewProps {
  data: ReportData;
  from: string;
  to: string;
  status?: string;
  workerId?: string;
  accMap: Map<string, string>;
}

export type WorkerCollectionGroup = {
  worker: ReportWorker;
  totalCollectedPaise: number;
  cashPaise: number;
  upiPaise: number;
  bankPaise: number;
  receipts: ReportData["payments"];
};

export function CollectionsDigestView({
  data,
  from,
  to,
  status = "active",
  workerId = "",
  accMap,
}: CollectionsDigestViewProps) {
  const t = useT();
  const [selectedMethod, setSelectedMethod] = useState<"all" | "cash" | "upi" | "bank">("all");
  const [selectedReceipt, setSelectedReceipt] = useState<ReportData["payments"][0] | null>(null);

  // Filter payments in date range, non-voided, matching worker/status filters
  const validPayments = useMemo(() => {
    const workers = data.workers.filter((w) => {
      if (workerId && w.id !== workerId) return false;
      if (status !== "all" && w.status !== status) return false;
      return true;
    });
    const workerIds = new Set(workers.map((w) => w.id));

    return data.payments.filter((p) => {
      if (!workerIds.has(p.worker_id)) return false;
      if (p.paid_on < from || p.paid_on > to) return false;
      if (p.voided_at) return false;
      if (selectedMethod !== "all" && p.method.toLowerCase() !== selectedMethod) return false;
      return true;
    });
  }, [data, from, to, status, workerId, selectedMethod]);

  // Totals for split bar
  const { totalPaise, cashPaise, upiPaise, bankPaise, cashPercent, upiPercent } = useMemo(() => {
    let cash = 0;
    let upi = 0;
    let bank = 0;

    for (const p of validPayments) {
      const m = p.method.toLowerCase();
      if (m === "cash") cash += p.amount_paise;
      else if (m === "upi") upi += p.amount_paise;
      else bank += p.amount_paise;
    }

    const total = cash + upi + bank;
    const cPct = total > 0 ? Math.round((cash / total) * 100) : 0;
    const uPct = total > 0 ? Math.round((upi / total) * 100) : 0;

    return {
      totalPaise: total,
      cashPaise: cash,
      upiPaise: upi,
      bankPaise: bank,
      cashPercent: cPct,
      upiPercent: uPct,
    };
  }, [validPayments]);

  // Group payments by worker
  const workerGroups = useMemo(() => {
    const workerById = new Map(data.workers.map((w) => [w.id, w]));
    const map = new Map<string, WorkerCollectionGroup>();

    for (const p of validPayments) {
      const w = workerById.get(p.worker_id);
      if (!w) continue;

      let g = map.get(w.id);
      if (!g) {
        g = {
          worker: w,
          totalCollectedPaise: 0,
          cashPaise: 0,
          upiPaise: 0,
          bankPaise: 0,
          receipts: [],
        };
        map.set(w.id, g);
      }

      g.totalCollectedPaise += p.amount_paise;
      const m = p.method.toLowerCase();
      if (m === "cash") g.cashPaise += p.amount_paise;
      else if (m === "upi") g.upiPaise += p.amount_paise;
      else g.bankPaise += p.amount_paise;
      g.receipts.push(p);
    }

    return Array.from(map.values()).sort(
      (a, b) => b.totalCollectedPaise - a.totalCollectedPaise,
    );
  }, [validPayments, data.workers]);

  return (
    <div className="space-y-4">
      {/* Hero Cash vs Digital Split Bar */}
      <Card className="border shadow-2xs overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t("Payment Mode Distribution")}
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground mt-0.5">
                {formatINR(totalPaise)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Badge
                variant="outline"
                className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-medium gap-1"
              >
                <Banknote className="h-3 w-3" />
                <span>{t("Cash")}: {formatINR(cashPaise)} ({cashPercent}%)</span>
              </Badge>
              <Badge
                variant="outline"
                className="border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 font-medium gap-1"
              >
                <Smartphone className="h-3 w-3" />
                <span>{t("UPI")}: {formatINR(upiPaise)} ({upiPercent}%)</span>
              </Badge>
              {bankPaise > 0 && (
                <Badge
                  variant="outline"
                  className="border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 font-medium gap-1"
                >
                  <Building2 className="h-3 w-3" />
                  <span>{t("Bank")}: {formatINR(bankPaise)}</span>
                </Badge>
              )}
            </div>
          </div>

          {/* Dual-color Ratio Bar */}
          <div className="space-y-1">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
              <div
                style={{ width: `${cashPercent}%` }}
                className="bg-emerald-500 dark:bg-emerald-600 transition-all"
                title={`Cash: ${cashPercent}%`}
              />
              <div
                style={{ width: `${upiPercent}%` }}
                className="bg-indigo-500 dark:bg-indigo-600 transition-all"
                title={`UPI: ${upiPercent}%`}
              />
              <div
                style={{ width: `${Math.max(0, 100 - cashPercent - upiPercent)}%` }}
                className="bg-sky-500 dark:bg-sky-600 transition-all"
                title={`Bank: ${100 - cashPercent - upiPercent}%`}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Method Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={selectedMethod === "all" ? "default" : "outline"}
            className="h-7 text-xs px-2.5 font-medium"
            onClick={() => setSelectedMethod("all")}
          >
            {t("All Payments")} ({validPayments.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={selectedMethod === "cash" ? "default" : "outline"}
            className={cn(
              "h-7 text-xs px-2.5 font-medium gap-1",
              selectedMethod !== "cash" && "text-emerald-700 dark:text-emerald-300",
            )}
            onClick={() => setSelectedMethod("cash")}
          >
            <Banknote className="h-3 w-3" />
            <span>{t("Cash Only")}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={selectedMethod === "upi" ? "default" : "outline"}
            className={cn(
              "h-7 text-xs px-2.5 font-medium gap-1",
              selectedMethod !== "upi" && "text-indigo-700 dark:text-indigo-300",
            )}
            onClick={() => setSelectedMethod("upi")}
          >
            <Smartphone className="h-3 w-3" />
            <span>{t("UPI Only")}</span>
          </Button>
        </div>
      </div>

      {/* Worker Grouped Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {workerGroups.map((g) => {
          const accName = g.worker.accommodation_id
            ? accMap.get(g.worker.accommodation_id)
            : null;

          return (
            <Card
              key={g.worker.id}
              className="overflow-hidden border transition-all hover:border-primary/50 shadow-2xs"
            >
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <WorkerAvatar
                      name={g.worker.full_name}
                      size="sm"
                      className="h-8 w-8 text-xs shrink-0 mt-0.5"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Link
                          to="/app/workers/$workerId"
                          params={{ workerId: g.worker.id }}
                          className="font-bold text-sm sm:text-base text-primary hover:underline"
                        >
                          {g.worker.full_name}
                        </Link>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {g.worker.worker_code}
                        </Badge>
                        {accName && (
                          <Badge variant="secondary" className="text-[10px]">
                            {accName}
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {g.receipts.length} {t("receipts recorded")}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] text-muted-foreground">{t("Total Paid")}</div>
                    <div className="text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-400">
                      {formatINR(g.totalCollectedPaise)}
                    </div>
                  </div>
                </div>

                {/* Receipt Pills Chips */}
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-muted-foreground">
                    {t("Receipts in this period")}:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {g.receipts.map((rcpt) => (
                      <button
                        key={rcpt.id}
                        type="button"
                        onClick={() => setSelectedReceipt(rcpt)}
                        className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2 py-1 text-xs font-medium transition-all hover:bg-muted hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Receipt className="h-3 w-3 text-muted-foreground" />
                        <span className="font-semibold text-foreground">
                          {formatINR(rcpt.amount_paise)}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          ({t(rcpt.method)})
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          · {formatDate(rcpt.paid_on).slice(0, 6)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {!workerGroups.length && (
          <div className="col-span-full rounded-lg border bg-card p-8 text-center text-muted-foreground">
            <ReceiptText className="mx-auto h-8 w-8 opacity-40" />
            <p className="mt-2 text-sm font-medium">{t("No payment receipts in this period.")}</p>
          </div>
        )}
      </div>

      {/* RECEIPT INSPECTION DRAWER */}
      <Sheet open={!!selectedReceipt} onOpenChange={(open) => !open && setSelectedReceipt(null)}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto sm:max-w-md sm:mx-auto sm:rounded-t-xl">
          {selectedReceipt && (
            <div className="space-y-4">
              <SheetHeader className="text-left border-b pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <SheetTitle className="text-base font-bold flex items-center gap-2">
                      <Receipt className="h-4 w-4 text-emerald-600" />
                      <span>{selectedReceipt.receipt_no}</span>
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                      {t("Payment Receipt Details")}
                    </SheetDescription>
                  </div>
                  <Link
                    to="/app/receipts/$paymentId"
                    params={{ paymentId: selectedReceipt.id }}
                    className="text-xs text-primary hover:underline flex items-center gap-1 font-semibold"
                  >
                    <span>{t("Print / View")}</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </SheetHeader>

              <div className="space-y-3 text-xs">
                <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("Receipt No")}</span>
                    <span className="font-mono font-bold">{selectedReceipt.receipt_no}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("Date Received")}</span>
                    <span className="font-medium">{formatDate(selectedReceipt.paid_on)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("Payment Mode")}</span>
                    <Badge variant="outline" className="capitalize text-[10px]">
                      {t(selectedReceipt.method)}
                    </Badge>
                  </div>
                  <div className="flex justify-between border-t pt-2">
                    <span className="text-muted-foreground font-semibold">{t("Amount Received")}</span>
                    <span className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {formatINR(selectedReceipt.amount_paise)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

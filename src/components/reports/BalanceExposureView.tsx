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
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Receipt,
  ExternalLink,
  Coins,
  ShieldAlert,
  Clock,
  ArrowUpRight,
  HandCoins,
} from "lucide-react";

interface BalanceExposureViewProps {
  data: ReportData;
  kind: "outstanding" | "advances";
  to: string;
  status?: string;
  workerId?: string;
  accommodationId?: string;
  accMap: Map<string, string>;
  onlyDue?: boolean;
}

export type WorkerBalanceRow = {
  worker: ReportWorker;
  // Outstanding fields
  earnedPaise: number;
  collectedPaise: number;
  adjustedPaise: number;
  netDuePaise: number;
  collectionRate: number;
  lastWorkDate: string | null;
  lastPaymentDate: string | null;
  daysSinceWork: number | null;
  // Advance fields
  givenPaise: number;
  repaidPaise: number;
  balancePaise: number;
  repaidRate: number;
  // Risk tier
  cohort: "risk" | "active_due" | "settled";
};

export function BalanceExposureView({
  data,
  kind,
  to,
  status = "active",
  workerId = "",
  accommodationId = "",
  accMap,
  onlyDue = false,
}: BalanceExposureViewProps) {
  const t = useT();
  const [filterCohort, setFilterCohort] = useState<"all" | "risk" | "active_due" | "settled">("all");
  const [selectedWorker, setSelectedWorker] = useState<WorkerBalanceRow | null>(null);

  const rows = useMemo(() => {
    const workers = data.workers.filter((w) => {
      if (workerId && w.id !== workerId) return false;
      if (status !== "all" && w.status !== status) return false;
      if (accommodationId) {
        if (accommodationId === "none") {
          if (w.accommodation_id) return false;
        } else if (w.accommodation_id !== accommodationId) {
          return false;
        }
      }
      return true;
    });

    const toDateMs = new Date(`${to}T00:00:00Z`).getTime();

    // Pre-group arrays by worker_id in O(N) instead of scanning per worker
    const earnedByWorker = new Map<string, number>();
    const collectedByWorker = new Map<string, number>();
    const adjustedByWorker = new Map<string, number>();
    const lastWorkByWorker = new Map<string, string>();
    const lastPayByWorker = new Map<string, string>();
    const givenByWorker = new Map<string, number>();
    const repaidByWorker = new Map<string, number>();

    if (kind === "outstanding") {
      for (const c of data.commission) {
        if (c.work_date <= to) {
          earnedByWorker.set(c.worker_id, (earnedByWorker.get(c.worker_id) ?? 0) + c.amount_paise);
        }
      }
      for (const p of data.payments) {
        if (p.paid_on <= to && !p.voided_at) {
          collectedByWorker.set(p.worker_id, (collectedByWorker.get(p.worker_id) ?? 0) + p.amount_paise);
          const prev = lastPayByWorker.get(p.worker_id);
          if (!prev || p.paid_on > prev) lastPayByWorker.set(p.worker_id, p.paid_on);
        }
      }
      for (const a of data.adjustments) {
        if (a.on_date <= to) {
          const delta = a.kind === "debit" ? -a.amount_paise : a.amount_paise;
          adjustedByWorker.set(a.worker_id, (adjustedByWorker.get(a.worker_id) ?? 0) + delta);
        }
      }
      for (const att of data.attendance) {
        if (att.status === "worked" && att.work_date <= to) {
          const prev = lastWorkByWorker.get(att.worker_id);
          if (!prev || att.work_date > prev) lastWorkByWorker.set(att.worker_id, att.work_date);
        }
      }
    } else {
      for (const adv of data.advances) {
        if (adv.given_on <= to) {
          givenByWorker.set(adv.worker_id, (givenByWorker.get(adv.worker_id) ?? 0) + adv.amount_paise);
        }
      }
      for (const rep of data.repayments) {
        if (rep.paid_on <= to) {
          repaidByWorker.set(rep.worker_id, (repaidByWorker.get(rep.worker_id) ?? 0) + rep.amount_paise);
        }
      }
    }

    const result: WorkerBalanceRow[] = [];

    for (const w of workers) {
      if (kind === "outstanding") {
        const opening = w.opening_balance_paise ?? 0;
        const earned = earnedByWorker.get(w.id) ?? 0;
        const collected = collectedByWorker.get(w.id) ?? 0;
        const adjusted = adjustedByWorker.get(w.id) ?? 0;
        const netDue = Math.max(0, opening + earned - collected - adjusted);

        const totalEarnedAndOpening = earned + opening;
        const collectionRate =
          totalEarnedAndOpening > 0
            ? Math.min(100, Math.round((collected / totalEarnedAndOpening) * 100))
            : 100;

        const lastWorkDate = lastWorkByWorker.get(w.id) ?? null;

        let daysSinceWork: number | null = null;
        if (lastWorkDate) {
          const lastMs = new Date(`${lastWorkDate}T00:00:00Z`).getTime();
          daysSinceWork = Math.max(0, Math.round((toDateMs - lastMs) / 86400000));
        }

        const lastPaymentDate = lastPayByWorker.get(w.id) ?? null;

        // Cohort determination:
        // High Risk: Dues > 0 and (inactive or no work in 7+ days or dues > ₹4,000 with low work)
        let cohort: WorkerBalanceRow["cohort"] = "settled";
        if (netDue > 0) {
          if (w.status === "inactive" || (daysSinceWork !== null && daysSinceWork > 7) || (daysSinceWork === null && netDue > 0)) {
            cohort = "risk";
          } else {
            cohort = "active_due";
          }
        }

        result.push({
          worker: w,
          earnedPaise: earned,
          collectedPaise: collected,
          adjustedPaise: adjusted,
          netDuePaise: netDue,
          collectionRate,
          lastWorkDate,
          lastPaymentDate,
          daysSinceWork,
          givenPaise: 0,
          repaidPaise: 0,
          balancePaise: 0,
          repaidRate: 0,
          cohort,
        });
      } else {
        // Advances
        const given = givenByWorker.get(w.id) ?? 0;
        const repaid = repaidByWorker.get(w.id) ?? 0;
        const balance = Math.max(0, given - repaid);
        const repaidRate = given > 0 ? Math.min(100, Math.round((repaid / given) * 100)) : 100;

        let cohort: WorkerBalanceRow["cohort"] = "settled";
        if (balance > 0) {
          if (w.status === "inactive" || balance > 400000) {
            cohort = "risk";
          } else {
            cohort = "active_due";
          }
        }

        result.push({
          worker: w,
          earnedPaise: 0,
          collectedPaise: 0,
          adjustedPaise: 0,
          netDuePaise: 0,
          collectionRate: 0,
          lastWorkDate: null,
          lastPaymentDate: null,
          daysSinceWork: null,
          givenPaise: given,
          repaidPaise: repaid,
          balancePaise: balance,
          repaidRate,
          cohort,
        });
      }
    }

    // Sort by largest balance first
    return result.sort((a, b) => {
      const balA = kind === "outstanding" ? a.netDuePaise : a.balancePaise;
      const balB = kind === "outstanding" ? b.netDuePaise : b.balancePaise;
      return balB - balA;
    });
  }, [data, kind, to, status, workerId, accommodationId]);

  // Apply "Only due" and cohort filter
  const displayRows = useMemo(() => {
    let list = rows;
    if (onlyDue) {
      list = list.filter((r) => (kind === "outstanding" ? r.netDuePaise > 0 : r.balancePaise > 0));
    }
    if (filterCohort !== "all") {
      list = list.filter((r) => r.cohort === filterCohort);
    }
    return list;
  }, [rows, onlyDue, filterCohort, kind]);

  const cohortCounts = useMemo(() => {
    const risk = rows.filter((r) => r.cohort === "risk").length;
    const active_due = rows.filter((r) => r.cohort === "active_due").length;
    const settled = rows.filter((r) => r.cohort === "settled").length;
    return { risk, active_due, settled };
  }, [rows]);

  return (
    <div className="space-y-4">
      {/* Cohort Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={filterCohort === "all" ? "default" : "outline"}
            className="h-7 text-xs px-2.5 font-medium"
            onClick={() => setFilterCohort("all")}
          >
            {t("All")} ({rows.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filterCohort === "risk" ? "default" : "outline"}
            className={cn(
              "h-7 text-xs px-2.5 font-medium gap-1",
              filterCohort !== "risk" && "text-rose-700 dark:text-rose-300",
            )}
            onClick={() => setFilterCohort("risk")}
          >
            <ShieldAlert className={cn("h-3.5 w-3.5", filterCohort !== "risk" && "text-rose-500")} />
            <span>{t("High Exposure / Flight Risk")} ({cohortCounts.risk})</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filterCohort === "active_due" ? "default" : "outline"}
            className={cn(
              "h-7 text-xs px-2.5 font-medium gap-1",
              filterCohort !== "active_due" && "text-amber-700 dark:text-amber-300",
            )}
            onClick={() => setFilterCohort("active_due")}
          >
            <Coins className={cn("h-3.5 w-3.5", filterCohort !== "active_due" && "text-amber-500")} />
            <span>{t("Active Revolving")} ({cohortCounts.active_due})</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filterCohort === "settled" ? "default" : "outline"}
            className={cn(
              "h-7 text-xs px-2.5 font-medium gap-1",
              filterCohort !== "settled" && "text-emerald-700 dark:text-emerald-300",
            )}
            onClick={() => setFilterCohort("settled")}
          >
            <CheckCircle2 className={cn("h-3.5 w-3.5", filterCohort !== "settled" && "text-emerald-500")} />
            <span>{t("Settled / Clear")} ({cohortCounts.settled})</span>
          </Button>
        </div>
      </div>

      {/* Worker Cards Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {displayRows.map((r) => {
          const accName = r.worker.accommodation_id ? accMap.get(r.worker.accommodation_id) : null;
          const isOutstanding = kind === "outstanding";
          const primaryBalance = isOutstanding ? r.netDuePaise : r.balancePaise;
          const isSettled = primaryBalance === 0;

          return (
            <Card
              key={r.worker.id}
              className={cn(
                "overflow-hidden border transition-all hover:border-primary/50 shadow-2xs",
                r.cohort === "risk" && "border-rose-200/80 bg-rose-500/[0.02] dark:border-rose-900/60",
                r.cohort === "settled" && "opacity-85",
              )}
            >
              <CardContent className="p-4 space-y-3">
                {/* Worker Header & Due Amount Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <WorkerAvatar
                      name={r.worker.full_name}
                      size="sm"
                      className="h-8 w-8 text-xs shrink-0 mt-0.5"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Link
                          to="/app/workers/$workerId"
                          params={{ workerId: r.worker.id }}
                          className="font-bold text-sm sm:text-base text-primary hover:underline"
                        >
                          {r.worker.full_name}
                        </Link>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {r.worker.worker_code}
                        </Badge>
                        {accName && (
                          <Badge variant="secondary" className="text-[10px]">
                            {accName}
                          </Badge>
                        )}
                        {r.worker.status === "inactive" && (
                          <Badge variant="destructive" className="text-[9px] uppercase">
                            {t("inactive")}
                          </Badge>
                        )}
                      </div>

                    <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
                      {isOutstanding && r.lastWorkDate && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3 text-muted-foreground" />
                          {r.daysSinceWork === 0
                            ? t("Worked today")
                            : `${t("Last worked")} ${r.daysSinceWork}d ${t("ago")}`}
                        </span>
                      )}
                      {isOutstanding && !r.lastWorkDate && (
                        <span className="text-rose-600 dark:text-rose-400 font-medium">
                          {t("No attendance recorded")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Net Due Highlight */}
                <div className="text-right">
                    <div className="text-[11px] text-muted-foreground">
                      {t(isOutstanding ? "Net Balance" : "Advance Loan")}
                    </div>
                    <div
                      className={cn(
                        "text-lg font-bold tracking-tight",
                        isSettled
                          ? "text-emerald-600 dark:text-emerald-400"
                          : r.cohort === "risk"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-foreground",
                      )}
                    >
                      {isSettled ? t("Settled (₹0)") : formatINR(primaryBalance)}
                    </div>
                  </div>
                </div>

                {/* Visual Progress / Flow Meter */}
                {isOutstanding ? (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        {t("Recovery")}: <strong className="text-foreground">{r.collectionRate}%</strong>
                      </span>
                      <span className="text-muted-foreground text-[11px]">
                        {t("Collected")}: {formatINR(r.collectedPaise)} / {formatINR(r.earnedPaise)}
                      </span>
                    </div>
                    <Progress value={r.collectionRate} className="h-2" />
                  </div>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        {t("Repaid")}: <strong className="text-foreground">{r.repaidRate}%</strong>
                      </span>
                      <span className="text-muted-foreground text-[11px]">
                        {formatINR(r.repaidPaise)} / {formatINR(r.givenPaise)}
                      </span>
                    </div>
                    <Progress value={r.repaidRate} className="h-2" />
                  </div>
                )}

                {/* Bottom Action Footer */}
                <div className="flex items-center justify-between pt-2 border-t text-xs">
                  <div className="flex items-center gap-1.5">
                    {r.cohort === "risk" && (
                      <Badge
                        variant="outline"
                        className="border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 text-[10px] gap-1"
                      >
                        <AlertTriangle className="h-3 w-3" />
                        {t("Flight Risk Alert")}
                      </Badge>
                    )}
                    {r.cohort === "active_due" && (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        {t("Revolving Balance")}
                      </Badge>
                    )}
                    {r.cohort === "settled" && (
                      <Badge variant="outline" className="border-emerald-300 text-emerald-700 text-[10px]">
                        {t("All Clear")}
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs px-2.5 font-medium"
                      onClick={() => setSelectedWorker(r)}
                    >
                      {t("View Ledger")}
                    </Button>
                    {!isSettled && (
                      <Link
                        to="/app/workers/$workerId"
                        params={{ workerId: r.worker.id }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        <span>{t("Collect")}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {!displayRows.length && (
          <div className="col-span-full rounded-lg border bg-card p-8 text-center text-muted-foreground">
            <Coins className="mx-auto h-8 w-8 opacity-40" />
            <p className="mt-2 text-sm font-medium">{t("No worker balances match this filter.")}</p>
          </div>
        )}
      </div>

      {/* DETAIL INSPECTION DRAWER */}
      <Sheet open={!!selectedWorker} onOpenChange={(open) => !open && setSelectedWorker(null)}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto sm:max-w-md sm:mx-auto sm:rounded-t-xl">
          {selectedWorker && (
            <div className="space-y-4">
              <SheetHeader className="text-left border-b pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <SheetTitle className="text-base font-bold flex items-center gap-2">
                      <span>{selectedWorker.worker.full_name}</span>
                      <Badge variant="outline" className="font-mono text-xs">
                        {selectedWorker.worker.worker_code}
                      </Badge>
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                      {t("Financial statement through")} {formatDate(to)}
                    </SheetDescription>
                  </div>
                  <Link
                    to="/app/workers/$workerId"
                    params={{ workerId: selectedWorker.worker.id }}
                    className="text-xs text-primary hover:underline flex items-center gap-1 font-medium"
                  >
                    <span>{t("Worker Profile")}</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </SheetHeader>

              {/* KPI Summary Grid */}
              {kind === "outstanding" ? (
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground">{t("Commission")}</div>
                    <div className="text-base font-bold text-foreground mt-0.5">
                      {formatINR(selectedWorker.earnedPaise)}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground">{t("Collected")}</div>
                    <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {formatINR(selectedWorker.collectedPaise)}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground">{t("Adjustments")}</div>
                    <div className="text-base font-bold text-muted-foreground mt-0.5">
                      {formatINR(selectedWorker.adjustedPaise)}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground">{t("Net Due")}</div>
                    <div className="text-base font-bold text-primary mt-0.5">
                      {formatINR(selectedWorker.netDuePaise)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground">{t("Total Disbursed")}</div>
                    <div className="text-base font-bold text-foreground mt-0.5">
                      {formatINR(selectedWorker.givenPaise)}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground">{t("Total Repaid")}</div>
                    <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {formatINR(selectedWorker.repaidPaise)}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground">{t("Remaining Balance")}</div>
                    <div className="text-base font-bold text-primary mt-0.5">
                      {formatINR(selectedWorker.balancePaise)}
                    </div>
                  </div>
                </div>
              )}

              {/* Recent Payment Receipts */}
              <div>
                <h4 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center justify-between">
                  <span>{t("Recent Cleared Payments")}</span>
                  <Receipt className="h-3.5 w-3.5" />
                </h4>
                <div className="max-h-[220px] overflow-y-auto divide-y rounded-lg border text-xs">
                  {(() => {
                    const cleared = data.payments
                      .filter((p) => p.worker_id === selectedWorker.worker.id && !p.voided_at && p.paid_on <= to)
                      .sort((a, b) => b.paid_on.localeCompare(a.paid_on));
                    return cleared.length === 0 ? (
                      <div className="p-4 text-center text-muted-foreground">
                        {t("No payment records on file.")}
                      </div>
                    ) : (
                      cleared.map((p) => (
                        <div key={p.id} className="flex items-center justify-between p-2.5">
                          <div>
                            <div className="font-semibold text-foreground">
                              {formatINR(p.amount_paise)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {formatDate(p.paid_on)} · {p.receipt_no}
                            </div>
                          </div>
                          <Badge variant="outline" className="capitalize text-[10px]">
                            {t(p.method)}
                          </Badge>
                        </div>
                      ))
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

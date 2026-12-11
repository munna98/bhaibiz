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
  TrendingUp,
  Award,
  Calendar,
  ExternalLink,
  Coins,
  Receipt,
  Layers,
  ArrowUpRight,
} from "lucide-react";

interface CommissionEarnedViewProps {
  data: ReportData;
  from: string;
  to: string;
  status?: string;
  workerId?: string;
  accommodationId?: string;
  accMap: Map<string, string>;
}

export type WorkerWeekEarning = {
  label: string;
  from: string;
  to: string;
  amountPaise: number;
};

export type WorkerCommissionRow = {
  worker: ReportWorker;
  rank: number;
  totalEarnedPaise: number;
  shiftCount: number;
  avgPerShiftPaise: number;
  companySharePercent: number;
  weeklyBreakdown: WorkerWeekEarning[];
  entries: { id: string; work_date: string; amount_paise: number }[];
};

export function CommissionEarnedView({
  data,
  from,
  to,
  status = "active",
  workerId = "",
  accommodationId = "",
  accMap,
}: CommissionEarnedViewProps) {
  const t = useT();
  const [filterTier, setFilterTier] = useState<"all" | "top" | "active" | "zero">("all");
  const [selectedWorker, setSelectedWorker] = useState<WorkerCommissionRow | null>(null);

  // Split date range into 7-day chunks for weekly breakdown
  const weekRanges = useMemo(() => {
    const chunks: { label: string; from: string; to: string }[] = [];
    let start = new Date(`${from}T00:00:00Z`);
    const endBound = new Date(`${to}T00:00:00Z`);
    let weekIndex = 1;

    while (start <= endBound) {
      const nextEnd = new Date(start);
      nextEnd.setUTCDate(nextEnd.getUTCDate() + 6);
      const actualEnd = nextEnd > endBound ? endBound : nextEnd;

      chunks.push({
        label: `W${weekIndex}`,
        from: start.toISOString().slice(0, 10),
        to: actualEnd.toISOString().slice(0, 10),
      });

      const nextStart = new Date(actualEnd);
      nextStart.setUTCDate(nextStart.getUTCDate() + 1);
      start = nextStart;
      weekIndex++;
    }
    return chunks;
  }, [from, to]);

  // Compute worker commission rows
  const { rows, grandTotalPaise, totalShiftsAll, avgEarningPerWorkerPaise } = useMemo(() => {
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

    // Group commission by worker
    const commByWorker = new Map<string, { id: string; work_date: string; amount_paise: number }[]>();
    for (const c of data.commission) {
      if (c.work_date >= from && c.work_date <= to) {
        let arr = commByWorker.get(c.worker_id);
        if (!arr) {
          arr = [];
          commByWorker.set(c.worker_id, arr);
        }
        arr.push(c);
      }
    }

    let grandTotal = 0;
    let totalShifts = 0;

    const preliminary: Omit<WorkerCommissionRow, "rank" | "companySharePercent">[] = [];

    for (const w of workers) {
      const entries = (commByWorker.get(w.id) ?? []).sort((a, b) => b.work_date.localeCompare(a.work_date));
      const totalEarned = entries.reduce((s, c) => s + c.amount_paise, 0);
      const shifts = entries.filter((c) => c.amount_paise > 0).length;

      grandTotal += Math.max(0, totalEarned);
      totalShifts += shifts;

      // Weekly breakdown
      const weeklyBreakdown: WorkerWeekEarning[] = weekRanges.map((wRange) => {
        const weekAmt = entries
          .filter((c) => c.work_date >= wRange.from && c.work_date <= wRange.to)
          .reduce((s, c) => s + c.amount_paise, 0);
        return {
          label: wRange.label,
          from: wRange.from,
          to: wRange.to,
          amountPaise: weekAmt,
        };
      });

      const avgPerShift = shifts > 0 ? Math.round(totalEarned / shifts) : 0;

      preliminary.push({
        worker: w,
        totalEarnedPaise: totalEarned,
        shiftCount: shifts,
        avgPerShiftPaise: avgPerShift,
        weeklyBreakdown,
        entries,
      });
    }

    // Sort by highest earners first
    preliminary.sort((a, b) => b.totalEarnedPaise - a.totalEarnedPaise);

    const fullRows: WorkerCommissionRow[] = preliminary.map((r, idx) => ({
      ...r,
      rank: idx + 1,
      companySharePercent:
        grandTotal > 0 ? Number(((r.totalEarnedPaise / grandTotal) * 100).toFixed(1)) : 0,
    }));

    const avgPerWorker = workers.length > 0 ? Math.round(grandTotal / workers.length) : 0;

    return {
      rows: fullRows,
      grandTotalPaise: grandTotal,
      totalShiftsAll: totalShifts,
      avgEarningPerWorkerPaise: avgPerWorker,
    };
  }, [data, from, to, status, workerId, accommodationId, weekRanges]);

  // Apply tier filters
  const activeEarnerCount = useMemo(
    () => rows.filter((r) => r.totalEarnedPaise > 0).length,
    [rows],
  );

  const displayRows = useMemo(() => {
    if (filterTier === "top") {
      const topCount = Math.max(1, Math.ceil(rows.length * 0.2));
      return rows.slice(0, topCount);
    }
    if (filterTier === "active") {
      return rows.filter((r) => r.totalEarnedPaise > 0);
    }
    if (filterTier === "zero") {
      return rows.filter((r) => r.totalEarnedPaise <= 0);
    }
    return rows;
  }, [rows, filterTier]);

  return (
    <div className="space-y-4">
      {/* Overview Analytics Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="border shadow-2xs">
          <CardContent className="p-3.5">
            <div className="text-xs font-medium text-muted-foreground">{t("Total Commission")}</div>
            <div className="mt-1 text-xl font-bold tracking-tight text-primary">
              {formatINR(grandTotalPaise)}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">{t("labour production total")}</div>
          </CardContent>
        </Card>

        <Card className="border shadow-2xs">
          <CardContent className="p-3.5">
            <div className="text-xs font-medium text-muted-foreground">{t("Total Shifts")}</div>
            <div className="mt-1 text-xl font-bold tracking-tight text-foreground">
              {totalShiftsAll}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">{t("billed shifts in range")}</div>
          </CardContent>
        </Card>

        <Card className="border shadow-2xs">
          <CardContent className="p-3.5">
            <div className="text-xs font-medium text-muted-foreground">{t("Avg / Worker")}</div>
            <div className="mt-1 text-xl font-bold tracking-tight text-foreground">
              {formatINR(avgEarningPerWorkerPaise)}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">{t("across")} {rows.length} {t("workers")}</div>
          </CardContent>
        </Card>

        <Card className="border shadow-2xs">
          <CardContent className="p-3.5">
            <div className="text-xs font-medium text-muted-foreground">{t("Active Earners")}</div>
            <div className="mt-1 text-xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
              {activeEarnerCount} / {rows.length}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">{t("earning commission")}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={filterTier === "all" ? "default" : "outline"}
            className="h-7 text-xs px-2.5 font-medium"
            onClick={() => setFilterTier("all")}
          >
            {t("All Workers")} ({rows.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filterTier === "top" ? "default" : "outline"}
            className={cn(
              "h-7 text-xs px-2.5 font-medium gap-1",
              filterTier !== "top" && "text-amber-700 dark:text-amber-300",
            )}
            onClick={() => setFilterTier("top")}
          >
            <Award className={cn("h-3.5 w-3.5", filterTier !== "top" && "text-amber-500")} />
            <span>{t("Top 20% Earners")}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filterTier === "active" ? "default" : "outline"}
            className={cn(
              "h-7 text-xs px-2.5 font-medium gap-1",
              filterTier !== "active" && "text-emerald-700 dark:text-emerald-300",
            )}
            onClick={() => setFilterTier("active")}
          >
            <TrendingUp className={cn("h-3.5 w-3.5", filterTier !== "active" && "text-emerald-500")} />
            <span>{t("With Earnings (> ₹0)")} ({activeEarnerCount})</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filterTier === "zero" ? "default" : "outline"}
            className="h-7 text-xs px-2.5 font-medium"
            onClick={() => setFilterTier("zero")}
          >
            {t("Zero Earnings")} ({rows.length - activeEarnerCount})
          </Button>
        </div>
      </div>

      {/* Worker Commission Production Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {displayRows.map((r) => {
          const accName = r.worker.accommodation_id
            ? accMap.get(r.worker.accommodation_id)
            : null;

          return (
            <Card
              key={r.worker.id}
              className={cn(
                "overflow-hidden border transition-all hover:border-primary/50 shadow-2xs",
                r.rank <= 3 && r.totalEarnedPaise > 0 && "border-amber-300/80 bg-amber-500/[0.02] dark:border-amber-700/60",
              )}
            >
              <CardContent className="p-4 space-y-3">
                {/* Header: Rank + Name + Amount */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    {/* Rank Badge */}
                    <div
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                        r.rank === 1
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300"
                          : r.rank === 2
                          ? "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-300"
                          : r.rank === 3
                          ? "bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      #{r.rank}
                    </div>

                    <WorkerAvatar
                      name={r.worker.full_name}
                      size="sm"
                      className="h-8 w-8 text-xs shrink-0"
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
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
                        <span>{r.shiftCount} {t("worked shifts")}</span>
                        {r.shiftCount > 0 && (
                          <>
                            <span>·</span>
                            <span>{t("Avg")}: {formatINR(r.avgPerShiftPaise)}/shift</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Primary Earned Amount */}
                  <div className="text-right">
                    <div className="text-[11px] text-muted-foreground">{t("Commission")}</div>
                    <div className="text-base sm:text-lg font-bold text-foreground">
                      {formatINR(r.totalEarnedPaise)}
                    </div>
                    {r.companySharePercent > 0 && (
                      <div className="text-[10px] text-muted-foreground">
                        {r.companySharePercent}% {t("of company total")}
                      </div>
                    )}
                  </div>
                </div>

                {/* Company Share Progress Bar */}
                <div className="space-y-1">
                  <Progress value={Math.min(100, r.companySharePercent * 3)} className="h-1.5" />
                </div>

                {/* Weekly Earning Breakdown Chips */}
                {r.weeklyBreakdown.length > 1 && (
                  <div className="space-y-1 pt-1">
                    <div className="text-[10px] font-semibold text-muted-foreground">
                      {t("Weekly breakdown")}:
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {r.weeklyBreakdown.map((wB, idx) => (
                        <div
                          key={idx}
                          className="inline-flex items-center gap-1 rounded bg-muted/50 px-1.5 py-0.5 text-[10px]"
                        >
                          <span className="font-medium text-muted-foreground">{wB.label}:</span>
                          <span className={wB.amountPaise > 0 ? "font-bold text-foreground" : "text-muted-foreground"}>
                            {wB.amountPaise > 0 ? formatINR(wB.amountPaise) : "—"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Footer Action */}
                <div className="flex items-center justify-between pt-1 border-t text-xs">
                  <span className="text-[11px] text-muted-foreground">
                    {r.entries.length} {t("commission records")}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => setSelectedWorker(r)}
                  >
                    {t("Inspect entries")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {!displayRows.length && (
          <div className="col-span-full rounded-lg border bg-card p-8 text-center text-muted-foreground">
            <Coins className="mx-auto h-8 w-8 opacity-40" />
            <p className="mt-2 text-sm font-medium">{t("No worker commission records match this filter.")}</p>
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
                      <Badge variant="secondary" className="text-xs">
                        #{selectedWorker.rank}
                      </Badge>
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                      {formatDate(from)} — {formatDate(to)}
                    </SheetDescription>
                  </div>
                  <Link
                    to="/app/workers/$workerId"
                    params={{ workerId: selectedWorker.worker.id }}
                    className="text-xs text-primary hover:underline flex items-center gap-1 font-medium"
                  >
                    <span>{t("Profile")}</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </SheetHeader>

              {/* KPI Grid */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Total Commission")}</div>
                  <div className="text-base font-bold text-primary mt-0.5">
                    {formatINR(selectedWorker.totalEarnedPaise)}
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Work Shifts")}</div>
                  <div className="text-base font-bold text-foreground mt-0.5">
                    {selectedWorker.shiftCount}
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Avg / Shift")}</div>
                  <div className="text-base font-bold text-foreground mt-0.5">
                    {formatINR(selectedWorker.avgPerShiftPaise)}
                  </div>
                </div>
              </div>

              {/* Daily Shift Commission Entries */}
              <div>
                <h4 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center justify-between">
                  <span>{t("Shift Commission Entries")}</span>
                  <Receipt className="h-3.5 w-3.5" />
                </h4>
                <div className="max-h-[260px] overflow-y-auto divide-y rounded-lg border text-xs">
                  {selectedWorker.entries.map((c) => (
                    <div key={c.id} className="flex items-center justify-between p-2.5">
                      <div>
                        <div className="font-semibold text-foreground">
                          {formatDate(c.work_date)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {c.amount_paise >= 0 ? t("Worked Shift Commission") : t("Commission Reversal")}
                        </div>
                      </div>
                      <div
                        className={cn(
                          "font-bold",
                          c.amount_paise >= 0 ? "text-foreground" : "text-rose-600 dark:text-rose-400",
                        )}
                      >
                        {formatINR(c.amount_paise)}
                      </div>
                    </div>
                  ))}
                  {selectedWorker.entries.length === 0 && (
                    <div className="p-4 text-center text-muted-foreground">
                      {t("No commission entries recorded.")}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

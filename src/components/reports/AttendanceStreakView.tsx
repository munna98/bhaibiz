import { useState, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { formatINR, todayISO } from "@/lib/workers";
import { formatDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import type { ReportData, ReportWorker } from "@/lib/report-data";
import { workerActiveOn } from "@/lib/report-data";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
  Clock,
  CalendarDays,
  ExternalLink,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Coins,
  Check,
  Receipt,
  Banknote,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface AttendanceStreakViewProps {
  data: ReportData;
  from: string;
  to: string;
  selectedMonth?: string;
  onMonthChange?: (month: string) => void;
  today?: string;
  status?: string;
  workerId?: string;
  accommodationId?: string;
  accMap: Map<string, string>;
  singleWorker?: boolean;
  inlineInspection?: boolean;
  onJumpToDate?: ((date: string) => void) | undefined;
}

export type WorkerStreakDay = {
  date: string;
  dayNumber: number;
  dayName: string;
  monthShort: string;
  isSunday: boolean;
  status: "worked" | "not_worked" | "pending" | "not_active" | "upcoming";
  earnedPaise: number;
  paymentStatus: "paid" | "partial" | "unpaid" | "none";
  paidForDayPaise: number;
  cashCollectedPaise: number;
  otherCollectedPaise: number;
  totalCollectedPaise: number;
  receipts: { id: string; receiptNo: string; amountPaise: number; method: string }[];
};

export type WorkerStreakRow = {
  worker: ReportWorker;
  days: WorkerStreakDay[];
  totalWorked: number;
  totalAbsent: number;
  totalPending: number;
  attendanceRate: number;
  currentStreak: number;
  longestStreak: number;
  totalEarnedPaise: number;
  totalCashCollectedPaise: number;
  totalCollectedPaise: number;
  unpaidDaysCount: number;
  netDuePaise: number;
};

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function AttendanceStreakView({
  data,
  from,
  to,
  selectedMonth,
  onMonthChange,
  today: todayProp,
  status = "active",
  workerId = "",
  accommodationId = "",
  accMap,
  singleWorker = false,
  inlineInspection = false,
  onJumpToDate,
}: AttendanceStreakViewProps) {
  const t = useT();
  const effectiveToday = todayProp ?? todayISO();
  const [filterMode, setFilterMode] = useState<"all" | "unpaid" | "pending" | "low">("all");
  const [unpaidDaysThreshold, setUnpaidDaysThreshold] = useState<number>(4);
  const [selectedWorker, setSelectedWorker] = useState<WorkerStreakRow | null>(null);
  const [selectedCell, setSelectedCell] = useState<{
    row: WorkerStreakRow;
    day: WorkerStreakDay;
  } | null>(null);

  const monthNav = useMemo(() => {
    if (!selectedMonth) return null;
    const d = new Date(`${selectedMonth}-01T00:00:00Z`);
    const dPrev = new Date(d);
    dPrev.setUTCMonth(dPrev.getUTCMonth() - 1);
    const dNext = new Date(d);
    dNext.setUTCMonth(dNext.getUTCMonth() + 1);
    return {
      prevMonth: dPrev.toISOString().slice(0, 7),
      nextMonth: dNext.toISOString().slice(0, 7),
      monthFormatted: d.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    };
  }, [selectedMonth]);

  // Generate date list between from and to
  const dateList = useMemo(() => {
    const list: { date: string; dayNumber: number; dayName: string; monthShort: string; isSunday: boolean }[] = [];
    const weekdayNames = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    for (let cur = from; cur <= to; ) {
      const d = new Date(`${cur}T00:00:00Z`);
      list.push({
        date: cur,
        dayNumber: d.getUTCDate(),
        dayName: weekdayNames[d.getUTCDay()] ?? "",
        monthShort: MONTH_SHORT[d.getUTCMonth()] ?? "",
        isSunday: d.getUTCDay() === 0,
      });
      const next = new Date(d);
      next.setUTCDate(next.getUTCDate() + 1);
      cur = next.toISOString().slice(0, 10);
    }
    return list;
  }, [from, to]);

  const spansMultipleMonths = from.slice(0, 7) !== to.slice(0, 7);
  const useCalendarGrid = dateList.length <= 45;
  const firstDayOfWeekIndex = useMemo(() => {
    if (!dateList[0]) return 0;
    return new Date(`${dateList[0].date}T00:00:00Z`).getUTCDay();
  }, [dateList]);

  // Compute attendance rows per worker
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

    const marksMap = new Map<string, string>();
    for (const a of data.attendance) {
      marksMap.set(`${a.worker_id}:${a.work_date}`, a.status);
    }

    const commissionMap = new Map<string, number>();
    for (const c of data.commission) {
      const key = `${c.worker_id}:${c.work_date}`;
      commissionMap.set(key, (commissionMap.get(key) ?? 0) + c.amount_paise);
    }

    const paymentsByWorkerDate = new Map<string, typeof data.payments>();
    const paidTotalByWorker = new Map<string, number>();
    const workedDatesByWorker = new Map<string, string[]>();
    const effectiveFifoTo = to > effectiveToday ? effectiveToday : to;

    for (const a of data.attendance) {
      if (a.status === "worked" && a.work_date <= effectiveFifoTo) {
        const list = workedDatesByWorker.get(a.worker_id) ?? [];
        list.push(a.work_date);
        workedDatesByWorker.set(a.worker_id, list);
      }
    }

    const earnedTotalByWorker = new Map<string, number>();
    for (const c of data.commission) {
      if (c.work_date <= effectiveFifoTo) {
        earnedTotalByWorker.set(c.worker_id, (earnedTotalByWorker.get(c.worker_id) ?? 0) + c.amount_paise);
      }
    }

    const adjustedTotalByWorker = new Map<string, number>();
    for (const adj of data.adjustments) {
      if (adj.on_date <= effectiveFifoTo) {
        const delta = adj.kind === "debit" ? -adj.amount_paise : adj.amount_paise;
        adjustedTotalByWorker.set(adj.worker_id, (adjustedTotalByWorker.get(adj.worker_id) ?? 0) + delta);
      }
    }

    for (const p of data.payments) {
      if (!p.voided_at) {
        const key = `${p.worker_id}:${p.paid_on}`;
        const list = paymentsByWorkerDate.get(key) ?? [];
        list.push(p);
        paymentsByWorkerDate.set(key, list);
        if (p.paid_on <= effectiveFifoTo) {
          paidTotalByWorker.set(p.worker_id, (paidTotalByWorker.get(p.worker_id) ?? 0) + p.amount_paise);
        }
      }
    }

    const result: WorkerStreakRow[] = [];

    for (const w of workers) {
      let totalWorked = 0;
      let totalAbsent = 0;
      let totalPending = 0;
      let currentStreak = 0;
      let longestStreak = 0;
      let tempStreak = 0;
      let totalEarnedPaise = 0;
      let totalCashCollectedPaise = 0;
      let totalCollectedPaise = 0;

      // Calculate unpaid commission days & per-day settlement via FIFO allocation
      const paidPaise = paidTotalByWorker.get(w.id) ?? 0;
      const adjustedPaise = adjustedTotalByWorker.get(w.id) ?? 0;
      const openingPaise = w.opening_balance_paise ?? 0;

      const totalEarnedAll = earnedTotalByWorker.get(w.id) ?? 0;

      const netDuePaise = Math.max(0, openingPaise + totalEarnedAll - paidPaise - adjustedPaise);

      // FIFO allocation across all worked shifts up to effectiveFifoTo
      const allWorkedDates = [...(workedDatesByWorker.get(w.id) ?? [])].sort();

      let availableCredit = Math.max(0, paidPaise + adjustedPaise - openingPaise);
      let unpaidDaysCount = 0;
      const paymentStatusByDate = new Map<string, "paid" | "partial" | "unpaid">();
      const paidForDayByDate = new Map<string, number>();

      for (const wDate of allWorkedDates) {
        const comm = commissionMap.get(`${w.id}:${wDate}`) ?? 0;
        if (comm <= 0) continue;
        if (availableCredit >= comm) {
          paymentStatusByDate.set(wDate, "paid");
          paidForDayByDate.set(wDate, comm);
          availableCredit -= comm;
        } else if (availableCredit > 0) {
          paymentStatusByDate.set(wDate, "partial");
          paidForDayByDate.set(wDate, availableCredit);
          if (wDate >= from && wDate <= to) {
            unpaidDaysCount++;
          }
          availableCredit = 0;
        } else {
          paymentStatusByDate.set(wDate, "unpaid");
          paidForDayByDate.set(wDate, 0);
          if (wDate >= from && wDate <= to) {
            unpaidDaysCount++;
          }
        }
      }

      const days: WorkerStreakDay[] = [];

      for (const item of dateList) {
        const mark = marksMap.get(`${w.id}:${item.date}`);
        const earned = commissionMap.get(`${w.id}:${item.date}`) ?? 0;
        totalEarnedPaise += earned;

        const dayPayments = paymentsByWorkerDate.get(`${w.id}:${item.date}`) ?? [];
        let cashCollectedPaise = 0;
        let otherCollectedPaise = 0;
        const receipts = dayPayments.map((p) => {
          const isCash = p.method.toLowerCase() === "cash";
          if (isCash) {
            cashCollectedPaise += p.amount_paise;
          } else {
            otherCollectedPaise += p.amount_paise;
          }
          return {
            id: p.id,
            receiptNo: p.receipt_no,
            amountPaise: p.amount_paise,
            method: p.method,
          };
        });
        totalCashCollectedPaise += cashCollectedPaise;
        totalCollectedPaise += cashCollectedPaise + otherCollectedPaise;

        let dayStatus: WorkerStreakDay["status"] = "not_active";

        if (mark === "worked") {
          dayStatus = "worked";
          totalWorked++;
          tempStreak++;
          if (tempStreak > longestStreak) longestStreak = tempStreak;
        } else if (mark === "not_worked") {
          dayStatus = "not_worked";
          totalAbsent++;
          tempStreak = 0;
        } else if (item.date > effectiveToday) {
          dayStatus = "upcoming";
        } else if (workerActiveOn(w, item.date, data.history)) {
          dayStatus = "pending";
          totalPending++;
          tempStreak = 0;
        } else {
          dayStatus = "not_active";
          tempStreak = 0;
        }

        const paymentStatus: WorkerStreakDay["paymentStatus"] =
          dayStatus === "worked" && earned > 0
            ? (paymentStatusByDate.get(item.date) ?? "unpaid")
            : "none";
        const paidForDayPaise = dayStatus === "worked" ? (paidForDayByDate.get(item.date) ?? 0) : 0;

        days.push({
          date: item.date,
          dayNumber: item.dayNumber,
          dayName: item.dayName,
          monthShort: item.monthShort,
          isSunday: item.isSunday,
          status: dayStatus,
          earnedPaise: earned,
          paymentStatus,
          paidForDayPaise,
          cashCollectedPaise,
          otherCollectedPaise,
          totalCollectedPaise: cashCollectedPaise + otherCollectedPaise,
          receipts,
        });
      }

      currentStreak = tempStreak;
      const scheduledTotal = totalWorked + totalAbsent;
      const attendanceRate =
        scheduledTotal > 0 ? Math.round((totalWorked / scheduledTotal) * 100) : 0;

      result.push({
        worker: w,
        days,
        totalWorked,
        totalAbsent,
        totalPending,
        attendanceRate,
        currentStreak,
        longestStreak,
        totalEarnedPaise,
        totalCashCollectedPaise,
        totalCollectedPaise,
        unpaidDaysCount,
        netDuePaise,
      });
    }

    return result.sort(
      (a, b) =>
        b.attendanceRate - a.attendanceRate ||
        b.totalWorked - a.totalWorked ||
        a.worker.full_name.localeCompare(b.worker.full_name),
    );
  }, [data, workerId, status, accommodationId, dateList, from, to, effectiveToday]);

  const unpaidCount = useMemo(() => {
    return rows.filter((r) => r.unpaidDaysCount >= unpaidDaysThreshold).length;
  }, [rows, unpaidDaysThreshold]);

  // Filtered rows by tag
  const filteredRows = useMemo(() => {
    if (filterMode === "unpaid") {
      return [...rows]
        .filter((r) => r.unpaidDaysCount >= unpaidDaysThreshold)
        .sort((a, b) => b.unpaidDaysCount - a.unpaidDaysCount || b.netDuePaise - a.netDuePaise);
    }
    if (filterMode === "pending") return rows.filter((r) => r.totalPending > 0);
    if (filterMode === "low")
      return rows.filter((r) => r.attendanceRate < 60 && (r.totalWorked + r.totalAbsent > 0));
    return rows;
  }, [rows, filterMode, unpaidDaysThreshold]);

  return (
    <div className="space-y-4">
      {/* Month Navigator Bar (when in monthly calendar mode) */}
      {monthNav && selectedMonth && onMonthChange && (
        <div className="report-controls flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              title={t("Previous month")}
              aria-label={t("Previous month")}
              onClick={() => onMonthChange(monthNav.prevMonth)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <input
              type="month"
              aria-label={t("Month")}
              value={selectedMonth}
              onChange={(e) => e.target.value && onMonthChange(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-semibold shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              title={t("Next month")}
              aria-label={t("Next month")}
              onClick={() => onMonthChange(monthNav.nextMonth)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>

            <span className="hidden text-sm font-semibold sm:inline ml-1">
              {monthNav.monthFormatted}
            </span>
          </div>
        </div>
      )}

      {/* Visual Filter Bar & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 shadow-2xs">
        {!singleWorker && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={filterMode === "all" ? "default" : "outline"}
              className="h-7 text-xs px-2.5 font-medium"
              onClick={() => setFilterMode("all")}
            >
              {t("All Workers")} ({rows.length})
            </Button>

            {/* Unpaid Commission filter with Day Selection (4, 5, 6, 7) */}
            <div
              className={cn(
                "flex items-center rounded-md border text-xs shadow-2xs transition-colors p-0.5 gap-1",
                filterMode === "unpaid"
                  ? "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-medium"
                  : "border-input bg-card text-muted-foreground",
              )}
            >
              <button
                type="button"
                className="flex h-6 items-center gap-1.5 pl-2 pr-1 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm cursor-pointer"
                onClick={() => setFilterMode(filterMode === "unpaid" ? "all" : "unpaid")}
              >
                <Coins className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                <span>{t("Unpaid Commission")} ≥</span>
              </button>

              <div className="flex items-center gap-0.5 rounded bg-background/80 dark:bg-background/40 p-0.5 border border-border/60">
                {[4, 5, 6, 7].map((days) => {
                  const isSelected = filterMode === "unpaid" && unpaidDaysThreshold === days;
                  return (
                    <button
                      key={days}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setUnpaidDaysThreshold(days);
                        setFilterMode("unpaid");
                      }}
                      className={cn(
                        "h-5 min-w-[22px] px-1 text-[11px] font-bold rounded-xs transition-all cursor-pointer",
                        isSelected
                          ? "bg-rose-600 text-white shadow-2xs"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {days}d
                    </button>
                  );
                })}
              </div>

              <span className="pr-2 pl-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                ({unpaidCount})
              </span>
            </div>

            <Button
              type="button"
              size="sm"
              variant={filterMode === "pending" ? "default" : "outline"}
              className={cn(
                "h-7 text-xs px-2.5 font-medium gap-1",
                filterMode !== "pending" && "text-amber-700 dark:text-amber-300",
              )}
              onClick={() => setFilterMode("pending")}
            >
              <Clock className={cn("h-3.5 w-3.5", filterMode !== "pending" && "text-amber-500")} />
              <span>{t("Needs Entry")}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filterMode === "low" ? "default" : "outline"}
              className={cn(
                "h-7 text-xs px-2.5 font-medium gap-1",
                filterMode !== "low" && "text-rose-700 dark:text-rose-300",
              )}
              onClick={() => setFilterMode("low")}
            >
              <AlertTriangle className={cn("h-3.5 w-3.5", filterMode !== "low" && "text-rose-500")} />
              <span>{t("Low Attendance (<60%)")}</span>
            </Button>
          </div>
        )}

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-emerald-200 bg-emerald-50 text-[11px] font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
              X
            </span>
            <span>{t("Worked")}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-rose-300 bg-rose-100/80 text-[11px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
              A
            </span>
            <span>{t("Absent")}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-amber-300 bg-amber-50 text-[11px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
              ?
            </span>
            <span>{t("Pending")}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="inline-flex h-4 px-1 items-center justify-center rounded border border-indigo-200 border-t-2 border-t-indigo-500 bg-indigo-50/60 text-[10px] font-bold text-indigo-600 dark:border-indigo-800 dark:border-t-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-400">
              Sun
            </span>
            <span>{t("Sunday")}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="inline-flex h-4 items-center gap-0.5 rounded border border-emerald-300 bg-emerald-100 px-1 text-[10px] font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200">
              <Check className="h-2.5 w-2.5" />
            </span>
            <span>{t("Paid")}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="inline-flex h-4 items-center gap-0.5 rounded border border-rose-300 bg-rose-100 px-1 text-[10px] font-semibold text-rose-800 dark:border-rose-700 dark:bg-rose-900/60 dark:text-rose-200">
              <Clock className="h-2.5 w-2.5" />
            </span>
            <span>{t("Unpaid")}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="inline-flex h-4 items-center justify-center rounded border border-slate-200 bg-slate-100 px-1 text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400">
              <Banknote className="h-3 w-3" />
            </span>
            <span>{t("Cash Collected")}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground font-mono">—</span>
            <span>{t("Off / Inactive")}</span>
          </div>
        </div>
      </div>

      {/* Worker Attendance Cards */}
      <div className="space-y-4">
        {filteredRows.map((r) => {
          const accName = r.worker.accommodation_id
            ? accMap.get(r.worker.accommodation_id)
            : null;

          return (
            <Card
              key={r.worker.id}
              className="overflow-hidden border shadow-xs transition-all hover:border-primary/40"
            >
              {/* Worker Card Header */}
              <div className="border-b bg-muted/30 p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {!singleWorker && (
                    <div className="flex items-center gap-2.5">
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
                          {r.worker.status === "inactive" && (
                            <Badge variant="destructive" className="text-[9px] uppercase">
                              {t("inactive")}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Summary Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {r.unpaidDaysCount > 0 && (
                      <Badge
                        variant="outline"
                        className="border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-semibold gap-1 text-[11px]"
                      >
                        <Coins className="h-3 w-3 text-rose-600 dark:text-rose-400" />
                        <span>{r.unpaidDaysCount} {t("unpaid days")}</span>
                        {r.netDuePaise > 0 && <span>({formatINR(r.netDuePaise)})</span>}
                      </Badge>
                    )}

                    <Badge
                      variant="outline"
                      className={cn(
                        "font-medium",
                        r.attendanceRate >= 80
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : r.attendanceRate < 60
                          ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                          : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300",
                      )}
                    >
                      {r.totalWorked} / {r.totalWorked + r.totalAbsent} ({r.attendanceRate}%)
                    </Badge>

                    {r.totalPending > 0 && (
                      <Badge
                        variant="outline"
                        className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-medium"
                      >
                        {r.totalPending} {t("pending")}
                      </Badge>
                    )}

                    <Badge variant="outline" className="font-medium text-foreground">
                      {t("Earned")}: {formatINR(r.totalEarnedPaise)}
                    </Badge>

                    {r.totalCashCollectedPaise > 0 && (
                      <Badge
                        variant="outline"
                        className="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-medium gap-1"
                      >
                        <Banknote className="h-3 w-3" />
                        <span>{formatINR(r.totalCashCollectedPaise)}</span>
                      </Badge>
                    )}

                    {!inlineInspection && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => setSelectedWorker(r)}
                      >
                        {t("Details")}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Day Squares Grid (7-day calendar layout for <= 45 days, compact responsive grid for longer ranges) */}
              <CardContent className="p-3 sm:p-4">
                <div
                  className={cn(
                    "grid gap-1 sm:gap-1.5 text-center text-xs",
                    useCalendarGrid
                      ? "grid-cols-7"
                      : "grid-cols-[repeat(auto-fill,minmax(52px,1fr))]",
                  )}
                >
                  {/* Weekday Header (in calendar mode) */}
                  {useCalendarGrid &&
                    ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day, idx) => (
                      <div
                        key={day}
                        className={cn(
                          "py-1 font-semibold text-[11px]",
                          idx === 0 ? "text-indigo-600 dark:text-indigo-400" : "text-muted-foreground",
                        )}
                      >
                        {day}
                      </div>
                    ))}

                  {/* Blank offset tiles for start of range in calendar mode */}
                  {useCalendarGrid &&
                    Array.from({ length: firstDayOfWeekIndex }).map((_, i) => (
                      <div key={`offset-${i}`} className="min-h-[56px] sm:min-h-[60px] rounded bg-muted/10 opacity-30" />
                    ))}

                  {/* Day Cells */}
                  {r.days.map((day, idx) => {
                    const isWorked = day.status === "worked";
                    const isNotWorked = day.status === "not_worked";
                    const isPending = day.status === "pending";
                    const isUpcoming = day.status === "upcoming";
                    const hasCash = day.cashCollectedPaise > 0;
                    const showMonthTag =
                      !useCalendarGrid || (spansMultipleMonths && (day.dayNumber === 1 || idx === 0));

                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => setSelectedCell({ row: r, day })}
                        title={`${formatDate(day.date)}: ${
                          isWorked
                            ? `Worked (${formatINR(day.earnedPaise)}${
                                day.paymentStatus === "paid"
                                  ? " · Paid"
                                  : day.paymentStatus === "partial"
                                  ? " · Partially paid"
                                  : day.paymentStatus === "unpaid"
                                  ? " · Unpaid"
                                  : ""
                              })`
                            : isNotWorked
                            ? "Absent / Off"
                            : isPending
                            ? "Pending Attendance"
                            : isUpcoming
                            ? "Upcoming"
                            : "Not Active"
                        }${hasCash ? ` · Cash: ${formatINR(day.cashCollectedPaise)}` : ""}`}
                        className={cn(
                          "relative flex min-h-[56px] sm:min-h-[60px] flex-col items-center justify-between rounded-md border p-1 transition-all hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-left cursor-pointer",
                          isWorked &&
                            "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30",
                          isNotWorked &&
                            "border-rose-300 bg-rose-100/60 dark:border-rose-900/70 dark:bg-rose-950/40",
                          isPending &&
                            "border-amber-300 bg-amber-50/80 dark:border-amber-800/70 dark:bg-amber-950/40",
                          isUpcoming &&
                            (day.isSunday
                              ? "border-indigo-200/60 bg-indigo-50/25 dark:border-indigo-900/40 dark:bg-indigo-950/15 opacity-75"
                              : "border-border/40 bg-muted/15 opacity-75"),
                          !isWorked &&
                            !isNotWorked &&
                            !isPending &&
                            !isUpcoming &&
                            (day.isSunday
                              ? "border-indigo-200/80 bg-indigo-50/40 dark:border-indigo-900/50 dark:bg-indigo-950/20 opacity-85"
                              : "border-border/60 bg-card/60 opacity-75"),
                          day.isSunday && "border-t-2 border-t-indigo-500/80 dark:border-t-indigo-400/80",
                        )}
                      >
                        {/* Day Number & Status Symbol */}
                        <div className="flex w-full items-center justify-between gap-0.5">
                          <span
                            className={cn(
                              "text-[10px] font-medium leading-none truncate",
                              day.isSunday
                                ? "font-bold text-indigo-600 dark:text-indigo-400"
                                : "text-muted-foreground",
                            )}
                          >
                            {day.dayNumber}
                            {showMonthTag && (
                              <span className="ml-0.5 text-[8px] font-normal opacity-80">
                                {day.monthShort}
                              </span>
                            )}
                          </span>

                          {isWorked ? (
                            <span className="font-extrabold text-[12px] text-emerald-700 dark:text-emerald-400 leading-none">
                              X
                            </span>
                          ) : isNotWorked ? (
                            <span className="font-extrabold text-[12px] text-rose-600 dark:text-rose-400 leading-none">
                              A
                            </span>
                          ) : isPending ? (
                            <span className="font-extrabold text-[12px] text-amber-600 dark:text-amber-400 leading-none">
                              ?
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground/70 leading-none">
                              —
                            </span>
                          )}
                        </div>

                        {/* Monetary Indicators: Fixed slots so Earned (top, paid/unpaid) & Cash Collected (bottom) never shift */}
                        <div className="mt-1 flex w-full flex-col items-center gap-0.5 text-[9px] sm:text-[10px] leading-tight">
                          <div className="flex h-[16px] w-full items-center justify-center">
                            {isWorked && day.earnedPaise > 0 && (
                              <span
                                className={cn(
                                  "inline-flex items-center gap-0.5 rounded border px-1 py-px font-semibold whitespace-nowrap",
                                  day.paymentStatus === "paid" &&
                                    "border-emerald-300 bg-emerald-100/90 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200",
                                  day.paymentStatus === "partial" &&
                                    "border-amber-300 bg-amber-100/90 text-amber-800 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-200",
                                  day.paymentStatus === "unpaid" &&
                                    "border-rose-300 bg-rose-100/90 text-rose-800 dark:border-rose-700 dark:bg-rose-900/60 dark:text-rose-200",
                                )}
                              >
                                {day.paymentStatus === "paid" ? (
                                  <Check className="h-2.5 w-2.5 shrink-0" />
                                ) : (
                                  <Clock className="h-2.5 w-2.5 shrink-0" />
                                )}
                                <span>{formatINR(day.earnedPaise)}</span>
                              </span>
                            )}
                          </div>
                          <div className="flex h-[16px] w-full items-center justify-center">
                            {hasCash && (
                              <span className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-slate-100/90 px-1 py-px font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 whitespace-nowrap">
                                <Banknote className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>{formatINR(day.cashCollectedPaise)}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}

        {!filteredRows.length && (
          <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
            <CalendarDays className="mx-auto h-8 w-8 opacity-40" />
            <p className="mt-2 text-sm font-medium">{t("No worker records match this filter.")}</p>
          </div>
        )}
      </div>

      {/* INLINE DAY INSPECTION CARD (used when embedded inside a Dialog) */}
      {inlineInspection && selectedCell && (
        <div className="rounded-xl border bg-muted/30 p-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-foreground">
              {formatDate(selectedCell.day.date)} ({selectedCell.day.dayName})
            </div>
            <div className="flex items-center gap-1.5">
              {selectedCell.day.status === "worked" ? (
                <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white gap-1 text-[10px] font-semibold">
                  <Check className="h-2.5 w-2.5" />
                  {t("Worked")}
                </Badge>
              ) : selectedCell.day.status === "not_worked" ? (
                <Badge variant="destructive" className="text-[10px] font-semibold">
                  {t("Not worked")}
                </Badge>
              ) : selectedCell.day.status === "pending" ? (
                <Badge
                  variant="outline"
                  className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-semibold"
                >
                  {t("Pending")}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px]">
                  {selectedCell.day.status === "upcoming" ? t("Upcoming") : t("Off / Inactive")}
                </Badge>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-[11px] text-muted-foreground"
                onClick={() => setSelectedCell(null)}
              >
                {t("Close")}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">{t("Earned")}:</span>
              <span className="font-semibold text-foreground">{formatINR(selectedCell.day.earnedPaise)}</span>
              {selectedCell.day.paymentStatus !== "none" && (
                <Badge variant="outline" className="text-[10px]">
                  {selectedCell.day.paymentStatus === "paid"
                    ? t("Paid")
                    : selectedCell.day.paymentStatus === "partial"
                      ? t("Partial")
                      : t("Unpaid")}
                </Badge>
              )}
            </div>
            <div>
              <span className="text-muted-foreground">{t("Cash Collected")}:</span>{" "}
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {formatINR(selectedCell.day.cashCollectedPaise)}
              </span>
            </div>
          </div>

          {onJumpToDate && selectedCell.day.status !== "upcoming" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full h-8 text-xs font-medium cursor-pointer"
              onClick={() => onJumpToDate(selectedCell.day.date)}
            >
              {t("Attendance")} · {formatDate(selectedCell.day.date)}
            </Button>
          )}
        </div>
      )}

      {/* SINGLE-DAY CELL INSPECTION DRAWER */}
      <Sheet open={!inlineInspection && !!selectedCell} onOpenChange={(open) => !open && setSelectedCell(null)}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto sm:max-w-md sm:mx-auto sm:rounded-t-xl">
          {selectedCell && (
            <div className="space-y-4">
              <SheetHeader className="text-left border-b pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <SheetTitle className="text-base font-bold flex items-center gap-2">
                      <span>{selectedCell.row.worker.full_name}</span>
                      <Badge variant="outline" className="font-mono text-xs">
                        {selectedCell.row.worker.worker_code}
                      </Badge>
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                      {formatDate(selectedCell.day.date)} ({selectedCell.day.dayName})
                    </SheetDescription>
                  </div>
                  {!singleWorker && (
                    <Link
                      to="/app/workers/$workerId"
                      params={{ workerId: selectedCell.row.worker.id }}
                      className="inline-flex items-center gap-1 text-xs text-primary font-medium hover:underline"
                    >
                      <span>{t("Profile")}</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              </SheetHeader>

              {/* Status & Daily Financial Breakdown */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-3 bg-muted/20">
                  <span className="text-[11px] font-medium text-muted-foreground block">
                    {t("Attendance")}
                  </span>
                  <div className="mt-1 flex items-center gap-1.5">
                    {selectedCell.day.status === "worked" ? (
                      <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white gap-1 text-xs font-semibold">
                        <Check className="h-3 w-3" />
                        {t("Present (Worked)")}
                      </Badge>
                    ) : selectedCell.day.status === "not_worked" ? (
                      <Badge variant="destructive" className="gap-1 text-xs font-semibold">
                        {t("Absent (Not worked)")}
                      </Badge>
                    ) : selectedCell.day.status === "pending" ? (
                      <Badge
                        variant="outline"
                        className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-xs font-semibold"
                      >
                        {t("Pending Entry")}
                      </Badge>
                    ) : selectedCell.day.status === "upcoming" ? (
                      <Badge variant="outline" className="text-xs text-muted-foreground">
                        {t("Upcoming")}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs">
                        {t("Off / Inactive")}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border p-3 bg-muted/20">
                  <span className="text-[11px] font-medium text-muted-foreground block">
                    {t("Daily commission")}
                  </span>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-lg font-bold text-foreground">
                      {formatINR(selectedCell.day.earnedPaise)}
                    </span>
                    {selectedCell.day.paymentStatus === "paid" && (
                      <Badge
                        variant="outline"
                        className="border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200 gap-0.5 text-[10px]"
                      >
                        <Check className="h-2.5 w-2.5" />
                        {t("Paid")}
                      </Badge>
                    )}
                    {selectedCell.day.paymentStatus === "partial" && (
                      <Badge
                        variant="outline"
                        className="border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-200 gap-0.5 text-[10px]"
                      >
                        <Clock className="h-2.5 w-2.5" />
                        {t("Partial")}
                      </Badge>
                    )}
                    {selectedCell.day.paymentStatus === "unpaid" && (
                      <Badge
                        variant="outline"
                        className="border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-700 dark:bg-rose-900/60 dark:text-rose-200 gap-0.5 text-[10px]"
                      >
                        <Clock className="h-2.5 w-2.5" />
                        {t("Unpaid")}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* Cash Collections Breakdown */}
              <div className="rounded-lg border p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <Banknote className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{t("Cash Collected")}</span>
                  </span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {formatINR(selectedCell.day.cashCollectedPaise)}
                  </span>
                </div>

                {selectedCell.day.receipts.length > 0 ? (
                  <div className="space-y-1.5 pt-1 border-t text-xs">
                    {selectedCell.day.receipts.map((rcpt) => (
                      <div
                        key={rcpt.id}
                        className="flex items-center justify-between rounded bg-muted/40 px-2 py-1.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <Receipt className="h-3.5 w-3.5 text-muted-foreground" />
                          <Link
                            to="/app/receipts/$paymentId"
                            params={{ paymentId: rcpt.id }}
                            className="font-mono text-primary hover:underline font-medium"
                          >
                            {rcpt.receiptNo}
                          </Link>
                          <Badge variant="outline" className="text-[10px] uppercase">
                            {t(rcpt.method)}
                          </Badge>
                        </div>
                        <span className="font-semibold">{formatINR(rcpt.amountPaise)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground pt-1 border-t">
                    {t("No cash collected on this day")}
                  </p>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-1">
                {singleWorker && selectedCell.day.status !== "upcoming" && (
                  <Button asChild variant="outline" className="flex-1 text-xs">
                    <Link to="/app/attendance" search={{ date: selectedCell.day.date }}>
                      {t("Attendance")}
                    </Link>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1 text-xs"
                  onClick={() => {
                    const row = selectedCell.row;
                    setSelectedCell(null);
                    setSelectedWorker(row);
                  }}
                >
                  {t("Shift Log for this Period")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 text-xs"
                  onClick={() => setSelectedCell(null)}
                >
                  {t("Close")}
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* WORKER PERIOD DETAIL INSPECTION DRAWER */}
      <Sheet open={!inlineInspection && !!selectedWorker} onOpenChange={(open) => !open && setSelectedWorker(null)}>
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
                      {formatDate(from)} — {formatDate(to)}
                    </SheetDescription>
                  </div>
                  {!singleWorker && (
                    <Link
                      to="/app/workers/$workerId"
                      params={{ workerId: selectedWorker.worker.id }}
                      className="text-xs text-primary hover:underline flex items-center gap-1 font-medium"
                    >
                      <span>{t("Profile")}</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              </SheetHeader>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Worked Shifts")}</div>
                  <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {selectedWorker.totalWorked}
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Absent Shifts")}</div>
                  <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                    {selectedWorker.totalAbsent}
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Attendance %")}</div>
                  <div className="text-lg font-bold text-foreground mt-0.5">
                    {selectedWorker.attendanceRate}%
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Commission")}</div>
                  <div className="text-lg font-bold text-primary mt-0.5">
                    {formatINR(selectedWorker.totalEarnedPaise)}
                  </div>
                </div>
              </div>

              {/* Day-by-Day Log */}
              <div>
                <h4 className="text-xs font-semibold text-muted-foreground mb-2">
                  {t("Shift Log for this Period")}
                </h4>
                <div className="max-h-[300px] overflow-y-auto divide-y rounded-lg border text-xs">
                  {selectedWorker.days.map((d) => (
                    <div
                      key={d.date}
                      className={cn(
                        "flex items-center justify-between p-2.5",
                        d.status === "worked" && "bg-emerald-50/40 dark:bg-emerald-950/20",
                        d.status === "not_worked" && "bg-rose-50/40 dark:bg-rose-950/20",
                        d.status === "pending" && "bg-amber-50/40 dark:bg-amber-950/20",
                      )}
                    >
                      <div className="flex items-center gap-2">
                        {d.status === "worked" ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : d.status === "not_worked" ? (
                          <XCircle className="h-4 w-4 text-rose-500" />
                        ) : d.status === "pending" ? (
                          <HelpCircle className="h-4 w-4 text-amber-500" />
                        ) : (
                          <span className="h-4 w-4 rounded-full bg-muted inline-block" />
                        )}
                        <div>
                          <div className="font-medium text-foreground">
                            {formatDate(d.date)} ({d.dayName})
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {d.status === "worked"
                              ? t("Shift Worked")
                              : d.status === "not_worked"
                              ? t("Not Worked")
                              : d.status === "pending"
                              ? t("Pending Entry")
                              : d.status === "upcoming"
                              ? t("Upcoming")
                              : t("Off / Inactive")}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="min-w-[84px] text-right">
                          {d.earnedPaise > 0 && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold",
                                d.paymentStatus === "paid" &&
                                  "border-emerald-300 bg-emerald-100/80 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200",
                                d.paymentStatus === "partial" &&
                                  "border-amber-300 bg-amber-100/80 text-amber-800 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-200",
                                d.paymentStatus === "unpaid" &&
                                  "border-rose-300 bg-rose-100/80 text-rose-800 dark:border-rose-700 dark:bg-rose-900/60 dark:text-rose-200",
                                d.paymentStatus === "none" && "border-transparent text-foreground",
                              )}
                            >
                              {d.paymentStatus === "paid" ? (
                                <Check className="h-3 w-3" />
                              ) : d.paymentStatus !== "none" ? (
                                <Clock className="h-3 w-3" />
                              ) : null}
                              <span>{formatINR(d.earnedPaise)}</span>
                            </span>
                          )}
                        </div>
                        <div className="min-w-[82px] text-right">
                          {d.cashCollectedPaise > 0 && (
                            <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              <Banknote className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                              <span>{formatINR(d.cashCollectedPaise)}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

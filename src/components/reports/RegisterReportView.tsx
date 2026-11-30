import { useState, useMemo, useRef, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { formatINR } from "@/lib/workers";
import { formatDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import type { RegisterReportResult, RegisterDayCell, RegisterWorkerRow } from "@/lib/report-data";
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
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Table as TableIcon,
  ExternalLink,
  Check,
  Receipt,
  IndianRupee,
} from "lucide-react";

interface RegisterReportViewProps {
  result: RegisterReportResult;
  selectedMonth: string;
  viewMode: "cards" | "book";
  onViewModeChange: (mode: "cards" | "book") => void;
  onMonthChange: (month: string) => void;
  accMap: Map<string, string>;
}

export function RegisterReportView({
  result,
  selectedMonth,
  viewMode,
  onViewModeChange,
  onMonthChange,
  accMap,
}: RegisterReportViewProps) {
  const t = useT();

  const [selectedCell, setSelectedCell] = useState<{
    worker: RegisterWorkerRow["worker"];
    day: RegisterDayCell;
  } | null>(null);

  // Month navigation calculations
  const { prevMonth, nextMonth, monthFormatted } = useMemo(() => {
    const d = new Date(`${selectedMonth}-01T00:00:00Z`);
    const dPrev = new Date(d);
    dPrev.setUTCMonth(dPrev.getUTCMonth() - 1);
    const dNext = new Date(d);
    dNext.setUTCMonth(dNext.getUTCMonth() + 1);

    const prevMonthStr = dPrev.toISOString().slice(0, 7);
    const nextMonthStr = dNext.toISOString().slice(0, 7);
    const monthFormattedStr = d.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });

    return {
      prevMonth: prevMonthStr,
      nextMonth: nextMonthStr,
      monthFormatted: monthFormattedStr,
    };
  }, [selectedMonth]);

  // First day of month offset for 7-day calendar alignment (0 for Sunday)
  const firstDayOfWeekIndex = useMemo(() => {
    if (!result.dates[0]) return 0;
    const d = new Date(`${result.dates[0].date}T00:00:00Z`);
    return d.getUTCDay();
  }, [result.dates]);

  // Week ranges for quick navigation in book view
  const weekChunks = useMemo(() => {
    const totalDays = result.dates.length;
    const chunks = [];
    let start = 1;
    let weekIndex = 1;
    while (start <= totalDays) {
      const end = Math.min(start + 6, totalDays);
      chunks.push({
        label: `W${weekIndex} (${start}–${end})`,
        dayNumber: start,
      });
      start += 7;
      weekIndex++;
    }
    return chunks;
  }, [result.dates]);

  const tableContainerRef = useRef<HTMLDivElement>(null);
  const workerHeaderRef = useRef<HTMLTableCellElement>(null);

  // Reset horizontal scroll when month or view mode changes
  useEffect(() => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollLeft = 0;
    }
  }, [selectedMonth, viewMode]);

  const scrollToDay = (dayNum: number) => {
    const container = tableContainerRef.current;
    if (!container) {
      const el = document.getElementById(`day-col-${dayNum}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
      }
      return;
    }

    // Week 1 (Day 1) should align all the way to the start so days 1..N aren't hidden behind sticky ID/Worker columns
    if (dayNum <= 1) {
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        container.scrollLeft = 0;
      }
      return;
    }

    const targetEl = document.getElementById(`day-col-${dayNum}`);
    if (targetEl) {
      const containerRect = container.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();

      // Width of sticky columns (ID + Worker) so the target day appears right next to Worker column
      let stickyWidth = 230;
      if (workerHeaderRef.current) {
        const workerRect = workerHeaderRef.current.getBoundingClientRect();
        stickyWidth = Math.max(stickyWidth, workerRect.right - containerRect.left);
      }

      const targetContentLeft = targetRect.left - containerRect.left + container.scrollLeft;
      const targetScrollLeft = Math.max(0, targetContentLeft - stickyWidth);

      if (typeof container.scrollTo === "function") {
        container.scrollTo({ left: targetScrollLeft, behavior: "smooth" });
      } else {
        container.scrollLeft = targetScrollLeft;
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Month Navigator & Mode Switcher Bar */}
      <div className="report-controls flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 shadow-2xs">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            title={t("Previous month")}
            aria-label={t("Previous month")}
            onClick={() => onMonthChange(prevMonth)}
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
            onClick={() => onMonthChange(nextMonth)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>

          <span className="hidden text-sm font-semibold sm:inline ml-1">{monthFormatted}</span>
        </div>

        {/* View Mode Toggle: Cards vs Book */}
        <div className="flex items-center gap-1.5 rounded-lg border bg-muted/60 p-1">
          <Button
            type="button"
            size="sm"
            variant={viewMode === "cards" ? "default" : "ghost"}
            className="h-7 px-2.5 text-xs font-medium gap-1.5"
            onClick={() => onViewModeChange("cards")}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>{t("Cards view")}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewMode === "book" ? "default" : "ghost"}
            className="h-7 px-2.5 text-xs font-medium gap-1.5"
            onClick={() => onViewModeChange("book")}
          >
            <TableIcon className="h-3.5 w-3.5" />
            <span>{t("Book view")}</span>
          </Button>
        </div>
      </div>

      {/* Legend Information */}
      <div className="report-controls flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground border">
        <span className="font-semibold text-foreground/80">{t("Legend")}:</span>
        <div className="flex items-center gap-1">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-100 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
            X
          </span>
          <span>{t("Present (Worked)")}</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-rose-100 text-[11px] font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
            A
          </span>
          <span>{t("Absent (Not worked)")}</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-500/10 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
            💵
          </span>
          <span>{t("Cash Collected")}</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-muted-foreground font-mono">—</span>
          <span>{t("Pending / Off / Not joined")}</span>
        </div>
      </div>

      {/* VIEW MODE 1: CARDS VIEW (Optimized for Mobile Portrait & Responsive) */}
      {viewMode === "cards" ? (
        <div className="space-y-4">
          {result.workers.map((w) => {
            const accName = w.worker.accommodation_id
              ? accMap.get(w.worker.accommodation_id)
              : null;
            return (
              <Card key={w.worker.id} className="overflow-hidden border shadow-xs">
                {/* Worker Card Header */}
                <div className="border-b bg-muted/30 p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <WorkerAvatar
                        name={w.worker.full_name}
                        size="sm"
                        className="h-8 w-8 text-xs shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <Link
                            to="/app/workers/$workerId"
                            params={{ workerId: w.worker.id }}
                            className="font-bold text-base text-primary hover:underline"
                          >
                            {w.worker.full_name}
                          </Link>
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {w.worker.worker_code}
                          </Badge>
                          {accName && (
                            <Badge variant="secondary" className="text-[10px]">
                              {accName}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Monthly Summary Badges */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-medium"
                      >
                        {w.totalPresentDays} {t("Present (X)")}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-medium"
                      >
                        {w.totalAbsentDays} {t("Absent (A)")}
                      </Badge>
                      <Badge variant="outline" className="font-medium text-foreground">
                        {t("Earned")}: {formatINR(w.totalEarnedPaise)}
                      </Badge>
                      {w.totalCashCollectedPaise > 0 && (
                        <Badge
                          variant="outline"
                          className="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-medium"
                        >
                          💵 {formatINR(w.totalCashCollectedPaise)}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {/* 7-Day Calendar Grid for this Worker */}
                <CardContent className="p-3 sm:p-4">
                  <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-xs">
                    {/* Weekday Header */}
                    {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day, idx) => (
                      <div
                        key={day}
                        className={cn(
                          "py-1 font-semibold text-[11px]",
                          idx === 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground",
                        )}
                      >
                        {day}
                      </div>
                    ))}

                    {/* Blank offset tiles for start of month */}
                    {Array.from({ length: firstDayOfWeekIndex }).map((_, i) => (
                      <div key={`offset-${i}`} className="min-h-[46px] rounded bg-muted/10 opacity-30" />
                    ))}

                    {/* Day Cells */}
                    {w.days.map((day) => {
                      const isWorked = day.status === "worked";
                      const isNotWorked = day.status === "not_worked";
                      const hasCash = day.cashCollectedPaise > 0;

                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => setSelectedCell({ worker: w.worker, day })}
                          className={cn(
                            "relative flex min-h-[48px] sm:min-h-[52px] flex-col items-center justify-between rounded-md border p-1 transition-all hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary text-left",
                            isWorked &&
                              "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30",
                            isNotWorked &&
                              "border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30",
                            !isWorked && !isNotWorked && "border-border/60 bg-card/60",
                            day.isSunday && "bg-rose-500/[0.04]",
                          )}
                        >
                          {/* Day Number */}
                          <div className="flex w-full items-center justify-between">
                            <span
                              className={cn(
                                "text-[10px] font-medium leading-none",
                                day.isSunday
                                  ? "font-bold text-rose-600 dark:text-rose-400"
                                  : "text-muted-foreground",
                              )}
                            >
                              {day.dayNumber}
                            </span>

                            {/* Attendance Symbol */}
                            {isWorked ? (
                              <span className="font-extrabold text-[12px] text-emerald-700 dark:text-emerald-400 leading-none">
                                X
                              </span>
                            ) : isNotWorked ? (
                              <span className="font-extrabold text-[12px] text-rose-600 dark:text-rose-400 leading-none">
                                A
                              </span>
                            ) : (
                              <span className="text-[11px] text-muted-foreground/40 leading-none">
                                —
                              </span>
                            )}
                          </div>

                          {/* Monetary Indicators: Earned & Cash Collected */}
                          <div className="mt-1 flex w-full flex-col items-center justify-end text-[9px] sm:text-[10px] leading-tight">
                            {isWorked && day.earnedPaise > 0 && (
                              <span className="font-semibold text-foreground/90">
                                ₹{Math.round(day.earnedPaise / 100)}
                              </span>
                            )}
                            {hasCash && (
                              <span className="font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-900/60 rounded px-1 mt-0.5 whitespace-nowrap">
                                💵₹{Math.round(day.cashCollectedPaise / 100)}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        /* VIEW MODE 2: REGISTER BOOK MATRIX (Traditional Muster Roll View) */
        <div className="space-y-3">
          {/* Week jump buttons on small screens */}
          <div className="report-controls flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <span className="font-medium text-muted-foreground whitespace-nowrap">{t("Jump to week")}:</span>
            {weekChunks.map((w) => (
              <Button
                key={w.label}
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2 whitespace-nowrap"
                onClick={() => scrollToDay(w.dayNumber)}
              >
                {w.label}
              </Button>
            ))}
          </div>

          <div
            ref={tableContainerRef}
            className="overflow-x-auto rounded-lg border bg-card shadow-xs"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-muted/70 text-muted-foreground sticky top-0 z-10 border-b">
                <tr>
                  {/* Sticky Worker Columns */}
                  <th className="sticky left-0 z-20 bg-muted px-2.5 py-2 font-bold text-foreground border-r w-[80px] min-w-[80px]">
                    {t("ID")}
                  </th>
                  <th
                    ref={workerHeaderRef}
                    className="sticky left-[80px] z-20 bg-muted px-3 py-2 font-bold text-foreground border-r w-[150px] min-w-[150px] shadow-xs"
                  >
                    {t("Worker")}
                  </th>

                  {/* Day Columns 1..N */}
                  {result.dates.map((d) => (
                    <th
                      key={d.date}
                      id={`day-col-${d.dayNumber}`}
                      style={{ scrollMarginLeft: "230px" }}
                      className={cn(
                        "px-1.5 py-1.5 text-center font-medium border-r min-w-[48px] max-w-[56px] scroll-ml-[230px]",
                        d.isSunday && "bg-rose-500/10 text-rose-700 dark:text-rose-400 font-bold",
                      )}
                    >
                      <div className="text-[11px] font-bold leading-tight">{d.dayNumber}</div>
                      <div className="text-[9px] uppercase tracking-wide opacity-80">{d.dayOfWeek}</div>
                    </th>
                  ))}

                  {/* Right Summary Columns */}
                  <th className="px-2.5 py-2 text-center font-bold text-foreground border-r min-w-[60px] bg-muted/90">
                    {t("P (X)")}
                  </th>
                  <th className="px-2.5 py-2 text-center font-bold text-foreground border-r min-w-[60px] bg-muted/90">
                    {t("A")}
                  </th>
                  <th className="px-3 py-2 text-right font-bold text-foreground border-r min-w-[90px] bg-muted/90">
                    {t("Earned (₹)")}
                  </th>
                  <th className="px-3 py-2 text-right font-bold text-foreground border-r min-w-[90px] bg-muted/90">
                    {t("Cash (₹)")}
                  </th>
                  <th className="px-3 py-2 text-right font-bold text-foreground min-w-[90px] bg-muted/90">
                    {t("Net Due (₹)")}
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y">
                {result.workers.map((w) => (
                  <tr key={w.worker.id} className="transition-colors hover:bg-muted/30">
                    {/* Sticky Worker Code */}
                    <td className="sticky left-0 z-10 bg-card px-2.5 py-2 font-mono text-[11px] text-muted-foreground border-r">
                      {w.worker.worker_code}
                    </td>

                    {/* Sticky Worker Name */}
                    <td className="sticky left-[80px] z-10 bg-card px-3 py-2 border-r shadow-xs">
                      <Link
                        to="/app/workers/$workerId"
                        params={{ workerId: w.worker.id }}
                        className="font-semibold text-primary hover:underline truncate block max-w-[135px]"
                        title={w.worker.full_name}
                      >
                        {w.worker.full_name}
                      </Link>
                    </td>

                    {/* Daily Matrix Cells */}
                    {w.days.map((day) => {
                      const isWorked = day.status === "worked";
                      const isNotWorked = day.status === "not_worked";
                      const hasCash = day.cashCollectedPaise > 0;

                      return (
                        <td
                          key={day.date}
                          onClick={() => setSelectedCell({ worker: w.worker, day })}
                          className={cn(
                            "cursor-pointer border-r px-1 py-1.5 text-center transition-colors hover:bg-muted/60",
                            isWorked && "bg-emerald-500/10",
                            isNotWorked && "bg-rose-500/10",
                            day.isSunday && "bg-rose-500/[0.04]",
                          )}
                          title={`${day.date}: ${isWorked ? "Present (X)" : isNotWorked ? "Absent (A)" : "—"}`}
                        >
                          <div className="flex flex-col items-center justify-center">
                            {/* Attendance Code & Earned */}
                            {isWorked ? (
                              <div className="flex items-center gap-0.5">
                                <span className="font-extrabold text-[12px] text-emerald-700 dark:text-emerald-400">
                                  X
                                </span>
                                {day.earnedPaise > 0 && (
                                  <span className="text-[10px] text-foreground/80 font-medium">
                                    ₹{Math.round(day.earnedPaise / 100)}
                                  </span>
                                )}
                              </div>
                            ) : isNotWorked ? (
                              <span className="font-extrabold text-[12px] text-rose-600 dark:text-rose-400">
                                A
                              </span>
                            ) : (
                              <span className="text-muted-foreground/30 font-mono text-[11px]">—</span>
                            )}

                            {/* Cash Collected Indicator */}
                            {hasCash && (
                              <div className="mt-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/90 dark:bg-emerald-950 px-0.5 rounded leading-tight whitespace-nowrap">
                                💵₹{Math.round(day.cashCollectedPaise / 100)}
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}

                    {/* Summary Totals for Worker */}
                    <td className="px-2.5 py-2 text-center font-bold text-emerald-700 dark:text-emerald-400 border-r bg-muted/20">
                      {w.totalPresentDays}
                    </td>
                    <td className="px-2.5 py-2 text-center font-bold text-rose-600 dark:text-rose-400 border-r bg-muted/20">
                      {w.totalAbsentDays}
                    </td>
                    <td className="px-3 py-2 text-right font-medium border-r bg-muted/20">
                      {formatINR(w.totalEarnedPaise)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-emerald-700 dark:text-emerald-400 border-r bg-muted/20">
                      {w.totalCashCollectedPaise > 0 ? formatINR(w.totalCashCollectedPaise) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-foreground bg-muted/20">
                      {formatINR(w.netDuePaise)}
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* Table Footer with Column Totals */}
              <tfoot className="border-t-2 bg-muted/70 font-semibold text-foreground">
                <tr>
                  <td className="sticky left-0 z-10 bg-muted px-2.5 py-2 font-bold border-r">
                    {t("Daily Total")}
                  </td>
                  <td className="sticky left-[80px] z-10 bg-muted px-3 py-2 font-bold border-r shadow-xs">
                    {t("Summary")}
                  </td>

                  {result.daySummaries.map((s) => (
                    <td
                      key={s.date}
                      className={cn(
                        "px-1 py-1.5 text-center border-r text-[10px]",
                        s.isSunday && "bg-rose-500/10",
                      )}
                    >
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">
                        {s.totalWorked}X
                      </div>
                      {s.totalEarnedPaise > 0 && (
                        <div className="text-foreground/80 font-medium">
                          ₹{Math.round(s.totalEarnedPaise / 100)}
                        </div>
                      )}
                      {s.totalCashCollectedPaise > 0 && (
                        <div className="font-bold text-emerald-700 dark:text-emerald-300">
                          💵₹{Math.round(s.totalCashCollectedPaise / 100)}
                        </div>
                      )}
                    </td>
                  ))}

                  {/* Grand Totals */}
                  <td className="px-2.5 py-2 text-center font-bold text-emerald-700 dark:text-emerald-400 border-r bg-muted">
                    {result.totalPresentShifts}
                  </td>
                  <td className="px-2.5 py-2 text-center font-bold text-rose-600 dark:text-rose-400 border-r bg-muted">
                    {result.totalAbsentShifts}
                  </td>
                  <td className="px-3 py-2 text-right font-bold border-r bg-muted">
                    {formatINR(result.totalEarnedPaise)}
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-emerald-700 dark:text-emerald-400 border-r bg-muted">
                    {formatINR(result.totalCashCollectedPaise)}
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-primary bg-muted">
                    {formatINR(result.totalEarnedPaise - result.totalCashCollectedPaise)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* DETAIL INSPECTION BOTTOM SHEET */}
      <Sheet open={!!selectedCell} onOpenChange={(open) => !open && setSelectedCell(null)}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto sm:max-w-md sm:mx-auto sm:rounded-t-xl">
          {selectedCell && (
            <div className="space-y-4">
              <SheetHeader className="text-left border-b pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <SheetTitle className="text-base font-bold flex items-center gap-2">
                      <span>{selectedCell.worker.full_name}</span>
                      <Badge variant="outline" className="font-mono text-xs">
                        {selectedCell.worker.worker_code}
                      </Badge>
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                      {formatDate(selectedCell.day.date)} ({selectedCell.day.dayOfWeek})
                    </SheetDescription>
                  </div>
                  <Link
                    to="/app/workers/$workerId"
                    params={{ workerId: selectedCell.worker.id }}
                    className="inline-flex items-center gap-1 text-xs text-primary font-medium hover:underline"
                  >
                    <span>{t("Worker")}</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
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
                    ) : (
                      <Badge variant="outline" className="text-xs">
                        {t("Pending / Off")}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border p-3 bg-muted/20">
                  <span className="text-[11px] font-medium text-muted-foreground block">
                    {t("Daily commission")}
                  </span>
                  <span className="mt-1 text-lg font-bold block text-foreground">
                    {formatINR(selectedCell.day.earnedPaise)}
                  </span>
                </div>
              </div>

              {/* Cash Collections Breakdown */}
              <div className="rounded-lg border p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold flex items-center gap-1 text-foreground">
                    <span>💵</span>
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

              {/* Close Button */}
              <div className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full text-xs"
                  onClick={() => setSelectedCell(null)}
                >
                  {t("Close")}
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

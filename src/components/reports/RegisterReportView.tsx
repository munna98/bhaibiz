import { useState, useMemo, useRef, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { formatINR } from "@/lib/workers";
import { formatDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import type { RegisterReportResult, RegisterDayCell, RegisterWorkerRow } from "@/lib/report-data";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Check,
  Receipt,
  Banknote,
  LayoutGrid,
  Table as TableIcon,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1] as const;
const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

interface RegisterReportViewProps {
  result: RegisterReportResult;
  selectedMonth: string;
  onMonthChange: (month: string) => void;
}

export function RegisterReportView({
  result,
  selectedMonth,
  onMonthChange,
}: RegisterReportViewProps) {
  const t = useT();

  const [viewMode, setViewMode] = useState<"cards" | "book">(() =>
    typeof window !== "undefined" && window.innerWidth < 640 ? "cards" : "book",
  );
  const [zoomLevel, setZoomLevel] = useState<number>(1);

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

  // Leading empty cells for Monday-start calendar grid in Cards view
  const leadingEmptyDays = useMemo(() => {
    const firstDate = result.dates[0]?.date;
    if (!firstDate) return 0;
    const jsDay = new Date(`${firstDate}T00:00:00Z`).getUTCDay();
    return (jsDay + 6) % 7;
  }, [result.dates]);

  const tableContainerRef = useRef<HTMLDivElement>(null);
  const workerHeaderRef = useRef<HTMLTableCellElement>(null);

  // Reset horizontal scroll when month changes
  useEffect(() => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollLeft = 0;
    }
  }, [selectedMonth]);

  const scrollToElementById = (elementId: string) => {
    const container = tableContainerRef.current;
    const targetEl = document.getElementById(elementId);
    if (!container) {
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
      }
      return;
    }

    if (targetEl) {
      const containerRect = container.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();

      // Measure actual sticky columns width so the target column appears right next to Worker column
      let stickyWidth = 0;
      if (workerHeaderRef.current) {
        const workerRect = workerHeaderRef.current.getBoundingClientRect();
        stickyWidth = Math.max(0, workerRect.right - containerRect.left);
      }

      const targetContentLeft = (targetRect.left - containerRect.left) / zoomLevel + container.scrollLeft;
      const targetScrollLeft = Math.max(0, targetContentLeft - stickyWidth / zoomLevel);

      if (typeof container.scrollTo === "function") {
        container.scrollTo({ left: targetScrollLeft, behavior: "smooth" });
      } else {
        container.scrollLeft = targetScrollLeft;
      }
    }
  };

  const scrollToDay = (dayNum: number) => {
    const container = tableContainerRef.current;
    if (dayNum <= 1 && container) {
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        container.scrollLeft = 0;
      }
      return;
    }
    scrollToElementById(`day-col-${dayNum}`);
  };

  const zoomIndex = ZOOM_STEPS.indexOf(zoomLevel as (typeof ZOOM_STEPS)[number]);
  const canZoomOut = zoomIndex > 0;
  const canZoomIn = zoomIndex >= 0 && zoomIndex < ZOOM_STEPS.length - 1;
  const handleZoomOut = () => {
    if (canZoomOut) setZoomLevel(ZOOM_STEPS[zoomIndex - 1]!);
  };
  const handleZoomIn = () => {
    if (canZoomIn) setZoomLevel(ZOOM_STEPS[zoomIndex + 1]!);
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

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === "book" && (
            <div className="flex items-center rounded-md border bg-muted/50 p-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={!canZoomOut}
                title={t("Zoom out")}
                aria-label={t("Zoom out")}
                onClick={handleZoomOut}
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <button
                type="button"
                title={t("Reset zoom")}
                aria-label={t("Reset zoom")}
                onClick={() => setZoomLevel(1)}
                className="px-1.5 text-[11px] font-semibold tabular-nums text-foreground/80 hover:text-foreground"
              >
                {Math.round(zoomLevel * 100)}%
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={!canZoomIn}
                title={t("Zoom in")}
                aria-label={t("Zoom in")}
                onClick={handleZoomIn}
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          <div className="flex items-center gap-1 rounded-md border bg-muted/50 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "cards" ? "default" : "ghost"}
              className="h-7 px-2 text-xs gap-1"
              aria-pressed={viewMode === "cards"}
              onClick={() => setViewMode("cards")}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>{t("Cards")}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "book" ? "default" : "ghost"}
              className="h-7 px-2 text-xs gap-1"
              aria-pressed={viewMode === "book"}
              onClick={() => setViewMode("book")}
            >
              <TableIcon className="h-3.5 w-3.5" />
              <span>{t("Book")}</span>
            </Button>
          </div>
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
          <span className="inline-flex h-4 items-center justify-center rounded border border-slate-200 bg-slate-100 px-1 text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400">
            <Banknote className="h-3 w-3" />
          </span>
          <span>{t("Cash Collected")}</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-muted-foreground font-mono">—</span>
          <span>{t("Pending / Off / Not joined")}</span>
        </div>
      </div>

      {viewMode === "cards" ? (
        /* MOBILE-FRIENDLY WORKER CALENDAR CARDS VIEW */
        <div className="space-y-3">
          {/* Monthly Totals Summary Card */}
          <div className="grid grid-cols-2 gap-2 rounded-lg border bg-card p-3 shadow-2xs sm:grid-cols-5">
            <div className="rounded-md bg-muted/40 px-2.5 py-1.5">
              <div className="text-[10px] font-medium uppercase text-muted-foreground">{t("P (X)")}</div>
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {result.totalPresentShifts}
              </div>
            </div>
            <div className="rounded-md bg-muted/40 px-2.5 py-1.5">
              <div className="text-[10px] font-medium uppercase text-muted-foreground">{t("A")}</div>
              <div className="text-sm font-bold text-rose-600 dark:text-rose-400">
                {result.totalAbsentShifts}
              </div>
            </div>
            <div className="rounded-md bg-muted/40 px-2.5 py-1.5">
              <div className="text-[10px] font-medium uppercase text-muted-foreground">{t("Earned (₹)")}</div>
              <div className="text-sm font-bold text-foreground">
                {formatINR(result.totalEarnedPaise)}
              </div>
            </div>
            <div className="rounded-md bg-muted/40 px-2.5 py-1.5">
              <div className="text-[10px] font-medium uppercase text-muted-foreground">{t("Cash (₹)")}</div>
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {formatINR(result.totalCashCollectedPaise)}
              </div>
            </div>
            <div className="col-span-2 rounded-md bg-muted/40 px-2.5 py-1.5 sm:col-span-1">
              <div className="text-[10px] font-medium uppercase text-muted-foreground">{t("Net Due (₹)")}</div>
              <div className="text-sm font-bold text-primary">
                {formatINR(result.totalEarnedPaise - result.totalCashCollectedPaise)}
              </div>
            </div>
          </div>

          {result.workers.map((w) => (
            <div key={w.worker.id} className="rounded-lg border bg-card p-3 shadow-2xs space-y-2.5">
              {/* Worker Header + Totals */}
              <div className="flex items-start justify-between gap-2 border-b pb-2">
                <div className="min-w-0">
                  <Link
                    to="/app/workers/$workerId"
                    params={{ workerId: w.worker.id }}
                    className="font-semibold text-sm text-primary hover:underline truncate block"
                  >
                    {w.worker.full_name}
                  </Link>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {w.worker.worker_code}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] text-muted-foreground uppercase">{t("Net Due (₹)")}</div>
                  <div className="text-sm font-bold text-foreground">{formatINR(w.netDuePaise)}</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                <div className="rounded bg-emerald-500/10 px-1.5 py-1">
                  <span className="text-muted-foreground block text-[10px]">{t("P (X)")}</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">{w.totalPresentDays}</span>
                </div>
                <div className="rounded bg-rose-500/10 px-1.5 py-1">
                  <span className="text-muted-foreground block text-[10px]">{t("A")}</span>
                  <span className="font-bold text-rose-600 dark:text-rose-400">{w.totalAbsentDays}</span>
                </div>
                <div className="rounded bg-muted/50 px-1.5 py-1">
                  <span className="text-muted-foreground block text-[10px]">{t("Earned")}</span>
                  <span className="font-semibold text-foreground">{formatINR(w.totalEarnedPaise)}</span>
                </div>
                <div className="rounded bg-muted/50 px-1.5 py-1">
                  <span className="text-muted-foreground block text-[10px]">{t("Cash")}</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {w.totalCashCollectedPaise > 0 ? formatINR(w.totalCashCollectedPaise) : "—"}
                  </span>
                </div>
              </div>

              {/* 7-Column Monthly Calendar Grid */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAY_HEADERS.map((wd) => (
                  <div
                    key={wd}
                    className={cn(
                      "py-0.5 text-[10px] font-semibold text-muted-foreground",
                      wd === "Sun" && "text-indigo-600 dark:text-indigo-400",
                    )}
                  >
                    {t(wd)}
                  </div>
                ))}

                {Array.from({ length: leadingEmptyDays }).map((_, idx) => (
                  <div key={`empty-${idx}`} className="h-11 rounded bg-muted/15" aria-hidden="true" />
                ))}

                {w.days.map((day) => {
                  const isWorked = day.status === "worked";
                  const isNotWorked = day.status === "not_worked";
                  const hasCash = day.cashCollectedPaise > 0;

                  return (
                    <button
                      key={day.date}
                      type="button"
                      aria-label={`${w.worker.full_name}, ${formatDate(day.date)}: ${isWorked ? t("Present (X)") : isNotWorked ? t("Absent (A)") : t("No entry")}`}
                      onClick={() => setSelectedCell({ worker: w.worker, day })}
                      className={cn(
                        "relative flex h-11 flex-col items-center justify-between rounded border p-1 text-center transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        isWorked && "border-emerald-500/30 bg-emerald-500/10",
                        isNotWorked && "border-rose-500/30 bg-rose-500/15",
                        !isWorked && !isNotWorked && day.isSunday && "bg-indigo-500/[0.06]",
                      )}
                    >
                      <div className="flex w-full items-center justify-between leading-none">
                        <span
                          className={cn(
                            "text-[9px] font-semibold text-muted-foreground",
                            day.isSunday && "text-indigo-600 dark:text-indigo-400",
                          )}
                        >
                          {day.dayNumber}
                        </span>
                        {hasCash && (
                          <Banknote className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>

                      {isWorked ? (
                        <div className="flex flex-col items-center leading-tight">
                          <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">
                            X
                          </span>
                          {day.earnedPaise > 0 && (
                            <span className="text-[8px] font-medium text-foreground/80 truncate max-w-full">
                              {formatINR(day.earnedPaise)}
                            </span>
                          )}
                        </div>
                      ) : isNotWorked ? (
                        <span className="text-[11px] font-extrabold text-rose-600 dark:text-rose-400 leading-none mb-0.5">
                          A
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-muted-foreground/50 leading-none mb-0.5">
                          —
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* REGISTER BOOK MATRIX (Traditional Muster Roll View) */
        <div className="space-y-3">
          {/* Week & Totals jump buttons */}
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
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 text-xs px-2 whitespace-nowrap font-semibold"
              onClick={() => scrollToElementById("register-summary-col")}
            >
              {t("Totals")}
            </Button>
          </div>

          <div
            ref={tableContainerRef}
            className="overflow-x-auto rounded-lg border bg-card shadow-xs"
          >
            <table
              className="w-full border-collapse text-left text-xs"
              style={zoomLevel !== 1 ? { zoom: zoomLevel } : undefined}
            >
              <thead className="bg-muted/70 text-muted-foreground sticky top-0 z-10 border-b">
                <tr>
                  {/* Sticky Worker Columns (ID merged into Worker on < sm) */}
                  <th className="hidden sm:table-cell sticky left-0 z-20 bg-muted px-2.5 py-2 font-bold text-foreground border-r w-[80px] min-w-[80px]">
                    {t("ID")}
                  </th>
                  <th
                    ref={workerHeaderRef}
                    className="sticky left-0 sm:left-[80px] z-20 bg-muted px-2 py-2 font-bold text-foreground border-r w-[112px] min-w-[112px] sm:w-[150px] sm:min-w-[150px] sm:px-3 shadow-xs"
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
                        d.isSunday && "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 font-bold",
                      )}
                    >
                      <div className="text-[11px] font-bold leading-tight">{d.dayNumber}</div>
                      <div className="text-[9px] uppercase tracking-wide opacity-80">{d.dayOfWeek}</div>
                    </th>
                  ))}

                  {/* Right Summary Columns */}
                  <th
                    id="register-summary-col"
                    className="px-2.5 py-2 text-center font-bold text-foreground border-r min-w-[60px] bg-muted/90"
                  >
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
                    {/* Sticky Worker Code (desktop) */}
                    <td className="hidden sm:table-cell sticky left-0 z-10 bg-card px-2.5 py-2 font-mono text-[11px] text-muted-foreground border-r">
                      {w.worker.worker_code}
                    </td>

                    {/* Sticky Worker Name (+ ID on mobile) */}
                    <td className="sticky left-0 sm:left-[80px] z-10 bg-card px-2 py-2 border-r shadow-xs sm:px-3">
                      <Link
                        to="/app/workers/$workerId"
                        params={{ workerId: w.worker.id }}
                        className="font-semibold text-primary hover:underline truncate block max-w-[98px] sm:max-w-[135px]"
                        title={w.worker.full_name}
                      >
                        {w.worker.full_name}
                      </Link>
                      <span className="block font-mono text-[10px] text-muted-foreground sm:hidden">
                        {w.worker.worker_code}
                      </span>
                    </td>

                    {/* Daily Matrix Cells */}
                    {w.days.map((day) => {
                      const isWorked = day.status === "worked";
                      const isNotWorked = day.status === "not_worked";
                      const hasCash = day.cashCollectedPaise > 0;

                      return (
                        <td
                          key={day.date}
                          role="button"
                          tabIndex={0}
                          aria-label={`${w.worker.full_name}, ${formatDate(day.date)}: ${isWorked ? t("Present (X)") : isNotWorked ? t("Absent (A)") : t("No entry")}`}
                          onClick={() => setSelectedCell({ worker: w.worker, day })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedCell({ worker: w.worker, day });
                            }
                          }}
                          className={cn(
                            "cursor-pointer border-r px-1 py-1.5 text-center transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                            isWorked && "bg-emerald-500/10",
                            isNotWorked && "bg-rose-500/15",
                            !isWorked && !isNotWorked && day.isSunday && "bg-indigo-500/[0.05]",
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
                                    {formatINR(day.earnedPaise)}
                                  </span>
                                )}
                              </div>
                            ) : isNotWorked ? (
                              <span className="font-extrabold text-[12px] text-rose-600 dark:text-rose-400">
                                A
                              </span>
                            ) : (
                              <span className="text-muted-foreground/60 font-mono text-[11px]">—</span>
                            )}

                            {/* Cash Collected Indicator */}
                            {hasCash && (
                              <div className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-1 rounded leading-tight whitespace-nowrap">
                                <Banknote className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>{formatINR(day.cashCollectedPaise)}</span>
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
                  <td className="hidden sm:table-cell sticky left-0 z-10 bg-muted px-2.5 py-2 font-bold border-r">
                    {t("Daily Total")}
                  </td>
                  <td className="sticky left-0 sm:left-[80px] z-10 bg-muted px-2 py-2 font-bold border-r shadow-xs sm:px-3">
                    {t("Summary")}
                  </td>

                  {result.daySummaries.map((s) => (
                    <td
                      key={s.date}
                      className={cn(
                        "px-1 py-1.5 text-center border-r text-[10px]",
                        s.isSunday && "bg-indigo-500/10",
                      )}
                    >
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">
                        {s.totalWorked}X
                      </div>
                      {s.totalEarnedPaise > 0 && (
                        <div className="text-foreground/80 font-medium">
                          {formatINR(s.totalEarnedPaise)}
                        </div>
                      )}
                      {s.totalCashCollectedPaise > 0 && (
                        <div className="inline-flex items-center justify-center gap-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                          <Banknote className="h-2.5 w-2.5 shrink-0" />
                          <span>{formatINR(s.totalCashCollectedPaise)}</span>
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

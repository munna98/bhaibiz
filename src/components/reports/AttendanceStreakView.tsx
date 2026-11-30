import { useState, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { formatINR } from "@/lib/workers";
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
import {
  Flame,
  AlertTriangle,
  Clock,
  CalendarDays,
  ExternalLink,
  CheckCircle2,
  XCircle,
  HelpCircle,
} from "lucide-react";

interface AttendanceStreakViewProps {
  data: ReportData;
  from: string;
  to: string;
  status?: string;
  workerId?: string;
  accommodationId?: string;
  accMap: Map<string, string>;
}

export type WorkerStreakDay = {
  date: string;
  dayNumber: number;
  dayName: string;
  isSunday: boolean;
  status: "worked" | "not_worked" | "pending" | "not_active";
  earnedPaise: number;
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
};

export function AttendanceStreakView({
  data,
  from,
  to,
  status = "active",
  workerId = "",
  accommodationId = "",
  accMap,
}: AttendanceStreakViewProps) {
  const t = useT();
  const [filterMode, setFilterMode] = useState<"all" | "streaks" | "pending" | "low">("all");
  const [selectedWorker, setSelectedWorker] = useState<WorkerStreakRow | null>(null);

  // Generate date list between from and to
  const dateList = useMemo(() => {
    const list: { date: string; dayNumber: number; dayName: string; isSunday: boolean }[] = [];
    const weekdayNames = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    for (let cur = from; cur <= to; ) {
      const d = new Date(`${cur}T00:00:00Z`);
      list.push({
        date: cur,
        dayNumber: d.getUTCDate(),
        dayName: weekdayNames[d.getUTCDay()] ?? "",
        isSunday: d.getUTCDay() === 0,
      });
      const next = new Date(d);
      next.setUTCDate(next.getUTCDate() + 1);
      cur = next.toISOString().slice(0, 10);
    }
    return list;
  }, [from, to]);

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

    const result: WorkerStreakRow[] = [];

    for (const w of workers) {
      let totalWorked = 0;
      let totalAbsent = 0;
      let totalPending = 0;
      let currentStreak = 0;
      let longestStreak = 0;
      let tempStreak = 0;
      let totalEarnedPaise = 0;

      const days: WorkerStreakDay[] = [];

      for (const item of dateList) {
        const mark = marksMap.get(`${w.id}:${item.date}`);
        const earned = commissionMap.get(`${w.id}:${item.date}`) ?? 0;
        totalEarnedPaise += earned;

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
        } else if (workerActiveOn(w, item.date, data.history)) {
          dayStatus = "pending";
          totalPending++;
          tempStreak = 0;
        } else {
          dayStatus = "not_active";
          tempStreak = 0;
        }

        days.push({
          date: item.date,
          dayNumber: item.dayNumber,
          dayName: item.dayName,
          isSunday: item.isSunday,
          status: dayStatus,
          earnedPaise: earned,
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
      });
    }

    return result.sort(
      (a, b) =>
        b.attendanceRate - a.attendanceRate ||
        b.totalWorked - a.totalWorked ||
        a.worker.full_name.localeCompare(b.worker.full_name),
    );
  }, [data, workerId, status, accommodationId, dateList]);

  // Filtered rows by tag
  const filteredRows = useMemo(() => {
    if (filterMode === "streaks") return rows.filter((r) => r.currentStreak >= 3);
    if (filterMode === "pending") return rows.filter((r) => r.totalPending > 0);
    if (filterMode === "low")
      return rows.filter((r) => r.attendanceRate < 60 && (r.totalWorked + r.totalAbsent > 0));
    return rows;
  }, [rows, filterMode]);

  return (
    <div className="space-y-4">
      {/* Visual Filter Bar & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 shadow-2xs">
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
          <Button
            type="button"
            size="sm"
            variant={filterMode === "streaks" ? "default" : "outline"}
            className="h-7 text-xs px-2.5 font-medium gap-1 text-emerald-700 dark:text-emerald-300"
            onClick={() => setFilterMode("streaks")}
          >
            <Flame className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
            <span>{t("Active Streaks (≥3d)")}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filterMode === "pending" ? "default" : "outline"}
            className="h-7 text-xs px-2.5 font-medium gap-1 text-amber-700 dark:text-amber-300"
            onClick={() => setFilterMode("pending")}
          >
            <Clock className="h-3.5 w-3.5 text-amber-500" />
            <span>{t("Needs Entry")}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filterMode === "low" ? "default" : "outline"}
            className="h-7 text-xs px-2.5 font-medium gap-1 text-rose-700 dark:text-rose-300"
            onClick={() => setFilterMode("low")}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
            <span>{t("Low Attendance (<60%)")}</span>
          </Button>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-xs bg-emerald-500 dark:bg-emerald-600 inline-block" />
            <span>{t("Worked")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-xs bg-rose-400 dark:bg-rose-600 inline-block" />
            <span>{t("Absent")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-xs bg-amber-400 dark:bg-amber-600 inline-block" />
            <span>{t("Pending")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-xs bg-muted border inline-block" />
            <span>{t("Off / Inactive")}</span>
          </div>
        </div>
      </div>

      {/* Worker Streak Cards */}
      <div className="space-y-3">
        {filteredRows.map((r) => {
          const accName = r.worker.accommodation_id
            ? accMap.get(r.worker.accommodation_id)
            : null;

          return (
            <Card
              key={r.worker.id}
              className="overflow-hidden border transition-all hover:border-primary/50 shadow-2xs"
            >
              <div className="p-3 sm:p-4">
                {/* Worker Top Details */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Link
                      to="/app/workers/$workerId"
                      params={{ workerId: r.worker.id }}
                      className="font-bold text-sm sm:text-base text-primary hover:underline"
                    >
                      {r.worker.full_name}
                    </Link>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {r.worker.worker_code}
                    </Badge>
                    {accName && (
                      <Badge variant="secondary" className="text-[10px]">
                        {accName}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {r.currentStreak >= 3 && (
                      <Badge
                        variant="outline"
                        className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-semibold gap-1"
                      >
                        <Flame className="h-3 w-3 fill-amber-500 text-amber-500" />
                        {r.currentStreak} {t("day streak")}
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

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setSelectedWorker(r)}
                    >
                      {t("Details")}
                    </Button>
                  </div>
                </div>

                {/* Heatmap Days Grid - Wraps to next row on mobile without horizontal scroll */}
                <div className="pt-1.5 pb-0.5">
                  <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                    {r.days.map((day) => {
                      const isWorked = day.status === "worked";
                      const isNotWorked = day.status === "not_worked";
                      const isPending = day.status === "pending";

                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => setSelectedWorker(r)}
                          title={`${formatDate(day.date)}: ${
                            isWorked
                              ? `Worked (${formatINR(day.earnedPaise)})`
                              : isNotWorked
                              ? "Absent / Off"
                              : isPending
                              ? "Pending Attendance"
                              : "Not Active"
                          }`}
                          className={cn(
                            "flex h-8 w-7 sm:w-7.5 shrink-0 flex-col items-center justify-between rounded-xs p-0.5 text-[9px] font-semibold transition-all hover:scale-110 hover:ring-1 hover:ring-primary focus-visible:outline-none",
                            isWorked &&
                              "bg-emerald-500 text-white dark:bg-emerald-600 shadow-2xs",
                            isNotWorked &&
                              "bg-rose-400 text-white dark:bg-rose-600 shadow-2xs",
                            isPending &&
                              "bg-amber-400 text-amber-950 dark:bg-amber-500 animate-pulse",
                            !isWorked &&
                              !isNotWorked &&
                              !isPending &&
                              "bg-muted/40 text-muted-foreground/50 border border-muted",
                            day.isSunday && !isWorked && "border-rose-400/40",
                          )}
                        >
                          <span className="leading-none opacity-85 text-[8px]">
                            {day.dayNumber}
                          </span>
                          <span className="leading-none font-bold">
                            {isWorked ? "X" : isNotWorked ? "A" : isPending ? "?" : "·"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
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
                              : t("Off / Inactive")}
                          </div>
                        </div>
                      </div>

                      {d.earnedPaise > 0 && (
                        <div className="font-semibold text-foreground">
                          {formatINR(d.earnedPaise)}
                        </div>
                      )}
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

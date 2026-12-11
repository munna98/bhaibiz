import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { AppRole } from "@/lib/company";
import { readAllPages } from "@/lib/report-data";

export type AttendanceStatus = Database["public"]["Enums"]["attendance_status"];
export type Mark = AttendanceStatus | "pending";

export const canMarkAttendance = (role: AppRole) => role !== "accountant";

/** Shift a YYYY-MM-DD date by n days. */
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Whether this role may mark attendance on `date` (mirrors the database rule). */
export function canEditDate(role: AppRole, date: string, today: string): boolean {
  if (!canMarkAttendance(role)) return false;
  if (date > today) return false;
  if (role === "operator") return date >= addDays(today, -1);
  return true;
}

/** Changing an already-marked past day needs a reason. */
export const needsReason = (current: Mark, next: Mark, date: string, today: string) =>
  current !== "pending" && current !== next && date < today;

/** Tapping a tile toggles between worked and not_worked (pending defaults to worked). */
export const nextTileStatus = (current: Mark): AttendanceStatus =>
  current === "worked" ? "not_worked" : "worked";

export function summarize(marks: Mark[]) {
  const s = { total: marks.length, worked: 0, not_worked: 0, pending: 0 };
  for (const m of marks) s[m]++;
  return s;
}

export type DayPaymentStatus = "paid" | "partial" | "unpaid" | "no_dues";

export function computeDayPaymentStatus({
  mark,
  outstanding,
  hasPaymentOnDate,
  entryAmount = 0,
  allocatedAmount = 0,
}: {
  mark: Mark;
  outstanding: number;
  hasPaymentOnDate: boolean;
  entryAmount?: number | undefined;
  allocatedAmount?: number | undefined;
}): DayPaymentStatus {
  // 1. Any collection recorded on this date counts as Paid today
  if (hasPaymentOnDate) {
    return "paid";
  }

  // 2. If the worker worked on this date:
  if (mark === "worked") {
    // If the day's commission is fully allocated or worker has zero dues:
    if ((entryAmount > 0 && allocatedAmount >= entryAmount) || outstanding <= 0) {
      return "paid";
    }
    // If partially allocated:
    if (entryAmount > 0 && allocatedAmount > 0 && allocatedAmount < entryAmount) {
      return "partial";
    }
    // Otherwise, dues generated on this day are unpaid:
    return "unpaid";
  }

  // 3. Not worked or pending: no shift was worked on this date, so no dues for this date
  return "no_dues";
}

export function computeTilePaymentChip({
  paymentStatus,
  workerDue,
  totalPaid = 0,
  entryAmount = 0,
  allocatedAmount = 0,
}: {
  paymentStatus: DayPaymentStatus;
  workerDue: number;
  totalPaid?: number | undefined;
  entryAmount?: number | undefined;
  allocatedAmount?: number | undefined;
}): {
  status: DayPaymentStatus;
  labelType: "paid" | "due" | "no_dues";
  amount: number;
} {
  if (paymentStatus === "paid") {
    const amount = totalPaid > 0 ? totalPaid : (allocatedAmount || entryAmount);
    return {
      status: "paid",
      labelType: "paid",
      amount,
    };
  }

  if (paymentStatus === "partial" || paymentStatus === "unpaid") {
    return {
      status: paymentStatus,
      labelType: "due",
      amount: workerDue,
    };
  }

  // paymentStatus === "no_dues"
  if (workerDue > 0) {
    return {
      status: "unpaid",
      labelType: "due",
      amount: workerDue,
    };
  }

  return {
    status: "no_dues",
    labelType: "no_dues",
    amount: 0,
  };
}

export const attendanceOnQuery = (companyId: string, date: string) =>
  queryOptions({
    queryKey: ["attendance", companyId, date],
    queryFn: async () => {
      const [att, com] = await Promise.all([
        supabase.from("attendance").select("id, worker_id, status").eq("company_id", companyId).eq("work_date", date),
        supabase.from("commission_entries").select("amount_paise").eq("company_id", companyId).eq("work_date", date),
      ]);
      if (att.error) throw att.error;
      if (com.error) throw com.error;
      const byWorker: Record<string, AttendanceStatus> = {};
      for (const r of att.data) byWorker[r.worker_id] = r.status;
      const earned = com.data.reduce((s, r) => s + r.amount_paise, 0);
      return { byWorker, earned };
    },
  });

export const attendanceWindowQuery = (companyId: string, endDate: string, days = 7) => {
  const startDate = addDays(endDate, -(days - 1));
  const dates = Array.from({ length: days }, (_, i) => addDays(startDate, i));
  return queryOptions({
    queryKey: ["attendance-window", companyId, endDate, days],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select("worker_id, work_date, status")
        .eq("company_id", companyId)
        .gte("work_date", startDate)
        .lte("work_date", endDate);
      if (error) throw error;
      const byWorkerDate: Record<string, Record<string, AttendanceStatus>> = {};
      for (const r of data ?? []) {
        (byWorkerDate[r.worker_id] ??= {})[r.work_date] = r.status;
      }
      return { startDate, endDate, dates, byWorkerDate };
    },
  });
};

export const workerAttendanceQuery = (workerId: string) =>
  queryOptions({
    queryKey: ["worker-attendance", workerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select("id, work_date, status")
        .eq("worker_id", workerId)
        .order("work_date", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data;
    },
  });

export const workerAllAttendanceQuery = (workerId: string) =>
  queryOptions({
    queryKey: ["worker-attendance", "all", workerId],
    queryFn: () =>
      readAllPages((a, b) =>
        supabase
          .from("attendance")
          .select("id, worker_id, work_date, status")
          .eq("worker_id", workerId)
          .order("work_date", { ascending: false })
          .order("id")
          .range(a, b),
      ),
  });

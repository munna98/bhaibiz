import type { AppRole } from "./company";
import { computeWorkerRentBreakdown } from "./rent";

export const canViewReports = (role: AppRole) => role !== "operator";
export const canViewAudit = (role: AppRole) => role === "owner";
export type ReportKind = "attendance" | "earned" | "collections" | "outstanding" | "advances" | "rent" | "register";

export type ReportConfigItem = {
  value: ReportKind;
  label: string;
  badge: string;
  explanation: string;
  formula?: string;
  note?: string;
};

export const REPORT_CONFIG_ITEMS: ReportConfigItem[] = [
  {
    value: "outstanding",
    label: "Outstanding dues",
    badge: "Balances",
    explanation:
      "Calculates the net balance for each worker by subtracting collections and adjustments from total commission earned.",
    formula: "Opening Balance + Commission Earned − Collected Payments ± Adjustments = Net Due",
    note: "Balances include all history through the selected date. Inactive workers with outstanding balances remain trackable until settled.",
  },
  {
    value: "register",
    label: "Register book",
    badge: "Muster Roll",
    explanation:
      "Monthly attendance register book (muster roll) showing daily Present (X) and Absent (A) marks, daily earned commission, and daily cash collected for each worker.",
    note: "Presents a full 1–31 day matrix layout matching traditional physical register books with totals and cash collections.",
  },
  {
    value: "attendance",
    label: "Attendance",
    badge: "Daily Log",
    explanation:
      "Detailed daily attendance register showing shifts marked as Worked, Not worked, or still Pending for each worker across the period.",
    note: "Worked shifts generate daily commission according to active rate agreements. Pending shifts require supervisor attendance entry.",
  },
  {
    value: "earned",
    label: "Commission earned",
    badge: "Work Commission",
    explanation:
      "Daily breakdown of labour commission earned by workers for worked attendance shifts.",
    note: "Rate changes apply from their effective start date and never alter past earned days.",
  },
  {
    value: "collections",
    label: "Collections",
    badge: "Receipts",
    explanation:
      "Complete transaction log of payments collected from workers with receipt numbers, dates, and payment modes.",
    note: "Voided payment receipts are automatically excluded from report totals and ledgers.",
  },
  {
    value: "advances",
    label: "Advances",
    badge: "Loans",
    explanation:
      "Tracks company loans and advances given to workers and repayments received towards the advance loan.",
    formula: "Advances Given − Repayments Received = Net Advance Balance",
    note: "Advance balances are kept strictly separate from regular daily attendance commission dues.",
  },
  {
    value: "rent",
    label: "Room rent",
    badge: "Rent",
    explanation:
      "Tracks monthly accommodation rent charged to workers, rent payments collected, and pending rent dues.",
    formula: "Rent Charged − Rent Collected = Rent Due",
    note: "Rent is tracked by billing month and kept separate from daily labor commission dues.",
  },
];
export type PresetDates = {
  thisMonth: { from: string; to: string; month: string };
  lastMonth: { from: string; to: string; month: string };
  last30Days: { from: string; to: string };
  last7Days: { from: string; to: string };
  today: { from: string; to: string };
  endOfLastMonth: { from: string; to: string; month: string; toDate: string };
};

export function getPresetDates(today: string) {
  const [yearStr, monthStr] = today.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr); // 1-12

  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevMonthStr = String(prevMonth).padStart(2, "0");
  const prevMonthISO = `${prevYear}-${prevMonthStr}`;

  const firstOfThisMonth = `${today.slice(0, 7)}-01`;
  const firstOfPrevMonth = `${prevMonthISO}-01`;
  const lastDayOfPrevMonth = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const lastOfPrevMonth = `${prevMonthISO}-${String(lastDayOfPrevMonth).padStart(2, "0")}`;

  const d = new Date(`${today}T00:00:00Z`);
  const d30 = new Date(d.getTime() - 29 * 86400000).toISOString().slice(0, 10);
  const d7 = new Date(d.getTime() - 6 * 86400000).toISOString().slice(0, 10);

  return {
    thisMonth: { from: firstOfThisMonth, to: today, month: today.slice(0, 7) },
    lastMonth: { from: firstOfPrevMonth, to: lastOfPrevMonth, month: prevMonthISO },
    last30Days: { from: d30, to: today },
    last7Days: { from: d7, to: today },
    today: { from: today, to: today },
    endOfLastMonth: { from: firstOfPrevMonth, to: lastOfPrevMonth, month: prevMonthISO, toDate: lastOfPrevMonth },
  };
}

export type ReportWorker = { id: string; full_name: string; worker_code: string; status: string; joining_date: string; opening_balance_paise?: number; monthly_rent_paise?: number; accommodation_id?: string | null };
export type ReportData = {
  workers: ReportWorker[];
  attendance: { id: string; worker_id: string; work_date: string; status: string }[];
  commission: { id: string; worker_id: string; work_date: string; amount_paise: number }[];
  payments: { id: string; worker_id: string; paid_on: string; amount_paise: number; method: string; receipt_no: string; voided_at: string | null }[];
  adjustments: { id: string; worker_id: string; on_date: string; amount_paise: number; kind: string }[];
  advances: { id: string; worker_id: string; given_on: string; amount_paise: number }[];
  repayments: { id: string; worker_id: string; paid_on: string; amount_paise: number }[];
  history: { id: string; worker_id: string; status: string; effective_date: string; changed_at: string }[];
  rentCharges?: { id: string; worker_id: string; period: string; amount_paise: number; due_date: string; notes?: string | null }[];
  rentPayments?: { id: string; worker_id: string; period: string; paid_on: string; amount_paise: number; method: string; receipt_no: string; voided_at: string | null }[];
};
export type ReportRow = { id: string; workerId: string; receiptId?: string; cells: (string | number)[]; amount: number };
export type ReportResult = { headers: string[]; rows: ReportRow[]; total: number; moneyColumns: number[] };

export async function readAllPages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, pageSize = 1000): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await read(offset, offset + pageSize - 1);
    if (error) throw error;
    all.push(...(data ?? []));
    if (!data || data.length < pageSize) return all;
  }
}

export function workerActiveOn(w: ReportWorker, date: string, history: ReportData["history"]): boolean {
  if (date < w.joining_date) return false;
  const latest = history.filter(h => h.worker_id === w.id && h.effective_date <= date)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date) || b.changed_at.localeCompare(a.changed_at))[0];
  return (latest?.status ?? w.status) === "active";
}

export function buildReport(
  data: ReportData,
  kind: ReportKind,
  from: string,
  to: string,
  status = "active",
  workerId = "",
  accommodationId = "",
): ReportResult {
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
  const byId = new Map(workers.map(w => [w.id, w]));
  const during = (date: string) => date >= from && date <= to;
  const rows: ReportRow[] = [];
  const prefix = (id: string) => { const w = byId.get(id); return [w?.worker_code ?? "", w?.full_name ?? ""]; };
  let headers: string[] = [], moneyColumns: number[] = [];
  if (kind === "attendance") {
    headers = ["Worker ID", "Worker", "Date", "Status"];
    const marks = new Map(data.attendance.map(a => [`${a.worker_id}:${a.work_date}`, a]));
    for (let date = from; date <= to;) {
      for (const w of workers) {
        const mark = marks.get(`${w.id}:${date}`);
        if (!mark && !workerActiveOn(w, date, data.history)) continue;
        rows.push({ id: `${w.id}:${date}`, workerId: w.id, cells: [...prefix(w.id), date, mark?.status === "worked" ? "Worked" : mark ? "Not worked" : "Pending"], amount: mark?.status === "worked" ? 1 : 0 });
      }
      const next = new Date(`${date}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + 1); date = next.toISOString().slice(0, 10);
    }
  } else if (kind === "earned") {
    headers = ["Worker ID", "Worker", "Date", "Commission (₹)"]; moneyColumns = [3];
    const sums = new Map<string, number>();
    for (const c of data.commission) if (byId.has(c.worker_id) && during(c.work_date)) {
      const key = `${c.worker_id}:${c.work_date}`; sums.set(key, (sums.get(key) ?? 0) + c.amount_paise);
    }
    for (const [key, amount] of sums) { if (amount <= 0) continue; const [id = "", date = ""] = key.split(":"); rows.push({ id: key, workerId: id, cells: [...prefix(id), date, amount / 100], amount }); }
  } else if (kind === "collections") {
    headers = ["Worker ID", "Worker", "Date", "Receipt", "Method", "Collected (₹)"]; moneyColumns = [5];
    for (const p of data.payments) if (byId.has(p.worker_id) && during(p.paid_on) && !p.voided_at) rows.push({ id: p.id, workerId: p.worker_id, receiptId: p.id, cells: [...prefix(p.worker_id), p.paid_on, p.receipt_no, p.method, p.amount_paise / 100], amount: p.amount_paise });
  } else if (kind === "rent") {
    headers = ["Worker ID", "Worker", "Status", "Monthly Rent (₹)", "Rent Charged (₹)", "Rent Collected (₹)", "Rent Due (₹)"];
    moneyColumns = [3, 4, 5, 6];
    for (const w of workers) {
      const monthlyRate = w.monthly_rent_paise ?? 0;
      const { totalCharged: charged, totalPaid: collected, totalDue: due } = computeWorkerRentBreakdown({
        joiningDate: w.joining_date,
        monthlyRentPaise: monthlyRate,
        charges: (data.rentCharges ?? []).filter((rc) => rc.worker_id === w.id),
        payments: (data.rentPayments ?? []).filter((rp) => rp.worker_id === w.id && (!to || rp.paid_on <= to)),
        toDate: to,
      });
      rows.push({
        id: w.id,
        workerId: w.id,
        cells: [
          ...prefix(w.id),
          w.status,
          monthlyRate / 100,
          charged / 100,
          collected / 100,
          due / 100,
        ],
        amount: due,
      });
    }
  } else if (kind === "register") {
    headers = [
      "Worker ID",
      "Worker",
      "Status",
      "Present (X)",
      "Absent (A)",
      "Earned (₹)",
      "Cash Collected (₹)",
      "Net Due (₹)",
    ];
    moneyColumns = [5, 6, 7];
    const marks = new Map(data.attendance.map((a) => [`${a.worker_id}:${a.work_date}`, a]));
    for (const w of workers) {
      let presentCount = 0;
      let absentCount = 0;
      for (let date = from; date <= to; ) {
        const mark = marks.get(`${w.id}:${date}`);
        if (mark?.status === "worked") presentCount++;
        else if (mark?.status === "not_worked") absentCount++;
        const next = new Date(`${date}T00:00:00Z`);
        next.setUTCDate(next.getUTCDate() + 1);
        date = next.toISOString().slice(0, 10);
      }
      const earned = data.commission
        .filter((c) => c.worker_id === w.id && during(c.work_date))
        .reduce((s, c) => s + c.amount_paise, 0);
      const cashCollected = data.payments
        .filter((p) => p.worker_id === w.id && during(p.paid_on) && !p.voided_at && p.method.toLowerCase() === "cash")
        .reduce((s, p) => s + p.amount_paise, 0);
      const totalCollected = data.payments
        .filter((p) => p.worker_id === w.id && during(p.paid_on) && !p.voided_at)
        .reduce((s, p) => s + p.amount_paise, 0);
      const netDue = earned - totalCollected;
      rows.push({
        id: w.id,
        workerId: w.id,
        cells: [
          ...prefix(w.id),
          w.status,
          presentCount,
          absentCount,
          earned / 100,
          cashCollected / 100,
          netDue / 100,
        ],
        amount: earned,
      });
    }
  } else {
    headers = kind === "outstanding" ? ["Worker ID", "Worker", "Status", "Earned (₹)", "Collected (₹)", "Adjustments (₹)", "Due (₹)"] : ["Worker ID", "Worker", "Status", "Given (₹)", "Repaid (₹)", "Advance balance (₹)"];
    moneyColumns = kind === "outstanding" ? [3, 4, 5, 6] : [3, 4, 5];
    for (const w of workers) {
      if (kind === "outstanding") {
        const opening = w.opening_balance_paise ?? 0;
        const earned = data.commission.filter(c => c.worker_id === w.id && c.work_date <= to).reduce((s, c) => s + c.amount_paise, 0);
        const collected = data.payments.filter(p => p.worker_id === w.id && p.paid_on <= to && !p.voided_at).reduce((s, p) => s + p.amount_paise, 0);
        const adjusted = data.adjustments.filter(a => a.worker_id === w.id && a.on_date <= to).reduce((s, a) => s + (a.kind === "debit" ? -a.amount_paise : a.amount_paise), 0);
        const amount = opening + earned - collected - adjusted;
        rows.push({ id: w.id, workerId: w.id, cells: [...prefix(w.id), w.status, earned / 100, collected / 100, adjusted / 100, amount / 100], amount: Math.max(0, amount) });
      } else {
        const given = data.advances.filter(a => a.worker_id === w.id && a.given_on <= to).reduce((s, a) => s + a.amount_paise, 0);
        const repaid = data.repayments.filter(r => r.worker_id === w.id && r.paid_on <= to).reduce((s, r) => s + r.amount_paise, 0);
        rows.push({ id: w.id, workerId: w.id, cells: [...prefix(w.id), w.status, given / 100, repaid / 100, (given - repaid) / 100], amount: given - repaid });
      }
    }
  }
  return { headers, rows, total: rows.reduce((s, r) => s + r.amount, 0), moneyColumns };
}

/** Excel cells are explicitly String/Number, never formulas from user-entered names. */
export function excelRows(headers: string[], rows: ReportRow[]) {
  return [headers.map(value => ({ value, type: String, fontWeight: "bold" as const })), ...rows.map(r => r.cells.map(value => typeof value === "number" ? { value, type: Number, format: "#,##0.00" } : { value, type: String }))];
}

export type RegisterDayCell = {
  date: string;
  dayNumber: number;
  dayOfWeek: string;
  isSunday: boolean;
  status: "worked" | "not_worked" | "pending" | "inactive" | "not_joined";
  symbol: "X" | "A" | "—" | "?";
  earnedPaise: number;
  cashCollectedPaise: number;
  otherCollectedPaise: number;
  totalCollectedPaise: number;
  receipts: { id: string; receiptNo: string; amountPaise: number; method: string }[];
};

export type RegisterWorkerRow = {
  worker: ReportWorker;
  days: RegisterDayCell[];
  totalPresentDays: number;
  totalAbsentDays: number;
  totalEarnedPaise: number;
  totalCashCollectedPaise: number;
  totalCollectedPaise: number;
  netDuePaise: number;
};

export type RegisterDaySummary = {
  date: string;
  dayNumber: number;
  dayOfWeek: string;
  isSunday: boolean;
  totalWorked: number;
  totalNotWorked: number;
  totalEarnedPaise: number;
  totalCashCollectedPaise: number;
  totalCollectedPaise: number;
};

export type RegisterReportResult = {
  month: string;
  daysInMonth: number;
  dates: { date: string; dayNumber: number; dayOfWeek: string; isSunday: boolean }[];
  workers: RegisterWorkerRow[];
  daySummaries: RegisterDaySummary[];
  totalPresentShifts: number;
  totalAbsentShifts: number;
  totalEarnedPaise: number;
  totalCashCollectedPaise: number;
  totalCollectedPaise: number;
};

export function getDaysInMonth(month: string): { date: string; dayNumber: number; dayOfWeek: string; isSunday: boolean }[] {
  const parts = month.split("-");
  const year = parseInt(parts[0] || "2026", 10);
  const monthNum = parseInt(parts[1] || "01", 10);
  const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const DOW = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
  const days: { date: string; dayNumber: number; dayOfWeek: string; isSunday: boolean }[] = [];
  for (let d = 1; d <= lastDay; d++) {
    const dayStr = String(d).padStart(2, "0");
    const date = `${parts[0]}-${parts[1]}-${dayStr}`;
    const dt = new Date(`${date}T00:00:00Z`);
    const dayIndex = dt.getUTCDay();
    days.push({
      date,
      dayNumber: d,
      dayOfWeek: DOW[dayIndex] ?? "",
      isSunday: dayIndex === 0,
    });
  }
  return days;
}

export function buildRegisterReport(
  data: ReportData,
  month: string,
  status = "active",
  workerId = "",
  accommodationId = "",
): RegisterReportResult {
  const workers = data.workers
    .filter((w) => {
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
    })
    .sort(
      (a, b) =>
        a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" }) ||
        a.worker_code.localeCompare(b.worker_code),
    );

  const dates = getDaysInMonth(month);
  const marks = new Map(data.attendance.map((a) => [`${a.worker_id}:${a.work_date}`, a]));

  const commissionByWorkerDate = new Map<string, number>();
  for (const c of data.commission) {
    const key = `${c.worker_id}:${c.work_date}`;
    commissionByWorkerDate.set(key, (commissionByWorkerDate.get(key) ?? 0) + c.amount_paise);
  }

  const paymentsByWorkerDate = new Map<string, typeof data.payments>();
  for (const p of data.payments) {
    if (!p.voided_at) {
      const key = `${p.worker_id}:${p.paid_on}`;
      const list = paymentsByWorkerDate.get(key) ?? [];
      list.push(p);
      paymentsByWorkerDate.set(key, list);
    }
  }

  const workerRows: RegisterWorkerRow[] = workers.map((w) => {
    const days: RegisterDayCell[] = dates.map(({ date, dayNumber, dayOfWeek, isSunday }) => {
      const isJoined = date >= w.joining_date;
      const isActive = workerActiveOn(w, date, data.history);
      const mark = marks.get(`${w.id}:${date}`);

      let cellStatus: RegisterDayCell["status"] = "pending";
      let symbol: RegisterDayCell["symbol"] = "—";

      if (!isJoined) {
        cellStatus = "not_joined";
        symbol = "—";
      } else if (!isActive) {
        cellStatus = "inactive";
        symbol = "—";
      } else if (mark) {
        if (mark.status === "worked") {
          cellStatus = "worked";
          symbol = "X";
        } else {
          cellStatus = "not_worked";
          symbol = "A";
        }
      } else {
        cellStatus = "pending";
        symbol = "?";
      }

      const earnedPaise = commissionByWorkerDate.get(`${w.id}:${date}`) ?? 0;
      const dayPayments = paymentsByWorkerDate.get(`${w.id}:${date}`) ?? [];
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

      return {
        date,
        dayNumber,
        dayOfWeek,
        isSunday,
        status: cellStatus,
        symbol,
        earnedPaise,
        cashCollectedPaise,
        otherCollectedPaise,
        totalCollectedPaise: cashCollectedPaise + otherCollectedPaise,
        receipts,
      };
    });

    const totalPresentDays = days.filter((d) => d.status === "worked").length;
    const totalAbsentDays = days.filter((d) => d.status === "not_worked").length;
    const totalEarnedPaise = days.reduce((s, d) => s + d.earnedPaise, 0);
    const totalCashCollectedPaise = days.reduce((s, d) => s + d.cashCollectedPaise, 0);
    const totalCollectedPaise = days.reduce((s, d) => s + d.totalCollectedPaise, 0);
    const netDuePaise = totalEarnedPaise - totalCollectedPaise;

    return {
      worker: w,
      days,
      totalPresentDays,
      totalAbsentDays,
      totalEarnedPaise,
      totalCashCollectedPaise,
      totalCollectedPaise,
      netDuePaise,
    };
  });

  const daySummaries: RegisterDaySummary[] = dates.map((md, idx) => {
    let totalWorked = 0;
    let totalNotWorked = 0;
    let totalEarnedPaise = 0;
    let totalCashCollectedPaise = 0;
    let totalCollectedPaise = 0;

    for (const wr of workerRows) {
      const cell = wr.days[idx];
      if (cell) {
        if (cell.status === "worked") totalWorked++;
        if (cell.status === "not_worked") totalNotWorked++;
        totalEarnedPaise += cell.earnedPaise;
        totalCashCollectedPaise += cell.cashCollectedPaise;
        totalCollectedPaise += cell.totalCollectedPaise;
      }
    }

    return {
      ...md,
      totalWorked,
      totalNotWorked,
      totalEarnedPaise,
      totalCashCollectedPaise,
      totalCollectedPaise,
    };
  });

  const totalPresentShifts = workerRows.reduce((s, w) => s + w.totalPresentDays, 0);
  const totalAbsentShifts = workerRows.reduce((s, w) => s + w.totalAbsentDays, 0);
  const totalEarnedPaise = workerRows.reduce((s, w) => s + w.totalEarnedPaise, 0);
  const totalCashCollectedPaise = workerRows.reduce((s, w) => s + w.totalCashCollectedPaise, 0);
  const totalCollectedPaise = workerRows.reduce((s, w) => s + w.totalCollectedPaise, 0);

  return {
    month,
    daysInMonth: dates.length,
    dates,
    workers: workerRows,
    daySummaries,
    totalPresentShifts,
    totalAbsentShifts,
    totalEarnedPaise,
    totalCashCollectedPaise,
    totalCollectedPaise,
  };
}

/** Excel matrix export for monthly attendance register book (muster roll). Explicit String/Number cells. */
export function excelRegisterRows(result: RegisterReportResult) {
  const headers = [
    { value: "Worker ID", type: String, fontWeight: "bold" as const },
    { value: "Worker Name", type: String, fontWeight: "bold" as const },
    ...result.dates.map((d) => ({
      value: `${d.dayNumber} (${d.dayOfWeek})`,
      type: String,
      fontWeight: "bold" as const,
    })),
    { value: "Present (X)", type: String, fontWeight: "bold" as const },
    { value: "Absent (A)", type: String, fontWeight: "bold" as const },
    { value: "Earned (₹)", type: String, fontWeight: "bold" as const },
    { value: "Cash Collected (₹)", type: String, fontWeight: "bold" as const },
    { value: "Net Due (₹)", type: String, fontWeight: "bold" as const },
  ];

  const rows = result.workers.map((w) => {
    const dayCells = w.days.map((d) => {
      let text = d.symbol;
      if (d.status === "worked" && d.earnedPaise > 0) {
        text += ` (₹${d.earnedPaise / 100})`;
      }
      if (d.cashCollectedPaise > 0) {
        text += ` [Cash: ₹${d.cashCollectedPaise / 100}]`;
      }
      return { value: text, type: String };
    });

    return [
      { value: w.worker.worker_code, type: String },
      { value: w.worker.full_name, type: String },
      ...dayCells,
      { value: w.totalPresentDays, type: Number },
      { value: w.totalAbsentDays, type: Number },
      { value: w.totalEarnedPaise / 100, type: Number, format: "#,##0.00" },
      { value: w.totalCashCollectedPaise / 100, type: Number, format: "#,##0.00" },
      { value: w.netDuePaise / 100, type: Number, format: "#,##0.00" },
    ];
  });

  const footerRow = [
    { value: "Daily Total Worked", type: String, fontWeight: "bold" as const },
    { value: "", type: String },
    ...result.daySummaries.map((s) => ({
      value: `${s.totalWorked}P | ₹${s.totalEarnedPaise / 100}${s.totalCashCollectedPaise > 0 ? ` | Cash: ₹${s.totalCashCollectedPaise / 100}` : ""}`,
      type: String,
      fontWeight: "bold" as const,
    })),
    { value: result.totalPresentShifts, type: Number, fontWeight: "bold" as const },
    { value: result.totalAbsentShifts, type: Number, fontWeight: "bold" as const },
    { value: result.totalEarnedPaise / 100, type: Number, format: "#,##0.00", fontWeight: "bold" as const },
    { value: result.totalCashCollectedPaise / 100, type: Number, format: "#,##0.00", fontWeight: "bold" as const },
    { value: (result.totalEarnedPaise - result.totalCashCollectedPaise) / 100, type: Number, format: "#,##0.00", fontWeight: "bold" as const },
  ];

  return [headers, ...rows, footerRow];
}

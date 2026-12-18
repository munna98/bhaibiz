import { createFileRoute, Link, useNavigate, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import {
  Download,
  Printer,
  RefreshCw,
  Coins,
  CalendarDays,
  TrendingUp,
  ReceiptText,
  HandCoins,
  Home,
  BookOpen,
  Filter,
  Check,
  ChevronsUpDown,
  LayoutGrid,
  Table as TableIcon,
  ChevronDown,
  SlidersHorizontal,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useMemo, useState } from "react";
import { myMembershipsQuery, pickActive } from "@/lib/company";
import { reportsQuery } from "@/lib/reports";
import { accommodationsQuery } from "@/lib/accommodations";
import {
  buildReport,
  buildRegisterReport,
  canViewReports,
  excelRows,
  excelRegisterRows,
  getPresetDates,
  REPORT_CONFIG_ITEMS,
  type ReportKind,
} from "@/lib/report-data";
import { formatINR, todayISO } from "@/lib/workers";
import { WorkerAvatar } from "@/components/workers/WorkerFields";
import { formatDate } from "@/lib/dates";
import { validMoneyDate } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useActiveMembership } from "../app";
import { useT } from "@/lib/i18n";
import { RegisterReportView } from "@/components/reports/RegisterReportView";
import { AttendanceStreakView } from "@/components/reports/AttendanceStreakView";
import { CommissionEarnedView } from "@/components/reports/CommissionEarnedView";
import { BalanceExposureView } from "@/components/reports/BalanceExposureView";
import { CollectionsDigestView } from "@/components/reports/CollectionsDigestView";
import { AccommodationRentView } from "@/components/reports/AccommodationRentView";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PageError, PageMissing } from "@/components/PageFeedback";
import { DateInput } from "@/components/ui/date-input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

const schema = z.object({
  kind: fallback(z.string(), "outstanding").default("outstanding"),
  from: fallback(z.string(), "").default(""),
  to: fallback(z.string(), "").default(""),
  status: fallback(z.string(), "active").default("active"),
  worker: fallback(z.string(), "").default(""),
  only_due: fallback(z.string(), "").default(""),
  accommodation: fallback(z.string(), "").default(""),
  month: fallback(z.string(), "").default(""),
  view: fallback(z.string(), "").default(""),
});

const REPORT_ICONS: Record<ReportKind, typeof Coins> = {
  outstanding: Coins,
  register: BookOpen,
  attendance: CalendarDays,
  earned: TrendingUp,
  collections: ReceiptText,
  advances: HandCoins,
  rent: Home,
};

export const REPORT_CONFIG = REPORT_CONFIG_ITEMS.map((item) => ({
  ...item,
  icon: REPORT_ICONS[item.value] || Coins,
}));

export const Route = createFileRoute("/_authenticated/app/reports")({
  validateSearch: zodValidator(schema),
  loaderDeps: ({ search }) => ({ to: search.to, kind: search.kind, month: search.month }),
  loader: async ({ context, deps }) => {
    const active = pickActive(await context.queryClient.ensureQueryData(myMembershipsQuery()));
    if (active && canViewReports(active.role)) {
      const today = todayISO();
      let queryTo = today;
      if (deps.kind === "register" || deps.kind === "attendance") {
        const m = deps.month || today.slice(0, 7);
        const parts = m.split("-").map(Number);
        if (parts[0] && parts[1]) {
          const lastDay = new Date(Date.UTC(parts[0], parts[1], 0)).getUTCDate();
          queryTo = `${m}-${String(lastDay).padStart(2, "0")}`;
        }
      } else if (validMoneyDate(deps.to, today)) {
        queryTo = deps.to;
      }
      await Promise.all([
        context.queryClient.ensureQueryData(
          reportsQuery(active.company_id, queryTo),
        ),
        context.queryClient.ensureQueryData(accommodationsQuery(active.company_id)),
      ]);
    }
  },
  head: () => ({
    meta: [
      { title: "Reports — BhaiBiz" },
      { name: "description", content: "Attendance, daily commission, collections, dues and advance reports." },
      { property: "og:title", content: "Reports — BhaiBiz" },
      { property: "og:description", content: "Filtered labour commission reports with Excel and printable exports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReportsPage,
  errorComponent: PageError,
  notFoundComponent: PageMissing,
});

function ReportsPage() {
  const { active } = useActiveMembership();
  const t = useT();
  if (!canViewReports(active.role)) return <p>{t("Your role can't view reports.")}</p>;
  return <ReportContent />;
}

function ReportContent() {
  const { active } = useActiveMembership();
  const t = useT();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();

  const today = todayISO();
  const currentMonth = today.slice(0, 7);
  const selectedMonth = search.month || currentMonth;
  const to = search.to || today;
  const from = search.from || `${today.slice(0, 7)}-01`;
  const kind = REPORT_CONFIG.find((k) => k.value === search.kind)?.value ?? "outstanding";
  const isMonthKind = kind === "register" || kind === "attendance";
  const activeConfig = REPORT_CONFIG.find((k) => k.value === kind) ?? REPORT_CONFIG[0]!;
  const status = ["active", "inactive", "all"].includes(search.status) ? search.status : "active";
  const isRangeKind = kind === "earned" || kind === "collections";
  const valid = isMonthKind
    ? true
    : isRangeKind
    ? validMoneyDate(from, today) && validMoneyDate(to, today) && from <= to
    : validMoneyDate(to, today);
  const rangeTooLong = false;
  const isOnlyDue = search.only_due === "1";

  const isTableView = search.view === "table";

  const { data: accommodations = [] } = useQuery(accommodationsQuery(active.company_id));
  const accMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of accommodations) m.set(a.id, a.name);
    return m;
  }, [accommodations]);

  const accommodationFilter =
    kind === "rent" || kind === "register" || kind === "attendance" ? search.accommodation : "";

  const [workerOpen, setWorkerOpen] = useState(false);
  const [workerSheetOpen, setWorkerSheetOpen] = useState(false);
  const [workerSearchQuery, setWorkerSearchQuery] = useState("");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Compute full month bounds and queryTo for monthly calendar reports (register & attendance)
  const parts = selectedMonth.split("-").map(Number);
  const lastDayOfMonth = parts[0] && parts[1] ? new Date(Date.UTC(parts[0], parts[1], 0)).getUTCDate() : 30;
  const monthStartISO = `${selectedMonth}-01`;
  const monthEndISO = `${selectedMonth}-${String(lastDayOfMonth).padStart(2, "0")}`;
  const queryTo = isMonthKind ? monthEndISO : validMoneyDate(to, today) ? to : today;
  const effectiveFrom = isMonthKind ? monthStartISO : from;
  const effectiveTo =
    kind === "attendance"
      ? monthEndISO > today
        ? today
        : monthEndISO
      : isMonthKind
      ? monthEndISO
      : to;

  const { data } = useSuspenseQuery(reportsQuery(active.company_id, queryTo));
  const result = useMemo(
    () =>
      valid && !rangeTooLong
        ? buildReport(data, kind, effectiveFrom, effectiveTo, status, search.worker, accommodationFilter)
        : { headers: [], rows: [], total: 0, moneyColumns: [] },
    [data, kind, effectiveFrom, effectiveTo, status, search.worker, accommodationFilter, valid, rangeTooLong],
  );

  const registerResult = useMemo(() => {
    if (kind !== "register") return null;
    return buildRegisterReport(data, selectedMonth, status, search.worker, accommodationFilter);
  }, [data, kind, selectedMonth, status, search.worker, accommodationFilter]);

  const selectedWorker = useMemo(
    () => (search.worker ? data.workers.find((w) => w.id === search.worker) : null),
    [data.workers, search.worker],
  );

  const filteredWorkersForSelect = useMemo(() => {
    let list = data.workers;
    if ((kind === "rent" || kind === "register" || kind === "attendance") && search.accommodation && search.accommodation !== "all") {
      if (search.accommodation === "none") {
        list = data.workers.filter((w) => !w.accommodation_id);
      } else {
        list = data.workers.filter((w) => w.accommodation_id === search.accommodation);
      }
    }
    return [...list].sort(
      (a, b) =>
        a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" }) ||
        a.worker_code.localeCompare(b.worker_code),
    );
  }, [data.workers, search.accommodation, kind]);

  const searchedWorkers = useMemo(() => {
    const q = workerSearchQuery.trim().toLowerCase();
    if (!q) return filteredWorkersForSelect;
    return filteredWorkersForSelect.filter((w) => {
      const matchName = w.full_name.toLowerCase().includes(q);
      const matchCode = w.worker_code.toLowerCase().includes(q);
      const acc = w.accommodation_id ? accMap.get(w.accommodation_id)?.toLowerCase() : "";
      const matchAcc = acc ? acc.includes(q) : false;
      return matchName || matchCode || matchAcc;
    });
  }, [filteredWorkersForSelect, workerSearchQuery, accMap]);

  const selectWorker = (workerId: string) => {
    const selected = workerId ? data.workers.find((w) => w.id === workerId) : null;
    void navigate({
      search: (prev) => ({
        ...prev,
        worker: workerId,
        ...(selected?.status && prev.status && prev.status !== "all" && prev.status !== selected.status
          ? { status: "all" }
          : {}),
      }),
      replace: true,
    });
    setWorkerOpen(false);
    setWorkerSheetOpen(false);
  };

  const update = (key: keyof typeof search, value: string) =>
    void navigate({ search: (prev) => ({ ...prev, [key]: value }), replace: true });

  const presets = useMemo(() => getPresetDates(today), [today]);

  const isThisMonthPreset = isMonthKind
    ? selectedMonth === currentMonth
    : isRangeKind
    ? from === presets.thisMonth.from && to === presets.thisMonth.to
    : to === presets.today.to;

  const isLastMonthPreset = isMonthKind
    ? selectedMonth === presets.lastMonth.month
    : isRangeKind
    ? from === presets.lastMonth.from && to === presets.lastMonth.to
    : to === presets.endOfLastMonth.to;

  const isLast30Preset = isRangeKind && from === presets.last30Days.from && to === presets.last30Days.to;
  const isLast7Preset = isRangeKind && from === presets.last7Days.from && to === presets.last7Days.to;
  const isTodayPreset = isRangeKind && from === presets.today.from && to === presets.today.to;

  const dateLabel = useMemo(() => {
    if (isMonthKind) {
      return selectedMonth === currentMonth
        ? t("This Month")
        : selectedMonth === presets.lastMonth.month
        ? t("Last Month")
        : selectedMonth;
    }
    if (isThisMonthPreset) return t("This Month");
    if (isLastMonthPreset) return t("Last Month");
    if (isLast30Preset) return t("Last 30 Days");
    if (isLast7Preset) return t("Last 7 Days");
    if (isTodayPreset) return t("Today");
    if (isRangeKind) return `${formatDate(from)} – ${formatDate(to)}`;
    return `${t("As of")} ${formatDate(to)}`;
  }, [
    isMonthKind,
    selectedMonth,
    currentMonth,
    presets,
    isThisMonthPreset,
    isLastMonthPreset,
    isLast30Preset,
    isLast7Preset,
    isTodayPreset,
    isRangeKind,
    from,
    to,
    t,
  ]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (search.worker) count++;
    if (status !== "active") count++;
    if (search.accommodation) count++;
    if (isOnlyDue) count++;
    return count;
  }, [search.worker, status, search.accommodation, isOnlyDue]);

  // Filter for only with balance if requested
  const displayRows = useMemo(() => {
    if (isOnlyDue) {
      if (kind === "outstanding") {
        return result.rows.filter((r) => Number(r.cells[6]) > 0);
      }
      if (kind === "advances") {
        return result.rows.filter((r) => Number(r.cells[5]) > 0);
      }
      if (kind === "rent") {
        return result.rows.filter((r) => Number(r.cells[6]) > 0);
      }
    }
    return result.rows;
  }, [result.rows, kind, isOnlyDue]);

  // Column totals for footer row based on displayRows
  const columnSums = useMemo(() => {
    if (kind === "outstanding") {
      const earned = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[3]) * 100), 0);
      const collected = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[4]) * 100), 0);
      const adjusted = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[5]) * 100), 0);
      const due = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[6]) * 100), 0);
      return { earned, collected, adjusted, due };
    }
    if (kind === "advances") {
      const given = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[3]) * 100), 0);
      const repaid = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[4]) * 100), 0);
      const balance = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[5]) * 100), 0);
      return { given, repaid, balance };
    }
    if (kind === "collections") {
      const collected = displayRows.reduce((s, r) => s + r.amount, 0);
      return { collected };
    }
    if (kind === "earned") {
      const earned = displayRows.reduce((s, r) => s + r.amount, 0);
      return { earned };
    }
    if (kind === "attendance") {
      const worked = displayRows.filter((r) => r.cells[3] === "Worked").length;
      return { worked };
    }
    if (kind === "rent") {
      const monthly = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[3]) * 100), 0);
      const charged = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[4]) * 100), 0);
      const collected = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[5]) * 100), 0);
      const due = displayRows.reduce((s, r) => s + Math.round(Number(r.cells[6]) * 100), 0);
      return { monthly, charged, collected, due };
    }
    return {};
  }, [displayRows, kind]);

  // Summary KPIs for active kind
  const metrics = useMemo(() => {
    if (kind === "register" && registerResult) {
      return [
        {
          label: "Present Shifts (X)",
          value: `${registerResult.totalPresentShifts}`,
          highlight: true,
          sub: `${t("worked shifts in")} ${selectedMonth}`,
        },
        {
          label: "Absent Shifts (A)",
          value: `${registerResult.totalAbsentShifts}`,
          highlight: false,
          sub: `${t("absent / off shifts")}`,
        },
        {
          label: "Monthly Commission",
          value: formatINR(registerResult.totalEarnedPaise),
          highlight: false,
          sub: `${t("earned by workers")}`,
        },
        {
          label: "Cash Collected",
          value: formatINR(registerResult.totalCashCollectedPaise),
          highlight: false,
          sub: `${t("cash receipts")}`,
        },
      ];
    }
    if (kind === "outstanding") {
      const totalDue = result.total;
      const totalEarned = result.rows.reduce((s, r) => s + Math.round(Number(r.cells[3]) * 100), 0);
      const totalCollected = result.rows.reduce((s, r) => s + Math.round(Number(r.cells[4]) * 100), 0);
      const workersWithDue = result.rows.filter((r) => Number(r.cells[6]) > 0).length;
      return [
        { label: "Net Outstanding Due", value: formatINR(totalDue), highlight: true, sub: `${workersWithDue} ${t("workers with balance")}` },
        { label: "Total Commission Earned", value: formatINR(totalEarned), highlight: false, sub: `${t("through")} ${formatDate(to)}` },
        { label: "Total Collected", value: formatINR(totalCollected), highlight: false, sub: `${t("cleared receipts")}` },
        { label: "Workers with Balance", value: `${workersWithDue} / ${result.rows.length}`, highlight: false, sub: `${Math.round((workersWithDue / (result.rows.length || 1)) * 100)}% ${t("of workers")}` },
      ];
    }
    if (kind === "attendance") {
      const workedCount = result.rows.filter((r) => r.cells[3] === "Worked").length;
      const notWorkedCount = result.rows.filter((r) => r.cells[3] === "Not worked").length;
      const pendingCount = result.rows.filter((r) => r.cells[3] === "Pending").length;
      return [
        { label: "Worked Shifts", value: `${workedCount}`, highlight: true, sub: `${t("worked shifts")}` },
        { label: "Not Worked Shifts", value: `${notWorkedCount}`, highlight: false, sub: `${t("absent / off")}` },
        { label: "Pending Attendance", value: `${pendingCount}`, highlight: false, sub: pendingCount > 0 ? t("needs entry") : t("all marked"), warning: pendingCount > 0 },
        { label: "Total Day Records", value: `${result.rows.length}`, highlight: false, sub: `${t("total logged")}` },
      ];
    }
    if (kind === "earned") {
      const totalEarnedPaise = result.total;
      const entryCount = result.rows.length;
      const uniqueWorkers = new Set(result.rows.map((r) => r.workerId)).size;
      const avgPerEntry = entryCount > 0 ? Math.round(totalEarnedPaise / entryCount) : 0;
      return [
        { label: "Total Commission Earned", value: formatINR(totalEarnedPaise), highlight: true, sub: `${formatDate(from)} — ${formatDate(to)}` },
        { label: "Work Shifts Recorded", value: `${entryCount}`, highlight: false, sub: `${t("worked shifts")}` },
        { label: "Average per Shift", value: formatINR(avgPerEntry), highlight: false, sub: `${t("daily rate avg")}` },
        { label: "Active Earning Workers", value: `${uniqueWorkers}`, highlight: false, sub: `${t("unique workers")}` },
      ];
    }
    if (kind === "collections") {
      const totalCollectedPaise = result.total;
      const cashPaise = result.rows
        .filter((r) => String(r.cells[4]).toLowerCase() === "cash")
        .reduce((s, r) => s + r.amount, 0);
      const onlinePaise = totalCollectedPaise - cashPaise;
      return [
        { label: "Total Collected", value: formatINR(totalCollectedPaise), highlight: true, sub: `${formatDate(from)} — ${formatDate(to)}` },
        { label: "Total Receipts", value: `${result.rows.length}`, highlight: false, sub: `${t("payments recorded")}` },
        { label: "Cash Collections", value: formatINR(cashPaise), highlight: false, sub: `${t("cash receipts")}` },
        { label: "UPI & Bank Collections", value: formatINR(onlinePaise), highlight: false, sub: `${t("online / bank")}` },
      ];
    }
    if (kind === "advances") {
      const totalBal = result.total;
      const totalGiven = result.rows.reduce((s, r) => s + Math.round(Number(r.cells[3]) * 100), 0);
      const totalRepaid = result.rows.reduce((s, r) => s + Math.round(Number(r.cells[4]) * 100), 0);
      const workersWithAdv = result.rows.filter((r) => Number(r.cells[5]) > 0).length;
      return [
        { label: "Remaining Advance Balance", value: formatINR(totalBal), highlight: true, sub: `${workersWithAdv} ${t("workers with loan")}` },
        { label: "Total Advances Given", value: formatINR(totalGiven), highlight: false, sub: `${t("disbursed")}` },
        { label: "Total Repayments", value: formatINR(totalRepaid), highlight: false, sub: `${t("repaid")}` },
        { label: "Workers with Advance", value: `${workersWithAdv} / ${result.rows.length}`, highlight: false, sub: `${t("active balances")}` },
      ];
    }
    if (kind === "rent") {
      const totalDue = result.total;
      const totalCharged = result.rows.reduce((s, r) => s + Math.round(Number(r.cells[4]) * 100), 0);
      const totalCollected = result.rows.reduce((s, r) => s + Math.round(Number(r.cells[5]) * 100), 0);
      const workersWithDue = result.rows.filter((r) => Number(r.cells[6]) > 0).length;
      return [
        { label: "Net Rent Due", value: formatINR(totalDue), highlight: true, sub: `${workersWithDue} ${t("workers with rent due")}` },
        { label: "Total Rent Charged", value: formatINR(totalCharged), highlight: false, sub: `${t("through")} ${formatDate(to)}` },
        { label: "Total Rent Collected", value: formatINR(totalCollected), highlight: false, sub: `${t("rent receipts")}` },
        { label: "Workers with Rent Due", value: `${workersWithDue} / ${result.rows.length}`, highlight: false, sub: `${Math.round((workersWithDue / (result.rows.length || 1)) * 100)}% ${t("of workers")}` },
      ];
    }
    return [];
  }, [kind, result, from, to, t]);

  async function download() {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const { default: writeXlsxFile } = await import("write-excel-file/browser");
      if (kind === "register" && registerResult) {
        await writeXlsxFile(excelRegisterRows(registerResult), {
          columns: [
            { width: 14 },
            { width: 26 },
            ...registerResult.dates.map(() => ({ width: 14 })),
            { width: 14 },
            { width: 14 },
            { width: 16 },
            { width: 18 },
            { width: 16 },
          ],
        }).toFile(`BhaiBiz-MusterRoll-${selectedMonth}.xlsx`);
        return;
      }
      const rows = displayRows.map((r) => ({
        ...r,
        cells: r.cells.map((c, i) => (typeof c === "string" && i > 1 ? t(c) : c)),
      }));
      await writeXlsxFile(excelRows(result.headers.map(t), rows), {
        columns: result.headers.map((_, i) => ({ width: i === 1 ? 28 : 22 })),
      }).toFile(`BhaiBiz-${kind}-${isMonthKind ? selectedMonth : to}.xlsx`);
    } catch {
      toast.error(t("Export failed"));
    } finally {
      setIsExporting(false);
    }
  }

  // Render formatted cell values with badges, links, and right alignment
  const renderCell = (c: string | number, i: number, r: (typeof result.rows)[number]) => {
    if (i === 0) {
      return <span className="font-mono text-xs text-muted-foreground">{c}</span>;
    }
    if (i === 1) {
      return (
        <Link to="/app/workers/$workerId" params={{ workerId: r.workerId }} className="font-medium text-primary hover:underline">
          {c}
        </Link>
      );
    }
    if (kind === "attendance" && i === 3) {
      if (c === "Worked") {
        return (
          <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 gap-1 font-normal">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
            {t("Worked")}
          </Badge>
        );
      }
      if (c === "Not worked") {
        return (
          <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300 gap-1 font-normal">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
            {t("Not worked")}
          </Badge>
        );
      }
      return (
        <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 gap-1 font-normal">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
          {t("Pending")}
        </Badge>
      );
    }
    if (kind === "collections" && i === 3 && r.receiptId) {
      return (
        <Link to="/app/receipts/$paymentId" params={{ paymentId: r.receiptId }} className="font-mono text-xs font-medium text-primary hover:underline">
          {c}
        </Link>
      );
    }
    if (kind === "collections" && i === 4) {
      const methodStr = String(c).toLowerCase();
      if (methodStr === "cash") {
        return <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 font-normal text-xs">{t("Cash")}</Badge>;
      }
      if (methodStr === "upi") {
        return <Badge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300 font-normal text-xs">{t("UPI")}</Badge>;
      }
      return <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300 font-normal text-xs">{t(String(c))}</Badge>;
    }
    if ((kind === "outstanding" || kind === "advances" || kind === "rent") && i === 2) {
      const isAct = c === "active";
      return (
        <Badge variant="outline" className={`font-normal text-[11px] py-0 ${isAct ? "border-emerald-200 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300" : "border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400"}`}>
          {t(String(c))}
        </Badge>
      );
    }
    if (typeof c === "number" && result.moneyColumns.includes(i)) {
      if ((kind === "outstanding" || kind === "rent") && i === 6) {
        return (
          <span className={c > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}>
            {formatINR(Math.round(c * 100))}
          </span>
        );
      }
      if (kind === "advances" && i === 5) {
        return (
          <span className={c > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}>
            {formatINR(Math.round(c * 100))}
          </span>
        );
      }
      return formatINR(Math.round(c * 100));
    }
    if (typeof c === "string") {
      if (/^\d{4}-\d{2}-\d{2}$/.test(c)) return formatDate(c);
      return t(c);
    }
    return c;
  };

  return (
    <div className="mx-auto max-w-6xl pb-20 sm:pb-8">
      {/* Top Header */}
      <div className="report-controls flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("Reports")}</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("Financial, attendance and worker commission reports")}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label={t("Refresh")}
            title={t("Refresh")}
            onClick={() => void qc.invalidateQueries({ queryKey: ["reports", active.company_id] })}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            disabled={isExporting || (kind === "register" ? !registerResult?.workers.length : (!valid || rangeTooLong || !displayRows.length))}
            onClick={download}
          >
            <Download className="h-4 w-4 mr-1.5" />
            {isExporting ? t("Exporting…") : t("Excel")}
          </Button>
          <Button
            variant="outline"
            disabled={kind === "register" ? !registerResult?.workers.length : (!valid || rangeTooLong)}
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4 mr-1.5" />
            {t("Print / PDF")}
          </Button>
        </div>
      </div>

      {/* Report Switcher Tabs - Mobile Swipeable Pill Bar */}
      <div className="report-controls mt-3 flex sm:hidden items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-1 px-0.5 -mx-1 border-b pb-2.5">
        {REPORT_CONFIG.map((cfg) => {
          const isSelected = cfg.value === kind;
          return (
            <button
              key={cfg.value}
              type="button"
              onClick={() => update("kind", cfg.value)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                isSelected
                  ? "bg-primary text-primary-foreground shadow-xs ring-1 ring-primary/40"
                  : "bg-muted/80 text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <cfg.icon className="h-3.5 w-3.5" />
              <span>{t(cfg.label)}</span>
            </button>
          );
        })}
      </div>

      {/* Report Switcher Tabs - Desktop Wrapped Buttons */}
      <div className="report-controls mt-4 hidden sm:flex flex-wrap items-center gap-1.5 border-b pb-3">
        {REPORT_CONFIG.map((cfg) => {
          const isSelected = cfg.value === kind;
          return (
            <button
              key={cfg.value}
              type="button"
              onClick={() => update("kind", cfg.value)}
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isSelected
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <cfg.icon className="h-4 w-4" />
              <span>{t(cfg.label)}</span>
            </button>
          );
        })}
      </div>

      {/* Mobile Passbook / Wallet Hero Card */}
      <Card className="report-controls mt-3 sm:hidden border-primary/20 bg-gradient-to-br from-card via-card to-primary/[0.04] shadow-xs rounded-2xl overflow-hidden">
        <CardContent className="p-4 space-y-3">
          {/* Top row: Current Report Kind & View Toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <activeConfig.icon className="h-4 w-4" />
              </div>
              <span className="font-bold text-xs text-foreground uppercase tracking-wider">{t(activeConfig.label)}</span>
            </div>
            {kind !== "register" && (
              <div className="flex items-center gap-1 rounded-lg border bg-muted/60 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => update("view", "cards")}
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-medium transition-colors",
                    !isTableView ? "bg-primary text-primary-foreground shadow-2xs font-semibold" : "text-muted-foreground",
                  )}
                >
                  {t("Infographic")}
                </button>
                <button
                  type="button"
                  onClick={() => update("view", "table")}
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-medium transition-colors",
                    isTableView ? "bg-primary text-primary-foreground shadow-2xs font-semibold" : "text-muted-foreground",
                  )}
                >
                  {t("Table")}
                </button>
              </div>
            )}
          </div>

          {/* Hero Main Number */}
          <div className="py-0.5">
            <div className="text-[11px] font-medium text-muted-foreground">
              {t(metrics[0]?.label || "Total")}
            </div>
            <div className="text-3xl font-extrabold tracking-tight text-primary">
              {metrics[0]?.value}
            </div>
            {metrics[0]?.sub && (
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {metrics[0].sub}
              </div>
            )}
          </div>

          {/* Secondary 3 Metrics Grid in Passbook Style */}
          {metrics.length > 1 && (
            <div className="grid grid-cols-3 gap-2 border-t pt-2.5 text-center">
              {metrics.slice(1, 4).map((m, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="text-[10px] text-muted-foreground truncate">{t(m.label)}</div>
                  <div className={cn("text-sm font-bold truncate", m.warning ? "text-amber-600 dark:text-amber-400" : "text-foreground")}>
                    {m.value}
                  </div>
                  {m.sub && <div className="text-[9px] text-muted-foreground/80 truncate">{m.sub}</div>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Executive Summary Metric Cards - Desktop Grid */}
      <div className="report-controls mt-4 hidden sm:grid sm:grid-cols-4 sm:gap-3">
        {metrics.map((m, idx) => (
          <Card key={idx} className={m.highlight ? "border-primary/40 bg-primary/[0.03]" : ""}>
            <CardContent className="p-3.5">
              <div className="text-xs font-medium text-muted-foreground">{t(m.label)}</div>
              <div
                className={`mt-1 text-xl font-bold tracking-tight ${
                  m.highlight ? "text-primary" : m.warning ? "text-amber-600 dark:text-amber-400" : ""
                }`}
              >
                {m.value}
              </div>
              {m.sub && <div className="mt-0.5 text-[11px] text-muted-foreground">{m.sub}</div>}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Mobile Filter Chips Bar */}
      <div className="report-controls mt-3 flex sm:hidden items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-1 px-0.5 -mx-1">
        {/* Quick Range / Date Chip */}
        <button
          type="button"
          onClick={() => setMobileFilterOpen(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground shadow-2xs hover:bg-muted/50 cursor-pointer"
        >
          <CalendarDays className="h-3 w-3 text-muted-foreground" />
          <span className="max-w-[120px] truncate">{dateLabel}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>

        {/* Status Chip */}
        <button
          type="button"
          onClick={() => setMobileFilterOpen(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs hover:bg-muted/50 cursor-pointer"
        >
          <span className="text-muted-foreground">{t("Status")}:</span>
          <span className="capitalize">{t(status)}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>

        {/* Accommodation Chip (if rent, register, or attendance) */}
        {(kind === "rent" || kind === "register" || kind === "attendance") && accommodations.length > 0 && (
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs hover:bg-muted/50 cursor-pointer"
          >
            <Home className="h-3 w-3 text-muted-foreground" />
            <span className="max-w-[100px] truncate">
              {search.accommodation === "none"
                ? t("No acc")
                : search.accommodation
                ? (accMap.get(search.accommodation) ?? t("Acc"))
                : t("All acc")}
            </span>
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>
        )}

        {/* Worker Chip */}
        <button
          type="button"
          onClick={() => setWorkerSheetOpen(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs hover:bg-muted/50 cursor-pointer"
        >
          <span className="max-w-[110px] truncate">
            {selectedWorker ? selectedWorker.full_name : t("All workers")}
          </span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>

        {/* Quick Due Only Toggle Chip */}
        {(kind === "outstanding" || kind === "advances" || kind === "rent") && (
          <button
            type="button"
            onClick={() => update("only_due", isOnlyDue ? "" : "1")}
            className={cn(
              "flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium shadow-2xs transition-colors cursor-pointer",
              isOnlyDue
                ? "border-primary bg-primary/10 text-primary font-semibold"
                : "border-border bg-card text-muted-foreground hover:bg-muted/50",
            )}
          >
            <span>{t("Due only")}</span>
            {isOnlyDue && <Check className="h-3 w-3" />}
          </button>
        )}

        {/* Open All Filters Sheet Button */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 shrink-0 rounded-full text-xs px-2.5 gap-1 font-medium cursor-pointer"
          onClick={() => setMobileFilterOpen(true)}
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>{t("Filters")}</span>
          {activeFiltersCount > 0 && (
            <Badge variant="default" className="h-4 min-w-[16px] px-1 text-[9px] rounded-full">
              {activeFiltersCount}
            </Badge>
          )}
        </Button>
      </div>

      {/* Mobile Filter Bottom Sheet */}
      <Sheet open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl px-4 py-5 space-y-4">
          <SheetHeader className="text-left pb-1">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-lg font-bold">{t("Report Filters")}</SheetTitle>
              <SheetDescription className="sr-only">{t("Filter report results")}</SheetDescription>
              {activeFiltersCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    void navigate({
                      search: (prev) => ({
                        ...prev,
                        worker: "",
                        status: "active",
                        accommodation: "",
                        only_due: "",
                      }),
                      replace: true,
                    });
                  }}
                >
                  {t("Reset filters")}
                </Button>
              )}
            </div>
          </SheetHeader>

          {/* Quick Date Presets */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">{t("Quick ranges")}</Label>
            <div className="flex flex-wrap gap-1.5">
              {isRangeKind ? (
                <>
                  <Button
                    type="button"
                    variant={isThisMonthPreset ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          from: presets.thisMonth.from,
                          to: presets.thisMonth.to,
                          month: presets.thisMonth.month,
                        }),
                        replace: true,
                      });
                    }}
                  >
                    {t("This Month")}
                  </Button>
                  <Button
                    type="button"
                    variant={isLastMonthPreset ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          from: presets.lastMonth.from,
                          to: presets.lastMonth.to,
                          month: presets.lastMonth.month,
                        }),
                        replace: true,
                      });
                    }}
                  >
                    {t("Last Month")}
                  </Button>
                  <Button
                    type="button"
                    variant={isLast30Preset ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      void navigate({
                        search: (prev) => ({ ...prev, from: presets.last30Days.from, to: presets.last30Days.to }),
                        replace: true,
                      });
                    }}
                  >
                    {t("Last 30 Days")}
                  </Button>
                  {kind !== "attendance" && (
                    <>
                      <Button
                        type="button"
                        variant={isLast7Preset ? "default" : "outline"}
                        size="sm"
                        className="h-7 text-xs px-2.5"
                        onClick={() => {
                          void navigate({
                            search: (prev) => ({ ...prev, from: presets.last7Days.from, to: presets.last7Days.to }),
                            replace: true,
                          });
                        }}
                      >
                        {t("Last 7 Days")}
                      </Button>
                      <Button
                        type="button"
                        variant={isTodayPreset ? "default" : "outline"}
                        size="sm"
                        className="h-7 text-xs px-2.5"
                        onClick={() => {
                          void navigate({
                            search: (prev) => ({
                              ...prev,
                              from: presets.today.from,
                              to: presets.today.to,
                              month: presets.thisMonth.month,
                            }),
                            replace: true,
                          });
                        }}
                      >
                        {t("Today")}
                      </Button>
                    </>
                  )}
                </>
              ) : isMonthKind ? (
                <>
                  <Button
                    type="button"
                    variant={isThisMonthPreset ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          month: presets.thisMonth.month,
                          from: presets.thisMonth.from,
                          to: presets.thisMonth.to,
                        }),
                        replace: true,
                      });
                    }}
                  >
                    {t("This Month")}
                  </Button>
                  <Button
                    type="button"
                    variant={isLastMonthPreset ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          month: presets.lastMonth.month,
                          from: presets.lastMonth.from,
                          to: presets.lastMonth.to,
                        }),
                        replace: true,
                      });
                    }}
                  >
                    {t("Last Month")}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant={isThisMonthPreset ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          to: presets.today.to,
                          from: presets.thisMonth.from,
                          month: presets.thisMonth.month,
                        }),
                        replace: true,
                      });
                    }}
                  >
                    {t("Today")}
                  </Button>
                  <Button
                    type="button"
                    variant={isLastMonthPreset ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          to: presets.endOfLastMonth.to,
                          from: presets.endOfLastMonth.from,
                          month: presets.endOfLastMonth.month,
                        }),
                        replace: true,
                      });
                    }}
                  >
                    {t("End of Last Month")}
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Date Range Inputs */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-muted-foreground">{t(isMonthKind ? "Month" : "Custom dates")}</Label>
            {isMonthKind ? (
              <div>
                <Label htmlFor="report-month-mobile" className="text-xs text-muted-foreground sr-only">{t("Month")}</Label>
                <input
                  id="report-month-mobile"
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => e.target.value && update("month", e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {isRangeKind && (
                  <div>
                    <Label htmlFor="report-from-mobile" className="text-xs text-muted-foreground">{t("From")}</Label>
                    <DateInput
                      id="report-from-mobile"
                      value={from}
                      max={to}
                      onChange={(v) => update("from", v)}
                    />
                  </div>
                )}
                <div className={cn(!isRangeKind && "col-span-2")}>
                  <Label htmlFor="report-to-mobile" className="text-xs text-muted-foreground">{t(isRangeKind ? "To" : "As of")}</Label>
                  <DateInput id="report-to-mobile" value={to} max={today} onChange={(v) => update("to", v)} />
                </div>
              </div>
            )}
          </div>

          {/* Status Segmented Control */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">{t("Worker Status")}</Label>
            <div className="flex rounded-lg border bg-muted/60 p-1">
              {["active", "inactive", "all"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => update("status", s)}
                  className={cn(
                    "flex-1 py-1.5 text-xs font-semibold rounded capitalize transition-all cursor-pointer",
                    status === s ? "bg-background text-foreground shadow-xs" : "text-muted-foreground",
                  )}
                >
                  {t(s)}
                </button>
              ))}
            </div>
          </div>

          {/* Accommodation Select */}
          {(kind === "rent" || kind === "register" || kind === "attendance") && accommodations.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground">{t("Accommodation")}</Label>
              <Select
                value={search.accommodation || "all"}
                onValueChange={(v) => update("accommodation", v === "all" ? "" : v)}
              >
                <SelectTrigger aria-label={t("Accommodation")}>
                  <SelectValue placeholder={t("All accommodations")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("All accommodations")}</SelectItem>
                  <SelectItem value="none">{t("No accommodation")}</SelectItem>
                  {accommodations.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      <span className="capitalize">{a.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Worker Select in Mobile Filter Sheet */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">{t("Worker")}</Label>
            <button
              type="button"
              onClick={() => setWorkerSheetOpen(true)}
              className="flex h-10 w-full items-center justify-between rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-xs hover:bg-muted/40 cursor-pointer text-left"
            >
              <span className="truncate">
                {selectedWorker ? (
                  <>
                    <span className="capitalize font-semibold text-foreground">{selectedWorker.full_name}</span>{" "}
                    <span className="text-muted-foreground text-xs">· {selectedWorker.worker_code}</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">{t("All workers")}</span>
                )}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </button>
          </div>

          {/* Due Only Checkbox */}
          {(kind === "outstanding" || kind === "advances" || kind === "rent") && (
            <div className="flex items-center gap-2 border-t pt-3">
              <Checkbox
                id="only-due-mobile"
                checked={isOnlyDue}
                onCheckedChange={(checked) => update("only_due", checked ? "1" : "")}
              />
              <Label htmlFor="only-due-mobile" className="text-xs cursor-pointer text-foreground/90 font-medium">
                {t("Only with balance (> ₹0)")}
              </Label>
            </div>
          )}

          <Button
            type="button"
            className="w-full mt-3 font-semibold cursor-pointer"
            onClick={() => setMobileFilterOpen(false)}
          >
            {t("Apply & Close")}
          </Button>
        </SheetContent>
      </Sheet>

      {/* Mobile-Native Dedicated Worker Selector Sheet */}
      <Sheet open={workerSheetOpen} onOpenChange={setWorkerSheetOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] rounded-t-2xl px-4 py-5 flex flex-col">
          <SheetHeader className="text-left pb-2 shrink-0">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-lg font-bold">{t("Select Worker")}</SheetTitle>
              <SheetDescription className="sr-only">{t("Choose a worker to filter the report")}</SheetDescription>
              <span className="text-xs text-muted-foreground">
                {searchedWorkers.length} {t("workers")}
              </span>
            </div>
          </SheetHeader>

          {/* Search Box */}
          <div className="relative shrink-0 my-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={workerSearchQuery}
              onChange={(e) => setWorkerSearchQuery(e.target.value)}
              aria-label={t("Search worker by name or code...")}
              placeholder={t("Search worker by name or code...")}
              className="w-full rounded-xl border border-input bg-muted/40 pl-9 pr-9 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:bg-background"
            />
            {workerSearchQuery && (
              <button
                type="button"
                aria-label={t("Clear search")}
                onClick={() => setWorkerSearchQuery("")}
                className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Worker Items List */}
          <div className="overflow-y-auto space-y-1.5 flex-1 pr-0.5 mt-1 -mr-1">
            {/* All Workers Option */}
            <button
              type="button"
              onClick={() => selectWorker("")}
              className={cn(
                "w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer",
                !search.worker
                  ? "border-primary bg-primary/5 text-primary font-bold shadow-2xs ring-1 ring-primary/30"
                  : "border-border/60 bg-card hover:bg-muted/50 text-foreground",
              )}
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground font-semibold text-xs">
                  *
                </div>
                <div>
                  <div className="font-semibold text-sm">{t("All workers")}</div>
                  <div className="text-[11px] text-muted-foreground">{t("Show combined company data")}</div>
                </div>
              </div>
              {!search.worker && <Check className="h-4 w-4 text-primary shrink-0" />}
            </button>

            {searchedWorkers.map((w) => {
              const isSelected = search.worker === w.id;
              const accName = w.accommodation_id ? accMap.get(w.accommodation_id) : null;

              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => selectWorker(w.id)}
                  className={cn(
                    "w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition-all cursor-pointer",
                    isSelected
                      ? "border-primary bg-primary/5 text-primary font-bold shadow-2xs ring-1 ring-primary/30"
                      : "border-border/60 bg-card hover:bg-muted/50 text-foreground",
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <WorkerAvatar name={w.full_name} size="sm" className="h-8 w-8 text-xs shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-sm capitalize truncate">{w.full_name}</span>
                        <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                          {w.worker_code}
                        </Badge>
                        {accName && (
                          <Badge variant="secondary" className="text-[9px] shrink-0">
                            {accName}
                          </Badge>
                        )}
                        {w.status === "inactive" && (
                          <Badge variant="destructive" className="text-[9px] uppercase shrink-0">
                            {t("inactive")}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check className="h-4 w-4 text-primary shrink-0 ml-2" />}
                </button>
              );
            })}

            {searchedWorkers.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {t("No workers found matching")} "{workerSearchQuery}"
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Filters and Controls - Desktop Panel */}
      <div className="report-controls mt-4 hidden sm:block rounded-xl border bg-card p-4 shadow-xs">
        {/* Quick Date Presets */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5 border-b pb-3 text-xs">
          <span className="font-medium text-muted-foreground mr-1">{t("Quick ranges")}:</span>
          {isRangeKind ? (
            <>
              <Button
                type="button"
                variant={isThisMonthPreset ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2.5"
                onClick={() => {
                  void navigate({
                    search: (prev) => ({
                      ...prev,
                      from: presets.thisMonth.from,
                      to: presets.thisMonth.to,
                      month: presets.thisMonth.month,
                    }),
                    replace: true,
                  });
                }}
              >
                {t("This Month")}
              </Button>
              <Button
                type="button"
                variant={isLastMonthPreset ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2.5"
                onClick={() => {
                  void navigate({
                    search: (prev) => ({
                      ...prev,
                      from: presets.lastMonth.from,
                      to: presets.lastMonth.to,
                      month: presets.lastMonth.month,
                    }),
                    replace: true,
                  });
                }}
              >
                {t("Last Month")}
              </Button>
              <Button
                type="button"
                variant={isLast30Preset ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2.5"
                onClick={() => {
                  void navigate({
                    search: (prev) => ({ ...prev, from: presets.last30Days.from, to: presets.last30Days.to }),
                    replace: true,
                  });
                }}
              >
                {t("Last 30 Days")}
              </Button>
              {kind !== "attendance" && (
                <>
                  <Button
                    type="button"
                    variant={isLast7Preset ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      void navigate({
                        search: (prev) => ({ ...prev, from: presets.last7Days.from, to: presets.last7Days.to }),
                        replace: true,
                      });
                    }}
                  >
                    {t("Last 7 Days")}
                  </Button>
                  <Button
                    type="button"
                    variant={isTodayPreset ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          from: presets.today.from,
                          to: presets.today.to,
                          month: presets.thisMonth.month,
                        }),
                        replace: true,
                      });
                    }}
                  >
                    {t("Today")}
                  </Button>
                </>
              )}
            </>
          ) : isMonthKind ? (
            <>
              <Button
                type="button"
                variant={isThisMonthPreset ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2.5"
                onClick={() => {
                  void navigate({
                    search: (prev) => ({
                      ...prev,
                      month: presets.thisMonth.month,
                      from: presets.thisMonth.from,
                      to: presets.thisMonth.to,
                    }),
                    replace: true,
                  });
                }}
              >
                {t("This Month")}
              </Button>
              <Button
                type="button"
                variant={isLastMonthPreset ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2.5"
                onClick={() => {
                  void navigate({
                    search: (prev) => ({
                      ...prev,
                      month: presets.lastMonth.month,
                      from: presets.lastMonth.from,
                      to: presets.lastMonth.to,
                    }),
                    replace: true,
                  });
                }}
              >
                {t("Last Month")}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant={isThisMonthPreset ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2.5"
                onClick={() => {
                  void navigate({
                    search: (prev) => ({
                      ...prev,
                      to: presets.today.to,
                      from: presets.thisMonth.from,
                      month: presets.thisMonth.month,
                    }),
                    replace: true,
                  });
                }}
              >
                {t("Today")}
              </Button>
              <Button
                type="button"
                variant={isLastMonthPreset ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-2.5"
                onClick={() => {
                  void navigate({
                    search: (prev) => ({
                      ...prev,
                      to: presets.endOfLastMonth.to,
                      from: presets.endOfLastMonth.from,
                      month: presets.endOfLastMonth.month,
                    }),
                    replace: true,
                  });
                }}
              >
                {t("End of Last Month")}
              </Button>
            </>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {isMonthKind ? (
            <div>
              <Label htmlFor="report-month" className="text-xs">{t("Month")}</Label>
              <input
                id="report-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => e.target.value && update("month", e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          ) : (
            <>
              {isRangeKind && (
                <div>
                  <Label htmlFor="report-from" className="text-xs">{t("From")}</Label>
                  <DateInput
                    id="report-from"
                    value={from}
                    max={to}
                    onChange={(v) => update("from", v)}
                  />
                </div>
              )}
              <div>
                <Label htmlFor="report-to" className="text-xs">{t(isRangeKind ? "To" : "As of")}</Label>
                <DateInput id="report-to" value={to} max={today} onChange={(v) => update("to", v)} />
              </div>
            </>
          )}
          {(kind === "rent" || kind === "register" || kind === "attendance") && accommodations.length > 0 && (
            <div>
              <Label className="text-xs">{t("Accommodation")}</Label>
              <Select
                value={search.accommodation || "all"}
                onValueChange={(v) => update("accommodation", v === "all" ? "" : v)}
              >
                <SelectTrigger aria-label={t("Accommodation")}>
                  <SelectValue placeholder={t("All accommodations")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("All accommodations")}</SelectItem>
                  <SelectItem value="none">{t("No accommodation")}</SelectItem>
                  {accommodations.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      <span className="capitalize">{a.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div>
            <Label className="text-xs">{t("Status")}</Label>
            <Select value={status} onValueChange={(v) => update("status", v)}>
              <SelectTrigger aria-label={t("Status")}><SelectValue /></SelectTrigger>
              <SelectContent>{["active", "inactive", "all"].map((s) => <SelectItem value={s} key={s}>{t(s)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">{t("Worker")}</Label>
            <Popover open={workerOpen} onOpenChange={setWorkerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={workerOpen}
                  aria-label={t("Worker")}
                  className="flex h-9 w-full items-center justify-between font-normal px-3 shadow-xs hover:bg-background"
                >
                  <span className="truncate">
                    {selectedWorker ? (
                      <>
                        <span className="capitalize font-medium">{selectedWorker.full_name}</span>{" "}
                        <span className="text-muted-foreground">· {selectedWorker.worker_code}</span>
                      </>
                    ) : (
                      t("All workers")
                    )}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-0" align="start">
                <Command
                  filter={(val, s, kw) => {
                    const q = s.trim().toLowerCase();
                    if (!q) return 1;
                    const text = (kw ? kw.join(" ") : val).toLowerCase();
                    return text.includes(q) ? 1 : 0;
                  }}
                >
                  <CommandInput
                    placeholder={t("Search worker...")}
                    clearLabel={t("Clear search")}
                  />
                  <CommandList>
                    <CommandEmpty>{t("No worker found.")}</CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value="all workers"
                        keywords={["all", "workers", "all workers", t("All workers")]}
                        onSelect={() => selectWorker("")}
                        onClick={() => selectWorker("")}
                        className="cursor-pointer"
                      >
                        <Check
                          className={cn(
                            "mr-2 h-4 w-4 shrink-0",
                            !search.worker ? "opacity-100" : "opacity-0",
                          )}
                        />
                        <span>{t("All workers")}</span>
                      </CommandItem>
                      {filteredWorkersForSelect.map((w) => {
                        const isSelected = search.worker === w.id;
                        return (
                          <CommandItem
                            key={w.id}
                            value={`${w.full_name} ${w.worker_code} ${w.id}`}
                            keywords={[w.worker_code, w.full_name, w.status]}
                            onSelect={() => selectWorker(w.id)}
                            onClick={() => selectWorker(w.id)}
                            className="cursor-pointer"
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4 shrink-0",
                                isSelected ? "opacity-100" : "opacity-0",
                              )}
                            />
                            <span className="capitalize font-medium">{w.full_name}</span>
                            <span className="text-muted-foreground ml-1">· {w.worker_code}</span>
                            {w.status === "inactive" && (
                              <span className="ml-auto text-[10px] uppercase tracking-wide text-muted-foreground">
                                {t("inactive")}
                              </span>
                            )}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {(kind === "outstanding" || kind === "advances" || kind === "rent") && (
          <div className="mt-3 flex items-center gap-2 border-t pt-3">
            <Checkbox
              id="only-due"
              checked={isOnlyDue}
              onCheckedChange={(checked) => update("only_due", checked ? "1" : "")}
            />
            <Label htmlFor="only-due" className="text-xs cursor-pointer text-foreground/90 font-medium">
              {t("Only with balance (> ₹0)")}
            </Label>
          </div>
        )}
      </div>

      {!valid || rangeTooLong ? (
        <p role="alert" className="mt-5 text-destructive font-medium">
          {t(rangeTooLong ? "Attendance ranges are limited to one year." : "Choose a valid date range.")}
        </p>
      ) : (
        <section className="report-document mt-6 rounded-xl border bg-card p-4 sm:p-6 shadow-xs">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold">{active.company_name || active.company.name}</h2>
                <span className="text-muted-foreground">·</span>
                <span className="text-lg font-semibold text-primary">{t(activeConfig.label)}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {isMonthKind
                  ? `${selectedMonth} · ${t(status)}${search.accommodation ? ` · ${search.accommodation === "none" ? t("No accommodation") : (accMap.get(search.accommodation) ?? t("Accommodation"))}` : ""}`
                  : kind === "outstanding" || kind === "advances" || kind === "rent"
                  ? `${t("As of")} ${formatDate(to)} · ${t(status)}`
                  : `${formatDate(from)} — ${formatDate(to)} · ${t(status)}`}
                {isOnlyDue && ` · ${t("Only with balance (> ₹0)")}`}
                {kind === "rent" && search.accommodation && (
                  ` · ${search.accommodation === "none" ? t("No accommodation") : (accMap.get(search.accommodation) ?? t("Accommodation"))}`
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {kind !== "register" && (
                <div className="hidden sm:flex items-center gap-1 rounded-lg border bg-muted/60 p-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={!isTableView ? "default" : "ghost"}
                    className="h-7 px-2.5 text-xs font-medium gap-1.5"
                    onClick={() => update("view", "cards")}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>{t("Infographic view")}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={isTableView ? "default" : "ghost"}
                    className="h-7 px-2.5 text-xs font-medium gap-1.5"
                    onClick={() => update("view", "table")}
                  >
                    <TableIcon className="h-3.5 w-3.5" />
                    <span>{t("Table view")}</span>
                  </Button>
                </div>
              )}

              <div className="text-right">
                <div className="text-xs text-muted-foreground">
                  {t(kind === "register" ? "Monthly Commission" : kind === "attendance" ? "Worked days" : "Total")}
                </div>
                <div className="text-2xl font-bold tracking-tight text-primary">
                  {kind === "register" && registerResult
                    ? formatINR(registerResult.totalEarnedPaise)
                    : kind === "attendance"
                    ? columnSums.worked ?? 0
                    : formatINR(
                        kind === "outstanding"
                          ? columnSums.due ?? 0
                          : kind === "advances"
                          ? columnSums.balance ?? 0
                          : kind === "collections"
                          ? columnSums.collected ?? 0
                          : kind === "rent"
                          ? columnSums.due ?? 0
                          : columnSums.earned ?? 0,
                      )}
                </div>
              </div>
            </div>
          </div>

          {kind === "register" && registerResult ? (
            <RegisterReportView
              result={registerResult}
              selectedMonth={selectedMonth}
              onMonthChange={(m) => update("month", m)}
            />
          ) : !isTableView ? (
            kind === "attendance" ? (
              <AttendanceStreakView
                data={data}
                from={monthStartISO}
                to={monthEndISO}
                selectedMonth={selectedMonth}
                onMonthChange={(m) => update("month", m)}
                today={today}
                status={status}
                workerId={search.worker}
                accommodationId={search.accommodation}
                accMap={accMap}
              />
            ) : kind === "earned" ? (
              <CommissionEarnedView
                data={data}
                from={from}
                to={to}
                status={status}
                workerId={search.worker}
                accommodationId={search.accommodation}
                accMap={accMap}
              />
            ) : kind === "outstanding" ? (
              <BalanceExposureView
                data={data}
                kind="outstanding"
                to={to}
                status={status}
                workerId={search.worker}
                accommodationId={search.accommodation}
                accMap={accMap}
                onlyDue={isOnlyDue}
              />
            ) : kind === "advances" ? (
              <BalanceExposureView
                data={data}
                kind="advances"
                to={to}
                status={status}
                workerId={search.worker}
                accommodationId={search.accommodation}
                accMap={accMap}
                onlyDue={isOnlyDue}
              />
            ) : kind === "collections" ? (
              <CollectionsDigestView
                data={data}
                from={from}
                to={to}
                status={status}
                workerId={search.worker}
                accMap={accMap}
              />
            ) : kind === "rent" ? (
              <AccommodationRentView
                data={data}
                to={to}
                status={status}
                workerId={search.worker}
                accommodationId={search.accommodation}
                accMap={accMap}
                onlyDue={isOnlyDue}
              />
            ) : null
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  {result.headers.map((h, i) => (
                    <th
                      key={h}
                      className={`whitespace-nowrap px-3 py-3 font-semibold ${
                        result.moneyColumns.includes(i) || (kind === "attendance" && i === 3) ? "text-right" : "text-left"
                      }`}
                    >
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {displayRows.map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-muted/30">
                    {r.cells.map((c, i) => (
                      <td
                        key={i}
                        className={`whitespace-nowrap px-3 py-3 ${
                          result.moneyColumns.includes(i) || (kind === "attendance" && i === 3) ? "text-right" : "text-left"
                        }`}
                      >
                        {renderCell(c, i, r)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {displayRows.length > 0 && (
                <tfoot className="border-t-2 bg-muted/50 font-semibold text-foreground">
                  <tr>
                    {result.headers.map((h, i) => {
                      if (i === 1) {
                        return (
                          <td key={i} className="whitespace-nowrap px-3 py-3 font-bold text-left">
                            {t("Total")}
                          </td>
                        );
                      }
                      if (kind === "outstanding") {
                        if (i === 3) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{formatINR(columnSums.earned ?? 0)}</td>;
                        if (i === 4) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{formatINR(columnSums.collected ?? 0)}</td>;
                        if (i === 5) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{formatINR(columnSums.adjusted ?? 0)}</td>;
                        if (i === 6) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right text-primary font-bold">{formatINR(columnSums.due ?? 0)}</td>;
                      }
                      if (kind === "advances") {
                        if (i === 3) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{formatINR(columnSums.given ?? 0)}</td>;
                        if (i === 4) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{formatINR(columnSums.repaid ?? 0)}</td>;
                        if (i === 5) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right text-primary font-bold">{formatINR(columnSums.balance ?? 0)}</td>;
                      }
                      if (kind === "collections" && i === 5) {
                        return <td key={i} className="whitespace-nowrap px-3 py-3 text-right text-primary font-bold">{formatINR(columnSums.collected ?? 0)}</td>;
                      }
                      if (kind === "earned" && i === 3) {
                        return <td key={i} className="whitespace-nowrap px-3 py-3 text-right text-primary font-bold">{formatINR(columnSums.earned ?? 0)}</td>;
                      }
                      if (kind === "attendance" && i === 3) {
                        return <td key={i} className="whitespace-nowrap px-3 py-3 text-right text-primary font-bold">{columnSums.worked ?? 0} {t("worked")}</td>;
                      }
                      if (kind === "rent") {
                        if (i === 3) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{formatINR(columnSums.monthly ?? 0)}</td>;
                        if (i === 4) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{formatINR(columnSums.charged ?? 0)}</td>;
                        if (i === 5) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right">{formatINR(columnSums.collected ?? 0)}</td>;
                        if (i === 6) return <td key={i} className="whitespace-nowrap px-3 py-3 text-right text-primary font-bold">{formatINR(columnSums.due ?? 0)}</td>;
                      }
                      return <td key={i} className="px-3 py-3"></td>;
                    })}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {!displayRows.length && (
            <div className="py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Filter className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="mt-3 text-sm font-semibold">{t("No records match the selected filters.")}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{t("Try adjusting the date range or worker filter.")}</p>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <p>
              {t("Rows")}: {displayRows.length} {result.rows.length !== displayRows.length && `(${t("of")} ${result.rows.length})`}
            </p>
          </div>
            </>
          )}
        </section>
      )}
      {/* Mobile Sticky Bottom Floating Action Bar */}
      <div className="fixed bottom-3 inset-x-3 z-40 sm:hidden flex items-center justify-between gap-2 rounded-2xl border bg-background/95 p-2 shadow-xl backdrop-blur-md">
        <div className="px-2">
          <div className="text-[10px] text-muted-foreground uppercase font-semibold">
            {t(kind === "register" ? "Commission" : kind === "attendance" ? "Worked" : "Total")}
          </div>
          <div className="text-sm font-bold text-primary truncate max-w-[140px]">
            {kind === "register" && registerResult
              ? formatINR(registerResult.totalEarnedPaise)
              : kind === "attendance"
              ? `${columnSums.worked ?? 0} shifts`
              : formatINR(
                  kind === "outstanding"
                    ? columnSums.due ?? 0
                    : kind === "advances"
                    ? columnSums.balance ?? 0
                    : kind === "collections"
                    ? columnSums.collected ?? 0
                    : kind === "rent"
                    ? columnSums.due ?? 0
                    : columnSums.earned ?? 0,
                )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2.5 text-xs font-semibold gap-1 cursor-pointer"
            disabled={isExporting || (kind === "register" ? !registerResult?.workers.length : (!valid || rangeTooLong || !displayRows.length))}
            onClick={download}
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? t("Exporting…") : t("Excel")}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2.5 text-xs font-semibold gap-1 cursor-pointer"
            disabled={kind === "register" ? !registerResult?.workers.length : (!valid || rangeTooLong)}
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t("Print")}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

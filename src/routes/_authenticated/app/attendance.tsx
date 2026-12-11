import { useT } from "@/lib/i18n";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  IndianRupee,
  LayoutGrid,
  LayoutList,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { myMembershipsQuery, myProfileQuery, pickActive } from "@/lib/company";
import {
  agreementsQuery,
  companyStatusHistoryQuery,
  formatDate,
  formatINR,
  photosQuery,
  rateOn,
  todayISO,
  workersQuery,
  type Agreement,
} from "@/lib/workers";
import {
  addDays,
  attendanceOnQuery,
  attendanceWindowQuery,
  canEditDate,
  computeDayPaymentStatus,
  computeTilePaymentChip,
  needsReason,
  summarize,
  type AttendanceStatus,
  type Mark,
} from "@/lib/attendance";
import { useActiveMembership } from "../app";
import { TileActionDialog } from "@/components/attendance/TileActionDialog";
import { WorkerAvatar } from "@/components/workers/WorkerFields";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { workerActiveOn } from "@/lib/report-data";
import {
  balancesQuery,
  canRecordPayment,
  collectedOnQuery,
  dailyPaymentsQuery,
  invalidateMoney,
  unpaidDaysQuery,
  validMoneyDate,
} from "@/lib/money";
import { AmountForm, type AmountValues } from "@/components/money/AmountForm";
import { DaySelectionCards } from "@/components/money/DaySelectionCards";
import { useDaySelection } from "@/components/money/useDaySelection";
import { DateInput } from "@/components/ui/date-input";
import {
  accommodationsQuery,
  filterAccommodationsForRole,
  operatorAccommodationsQuery,
} from "@/lib/accommodations";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const schema = z.object({
  date: fallback(z.string(), "").default(""),
  accommodation: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/_authenticated/app/attendance")({
  validateSearch: zodValidator(schema),
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Attendance — BhaiBiz" },
      {
        name: "description",
        content: "Mark who worked each day; commission is added automatically.",
      },
      { property: "og:title", content: "Attendance — BhaiBiz" },
      {
        property: "og:description",
        content: "Mark who worked each day; commission is added automatically.",
      },
    ],
  }),
  loader: async ({ context }) => {
    const active = pickActive(await context.queryClient.ensureQueryData(myMembershipsQuery()));
    if (active) {
      const profile = await context.queryClient.ensureQueryData(myProfileQuery());
      const promises: Promise<unknown>[] = [
        context.queryClient.ensureQueryData(workersQuery(active.company_id)),
        context.queryClient.ensureQueryData(accommodationsQuery(active.company_id)),
        context.queryClient.ensureQueryData(agreementsQuery(active.company_id)),
        context.queryClient.ensureQueryData(companyStatusHistoryQuery(active.company_id)),
      ];
      if (active.role === "operator" && profile?.id) {
        promises.push(
          context.queryClient.ensureQueryData(
            operatorAccommodationsQuery(active.company_id, profile.id),
          ),
        );
      }
      await Promise.all(promises);
    }
  },
  component: AttendancePage,
});

const LABEL: Record<Mark, string> = {
  worked: "Worked",
  not_worked: "Not worked",
  pending: "Pending",
};

type BannerFilter = "all" | "worked" | "not_worked" | "pending" | "earned" | "collected";

const BANNER_FILTER_LABELS: Record<BannerFilter, string> = {
  all: "All",
  worked: "Worked",
  not_worked: "Not worked",
  pending: "Pending",
  earned: "Earned",
  collected: "Collected",
};

type ViewMode = "list" | "tile";
const VIEW_STORAGE_KEY = "bhaibiz.attendance-view";
const ACC_STORAGE_KEY = "bhaibiz.attendance-acc";

function getInitialView(): ViewMode {
  if (typeof window === "undefined") return "tile";
  return window.localStorage.getItem(VIEW_STORAGE_KEY) === "list" ? "list" : "tile";
}

function getInitialAccFilter(companyId: string, urlParam?: string): string {
  if (urlParam) return urlParam;
  if (typeof window === "undefined") return "all";
  try {
    return window.localStorage.getItem(`${ACC_STORAGE_KEY}.${companyId}`) || "all";
  } catch {
    return "all";
  }
}

function AttendancePage() {
  const t = useT();
  const { active } = useActiveMembership();
  const search = Route.useSearch();
  const cid = active.company_id;
  const role = active.role;
  const today = todayISO();
  const initialDate = search.date && validMoneyDate(search.date, today) ? search.date : today;
  const [date, setDate] = useState(initialDate);

  useEffect(() => {
    if (search.date && validMoneyDate(search.date, today)) {
      setDate(search.date);
      setTileWorkerId(null);
    }
  }, [search.date, today]);
  const [view, setView] = useState<ViewMode>(getInitialView);
  const [q, setQ] = useState("");
  const [accFilter, setAccFilter] = useState<string>(() =>
    getInitialAccFilter(cid, search.accommodation),
  );
  const [statusFilter, setStatusFilter] = useState<BannerFilter>("all");
  const [ask, setAsk] = useState<{
    workerId: string;
    name: string;
    status: AttendanceStatus;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [bulkTarget, setBulkTarget] = useState<AttendanceStatus | null>(null);
  const [collectFor, setCollectFor] = useState<string | null>(null);
  const [tileWorkerId, setTileWorkerId] = useState<string | null>(null);
  const qc = useQueryClient();

  useEffect(() => {
    if (search.accommodation) {
      setAccFilter(search.accommodation);
    }
  }, [search.accommodation]);

  useEffect(() => {
    const saved = getInitialAccFilter(cid, search.accommodation);
    setAccFilter(saved);
    setTileWorkerId(null);
  }, [cid, search.accommodation]);

  const setViewMode = (mode: ViewMode) => {
    setView(mode);
    if (mode !== "tile") {
      setTileWorkerId(null);
    }
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const { data: workers } = useSuspenseQuery(workersQuery(cid));
  const agreements = useQuery(agreementsQuery(cid));
  const accs = useQuery(accommodationsQuery(cid));
  const isOperator = role === "operator";
  const { data: profile } = useQuery(myProfileQuery());
  const opAccs = useQuery({
    ...operatorAccommodationsQuery(cid, isOperator ? profile?.id : undefined),
    enabled: isOperator && !!profile?.id,
  });

  const availableAccommodations = useMemo(() => {
    if (!isOperator) return accs.data ?? [];
    if (opAccs.data) {
      return filterAccommodationsForRole(
        accs.data ?? [],
        role,
        opAccs.data.map((oa) => oa.accommodation_id),
      );
    }
    return accs.data ?? [];
  }, [isOperator, role, accs.data, opAccs.data]);

  const att = useQuery(attendanceOnQuery(cid, date));
  const attWindow = useQuery(attendanceWindowQuery(cid, date, 7));
  const history = useQuery(companyStatusHistoryQuery(cid));
  const balances = useQuery(balancesQuery(cid));
  const coll = useQuery(collectedOnQuery(cid, date));
  const dailyPayments = useQuery(dailyPaymentsQuery(cid, date));
  const navigate = useNavigate({ from: Route.fullPath });

  useEffect(() => {
    if (availableAccommodations.length > 0 && accFilter !== "all") {
      const exists = availableAccommodations.some((a) => a.id === accFilter);
      if (!exists) {
        setAccFilter("all");
        try {
          window.localStorage.removeItem(`${ACC_STORAGE_KEY}.${cid}`);
        } catch {
          // ignore
        }
      }
    }
  }, [availableAccommodations, accFilter, cid]);

  const handleAccFilterChange = (val: string) => {
    setAccFilter(val);
    try {
      if (val === "all") {
        window.localStorage.removeItem(`${ACC_STORAGE_KEY}.${cid}`);
      } else {
        window.localStorage.setItem(`${ACC_STORAGE_KEY}.${cid}`, val);
      }
    } catch {
      // ignore storage errors
    }
    void navigate({
      search: (prev) => ({
        ...prev,
        accommodation: val === "all" ? "" : val,
      }),
      replace: true,
    });
  };

  const toggleStatusFilter = (filter: BannerFilter) => {
    setStatusFilter((prev) => (prev === filter ? "all" : filter));
  };

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    setStatusFilter("all");
    setTileWorkerId(null);
  };
  const due = useMemo(
    () => Object.fromEntries((balances.data ?? []).map((b) => [b.worker_id, b.outstanding])),
    [balances.data],
  );
  const dailyRateByWorker = useMemo(() => {
    const byWorker: Record<string, Agreement[]> = {};
    for (const a of agreements.data ?? []) {
      (byWorker[a.worker_id] ??= []).push(a);
    }
    const rates: Record<string, number> = {};
    for (const [wid, items] of Object.entries(byWorker)) {
      rates[wid] = rateOn(items, date) ?? 0;
    }
    return rates;
  }, [agreements.data, date]);
  const marks = useMemo(() => att.data?.byWorker ?? {}, [att.data?.byWorker]);
  const editable = canEditDate(role, date, today);

  const list = useMemo(
    () =>
      workers
        .filter(
          (w) =>
            w.joining_date <= date &&
            (workerActiveOn(w, date, history.data ?? []) || marks[w.id]) &&
            (accFilter === "all" || w.accommodation_id === accFilter),
        )
        .sort(
          (a, b) =>
            a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" }) ||
            a.worker_code.localeCompare(b.worker_code),
        ),
    [workers, date, marks, history.data, accFilter],
  );
  const markOf = (id: string): Mark => marks[id] ?? "pending";
  const sum = useMemo(() => summarize(list.map((w) => marks[w.id] ?? "pending")), [list, marks]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return list.filter((w) => {
      const m = marks[w.id] ?? "pending";
      if (statusFilter === "worked" && m !== "worked") return false;
      if (statusFilter === "not_worked" && m !== "not_worked") return false;
      if (statusFilter === "pending" && m !== "pending") return false;
      if (
        statusFilter === "earned" &&
        m !== "worked" &&
        !(dailyPayments.data?.entriesByWorker[w.id]?.amount ?? 0)
      )
        return false;
      if (
        statusFilter === "collected" &&
        !(dailyPayments.data?.paymentsByWorker[w.id]?.totalPaid ?? 0)
      )
        return false;

      return (
        !s ||
        w.full_name.toLowerCase().includes(s) ||
        w.worker_code.toLowerCase().includes(s) ||
        w.mobile.includes(s)
      );
    });
  }, [list, marks, statusFilter, dailyPayments.data, q]);

  const paths = useMemo(
    () => workers.map((w) => w.photo_path).filter((p): p is string => !!p),
    [workers],
  );
  const photos = useQuery(photosQuery(cid, paths));

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["attendance", cid, date] });
    qc.invalidateQueries({ queryKey: ["attendance-window"] });
    qc.invalidateQueries({ queryKey: ["worker-attendance"] });
    invalidateMoney(qc);
  };

  const mark = useMutation({
    mutationFn: async (v: { workerId: string; status: AttendanceStatus; reason?: string }) => {
      const { error } = await supabase.rpc("mark_attendance", {
        _worker: v.workerId,
        _date: date,
        _status: v.status,
        ...(v.reason ? { _reason: v.reason } : {}),
      });
      if (error) throw error;
    },
    onMutate: async (v) => {
      const key = ["attendance", cid, date];
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<{ byWorker: Record<string, AttendanceStatus>; earned: number }>(key);
      if (prev) {
        const prevStatus = prev.byWorker[v.workerId];
        const rate = dailyRateByWorker[v.workerId] ?? 0;
        let nextEarned = prev.earned;
        if (prevStatus !== "worked" && v.status === "worked") nextEarned += rate;
        else if (prevStatus === "worked" && v.status !== "worked") nextEarned = Math.max(0, nextEarned - rate);
        qc.setQueryData(key, {
          byWorker: { ...prev.byWorker, [v.workerId]: v.status },
          earned: nextEarned,
        });
      }
      return { prev, key };
    },
    onSuccess: refresh,
    onError: (e: Error, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(ctx.key, ctx.prev);
      toast.error(e.message);
    },
  });

  const bulk = useMutation({
    mutationFn: async (status: AttendanceStatus) => {
      const ids = list.filter((w) => markOf(w.id) === "pending").map((w) => w.id);
      const { data, error } = await supabase.rpc("mark_attendance_bulk", {
        _workers: ids,
        _date: date,
        _status: status,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (n, status) => {
      toast.success(`${n} · ${t(LABEL[status])}`);
      refresh();
    },
    onError: (e: Error) => {
      toast.error(e.message);
      refresh();
    },
  });

  const saveTileAction = useMutation({
    mutationFn: async (v: {
      workerId: string;
      status: AttendanceStatus | null;
      reason?: string | undefined;
      collectAmount: number | null;
    }) => {
      if (v.status) {
        const { error } = await supabase.rpc("mark_attendance", {
          _worker: v.workerId,
          _date: date,
          _status: v.status,
          ...(v.reason ? { _reason: v.reason } : {}),
        });
        if (error) throw error;
      }
      if (v.collectAmount && v.collectAmount > 0) {
        const { data, error } = await supabase.rpc("record_payment", {
          _worker: v.workerId,
          _amount: v.collectAmount,
          _paid_on: today,
          _method: "cash",
          _reference: "",
        });
        if (error) {
          refresh();
          throw error;
        }
        return data as string;
      }
      return null;
    },
    onSuccess: (paymentId) => {
      refresh();
      setTileWorkerId(null);
      if (paymentId) {
        toast.success(t("Payment saved"), {
          action: {
            label: t("Receipt"),
            onClick: () =>
              navigate({ to: "/app/receipts/$paymentId", params: { paymentId } }),
          },
        });
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function handleTileCollectOther(
    workerId: string,
    payload: { status: AttendanceStatus | null; reason?: string | undefined },
  ) {
    if (payload.status) {
      try {
        await saveTileAction.mutateAsync({
          workerId,
          status: payload.status,
          reason: payload.reason,
          collectAmount: null,
        });
      } catch {
        return;
      }
    } else {
      setTileWorkerId(null);
    }
    setCollectFor(workerId);
  }

  function tap(workerId: string, name: string, status: AttendanceStatus) {
    if (mark.isPending && mark.variables?.workerId === workerId) return;
    const cur = markOf(workerId);
    if (cur === status) return;
    if (needsReason(cur, status, date, today)) {
      setReason("");
      setAsk({ workerId, name, status });
      return;
    }
    mark.mutate({ workerId, status });
  }

  function handleTileTap(workerId: string) {
    if (!editable) return;
    if (mark.isPending && mark.variables?.workerId === workerId) return;
    setTileWorkerId(workerId);
  }

  return (
    <div className="mx-auto max-w-4xl pb-24 sm:pb-8">
      {/* Top Header & Date Navigation */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold">{t("Attendance")}</h1>

        {/* Date Navigator */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0 cursor-pointer"
            aria-label={t("Previous day")}
            onClick={() => handleDateChange(addDays(date, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <DateInput
            value={date}
            max={today}
            onChange={(v) => v && handleDateChange(v)}
            className="w-40 sm:w-52 text-center font-medium"
          />

          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0 cursor-pointer"
            aria-label={t("Next day")}
            disabled={date >= today}
            onClick={() => handleDateChange(addDays(date, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>

          {date !== today && (
            <Button
              variant="outline"
              size="sm"
              className="h-9 px-2.5 text-xs font-semibold shrink-0 cursor-pointer"
              onClick={() => handleDateChange(today)}
            >
              {t("Today")}
            </Button>
          )}
        </div>
      </div>

      {!editable && (
        <p className="mt-2 text-sm text-muted-foreground">
          {role === "accountant"
            ? t("You can view attendance but not change it.")
            : `${t("Cannot edit attendance on")} ${formatDate(date)}.`}
        </p>
      )}

      {/* Mobile Muster Stats Ribbon (Swipeable Pills) */}
      <div className="sticky top-0 z-20 -mx-4 mt-3 flex sm:hidden items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth border-y bg-background/95 px-4 py-2.5 backdrop-blur-md">
        <button
          type="button"
          onClick={() => toggleStatusFilter("worked")}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer shadow-2xs",
            statusFilter === "worked"
              ? "bg-primary text-primary-foreground shadow-xs ring-1 ring-primary/40"
              : "border bg-card text-foreground hover:bg-muted/60",
          )}
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block" />
          <span>{t("Worked")}</span>
          <span className="font-bold ml-0.5">{sum.worked}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("not_worked")}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer shadow-2xs",
            statusFilter === "not_worked"
              ? "bg-destructive text-destructive-foreground shadow-xs ring-1 ring-destructive/40"
              : "border bg-card text-foreground hover:bg-muted/60",
          )}
        >
          <span className="h-2 w-2 rounded-full bg-rose-500 inline-block" />
          <span>{t("Not worked")}</span>
          <span className="font-bold ml-0.5">{sum.not_worked}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("pending")}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer shadow-2xs",
            statusFilter === "pending"
              ? "bg-amber-600 text-white shadow-xs ring-1 ring-amber-500/40"
              : "border bg-card text-foreground hover:bg-muted/60",
          )}
        >
          <span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />
          <span>{t("Pending")}</span>
          <span className="font-bold ml-0.5">{sum.pending}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("earned")}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer shadow-2xs",
            statusFilter === "earned"
              ? "bg-primary text-primary-foreground shadow-xs ring-1 ring-primary/40"
              : "border bg-card text-foreground hover:bg-muted/60",
          )}
        >
          <span>{t("Earned")}</span>
          <span className="font-bold ml-0.5">{att.data ? formatINR(att.data.earned) : "—"}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("collected")}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer shadow-2xs",
            statusFilter === "collected"
              ? "bg-primary text-primary-foreground shadow-xs ring-1 ring-primary/40"
              : "border bg-card text-foreground hover:bg-muted/60",
          )}
        >
          <span>{t("Collected")}</span>
          <span className="font-bold ml-0.5">{coll.data !== undefined ? formatINR(coll.data) : "—"}</span>
        </button>
      </div>

      {/* Desktop Muster Stats Grid */}
      <div className="sticky top-0 z-10 -mx-4 mt-4 hidden sm:grid grid-cols-5 gap-1 border-y bg-background/95 px-4 py-3 text-center backdrop-blur md:mx-0 md:rounded-xl md:border">
        <Stat
          label="Worked"
          value={sum.worked}
          className="text-primary"
          active={statusFilter === "worked"}
          activeTone="worked"
          onClick={() => toggleStatusFilter("worked")}
        />
        <Stat
          label="Not worked"
          value={sum.not_worked}
          className="text-destructive"
          active={statusFilter === "not_worked"}
          activeTone="not_worked"
          onClick={() => toggleStatusFilter("not_worked")}
        />
        <Stat
          label="Pending"
          value={sum.pending}
          className="text-accent-foreground"
          active={statusFilter === "pending"}
          activeTone="pending"
          onClick={() => toggleStatusFilter("pending")}
        />
        <Stat
          label="Earned"
          value={att.data ? formatINR(att.data.earned) : "—"}
          active={statusFilter === "earned"}
          activeTone="earned"
          onClick={() => toggleStatusFilter("earned")}
        />
        <Stat
          label="Collected"
          value={coll.data !== undefined ? formatINR(coll.data) : "—"}
          active={statusFilter === "collected"}
          activeTone="collected"
          onClick={() => toggleStatusFilter("collected")}
        />
      </div>

      {/* Mobile Accommodation Filter Chips */}
      {availableAccommodations && availableAccommodations.length > 0 && (
        <div className="mt-3 flex sm:hidden items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-1 px-0.5 -mx-1">
          <button
            type="button"
            onClick={() => handleAccFilterChange("all")}
            className={cn(
              "flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium shadow-2xs transition-all cursor-pointer",
              accFilter === "all"
                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                : "border bg-card text-muted-foreground hover:bg-muted/50",
            )}
          >
            <span>{t("All accommodations")}</span>
          </button>
          {availableAccommodations.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => handleAccFilterChange(a.id)}
              className={cn(
                "flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium shadow-2xs transition-all cursor-pointer capitalize",
                accFilter === a.id
                  ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                  : "border bg-card text-muted-foreground hover:bg-muted/50",
              )}
            >
              <span>{a.name}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("Search name, ID or mobile")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-9"
          />
        </div>
        {availableAccommodations && availableAccommodations.length > 0 && (
          <div className="hidden sm:block w-52">
            <Select value={accFilter} onValueChange={handleAccFilterChange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("All accommodations")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("All accommodations")}</SelectItem>
                {availableAccommodations.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="flex items-center justify-end gap-2">
          {editable && sum.pending > 0 && (
            <div className="hidden sm:flex gap-2">
              <Button size="sm" disabled={bulk.isPending} onClick={() => setBulkTarget("worked")}>
                {t("All pending → Worked")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={bulk.isPending}
                onClick={() => setBulkTarget("not_worked")}
              >
                {t("→ Not worked")}
              </Button>
            </div>
          )}
          <div
            className="flex items-center rounded-lg border bg-muted p-0.5 shrink-0 ml-auto sm:ml-0"
            role="group"
            aria-label={t("View layout")}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("List view")}
              aria-pressed={view === "list"}
              className={cn(
                "h-8 w-8 rounded-md p-0",
                view === "list" && "bg-background text-foreground shadow-sm",
              )}
              onClick={() => setViewMode("list")}
            >
              <LayoutList className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("Tile view")}
              aria-pressed={view === "tile"}
              className={cn(
                "h-8 w-8 rounded-md p-0",
                view === "tile" && "bg-background text-foreground shadow-sm",
              )}
              onClick={() => setViewMode("tile")}
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {statusFilter !== "all" && (
        <div className="mt-3 flex items-center justify-between rounded-lg border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs text-foreground">
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">{t("Filtered by")}:</span>
            <span className="font-semibold">{t(BANNER_FILTER_LABELS[statusFilter])}</span>
            <span className="rounded-full bg-primary/20 px-1.5 py-0.2 text-[10px] font-bold text-primary">
              {shown.length}
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs text-primary hover:bg-primary/10 hover:text-primary"
            onClick={() => setStatusFilter("all")}
          >
            <X className="mr-1 h-3 w-3" />
            {t("Clear filter")}
          </Button>
        </div>
      )}

      {view === "list" ? (
        <ul className="mt-4 divide-y rounded-xl border bg-card">
          {shown.length === 0 && (
            <li className="p-6 text-center text-sm text-muted-foreground">
              {statusFilter !== "all" ? (
                <div className="space-y-2">
                  <p>{t("No workers match the selected filter.")}</p>
                  <Button variant="outline" size="sm" onClick={() => setStatusFilter("all")}>
                    {t("Show all workers")}
                  </Button>
                </div>
              ) : workers.length === 0 && role === "operator" ? (
                t("No accommodations or workers assigned yet. Please contact your company owner.")
              ) : (
                t("No workers for this date.")
              )}
            </li>
          )}
          {shown.map((w) => {
            const m = markOf(w.id);
            const accName = w.accommodation_id
              ? availableAccommodations.find((a) => a.id === w.accommodation_id)?.name
              : null;

            return (
              <li key={w.id} className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/30">
                <WorkerAvatar
                  name={w.full_name}
                  url={w.photo_path ? photos.data?.[w.photo_path] : null}
                  size="sm"
                  className="h-10 w-10 text-xs shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="truncate font-semibold capitalize text-foreground">{w.full_name}</span>
                    <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                      {w.worker_code}
                    </Badge>
                    {accName && (
                      <Badge variant="secondary" className="text-[9px] shrink-0 capitalize">
                        {accName}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
                    <span
                      className={cn(
                        "font-semibold",
                        m === "worked"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : m === "not_worked"
                          ? "text-rose-700 dark:text-rose-400"
                          : "text-amber-700 dark:text-amber-400",
                      )}
                    >
                      {t(LABEL[m])}
                    </span>
                    {w.mobile && (
                      <>
                        <span>·</span>
                        <span>{w.mobile}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <MarkBtn
                    label="Worked"
                    active={m === "worked"}
                    tone="worked"
                    disabled={!editable || mark.isPending}
                    onClick={() => tap(w.id, w.full_name, "worked")}
                  >
                    <Check className="h-4 w-4" />
                  </MarkBtn>
                  <MarkBtn
                    label="Not worked"
                    active={m === "not_worked"}
                    tone="not"
                    disabled={!editable || mark.isPending}
                    onClick={() => tap(w.id, w.full_name, "not_worked")}
                  >
                    <X className="h-4 w-4" />
                  </MarkBtn>
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-md",
                      m === "pending" ? "text-accent-foreground" : "text-muted-foreground/30",
                    )}
                    aria-label={t("Pending")}
                  >
                    <Circle className="h-3 w-3 fill-current" />
                  </span>
                  {canRecordPayment(role) && (due[w.id] ?? 0) > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="ml-1 h-9 gap-1 border-primary/40 px-2 text-primary hover:bg-primary/5 hover:text-primary shadow-2xs font-semibold cursor-pointer"
                      aria-label={`${t("Collect")} ${formatINR(due[w.id] ?? 0)}`}
                      onClick={() => setCollectFor(w.id)}
                    >
                      <IndianRupee className="h-3.5 w-3.5" />
                      <span className="text-xs">{formatINR(due[w.id] ?? 0)}</span>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-4">
          {shown.length === 0 ? (
            <div className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
              {statusFilter !== "all" ? (
                <div className="space-y-2">
                  <p>{t("No workers match the selected filter.")}</p>
                  <Button variant="outline" size="sm" onClick={() => setStatusFilter("all")}>
                    {t("Show all workers")}
                  </Button>
                </div>
              ) : workers.length === 0 && role === "operator" ? (
                t("No accommodations or workers assigned yet. Please contact your company owner.")
              ) : (
                t("No workers for this date.")
              )}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5 md:grid-cols-5 lg:grid-cols-6">
              {shown.map((w) => {
                const m = markOf(w.id);
                const isMutating = mark.isPending && mark.variables?.workerId === w.id;
                const workerDue = due[w.id] ?? 0;
                const entry = dailyPayments.data?.entriesByWorker[w.id];
                const paymentInfo = dailyPayments.data?.paymentsByWorker[w.id];
                const hasPaymentOnDate = Boolean((paymentInfo?.totalPaid ?? 0) > 0);

                const paymentStatus = computeDayPaymentStatus({
                  mark: m,
                  outstanding: workerDue,
                  hasPaymentOnDate,
                  entryAmount: entry?.amount,
                  allocatedAmount: entry?.allocated,
                });

                const chipInfo = computeTilePaymentChip({
                  paymentStatus,
                  workerDue,
                  totalPaid: paymentInfo?.totalPaid ?? 0,
                  entryAmount: entry?.amount,
                  allocatedAmount: entry?.allocated,
                });

                const isPaid = chipInfo.status === "paid";
                const isPartial = chipInfo.status === "partial";
                const isNoDues = chipInfo.status === "no_dues";

                const chipText =
                  chipInfo.labelType === "paid"
                    ? chipInfo.amount > 0
                      ? `${t("Paid")} ${formatINR(chipInfo.amount)}`
                      : t("Paid")
                    : chipInfo.labelType === "due"
                      ? `${t("Due")} ${formatINR(chipInfo.amount)}`
                      : t("No dues");

                const paymentTitle = isPaid
                  ? `${t("Paid")} · ${hasPaymentOnDate ? formatINR(paymentInfo?.totalPaid ?? 0) : t("No dues")}`
                  : isPartial
                    ? `${t("Partially paid")} · ${formatINR(workerDue)} ${t("due")}`
                    : workerDue > 0
                      ? `${t("Not paid")} · ${formatINR(workerDue)} ${t("due")}`
                      : t("No dues");
                const paymentAriaLabel = `${w.full_name}: ${chipText}`;

                return (
                  <div
                    key={w.id}
                    role="button"
                    tabIndex={editable && !isMutating ? 0 : undefined}
                    aria-disabled={!editable || isMutating}
                    onClick={() => handleTileTap(w.id)}
                    onKeyDown={(e) => {
                      if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
                        e.preventDefault();
                        handleTileTap(w.id);
                      }
                    }}
                    aria-label={`${w.full_name}: ${t(LABEL[m])}`}
                    className={cn(
                      "group relative isolate flex flex-col items-center justify-between rounded-xl border-2 p-2 sm:p-2.5 text-center transition-all select-none touch-pan-y touch-manipulation min-h-[104px] sm:min-h-[112px]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      (!editable || isMutating) && "pointer-events-none opacity-60",
                      editable && !isMutating && "cursor-pointer active:scale-[0.97]",
                      m === "worked" && "border-primary bg-primary/5 hover:bg-primary/10",
                      m === "not_worked" &&
                        "border-destructive bg-destructive/5 hover:bg-destructive/10",
                      m === "pending" &&
                        "border-border/80 bg-card hover:border-muted-foreground/30 hover:bg-accent/30",
                    )}
                  >
                    <div className="absolute right-1.5 top-1.5 pointer-events-none">
                      {m === "worked" && (
                        <span className="flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                          <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3 stroke-[3]" />
                        </span>
                      )}
                      {m === "not_worked" && (
                        <span className="flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-sm">
                          <X className="h-2.5 w-2.5 sm:h-3 sm:w-3 stroke-[3]" />
                        </span>
                      )}
                      {m === "pending" && (
                        <span className="flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground/40">
                          <Circle className="h-1.5 w-1.5 sm:h-2 sm:w-2 fill-current" />
                        </span>
                      )}
                    </div>

                    <WorkerAvatar
                      name={w.full_name}
                      url={w.photo_path ? photos.data?.[w.photo_path] : null}
                      size="sm"
                    />

                    <div className="mt-1 w-full min-w-0">
                      <div
                        className="truncate text-xs font-semibold text-foreground sm:text-sm capitalize"
                        title={w.full_name}
                      >
                        {w.full_name}
                      </div>
                      <div className="truncate text-[10px] text-muted-foreground sm:text-xs">
                        {w.worker_code}
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label={paymentAriaLabel}
                      title={paymentTitle}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (canRecordPayment(role) && workerDue > 0) {
                          setCollectFor(w.id);
                        } else if (paymentInfo?.latestPaymentId) {
                          toast.info(`${w.full_name}: ${t("Paid on this date")}`, {
                            action: {
                              label: t("Receipt"),
                              onClick: () =>
                                navigate({
                                  to: "/app/receipts/$paymentId",
                                  params: { paymentId: paymentInfo.latestPaymentId! },
                                }),
                            },
                          });
                        } else if (workerDue > 0) {
                          toast.info(`${w.full_name}: ${formatINR(workerDue)} ${t("due")}`);
                        } else {
                          toast.info(`${w.full_name}: ${t("No dues")}`);
                        }
                      }}
                      className={cn(
                        "mt-1.5 inline-flex max-w-full shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-[10px] sm:text-xs font-semibold shadow-xs transition-transform active:scale-95 touch-manipulation truncate",
                        isPaid && "bg-primary text-primary-foreground hover:bg-primary/90",
                        isPartial && "bg-amber-500 text-white hover:bg-amber-600",
                        !isPaid &&
                          !isPartial &&
                          workerDue > 0 &&
                          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
                        isNoDues &&
                          workerDue <= 0 &&
                          "bg-muted text-muted-foreground border border-border/80 hover:bg-muted/80",
                      )}
                    >
                      <span className="truncate">{chipText}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Dialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("Change attendance")}: {ask?.name} · {ask ? t(LABEL[ask.status]) : ""} ·{" "}
              {formatDate(date)}?
            </DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder={t("Reason for the correction")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsk(null)}>
              {t("Cancel")}
            </Button>
            <Button
              disabled={!reason.trim() || mark.isPending}
              onClick={() => {
                if (ask) mark.mutate({ ...ask, reason }, { onSuccess: () => setAsk(null) });
              }}
            >
              {t("Save correction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={bulkTarget !== null} onOpenChange={(open) => !open && setBulkTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {bulkTarget === "not_worked"
                ? t("Mark all pending as not worked?")
                : t("Mark all pending as worked?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {bulkTarget === "not_worked"
                ? `${sum.pending} ${t("pending workers will be marked as Not worked for")} ${formatDate(date)}.`
                : `${sum.pending} ${t("pending workers will be marked as Worked for")} ${formatDate(date)}. ${t("Daily commission will be added automatically.")}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulk.isPending}>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={bulk.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (bulkTarget) {
                  bulk.mutate(bulkTarget, {
                    onSettled: () => setBulkTarget(null),
                  });
                }
              }}
              className={
                bulkTarget === "not_worked"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
            >
              {bulk.isPending ? t("Saving…") : t("Confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {view === "tile" &&
        tileWorkerId &&
        (() => {
          const w = workers.find((x) => x.id === tileWorkerId);
          if (!w) return null;
          const accName = w.accommodation_id
            ? availableAccommodations.find((a) => a.id === w.accommodation_id)?.name
            : null;
          const entry = dailyPayments.data?.entriesByWorker[w.id];
          const paymentInfo = dailyPayments.data?.paymentsByWorker[w.id];
          const workerDue = Math.max(0, due[w.id] ?? 0);
          const dayDue = entry
            ? Math.min(workerDue, Math.max(0, entry.amount - entry.allocated))
            : 0;
          return (
            <TileActionDialog
              key={`${w.id}-${date}`}
              open
              onOpenChange={(open) => !open && setTileWorkerId(null)}
              worker={w}
              photoUrl={w.photo_path ? (photos.data?.[w.photo_path] ?? null) : null}
              accommodationName={accName}
              date={date}
              today={today}
              dateLabel={formatDate(date)}
              mark={markOf(w.id)}
              due={workerDue}
              dayDue={dayDue}
              dailyRate={dailyRateByWorker[w.id] ?? 0}
              canCollect={canRecordPayment(role)}
              latestPaymentId={paymentInfo?.latestPaymentId}
              paidOnDate={paymentInfo?.totalPaid ?? 0}
              isSaving={saveTileAction.isPending}
              recentMarks={attWindow.data?.byWorkerDate[w.id] ?? {}}
              calendarWorker={w}
              accommodations={availableAccommodations}
              onJumpToDate={(targetDate) => {
                if (canEditDate(role, targetDate, today) || targetDate <= today) {
                  handleDateChange(targetDate);
                }
              }}
              onSave={(payload) => {
                saveTileAction.mutate({
                  workerId: w.id,
                  status: payload.status,
                  reason: payload.reason,
                  collectAmount: payload.collectAmount,
                });
              }}
              onCollectOther={(payload) => {
                void handleTileCollectOther(w.id, payload);
              }}
              onViewReceipt={(paymentId) => {
                setTileWorkerId(null);
                void navigate({
                  to: "/app/receipts/$paymentId",
                  params: { paymentId },
                });
              }}
            />
          );
        })()}

      {collectFor &&
        (() => {
          const w = workers.find((x) => x.id === collectFor);
          if (!w) return null;
          return (
            <QuickCollectSheet
              worker={w}
              due={due[w.id] ?? 0}
              attendanceDate={date}
              onClose={() => setCollectFor(null)}
            />
          );
        })()}

      {/* Mobile Sticky Floating Bulk Action Bar */}
      {editable && sum.pending > 0 && (
        <div className="fixed bottom-20 inset-x-4 z-40 sm:hidden flex items-center justify-between gap-2 rounded-2xl border bg-background/95 p-2.5 shadow-xl backdrop-blur-md">
          <div className="px-1 text-xs">
            <span className="font-bold text-amber-600 dark:text-amber-400">{sum.pending}</span>{" "}
            <span className="text-muted-foreground">{t("pending marks")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              className="h-8 px-2.5 text-xs font-semibold shadow-xs cursor-pointer gap-1"
              disabled={bulk.isPending}
              onClick={() => setBulkTarget("worked")}
            >
              <Check className="h-3.5 w-3.5" />
              <span>{t("All Worked")}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 px-2 text-xs font-semibold cursor-pointer"
              disabled={bulk.isPending}
              onClick={() => setBulkTarget("not_worked")}
            >
              <span>{t("All Absent")}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  className,
  active = false,
  activeTone,
  onClick,
}: {
  label: string;
  value: string | number;
  className?: string;
  active?: boolean;
  activeTone?: "worked" | "not_worked" | "pending" | "earned" | "collected";
  onClick?: () => void;
}) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={`${t("Filter by")} ${t(label)}`}
      className={cn(
        "group relative flex flex-col items-center justify-center rounded-lg p-1.5 transition-all cursor-pointer select-none",
        "hover:bg-muted/70 active:scale-[0.97]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active && "shadow-xs ring-2 ring-offset-1 font-semibold",
        active && activeTone === "worked" && "bg-primary/15 ring-primary text-primary",
        active && activeTone === "not_worked" && "bg-destructive/15 ring-destructive text-destructive",
        active && activeTone === "pending" && "bg-muted ring-foreground/40 text-foreground",
        active && activeTone === "earned" && "bg-primary/15 ring-primary text-primary",
        active && activeTone === "collected" && "bg-primary/15 ring-primary text-primary",
      )}
    >
      <div className={cn("text-lg font-bold leading-tight", className)}>{value}</div>
      <div
        className={cn(
          "text-[11px] text-muted-foreground group-hover:text-foreground transition-colors",
          active && "text-foreground font-semibold",
        )}
      >
        {t(label)}
      </div>
    </button>
  );
}

function MarkBtn({
  label,
  active,
  tone,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  tone: "worked" | "not";
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const t = useT();
  return (
    <Button
      variant="outline"
      size="icon"
      type="button"
      aria-label={t(label)}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-md border transition-colors disabled:opacity-50",
        active && tone === "worked" && "border-primary bg-primary text-primary-foreground",
        active && tone === "not" && "border-destructive bg-destructive text-destructive-foreground",
        !active && "bg-background text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </Button>
  );
}

type QuickCollectWorker = { id: string; full_name: string; worker_code: string };

function QuickCollectSheet({
  worker,
  due,
  attendanceDate,
  onClose,
}: {
  worker: QuickCollectWorker;
  due: number;
  attendanceDate?: string;
  onClose: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const navigate = useNavigate({ from: Route.fullPath });
  const days = useQuery(unpaidDaysQuery(worker.id));
  const [amount, setAmount] = useState<number | null>(null);

  const { amt, selectedIds, unpaidDays, handleToggleDay, handleAmountChange } = useDaySelection({
    days: days.data,
    mode: "today",
    totalDue: Math.max(0, due),
    targetDate: attendanceDate,
    onAmountChange: setAmount,
  });

  const pay = useMutation({
    mutationFn: async (v: AmountValues) => {
      const { data, error } = await supabase.rpc("record_payment", {
        _worker: worker.id,
        _amount: v.amount,
        _paid_on: v.date,
        _method: v.method,
        _reference: v.text,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (id) => {
      invalidateMoney(qc);
      toast.success(t("Payment saved"), {
        action: {
          label: t("Receipt"),
          onClick: () => navigate({ to: "/app/receipts/$paymentId", params: { paymentId: id } }),
        },
      });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t("Collect from")} <span className="capitalize">{worker.full_name}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="rounded-lg border bg-muted/40 px-4 py-3">
          <div className="text-xs text-muted-foreground">{t("Due now")}</div>
          <div className="text-2xl font-bold">{formatINR(Math.max(0, due))}</div>
          <div className="text-xs text-muted-foreground">{worker.worker_code}</div>
        </div>

        <AmountForm
          submitLabel="Save payment"
          maximum={Math.max(0, due)}
          busy={pay.isPending}
          amountValue={amt}
          onAmountValueChange={handleAmountChange}
          dayCards={
            <DaySelectionCards
              days={unpaidDays}
              selectedIds={selectedIds}
              onToggleDay={handleToggleDay}
            />
          }
          onSubmit={(v) => pay.mutate(v)}
        />
      </DialogContent>
    </Dialog>
  );
}

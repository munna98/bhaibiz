import { useT } from "@/lib/i18n";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Home, Search, Wallet } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { myMembershipsQuery, myProfileQuery, pickActive } from "@/lib/company";
import {
  accommodationsQuery,
  filterAccommodationsForRole,
  operatorAccommodationsQuery,
} from "@/lib/accommodations";
import { formatINR, photosQuery, workersQuery } from "@/lib/workers";
import { balancesQuery, canRecordPayment, invalidateMoney, unpaidDaysQuery } from "@/lib/money";
import {
  currentPeriod,
  invalidateRent,
  recentPeriods,
  recordRentPayment,
  workerRentBalancesQuery,
} from "@/lib/rent";
import { useActiveMembership } from "../app";
import { WorkerAvatar } from "@/components/workers/WorkerFields";
import { AmountForm } from "@/components/money/AmountForm";
import { DaySelectionCards } from "@/components/money/DaySelectionCards";
import { useDaySelection } from "@/components/money/useDaySelection";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/app/collect")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Collect — BhaiBiz" },
      { name: "description", content: "Record a commission payment and issue a receipt." },
      { property: "og:title", content: "Collect — BhaiBiz" },
      { property: "og:description", content: "Record a commission payment and issue a receipt." },
    ],
  }),
  loader: async ({ context }) => {
    const a = pickActive(await context.queryClient.ensureQueryData(myMembershipsQuery()));
    if (a) {
      const promises: Promise<unknown>[] = [
        context.queryClient.ensureQueryData(workersQuery(a.company_id)),
        context.queryClient.ensureQueryData(balancesQuery(a.company_id)),
        context.queryClient.ensureQueryData(workerRentBalancesQuery(a.company_id)),
        context.queryClient.ensureQueryData(accommodationsQuery(a.company_id)),
      ];
      if (a.role === "operator") {
        const profile = await context.queryClient.ensureQueryData(myProfileQuery());
        if (profile?.id) {
          promises.push(
            context.queryClient.ensureQueryData(
              operatorAccommodationsQuery(a.company_id, profile.id),
            ),
          );
        }
      }
      await Promise.all(promises);
    }
  },
  component: CollectPage,
});

const ACC_STORAGE_KEY = "bhaibiz.collect-acc";
const MODE_STORAGE_KEY = "bhaibiz.collect-mode";

type CollectMode = "commission" | "rent";

function getInitialAccFilter(companyId: string): string {
  if (typeof window === "undefined") return "all";
  try {
    return window.localStorage.getItem(`${ACC_STORAGE_KEY}.${companyId}`) || "all";
  } catch {
    return "all";
  }
}

function saveAccFilter(companyId: string, value: string) {
  try {
    if (value === "all") {
      window.localStorage.removeItem(`${ACC_STORAGE_KEY}.${companyId}`);
    } else {
      window.localStorage.setItem(`${ACC_STORAGE_KEY}.${companyId}`, value);
    }
  } catch {
    // ignore storage errors
  }
}

function getInitialMode(companyId: string): CollectMode {
  if (typeof window === "undefined") return "commission";
  try {
    return window.localStorage.getItem(`${MODE_STORAGE_KEY}.${companyId}`) === "rent"
      ? "rent"
      : "commission";
  } catch {
    return "commission";
  }
}

function saveCollectMode(companyId: string, mode: CollectMode) {
  try {
    window.localStorage.setItem(`${MODE_STORAGE_KEY}.${companyId}`, mode);
  } catch {
    // ignore storage errors
  }
}

function CollectPage() {
  const t = useT();
  const { active } = useActiveMembership();
  const cid = active.company_id;
  const role = active.role;
  const isOperator = role === "operator";
  const { data: workers } = useSuspenseQuery(workersQuery(cid));
  const { data: balances } = useSuspenseQuery(balancesQuery(cid));
  const { data: rentBalances } = useQuery(workerRentBalancesQuery(cid));
  const accs = useQuery(accommodationsQuery(cid));
  const { data: profile } = useQuery({
    ...myProfileQuery(),
    enabled: isOperator,
  });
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

  const accMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of availableAccommodations) m.set(a.id, a.name);
    return m;
  }, [availableAccommodations]);

  const paths = useMemo(
    () => workers.map((w) => w.photo_path).filter((p): p is string => !!p),
    [workers],
  );
  const photos = useQuery(photosQuery(cid, paths));

  const [mode, setMode] = useState<CollectMode>(() => getInitialMode(cid));
  const [q, setQ] = useState("");
  const [accFilter, setAccFilter] = useState<string>(() => getInitialAccFilter(cid));
  const [sel, setSel] = useState<string | null>(null);
  const prevCidRef = useRef(cid);

  useEffect(() => {
    if (prevCidRef.current !== cid) {
      prevCidRef.current = cid;
      setMode(getInitialMode(cid));
      setAccFilter(getInitialAccFilter(cid));
      setSel(null);
    }
  }, [cid]);

  const handleModeChange = (nextMode: CollectMode) => {
    setMode(nextMode);
    setSel(null);
    saveCollectMode(cid, nextMode);
  };

  const handleAccFilterChange = (val: string) => {
    setAccFilter(val);
    saveAccFilter(cid, val);
  };

  useEffect(() => {
    const accsLoaded = accs.isSuccess && (!isOperator || !profile?.id || opAccs.isSuccess);
    if (!accsLoaded) return;
    if (
      accFilter !== "all" &&
      !availableAccommodations.some((a) => a.id === accFilter)
    ) {
      setAccFilter("all");
      saveAccFilter(cid, "all");
    }
  }, [accs.isSuccess, isOperator, profile?.id, opAccs.isSuccess, availableAccommodations, accFilter, cid]);

  const commissionDue = useMemo(
    () => Object.fromEntries(balances.map((b) => [b.worker_id, b.outstanding])),
    [balances],
  );

  const rentDue = useMemo(
    () =>
      Object.fromEntries(
        (rentBalances ?? []).map((b) => [b.worker_id ?? "", Number(b.rent_due_paise ?? 0)]),
      ),
    [rentBalances],
  );

  const activeDue = mode === "commission" ? commissionDue : rentDue;

  const accFilteredWorkers = useMemo(() => {
    if (accFilter === "all") return workers;
    return workers.filter((w) => w.accommodation_id === accFilter);
  }, [workers, accFilter]);

  const s = q.trim().toLowerCase();
  const list = useMemo(
    () =>
      accFilteredWorkers
        .filter(
          (w) =>
            !s ||
            w.full_name.toLowerCase().includes(s) ||
            w.worker_code.toLowerCase().includes(s) ||
            w.mobile.includes(s),
        )
        .filter((w) => s || (activeDue[w.id] ?? 0) > 0 || (mode === "rent" && (w.monthly_rent_paise ?? 0) > 0))
        .sort((a, b) => (activeDue[b.id] ?? 0) - (activeDue[a.id] ?? 0)),
    [accFilteredWorkers, s, activeDue, mode],
  );

  const totalDuePaise = useMemo(
    () => list.reduce((acc, w) => acc + Math.max(0, activeDue[w.id] ?? 0), 0),
    [list, activeDue],
  );
  const workersWithDueCount = useMemo(
    () => list.filter((w) => (activeDue[w.id] ?? 0) > 0).length,
    [list, activeDue],
  );

  if (!canRecordPayment(active.role))
    return <p className="text-muted-foreground">{t("Your role can't record payments.")}</p>;

  const worker = workers.find((w) => w.id === sel);
  if (worker) {
    const photoUrl = worker.photo_path ? (photos.data?.[worker.photo_path] ?? null) : null;
    if (mode === "rent") {
      return (
        <CollectRentFor
          worker={worker}
          due={rentDue[worker.id] ?? 0}
          monthlyRent={worker.monthly_rent_paise ?? 0}
          photoUrl={photoUrl}
          onBack={() => setSel(null)}
        />
      );
    }
    return (
      <CollectFor
        worker={worker}
        due={commissionDue[worker.id] ?? 0}
        photoUrl={photoUrl}
        onBack={() => setSel(null)}
      />
    );
  }

  return (
    <div className="mx-auto max-w-2xl pb-12 sm:pb-6">
      <h1 className="text-2xl font-bold">{t("Collect")}</h1>

      {/* Mode Switcher */}
      <div className="mt-4 flex rounded-xl bg-muted/80 p-1 text-sm shadow-2xs">
        <button
          type="button"
          className={cn(
            "flex items-center justify-center gap-2 flex-1 rounded-lg py-2 font-semibold transition-all cursor-pointer",
            mode === "commission"
              ? "bg-background text-foreground shadow-xs ring-1 ring-border/50"
              : "text-muted-foreground hover:text-foreground",
          )}
          onClick={() => handleModeChange("commission")}
        >
          <Wallet className="h-4 w-4 text-primary" />
          <span>{t("Commission")}</span>
        </button>
        <button
          type="button"
          className={cn(
            "flex items-center justify-center gap-2 flex-1 rounded-lg py-2 font-semibold transition-all cursor-pointer",
            mode === "rent"
              ? "bg-background text-foreground shadow-xs ring-1 ring-border/50"
              : "text-muted-foreground hover:text-foreground",
          )}
          onClick={() => handleModeChange("rent")}
        >
          <Home className="h-4 w-4 text-primary" />
          <span>{t("Room rent")}</span>
        </button>
      </div>

      {/* Summary Banner Card */}
      <div className="mt-3 rounded-2xl border border-primary/20 bg-gradient-to-br from-card via-card to-primary/[0.04] p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {mode === "commission" ? t("Total Outstanding Dues") : t("Total Room Rent Dues")}
            </div>
            <div className="text-2xl font-extrabold tracking-tight text-primary mt-0.5">
              {formatINR(totalDuePaise)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-muted-foreground">{t("Workers with Dues")}</div>
            <div className="text-base font-bold text-foreground">
              {workersWithDueCount} / {accFilteredWorkers.length}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("Search name, ID or mobile")}
            aria-label={t("Search name, ID or mobile")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-9"
          />
        </div>
        {availableAccommodations.length > 0 && (
          <div className="hidden sm:block sm:w-52">
            <Select value={accFilter} onValueChange={handleAccFilterChange}>
              <SelectTrigger className="w-full" aria-label={t("Accommodation")}>
                <SelectValue placeholder={t("All accommodations")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("All accommodations")}</SelectItem>
                {availableAccommodations.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    <span className="capitalize">{a.name}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {availableAccommodations.length > 0 && (
        <div className="mt-2.5 flex sm:hidden items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-1 px-0.5 -mx-1">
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

      {!s && (
        <p className="mt-3 text-xs text-muted-foreground">
          {mode === "commission"
            ? t("Workers with money due, highest first.")
            : t("Workers with room rent due, highest first.")}
        </p>
      )}
      <ul className="mt-2 divide-y rounded-xl border bg-card">
        {list.length === 0 && (
          <li className="p-6 text-center text-sm text-muted-foreground">
            <div>
              {s ? t("No match.") : mode === "commission" ? t("Nobody owes anything right now.") : t("No workers have rent due right now.")}
            </div>
            {accFilter !== "all" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => handleAccFilterChange("all")}
              >
                {t("Show all workers")}
              </Button>
            )}
          </li>
        )}
        {list.map((w) => {
          const accName = w.accommodation_id ? accMap.get(w.accommodation_id) : null;
          return (
            <li key={w.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition-colors hover:bg-muted/40 cursor-pointer"
                onClick={() => setSel(w.id)}
              >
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
                    {w.status === "inactive" && (
                      <Badge variant="destructive" className="text-[9px] uppercase shrink-0">
                        {t("inactive")}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
                    {w.mobile && <span>{w.mobile}</span>}
                    {mode === "rent" && (w.monthly_rent_paise ?? 0) > 0 && (
                      <>
                        <span>·</span>
                        <span>{formatINR(w.monthly_rent_paise)}/mo</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-bold text-primary">
                    {formatINR(Math.max(0, activeDue[w.id] ?? 0))}
                  </div>
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase">
                    {t("Collect")} ➔
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CollectRentFor({
  worker,
  due,
  monthlyRent,
  photoUrl,
  onBack,
}: {
  worker: { id: string; full_name: string; worker_code: string };
  due: number;
  monthlyRent: number;
  photoUrl?: string | null | undefined;
  onBack: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [period, setPeriod] = useState(() => currentPeriod());
  const periods = recentPeriods(12);
  const initialAmount = due > 0 ? due : monthlyRent > 0 ? monthlyRent : 0;
  const [amountStr, setAmountStr] = useState(() => (initialAmount > 0 ? (initialAmount / 100).toString() : ""));

  const pay = useMutation({
    mutationFn: async (v: {
      amount: number;
      date: string;
      method: "cash" | "upi" | "bank" | "other";
      text: string;
    }) => {
      return await recordRentPayment({
        workerId: worker.id,
        period,
        amountPaise: v.amount,
        paidOn: v.date,
        method: v.method,
        reference: v.text,
      });
    },
    onSuccess: (id) => {
      invalidateRent(qc);
      toast.success(t("Rent payment recorded"));
      navigate({ to: "/app/receipts/rent/$rentPaymentId", params: { rentPaymentId: id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mx-auto max-w-md">
      <Button variant="ghost" size="sm" onClick={onBack}>
        <ArrowLeft className="mr-1 h-4 w-4" /> {t("Back")}
      </Button>
      <div className="mt-2 rounded-xl border bg-card p-4">
        <div className="flex items-center gap-3">
          <WorkerAvatar name={worker.full_name} url={photoUrl} size="md" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">
              <span className="capitalize">{worker.full_name}</span>{" "}
              <span className="text-sm font-normal text-muted-foreground">{worker.worker_code}</span>
            </div>
            <div className="mt-1 text-sm text-muted-foreground">{t("Rent due now")}</div>
            <div className="text-3xl font-bold">{formatINR(Math.max(0, due))}</div>
          </div>
        </div>
      </div>
      <div className="mt-4 space-y-4">
        <div className="space-y-1.5">
          <Label>{t("Rent month / period")}</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {periods.map((p) => (
                <SelectItem key={p.period} value={p.period}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <AmountForm
          submitLabel="Save rent payment"
          busy={pay.isPending}
          amountValue={amountStr}
          onAmountValueChange={(v) => {
            setAmountStr(v);
          }}
          onSubmit={(v) => pay.mutate(v)}
        />
      </div>
    </div>
  );
}

function CollectFor({
  worker,
  due,
  photoUrl,
  onBack,
}: {
  worker: { id: string; full_name: string; worker_code: string };
  due: number;
  photoUrl?: string | null | undefined;
  onBack: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const days = useQuery(unpaidDaysQuery(worker.id));
  const [amount, setAmount] = useState<number | null>(due > 0 ? due : null);
  const { amt, selectedIds, unpaidDays, handleToggleDay, handleAmountChange } = useDaySelection({
    days: days.data,
    mode: "total",
    totalDue: Math.max(0, due),
    onAmountChange: setAmount,
  });

  const pay = useMutation({
    mutationFn: async (v: {
      amount: number;
      date: string;
      method: "cash" | "upi" | "bank" | "other";
      text: string;
    }) => {
      const { data, error } = await supabase.rpc("record_payment", {
        _worker: worker.id,
        _amount: v.amount,
        _paid_on: v.date,
        _method: v.method,
        _reference: v.text,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (id) => {
      invalidateMoney(qc);
      toast.success(t("Payment saved"));
      navigate({ to: "/app/receipts/$paymentId", params: { paymentId: id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mx-auto max-w-md">
      <Button variant="ghost" size="sm" onClick={onBack}>
        <ArrowLeft className="mr-1 h-4 w-4" /> {t("Back")}
      </Button>
      <div className="mt-2 rounded-xl border bg-card p-4">
        <div className="flex items-center gap-3">
          <WorkerAvatar name={worker.full_name} url={photoUrl} size="md" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">
              <span className="capitalize">{worker.full_name}</span>{" "}
              <span className="text-sm font-normal text-muted-foreground">{worker.worker_code}</span>
            </div>
            <div className="mt-1 text-sm text-muted-foreground">{t("Due now")}</div>
            <div className="text-3xl font-bold">{formatINR(Math.max(0, due))}</div>
          </div>
        </div>
      </div>
      <div className="mt-4">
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
      </div>
    </div>
  );
}

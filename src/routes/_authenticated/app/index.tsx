import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { BarChart3, CalendarCheck, ChevronRight, HardHat, IndianRupee, Users } from "lucide-react";
import { companyStatusHistoryQuery, formatINR, todayISO, workersQuery } from "@/lib/workers";
import { formatDate } from "@/lib/dates";
import { attendanceOnQuery, addDays } from "@/lib/attendance";
import { balancesQuery, collectedOnQuery, totalOutstanding } from "@/lib/money";
import { useActiveMembership } from "../app";
import { myMembershipsQuery, pickActive } from "@/lib/company";
import { dashboardWindowQuery } from "@/lib/reports";
import { workerActiveOn } from "@/lib/report-data";
import { useLanguage } from "@/lib/i18n";
import { PageError, PageMissing } from "@/components/PageFeedback";

export const Route = createFileRoute("/_authenticated/app/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Dashboard — BhaiBiz" },
      { name: "description", content: "Today's attendance, commission due and collections." },
      { property: "og:title", content: "Dashboard — BhaiBiz" },
      { property: "og:description", content: "Today's attendance, commission due and collections." },
    ],
  }),
  loader: async ({ context }) => {
    const a = pickActive(await context.queryClient.ensureQueryData(myMembershipsQuery()));
    if (!a) return;
    const cid = a.company_id, today = todayISO(), yesterday = addDays(today, -1);
    await Promise.all([
      context.queryClient.ensureQueryData(workersQuery(cid)),
      context.queryClient.ensureQueryData(attendanceOnQuery(cid, today)),
      context.queryClient.ensureQueryData(attendanceOnQuery(cid, yesterday)),
      context.queryClient.ensureQueryData(balancesQuery(cid)),
      context.queryClient.ensureQueryData(collectedOnQuery(cid, today)),
      context.queryClient.ensureQueryData(collectedOnQuery(cid, yesterday)),
      context.queryClient.ensureQueryData(companyStatusHistoryQuery(cid)),
      context.queryClient.ensureQueryData(dashboardWindowQuery(cid, today)),
    ]);
  },
  component: Dashboard, errorComponent: PageError, notFoundComponent: PageMissing,
});

function Dashboard() {
  const { active } = useActiveMembership();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const [view, setView] = useState<"today" | "yesterday">("today");

  const today = todayISO();
  const yesterday = addDays(today, -1);
  const selectedDate = view === "today" ? today : yesterday;

  const workers = useSuspenseQuery(workersQuery(active.company_id));
  const attToday = useSuspenseQuery(attendanceOnQuery(active.company_id, today));
  const attYesterday = useSuspenseQuery(attendanceOnQuery(active.company_id, yesterday));
  const bal = useSuspenseQuery(balancesQuery(active.company_id));
  const collToday = useSuspenseQuery(collectedOnQuery(active.company_id, today));
  const collYesterday = useSuspenseQuery(collectedOnQuery(active.company_id, yesterday));
  const { data: statusHistory } = useSuspenseQuery(companyStatusHistoryQuery(active.company_id));
  const { data: windowData } = useSuspenseQuery(dashboardWindowQuery(active.company_id, today));

  const att = view === "today" ? attToday : attYesterday;
  const coll = view === "today" ? collToday : collYesterday;

  const isOperator = active.role === "operator";
  const workerIds = useMemo(() => new Set((workers.data ?? []).map((w) => w.id)), [workers.data]);
  const activeCount = workers.data?.filter((w) => w.status === "active").length;
  const inactiveCount = workers.data?.filter((w) => w.status === "inactive").length;
  const workedCount = workers.data?.filter((w) => att.data.byWorker[w.id] === "worked").length;
  const notWorkedCount = workers.data?.filter((w) => att.data.byWorker[w.id] === "not_worked").length;
  const pendingCount =
    workers.data && att.data
      ? workers.data.filter((w) => workerActiveOn(w, selectedDate, statusHistory) && !att.data.byWorker[w.id]).length
      : undefined;

  const scopedBalances = bal.data?.filter((b) => workerIds.has(b.worker_id)) ?? [];
  const scopedCollected = windowData.payments
    .filter((p) => p.paid_on === selectedDate && !p.voided_at && workerIds.has(p.worker_id))
    .reduce((sum, p) => sum + p.amount_paise, 0);
  const scopedEarned = windowData.commission
    .filter((c) => c.work_date === selectedDate && workerIds.has(c.worker_id))
    .reduce((sum, c) => sum + c.amount_paise, 0);

  const earnedAmount = isOperator ? scopedEarned : (att.data?.earned ?? 0);
  const collectedAmount = isOperator ? scopedCollected : (coll.data ?? 0);
  const outstandingAmount = Math.max(0, earnedAmount - collectedAmount);

  const baseCards: { label: string; value: string | number | undefined; show?: boolean }[] = [
    { label: "Active workers", value: activeCount },
    { label: "Inactive workers", value: inactiveCount },
    { label: view === "today" ? "Worked today" : "Worked yesterday", value: workedCount },
    { label: view === "today" ? "Not worked today" : "Not worked yesterday", value: notWorkedCount },
    { label: view === "today" ? "Pending today" : "Pending yesterday", value: pendingCount },
    {
      label: view === "today" ? "Commission earned today" : "Commission earned yesterday",
      value: att.data ? formatINR(earnedAmount) : undefined,
    },
    {
      label: view === "today" ? "Collected today" : "Collected yesterday",
      value: formatINR(collectedAmount),
    },
    {
      label: view === "today" ? "Outstanding today" : "Outstanding yesterday",
      value: att.data ? formatINR(outstandingAmount) : undefined,
    },
    {
      label: "Total outstanding",
      value: formatINR(totalOutstanding(isOperator ? scopedBalances : (bal.data ?? []))),
    },
    {
      label: "Advance balance",
      value: formatINR(
        (bal.data ?? [])
          .filter((b) => b.status === "active" && (!isOperator || workerIds.has(b.worker_id)))
          .reduce((sum, b) => sum + b.advance, 0)
      ),
      show: !isOperator,
    },
  ];

  const cards = baseCards.filter((c) => c.show !== false);

  const trend = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const date = addDays(today, -i);
        return {
          date,
          earned: windowData.commission
            .filter((c) => c.work_date === date && (!isOperator || workerIds.has(c.worker_id)))
            .reduce((sum, c) => sum + c.amount_paise, 0),
          collected: windowData.payments
            .filter((p) => p.paid_on === date && !p.voided_at && (!isOperator || workerIds.has(p.worker_id)))
            .reduce((sum, p) => sum + p.amount_paise, 0),
        };
      }),
    [today, windowData, isOperator, workerIds],
  );

  return (
    <div className="mx-auto max-w-5xl pb-24 sm:pb-8">
      {/* Header and Day Toggle */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate max-w-[200px] sm:max-w-none">
            {active.company_name || active.company.name}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground capitalize">
            {new Date(selectedDate + "T00:00:00+05:30").toLocaleDateString(language === "ml" ? "ml-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long" })}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1 rounded-xl border bg-muted/60 p-1">
          <button
            onClick={() => setView("yesterday")}
            className={`rounded-lg px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-medium transition-colors ${view === "yesterday" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t("Yesterday")}
          </button>
          <button
            onClick={() => setView("today")}
            className={`rounded-lg px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-medium transition-colors ${view === "today" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t("Today")}
          </button>
        </div>
      </div>

      {/* Quick Launch Action Tiles (Mobile & Desktop) */}
      <div className="mt-4 grid grid-cols-4 gap-2 sm:gap-3">
        <Link
          to="/app/attendance"
          className="flex flex-col items-center justify-center rounded-2xl border bg-card p-2.5 sm:p-3 text-center shadow-[var(--shadow-soft)] hover:bg-muted/40 transition-colors group active:scale-95"
        >
          <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
            <CalendarCheck className="h-5 w-5" />
          </div>
          <span className="mt-1.5 text-xs font-semibold text-foreground truncate w-full">{t("Attendance")}</span>
          <span className="text-[10px] text-muted-foreground hidden sm:block">{workedCount ?? 0} {t("worked")}</span>
        </Link>

        <Link
          to="/app/collect"
          className="flex flex-col items-center justify-center rounded-2xl border bg-card p-2.5 sm:p-3 text-center shadow-[var(--shadow-soft)] hover:bg-muted/40 transition-colors group active:scale-95"
        >
          <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
            <IndianRupee className="h-5 w-5" />
          </div>
          <span className="mt-1.5 text-xs font-semibold text-foreground truncate w-full">{t("Collect")}</span>
          <span className="text-[10px] text-muted-foreground hidden sm:block">{formatINR(collectedAmount)}</span>
        </Link>

        <Link
          to={isOperator ? "/app/attendance" : "/app/workers"}
          className="flex flex-col items-center justify-center rounded-2xl border bg-card p-2.5 sm:p-3 text-center shadow-[var(--shadow-soft)] hover:bg-muted/40 transition-colors group active:scale-95"
        >
          <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 group-hover:bg-amber-600 group-hover:text-white transition-colors">
            {isOperator ? <HardHat className="h-5 w-5" /> : <Users className="h-5 w-5" />}
          </div>
          <span className="mt-1.5 text-xs font-semibold text-foreground truncate w-full">{isOperator ? t("Muster") : t("Workers")}</span>
          <span className="text-[10px] text-muted-foreground hidden sm:block">{activeCount ?? 0} {t("active")}</span>
        </Link>

        <Link
          to="/app/reports"
          search={{ kind: "outstanding" }}
          className="flex flex-col items-center justify-center rounded-2xl border bg-card p-2.5 sm:p-3 text-center shadow-[var(--shadow-soft)] hover:bg-muted/40 transition-colors group active:scale-95"
        >
          <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 group-hover:bg-purple-600 group-hover:text-white transition-colors">
            <BarChart3 className="h-5 w-5" />
          </div>
          <span className="mt-1.5 text-xs font-semibold text-foreground truncate w-full">{t("Reports")}</span>
          <span className="text-[10px] text-muted-foreground hidden sm:block">{t("Passbook")}</span>
        </Link>
      </div>

      {/* Pending Attendance Alert Banner */}
      {pendingCount && view === "today" ? (
        <Link
          to="/app/attendance"
          className="mt-3.5 flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-sm font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-500/15 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/25 text-xs font-bold text-amber-800 dark:text-amber-200">
              {pendingCount}
            </span>
            <span className="text-xs sm:text-sm font-semibold">{t("Attendance pending today")}</span>
          </div>
          <span className="inline-flex items-center text-xs font-semibold text-amber-700 dark:text-amber-300">
            {t("Mark now")} <ChevronRight className="ml-1 h-3.5 w-3.5" />
          </span>
        </Link>
      ) : null}

      {/* Stat Cards Grid */}
      <div className="mt-4 sm:mt-5 grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border bg-card p-3.5 sm:p-4 shadow-[var(--shadow-soft)]">
            <div className="text-[11px] sm:text-xs text-muted-foreground leading-tight">{t(c.label)}</div>
            <div className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight text-foreground">{c.value ?? "—"}</div>
          </div>
        ))}
      </div>

      {/* Last 7 Days History Section */}
      <section className="mt-6 sm:mt-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base sm:text-lg font-bold text-foreground">{t("Last 7 days")}</h2>
          <span className="text-xs text-muted-foreground">{t("Tap a day to view attendance")}</span>
        </div>

        {/* Mobile View: Passbook Day Cards */}
        <div className="space-y-2 sm:hidden">
          {trend.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => navigate({ to: "/app/attendance", search: { date: d.date } })}
              className={`w-full flex items-center justify-between rounded-xl border bg-card p-3 text-left shadow-[var(--shadow-soft)] transition-colors active:bg-muted/60 ${
                d.date === selectedDate ? "border-primary/50 bg-primary/5" : ""
              }`}
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-foreground">{formatDate(d.date)}</span>
                  {d.date === today ? (
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">{t("today")}</span>
                  ) : d.date === yesterday ? (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{t("yesterday")}</span>
                  ) : null}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {t("Earned")}: <span className="font-medium text-foreground">{formatINR(d.earned)}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">{t("Collected")}</div>
                  <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{formatINR(d.collected)}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
              </div>
            </button>
          ))}
        </div>

        {/* Desktop View: Table */}
        <div className="hidden sm:block overflow-hidden rounded-xl border bg-card shadow-[var(--shadow-soft)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40">
              <tr>
                <th className="py-3 px-4 font-semibold">{t("Date")}</th>
                <th className="py-3 px-4 font-semibold">{t("Earned")}</th>
                <th className="py-3 px-4 font-semibold">{t("Collected")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {trend.map((d) => (
                <tr
                  key={d.date}
                  onClick={() => navigate({ to: "/app/attendance", search: { date: d.date } })}
                  className={`cursor-pointer transition-colors hover:bg-muted/50 ${
                    d.date === selectedDate ? "bg-accent/20 font-medium" : ""
                  }`}
                >
                  <td className="py-3 px-4">
                    {formatDate(d.date)}
                    {d.date === today ? (
                      <span className="ml-1.5 text-xs font-semibold text-primary">{t("today")}</span>
                    ) : d.date === yesterday ? (
                      <span className="ml-1.5 text-xs text-muted-foreground">{t("yesterday")}</span>
                    ) : null}
                  </td>
                  <td className="py-3 px-4">{formatINR(d.earned)}</td>
                  <td className="py-3 px-4 font-medium text-emerald-600 dark:text-emerald-400">{formatINR(d.collected)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {workers.data?.length === 0 ? (
        isOperator ? (
          <div className="mt-6 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {t("No accommodations or workers assigned yet. Please contact your company owner.")}
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {t("No workers yet")} · <Link to="/app/workers" className="font-medium text-primary underline">{t("Add your first worker")}</Link>
          </div>
        )
      ) : null}
    </div>
  );
}

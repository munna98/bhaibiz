import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { workerAllAttendanceQuery } from "@/lib/attendance";
import { ledgerQuery } from "@/lib/money";
import { statusHistoryQuery, todayISO, type Worker } from "@/lib/workers";
import type { Accommodation } from "@/lib/accommodations";
import type { ReportData } from "@/lib/report-data";
import { AttendanceStreakView } from "@/components/reports/AttendanceStreakView";
import { Skeleton } from "@/components/ui/skeleton";

export function WorkerAttendanceTab({
  worker,
  accommodations = [],
  embedded = false,
  onJumpToDate,
}: {
  worker: Worker;
  accommodations?: Accommodation[];
  embedded?: boolean;
  onJumpToDate?: ((date: string) => void) | undefined;
}) {
  const today = todayISO();
  const [selectedMonth, setSelectedMonth] = useState(() => today.slice(0, 7));

  const attQuery = useQuery(workerAllAttendanceQuery(worker.id));
  const ledger = useQuery(ledgerQuery(worker.id));
  const statusHist = useQuery(statusHistoryQuery(worker.id));

  const { from, to } = useMemo(() => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const lastDay = y && m ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 30;
    return {
      from: `${selectedMonth}-01`,
      to: `${selectedMonth}-${String(lastDay).padStart(2, "0")}`,
    };
  }, [selectedMonth]);

  const accMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of accommodations) m.set(a.id, a.name);
    return m;
  }, [accommodations]);

  const reportData: ReportData = useMemo(
    () => ({
      workers: [
        {
          id: worker.id,
          full_name: worker.full_name,
          worker_code: worker.worker_code,
          status: worker.status,
          joining_date: worker.joining_date,
          opening_balance_paise: worker.opening_balance_paise ?? 0,
          monthly_rent_paise: worker.monthly_rent_paise ?? 0,
          accommodation_id: worker.accommodation_id ?? null,
        },
      ],
      attendance: attQuery.data ?? [],
      commission: (ledger.data?.commission ?? []).map((c) => ({
        id: c.id,
        worker_id: worker.id,
        work_date: c.work_date,
        amount_paise: c.amount_paise,
      })),
      payments: (ledger.data?.payments ?? []).map((p) => ({
        id: p.id,
        worker_id: worker.id,
        paid_on: p.paid_on,
        amount_paise: p.amount_paise,
        method: p.method,
        receipt_no: p.receipt_no,
        voided_at: p.voided_at ?? null,
      })),
      adjustments: (ledger.data?.adjustments ?? []).map((a) => ({
        id: a.id,
        worker_id: worker.id,
        on_date: a.on_date,
        amount_paise: a.amount_paise,
        kind: a.kind,
      })),
      advances: (ledger.data?.advances ?? []).map((a) => ({
        id: a.id,
        worker_id: worker.id,
        given_on: a.given_on,
        amount_paise: a.amount_paise,
      })),
      repayments: (ledger.data?.repayments ?? []).map((r) => ({
        id: r.id,
        worker_id: worker.id,
        paid_on: r.paid_on,
        amount_paise: r.amount_paise,
      })),
      history: (statusHist.data ?? []).map((h) => ({
        id: h.id,
        worker_id: worker.id,
        status: h.status,
        effective_date: h.effective_date,
        changed_at: h.changed_at,
      })),
    }),
    [worker, attQuery.data, ledger.data, statusHist.data],
  );

  if (attQuery.isLoading || ledger.isLoading || statusHist.isLoading) {
    return (
      <div className={embedded ? "space-y-3" : "mt-4 space-y-3"}>
        <Skeleton className="h-12 w-full rounded-lg" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className={embedded ? undefined : "mt-4"}>
      <AttendanceStreakView
        data={reportData}
        from={from}
        to={to}
        selectedMonth={selectedMonth}
        onMonthChange={setSelectedMonth}
        today={today}
        status="all"
        workerId={worker.id}
        accMap={accMap}
        singleWorker
        inlineInspection={embedded}
        onJumpToDate={onJumpToDate}
      />
    </div>
  );
}

import { useState, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { formatINR } from "@/lib/workers";
import { formatDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import type { ReportData, ReportWorker } from "@/lib/report-data";
import { computeWorkerRentBreakdown } from "@/lib/rent";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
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
  Home,
  Users,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Receipt,
  ArrowUpRight,
} from "lucide-react";

interface AccommodationRentViewProps {
  data: ReportData;
  to: string;
  status?: string;
  workerId?: string;
  accommodationId?: string;
  accMap: Map<string, string>;
  onlyDue?: boolean;
}

export type TenantRentInfo = {
  worker: ReportWorker;
  monthlyRentPaise: number;
  chargedPaise: number;
  collectedPaise: number;
  duePaise: number;
  recoveryRate: number;
  charges: NonNullable<ReportData["rentCharges"]>;
  payments: NonNullable<ReportData["rentPayments"]>;
};

export type FacilityRentGroup = {
  facilityId: string;
  facilityName: string;
  tenants: TenantRentInfo[];
  totalMonthlyPaise: number;
  totalChargedPaise: number;
  totalCollectedPaise: number;
  totalDuePaise: number;
  overallRecoveryRate: number;
};

export function AccommodationRentView({
  data,
  to,
  status = "active",
  workerId = "",
  accommodationId = "",
  accMap,
  onlyDue = false,
}: AccommodationRentViewProps) {
  const t = useT();
  const [selectedTenant, setSelectedTenant] = useState<TenantRentInfo | null>(null);

  const facilityGroups = useMemo(() => {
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

    const chargesByWorker = new Map<string, NonNullable<ReportData["rentCharges"]>>();
    for (const rc of data.rentCharges ?? []) {
      const list = chargesByWorker.get(rc.worker_id) ?? [];
      list.push(rc);
      chargesByWorker.set(rc.worker_id, list);
    }

    const paymentsByWorker = new Map<string, NonNullable<ReportData["rentPayments"]>>();
    for (const rp of data.rentPayments ?? []) {
      if (to && rp.paid_on > to) continue;
      const list = paymentsByWorker.get(rp.worker_id) ?? [];
      list.push(rp);
      paymentsByWorker.set(rp.worker_id, list);
    }

    const tenantMap = new Map<string, FacilityRentGroup>();

    for (const w of workers) {
      const monthlyRate = w.monthly_rent_paise ?? 0;
      const charges = chargesByWorker.get(w.id) ?? [];
      const payments = paymentsByWorker.get(w.id) ?? [];

      const { totalCharged, totalPaid, totalDue } = computeWorkerRentBreakdown({
        joiningDate: w.joining_date,
        monthlyRentPaise: monthlyRate,
        charges,
        payments,
        toDate: to,
      });

      if (onlyDue && totalDue <= 0) continue;

      const rate =
        totalCharged > 0 ? Math.min(100, Math.round((totalPaid / totalCharged) * 100)) : 100;

      const tenantInfo: TenantRentInfo = {
        worker: w,
        monthlyRentPaise: monthlyRate,
        chargedPaise: totalCharged,
        collectedPaise: totalPaid,
        duePaise: totalDue,
        recoveryRate: rate,
        charges,
        payments,
      };

      const fId = w.accommodation_id || "none";
      const fName = w.accommodation_id ? accMap.get(w.accommodation_id) ?? t("Accommodation") : t("No Accommodation");

      let grp = tenantMap.get(fId);
      if (!grp) {
        grp = {
          facilityId: fId,
          facilityName: fName,
          tenants: [],
          totalMonthlyPaise: 0,
          totalChargedPaise: 0,
          totalCollectedPaise: 0,
          totalDuePaise: 0,
          overallRecoveryRate: 0,
        };
        tenantMap.set(fId, grp);
      }

      grp.tenants.push(tenantInfo);
      grp.totalMonthlyPaise += monthlyRate;
      grp.totalChargedPaise += totalCharged;
      grp.totalCollectedPaise += totalPaid;
      grp.totalDuePaise += totalDue;
    }

    // Compute overall recovery rate per group
    for (const grp of tenantMap.values()) {
      grp.overallRecoveryRate =
        grp.totalChargedPaise > 0
          ? Math.min(100, Math.round((grp.totalCollectedPaise / grp.totalChargedPaise) * 100))
          : 100;
      grp.tenants.sort((a, b) => b.duePaise - a.duePaise);
    }

    return Array.from(tenantMap.values()).sort((a, b) => b.totalDuePaise - a.totalDuePaise);
  }, [data, to, status, workerId, accommodationId, accMap, onlyDue, t]);

  return (
    <div className="space-y-4">
      {/* Facility / Camp Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {facilityGroups.map((f) => (
          <Card key={f.facilityId} className="border shadow-2xs overflow-hidden">
            <CardContent className="p-4 space-y-3.5">
              {/* Facility Header */}
              <div className="flex items-start justify-between gap-2 border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Home className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-foreground capitalize">
                      {f.facilityName}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                      <Users className="h-3 w-3" />
                      <span>{f.tenants.length} {t("tenants")}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[11px] text-muted-foreground">{t("Rent Due")}</div>
                  <div
                    className={cn(
                      "text-base sm:text-lg font-bold",
                      f.totalDuePaise > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600",
                    )}
                  >
                    {f.totalDuePaise > 0 ? formatINR(f.totalDuePaise) : t("Settled (₹0)")}
                  </div>
                </div>
              </div>

              {/* Progress & Recovery */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    {t("Recovery")}: <strong className="text-foreground">{f.overallRecoveryRate}%</strong>
                  </span>
                  <span className="text-muted-foreground text-[11px]">
                    {formatINR(f.totalCollectedPaise)} / {formatINR(f.totalChargedPaise)}
                  </span>
                </div>
                <Progress value={f.overallRecoveryRate} className="h-2" />
              </div>

              {/* Tenant List */}
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-semibold text-muted-foreground">
                  {t("Tenants in this accommodation")}:
                </div>
                <div className="divide-y rounded-lg border text-xs">
                  {f.tenants.map((tInfo) => (
                    <div
                      key={tInfo.worker.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 transition-colors hover:bg-muted/40"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <WorkerAvatar
                          name={tInfo.worker.full_name}
                          size="sm"
                          className="h-8 w-8 text-xs shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to="/app/workers/$workerId"
                              params={{ workerId: tInfo.worker.id }}
                              className="truncate font-semibold text-primary hover:underline"
                            >
                              {tInfo.worker.full_name}
                            </Link>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              · {tInfo.worker.worker_code}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted-foreground mt-0.5">
                            {t("Rate")}: {formatINR(tInfo.monthlyRentPaise)}/mo · {t("Paid")}: {formatINR(tInfo.collectedPaise)}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {tInfo.duePaise > 0 ? (
                          <Badge
                            variant="outline"
                            className="border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-semibold text-[10px]"
                          >
                            {t("Due")}: {formatINR(tInfo.duePaise)}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px]"
                          >
                            {t("Paid")}
                          </Badge>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => setSelectedTenant(tInfo)}
                        >
                          {t("History")}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {!facilityGroups.length && (
          <div className="col-span-full rounded-lg border bg-card p-8 text-center text-muted-foreground">
            <Home className="mx-auto h-8 w-8 opacity-40" />
            <p className="mt-2 text-sm font-medium">{t("No accommodation rent records match.")}</p>
          </div>
        )}
      </div>

      {/* TENANT INSPECTION DRAWER */}
      <Sheet open={!!selectedTenant} onOpenChange={(open) => !open && setSelectedTenant(null)}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto sm:max-w-md sm:mx-auto sm:rounded-t-xl">
          {selectedTenant && (
            <div className="space-y-4">
              <SheetHeader className="text-left border-b pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <SheetTitle className="text-base font-bold flex items-center gap-2">
                      <span>{selectedTenant.worker.full_name}</span>
                      <Badge variant="outline" className="font-mono text-xs">
                        {selectedTenant.worker.worker_code}
                      </Badge>
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                      {t("Rent account ledger through")} {formatDate(to)}
                    </SheetDescription>
                  </div>
                  <Link
                    to="/app/workers/$workerId"
                    params={{ workerId: selectedTenant.worker.id }}
                    className="text-xs text-primary hover:underline flex items-center gap-1 font-medium"
                  >
                    <span>{t("Profile")}</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </SheetHeader>

              {/* KPI Summary */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Total Charged")}</div>
                  <div className="text-base font-bold text-foreground mt-0.5">
                    {formatINR(selectedTenant.chargedPaise)}
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Total Paid")}</div>
                  <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {formatINR(selectedTenant.collectedPaise)}
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/40 p-2.5">
                  <div className="text-muted-foreground">{t("Rent Due")}</div>
                  <div className="text-base font-bold text-primary mt-0.5">
                    {formatINR(selectedTenant.duePaise)}
                  </div>
                </div>
              </div>

              {/* Payment History */}
              <div>
                <h4 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center justify-between">
                  <span>{t("Rent Payments")}</span>
                  <Receipt className="h-3.5 w-3.5" />
                </h4>
                <div className="max-h-[220px] overflow-y-auto divide-y rounded-lg border text-xs">
                  {selectedTenant.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between p-2.5">
                      <div>
                        <div className="font-semibold text-foreground">
                          {formatINR(p.amount_paise)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatDate(p.paid_on)} · {p.receipt_no}
                        </div>
                      </div>
                      <Badge variant="outline" className="capitalize text-[10px]">
                        {t(p.method)}
                      </Badge>
                    </div>
                  ))}
                  {selectedTenant.payments.length === 0 && (
                    <div className="p-4 text-center text-muted-foreground">
                      {t("No rent payments recorded yet.")}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

import { useState } from "react";
import { Check, IndianRupee, Receipt, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { formatINR } from "@/lib/workers";
import { needsReason, type AttendanceStatus, type Mark } from "@/lib/attendance";
import { WorkerAvatar } from "@/components/workers/WorkerFields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<Mark, string> = {
  worked: "Worked",
  not_worked: "Not worked",
  pending: "Pending",
};

export interface TileActionWorker {
  id: string;
  full_name: string;
  worker_code: string;
}

export interface TileActionSavePayload {
  status: AttendanceStatus | null;
  reason?: string | undefined;
  collectAmount: number | null;
}

export interface TileActionCollectOtherPayload {
  status: AttendanceStatus | null;
  reason?: string | undefined;
}

/**
 * Safe-mode worker dialog opened from attendance tiles. Allows selecting attendance
 * and optionally marking today's/total cash collection together before saving.
 */
export function TileActionDialog({
  open,
  onOpenChange,
  worker,
  photoUrl,
  accommodationName,
  date,
  today,
  dateLabel,
  mark,
  due,
  dayDue,
  dailyRate = 0,
  canCollect,
  latestPaymentId,
  paidOnDate = 0,
  isSaving = false,
  onSave,
  onCollectOther,
  onViewReceipt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  worker: TileActionWorker | null;
  photoUrl: string | null;
  accommodationName?: string | null | undefined;
  date: string;
  today: string;
  dateLabel: string;
  mark: Mark;
  due: number;
  dayDue: number;
  dailyRate?: number | undefined;
  canCollect: boolean;
  latestPaymentId?: string | null | undefined;
  paidOnDate?: number | undefined;
  isSaving?: boolean | undefined;
  onSave: (payload: TileActionSavePayload) => void;
  onCollectOther: (payload: TileActionCollectOtherPayload) => void;
  onViewReceipt: (paymentId: string) => void;
}) {
  const t = useT();
  const [selectedStatus, setSelectedStatus] = useState<Mark>(mark);
  const [collectSelected, setCollectSelected] = useState(false);
  const [reason, setReason] = useState("");

  if (!worker) return null;

  const projectedDayDue =
    selectedStatus === "worked" ? (mark === "worked" ? dayDue : dailyRate) : 0;
  const projectedDue =
    selectedStatus === mark
      ? due
      : selectedStatus === "worked"
        ? due + dailyRate
        : mark === "worked"
          ? Math.max(0, due - dayDue)
          : due;

  const hasDue = canCollect && projectedDue > 0;
  const quickAmount = projectedDayDue > 0 ? projectedDayDue : projectedDue;

  const statusChanged = selectedStatus !== mark && selectedStatus !== "pending";
  const nextStatus: AttendanceStatus | null = statusChanged
    ? (selectedStatus as AttendanceStatus)
    : null;
  const requiresReason = nextStatus !== null && needsReason(mark, nextStatus, date, today);
  const willCollect = hasDue && collectSelected && quickAmount > 0;
  const canSubmit = (statusChanged || willCollect) && (!requiresReason || reason.trim() !== "");

  const saveLabel = isSaving
    ? t("Saving…")
    : statusChanged && willCollect
      ? t("Save & Collect")
      : willCollect
        ? `${t("Collect")} ${formatINR(quickAmount)}`
        : t("Save");

  return (
    <Dialog open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="flex items-center gap-3 pr-6 text-left">
            <WorkerAvatar
              name={worker.full_name}
              url={photoUrl}
              size="sm"
              className="h-11 w-11 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate capitalize text-base leading-snug">
                {worker.full_name}
              </DialogTitle>
              <DialogDescription className="sr-only">
                {t("Attendance")} · {dateLabel}
              </DialogDescription>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="font-mono text-[10px]">
                  {worker.worker_code}
                </Badge>
                {accommodationName && (
                  <Badge variant="secondary" className="text-[10px] capitalize">
                    {accommodationName}
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs">
          <span className="text-muted-foreground">{dateLabel}</span>
          <span
            className={cn(
              "font-semibold",
              mark === "worked" && "text-emerald-700 dark:text-emerald-400",
              mark === "not_worked" && "text-rose-700 dark:text-rose-400",
              mark === "pending" && "text-amber-700 dark:text-amber-400",
            )}
          >
            {t(STATUS_LABEL[mark])}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            aria-pressed={selectedStatus === "worked"}
            onClick={() => setSelectedStatus("worked")}
            className={cn(
              "h-14 flex-col gap-1 border-2 font-semibold cursor-pointer",
              selectedStatus === "worked"
                ? "border-primary bg-primary text-primary-foreground hover:bg-primary/95 hover:text-primary-foreground"
                : "hover:border-primary hover:bg-primary/5 hover:text-primary",
            )}
          >
            <Check className="h-5 w-5" />
            <span className="text-xs">{t("Worked")}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            aria-pressed={selectedStatus === "not_worked"}
            onClick={() => setSelectedStatus("not_worked")}
            className={cn(
              "h-14 flex-col gap-1 border-2 font-semibold cursor-pointer",
              selectedStatus === "not_worked"
                ? "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/95 hover:text-destructive-foreground"
                : "hover:border-destructive hover:bg-destructive/5 hover:text-destructive",
            )}
          >
            <X className="h-5 w-5" />
            <span className="text-xs">{t("Not worked")}</span>
          </Button>
        </div>

        {requiresReason && (
          <div className="space-y-1.5">
            <Label htmlFor="tile-correction-reason" className="text-xs">
              {t("Reason for the correction")} <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="tile-correction-reason"
              placeholder={t("Reason for the correction")}
              value={reason}
              disabled={isSaving}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-[68px]"
            />
          </div>
        )}

        {hasDue && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={willCollect ? "default" : "secondary"}
                disabled={isSaving}
                aria-pressed={willCollect}
                className={cn(
                  "h-11 gap-1 border px-2 text-xs font-semibold cursor-pointer",
                  willCollect
                    ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 ring-2 ring-primary/25"
                    : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/15",
                )}
                onClick={() => setCollectSelected((v) => !v)}
              >
                {willCollect ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <IndianRupee className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {t("Collect")} {formatINR(quickAmount)}
                </span>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving || (requiresReason && reason.trim() === "")}
                className="h-11 px-2 text-xs font-semibold leading-tight cursor-pointer"
                onClick={() =>
                  onCollectOther({
                    status: nextStatus,
                    reason: requiresReason ? reason.trim() : undefined,
                  })
                }
              >
                <span className="truncate">{t("Other amount")}</span>
              </Button>
            </div>
            {projectedDayDue > 0 && projectedDue > projectedDayDue && (
              <div className="text-center text-[11px] text-muted-foreground">
                {t("Total due")}: {formatINR(projectedDue)}
              </div>
            )}
          </div>
        )}

        {latestPaymentId && !hasDue && (
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            className="h-10 w-full gap-1.5 font-medium cursor-pointer"
            onClick={() => onViewReceipt(latestPaymentId)}
          >
            <Receipt className="h-4 w-4" />
            <span>
              {t("Paid on this date")}
              {paidOnDate > 0 ? ` (${formatINR(paidOnDate)})` : ""} · {t("Receipt")}
            </span>
          </Button>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            className="h-10 cursor-pointer"
            onClick={() => onOpenChange(false)}
          >
            {t("Cancel")}
          </Button>
          <Button
            type="button"
            disabled={isSaving || !canSubmit}
            className="h-10 font-semibold cursor-pointer"
            onClick={() =>
              onSave({
                status: nextStatus,
                reason: requiresReason ? reason.trim() : undefined,
                collectAmount: willCollect ? quickAmount : null,
              })
            }
          >
            {saveLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

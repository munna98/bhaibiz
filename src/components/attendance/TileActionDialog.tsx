import { Check, IndianRupee, Receipt, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { formatINR } from "@/lib/workers";
import type { AttendanceStatus, Mark } from "@/lib/attendance";
import { WorkerAvatar } from "@/components/workers/WorkerFields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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

/**
 * Confirmation / quick-action dialog shown when a worker tile is tapped on mobile,
 * preventing accidental attendance toggles while scrolling or tapping payment chips.
 */
export function TileActionDialog({
  open,
  onOpenChange,
  worker,
  photoUrl,
  accommodationName,
  dateLabel,
  mark,
  due,
  dayDue,
  canCollect,
  latestPaymentId,
  paidOnDate = 0,
  isPending,
  isCollecting = false,
  onMark,
  onQuickCollect,
  onCollectOther,
  onViewReceipt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  worker: TileActionWorker | null;
  photoUrl: string | null;
  accommodationName?: string | null | undefined;
  dateLabel: string;
  mark: Mark;
  due: number;
  dayDue: number;
  canCollect: boolean;
  latestPaymentId?: string | null | undefined;
  paidOnDate?: number | undefined;
  isPending: boolean;
  isCollecting?: boolean | undefined;
  onMark: (status: AttendanceStatus) => void;
  onQuickCollect: (amount: number) => void;
  onCollectOther: () => void;
  onViewReceipt: (paymentId: string) => void;
}) {
  const t = useT();
  if (!worker) return null;

  const isBusy = isPending || isCollecting;
  const hasDayDue = canCollect && dayDue > 0;
  const hasOlderDueOnly = canCollect && dayDue <= 0 && due > 0;

  return (
    <Dialog open={open} onOpenChange={(next) => !isCollecting && onOpenChange(next)}>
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
            disabled={isBusy || mark === "worked"}
            onClick={() => onMark("worked")}
            className={cn(
              "h-14 flex-col gap-1 border-2 font-semibold cursor-pointer",
              mark === "worked"
                ? "border-primary bg-primary text-primary-foreground opacity-100 disabled:opacity-100"
                : "hover:border-primary hover:bg-primary/5 hover:text-primary",
            )}
          >
            <Check className="h-5 w-5" />
            <span className="text-xs">{t("Worked")}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={isBusy || mark === "not_worked"}
            onClick={() => onMark("not_worked")}
            className={cn(
              "h-14 flex-col gap-1 border-2 font-semibold cursor-pointer",
              mark === "not_worked"
                ? "border-destructive bg-destructive text-destructive-foreground opacity-100 disabled:opacity-100"
                : "hover:border-destructive hover:bg-destructive/5 hover:text-destructive",
            )}
          >
            <X className="h-5 w-5" />
            <span className="text-xs">{t("Not worked")}</span>
          </Button>
        </div>

        {hasDayDue && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={isBusy}
                className="h-11 gap-1 border border-primary/30 bg-primary/10 px-2 text-xs font-semibold text-primary hover:bg-primary/15 cursor-pointer"
                onClick={() => onQuickCollect(dayDue)}
              >
                <IndianRupee className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {isCollecting ? t("Saving…") : `${t("Collect")} ${formatINR(dayDue)}`}
                </span>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                className="h-11 px-2 text-xs font-semibold leading-tight cursor-pointer"
                onClick={onCollectOther}
              >
                <span className="truncate">{t("Other amount")}</span>
              </Button>
            </div>
            {due > dayDue && (
              <div className="text-center text-[11px] text-muted-foreground">
                {t("Total due")}: {formatINR(due)}
              </div>
            )}
          </div>
        )}

        {hasOlderDueOnly && (
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            className="h-11 w-full gap-1.5 border border-primary/30 bg-primary/10 font-semibold text-primary hover:bg-primary/15 cursor-pointer"
            onClick={onCollectOther}
          >
            <IndianRupee className="h-4 w-4" />
            <span>
              {t("Collect")} {formatINR(due)}
            </span>
          </Button>
        )}

        {latestPaymentId && !hasDayDue && !hasOlderDueOnly && (
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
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

        <Button
          type="button"
          variant="ghost"
          disabled={isCollecting}
          className="h-9 w-full text-muted-foreground cursor-pointer"
          onClick={() => onOpenChange(false)}
        >
          {t("Cancel")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

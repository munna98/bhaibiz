import { useEffect, useState } from "react";
import { AlertCircle, MessageSquare, Phone } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  SubscriptionStatus,
  SUPPORT_PHONE,
  SUPPORT_WHATSAPP_LINK,
  TRIAL_SUPPORT_DIALOG_INTERVAL_MS,
} from "@/lib/subscription";
import { useT } from "@/lib/i18n";

interface TrialSupportDialogProps {
  status: SubscriptionStatus;
  companyName?: string;
  companyId?: string;
}

/**
 * Prompts every user of a company still on the trial plan 30+ days after creation
 * to contact support, re-opening every 1 minute after dismissal.
 */
export function TrialSupportDialog({ status, companyName, companyId }: TrialSupportDialogProps) {
  const t = useT();
  const enabled = status.showTrialSupportDialog;
  const [open, setOpen] = useState(enabled);

  useEffect(() => {
    setOpen(enabled);
  }, [enabled, companyId]);

  useEffect(() => {
    if (!enabled || open) return;
    const timer = window.setTimeout(() => {
      setOpen(true);
    }, TRIAL_SUPPORT_DIALOG_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, open, companyId]);

  if (!enabled) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{t("Contact support")}</span>
          </DialogTitle>
          <DialogDescription className="pt-1 text-sm">
            {t(
              "Your trial plan has exceeded 30 days since creation. Please contact BhaiBiz support to activate your subscription.",
            )}
          </DialogDescription>
          {companyName && (
            <div className="pt-1 text-xs font-medium text-foreground">
              {t("Company")}: {companyName}
            </div>
          )}
        </DialogHeader>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setOpen(false)}
            className="order-3 sm:order-1"
          >
            {t("Close")}
          </Button>
          <div className="order-1 sm:order-2 flex flex-col sm:flex-row gap-2">
            <Button asChild size="sm" variant="outline" className="font-semibold">
              <a
                href={`tel:${SUPPORT_PHONE}`}
                className="inline-flex items-center justify-center gap-1.5"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>
                  {t("Call")} {SUPPORT_PHONE}
                </span>
              </a>
            </Button>
            <Button
              asChild
              size="sm"
              className="font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
            >
              <a
                href={SUPPORT_WHATSAPP_LINK(companyName)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>{t("WhatsApp Support")}</span>
              </a>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

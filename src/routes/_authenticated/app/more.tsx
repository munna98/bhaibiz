import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, Building2, ChevronDown, ChevronRight, Globe, HardHat, Settings, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import { useActiveMembership, REPORT_NAV_ITEMS } from "../app";
import { canViewReports } from "@/lib/report-data";
import { useT } from "@/lib/i18n";
import { LanguageSelect } from "@/components/LanguageSelect";

export const Route = createFileRoute("/_authenticated/app/more")({
  head: () => ({
    meta: [
      { title: "More — BhaiBiz" },
      { name: "description", content: "Company reports, language, and team." },
      { property: "og:title", content: "More — BhaiBiz" },
      { property: "og:description", content: "Company tools and language preferences." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MorePage,
});

function MorePage() {
  const { active } = useActiveMembership();
  const t = useT();
  const [reportsOpen, setReportsOpen] = useState(false);

  const isOwner = active.role === "owner";
  const hasReports = canViewReports(active.role);

  return (
    <div className="mx-auto max-w-xl pb-24 sm:pb-8">
      {/* Header and Company/Role Info */}
      <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-[var(--shadow-soft)]">
        <div className="flex items-center justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
              {active.company_name || active.company.name}
            </h1>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary capitalize">
                <ShieldCheck className="h-3 w-3" />
                {t(active.role)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Preferences Section */}
      <div className="mt-4">
        <div className="px-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
          {t("Preferences")}
        </div>
        <div className="rounded-2xl border bg-card p-3 shadow-[var(--shadow-soft)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Globe className="h-4.5 w-4.5" />
              </div>
              <span className="text-sm font-semibold text-foreground">{t("Language")}</span>
            </div>
            <LanguageSelect />
          </div>
        </div>
      </div>

      {/* Navigation Sections */}
      <div className="mt-5 space-y-4">
        {/* Reports Group */}
        {hasReports && (
          <div>
            <div className="px-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              {t("Analytics & Audits")}
            </div>
            <div className="overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow-soft)] divide-y">
              <div className="flex items-center justify-between p-3.5 hover:bg-muted/40 transition-colors">
                <Link
                  to="/app/reports"
                  search={{ kind: "outstanding" }}
                  className="flex items-center gap-3 flex-1 min-w-0"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                    <BarChart3 className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-foreground">{t("Reports & Ledgers")}</div>
                    <div className="text-xs text-muted-foreground truncate">{t("Passbook, collections and summaries")}</div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setReportsOpen((o) => !o)}
                  className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
                  aria-label={reportsOpen ? t("Collapse reports") : t("Expand reports")}
                >
                  {reportsOpen ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                </button>
              </div>

              {reportsOpen && (
                <div className="bg-muted/20 px-3 py-2 space-y-1">
                  {REPORT_NAV_ITEMS.map((item) => (
                    <Link
                      key={item.kind}
                      to="/app/reports"
                      search={{ kind: item.kind }}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-foreground/80 hover:bg-background hover:text-primary transition-colors"
                    >
                      <item.icon className="h-4 w-4 text-primary" />
                      <span>{t(item.label)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Operations Group */}
        <div>
          <div className="px-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            {t("Operations")}
          </div>
          <div className="overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow-soft)] divide-y">
            {active.role !== "operator" && (
              <Link
                to="/app/workers"
                className="flex items-center justify-between p-3.5 hover:bg-muted/40 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <HardHat className="h-4.5 w-4.5" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">{t("Workers")}</span>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
              </Link>
            )}

            {(isOwner || active.role === "manager") && (
              <Link
                to="/app/accommodations"
                className="flex items-center justify-between p-3.5 hover:bg-muted/40 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                    <Building2 className="h-4.5 w-4.5" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">{t("Accommodations")}</span>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
              </Link>
            )}
          </div>
        </div>

        {/* Administration Group */}
        {isOwner && (
          <div>
            <div className="px-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              {t("Administration")}
            </div>
            <div className="overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow-soft)] divide-y">
              <Link
                to="/app/team"
                className="flex items-center justify-between p-3.5 hover:bg-muted/40 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Users className="h-4.5 w-4.5" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">{t("Team")}</span>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
              </Link>

              <Link
                to="/app/settings"
                className="flex items-center justify-between p-3.5 hover:bg-muted/40 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-500/10 text-slate-600 dark:text-slate-400">
                    <Settings className="h-4.5 w-4.5" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">{t("Company settings")}</span>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
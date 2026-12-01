import { useT } from "@/lib/i18n";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Building2, Phone, Plus, Search, ZoomIn } from "lucide-react";
import { myMembershipsQuery, pickActive } from "@/lib/company";
import {
  agreementsQuery, canManageWorkers, formatINR, photosQuery, rateOn, todayISO, workersQuery,
} from "@/lib/workers";
import { accommodationsQuery } from "@/lib/accommodations";
import { useActiveMembership } from "../../app";
import { StatusBadge, WorkerAvatar } from "@/components/workers/WorkerFields";
import { WorkerPhotoDialog } from "@/components/workers/WorkerPhotoDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/app/workers/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Workers — BhaiBiz" },
      { name: "description", content: "All registered workers with their daily rate and status." },
      { property: "og:title", content: "Workers — BhaiBiz" },
      { property: "og:description", content: "All registered workers with their daily rate and status." },
    ],
  }),
  loader: async ({ context }) => {
    const active = pickActive(await context.queryClient.ensureQueryData(myMembershipsQuery()));
    if (!active) return;
    if (active.role === "operator") throw redirect({ to: "/app" });
    await Promise.all([
      context.queryClient.ensureQueryData(workersQuery(active.company_id)),
      context.queryClient.ensureQueryData(agreementsQuery(active.company_id)),
      context.queryClient.ensureQueryData(accommodationsQuery(active.company_id)),
    ]);
  },
  component: WorkersPage,
});

type Filter = "active" | "inactive" | "all";

function WorkersPage() {
  const t = useT();
  const { active } = useActiveMembership();
  const cid = active.company_id;
  const { data: workers } = useSuspenseQuery(workersQuery(cid));
  const { data: agreements } = useSuspenseQuery(agreementsQuery(cid));
  const { data: accommodations = [] } = useQuery(accommodationsQuery(cid));
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("active");
  const [accFilter, setAccFilter] = useState<string>("all");
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; name: string; code?: string } | null>(null);
  const today = todayISO();

  const byWorker = useMemo(() => {
    const m = new Map<string, typeof agreements>();
    for (const a of agreements) m.set(a.worker_id, [...(m.get(a.worker_id) ?? []), a]);
    return m;
  }, [agreements]);

  const accMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of accommodations) m.set(a.id, a.name);
    return m;
  }, [accommodations]);

  const accFilteredWorkers = useMemo(() => {
    if (accFilter === "all") return workers;
    if (accFilter === "none") return workers.filter((w) => !w.accommodation_id);
    return workers.filter((w) => w.accommodation_id === accFilter);
  }, [workers, accFilter]);

  const counts = {
    active: accFilteredWorkers.filter((w) => w.status === "active").length,
    inactive: accFilteredWorkers.filter((w) => w.status === "inactive").length,
    all: accFilteredWorkers.length,
  };

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return accFilteredWorkers
      .filter((w) => {
        if (filter !== "all" && w.status !== filter) return false;
        if (!s) return true;
        return (
          w.full_name.toLowerCase().includes(s) ||
          w.worker_code.toLowerCase().includes(s) ||
          w.mobile.includes(s.replace(/\s/g, "")) ||
          w.aadhaar_last4 === s ||
          Boolean(w.accommodation_id && accMap.get(w.accommodation_id)?.toLowerCase().includes(s))
        );
      })
      .sort(
        (a, b) =>
          a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" }) ||
          a.worker_code.localeCompare(b.worker_code),
      );
  }, [accFilteredWorkers, q, filter, accMap]);

  const paths = useMemo(
    () => workers.map((w) => w.photo_path).filter((p): p is string => !!p),
    [workers],
  );
  const photos = useQuery(photosQuery(cid, paths));

  return (
    <div className="mx-auto max-w-4xl pb-24 sm:pb-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("Workers")}</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">{counts.active} {t("active")} · {counts.inactive} {t("inactive")}</p>
        </div>
        {canManageWorkers(active.role) && (
          <Button asChild className="hidden sm:inline-flex">
            <Link to="/app/workers/new"><Plus className="mr-1 h-4 w-4" /> {t("Add worker")}</Link>
          </Button>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2.5 sm:mt-5 sm:flex-row sm:items-center sm:gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-10 pl-9 text-sm" placeholder={t("Search name, ID, mobile or Aadhaar last 4")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {accommodations.length > 0 && (
          <div className="hidden sm:block sm:w-52">
            <Select value={accFilter} onValueChange={setAccFilter}>
              <SelectTrigger className="w-full">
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
        <div className="flex rounded-lg border bg-card p-1 text-xs sm:text-sm">
          {(["active", "inactive", "all"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "flex-1 rounded-md px-3 py-1.5 font-medium capitalize transition-colors text-center sm:flex-none",
                filter === f ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(f)} ({counts[f]})
            </button>
          ))}
        </div>
      </div>

      {accommodations.length > 0 && (
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth pb-1 sm:hidden">
          <button
            type="button"
            onClick={() => setAccFilter("all")}
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors border",
              accFilter === "all"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:bg-muted"
            )}
          >
            {t("All accommodations")}
          </button>
          <button
            type="button"
            onClick={() => setAccFilter("none")}
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors border",
              accFilter === "none"
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:bg-muted"
            )}
          >
            {t("No accommodation")}
          </button>
          {accommodations.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAccFilter(a.id)}
              className={cn(
                "shrink-0 rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors border",
                accFilter === a.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-muted-foreground border-border hover:bg-muted"
              )}
            >
              {a.name}
            </button>
          ))}
        </div>
      )}

      {workers.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed bg-muted/40 p-8 text-center">
          <p className="font-medium">{t("No workers yet")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("Add your first worker with their Aadhaar number and daily rate.")}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="mt-8 text-center text-sm text-muted-foreground">{t("No workers match.")}</p>
      ) : (
        <ul className="mt-3 sm:mt-4 divide-y overflow-hidden rounded-xl border bg-card shadow-[var(--shadow-soft)]">
          {shown.map((w) => {
            const rate = rateOn(byWorker.get(w.id) ?? [], today);
            const photoUrl = w.photo_path ? photos.data?.[w.photo_path] : null;
            const accName = w.accommodation_id ? accMap.get(w.accommodation_id) : null;
            return (
              <li key={w.id} className="flex items-center gap-3 px-3.5 py-3 hover:bg-muted/40 transition-colors">
                {photoUrl ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPreviewPhoto({
                        url: photoUrl,
                        name: w.full_name,
                        code: w.worker_code,
                      });
                    }}
                    className="group relative shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 cursor-zoom-in"
                    title={t("Click to view full photo")}
                    aria-label={`${t("View photo of")} ${w.full_name}`}
                  >
                    <WorkerAvatar name={w.full_name} url={photoUrl} />
                    <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                      <ZoomIn className="h-4 w-4 text-white" />
                    </div>
                  </button>
                ) : (
                  <Link
                    to="/app/workers/$workerId"
                    params={{ workerId: w.id }}
                    tabIndex={-1}
                    className="shrink-0 rounded-full focus:outline-none"
                    aria-hidden="true"
                  >
                    <WorkerAvatar name={w.full_name} url={null} />
                  </Link>
                )}
                <Link
                  to="/app/workers/$workerId"
                  params={{ workerId: w.id }}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2.5 focus:outline-none"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="truncate font-semibold text-sm sm:text-base capitalize text-foreground">{w.full_name}</span>
                      {w.status === "inactive" && <StatusBadge status="inactive" />}
                      {accName && (
                        <span className="hidden sm:inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[10px] bg-muted text-muted-foreground">
                          <Building2 className="h-2.5 w-2.5" />
                          <span className="capitalize">{accName}</span>
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted-foreground mt-0.5">
                      <span className="font-medium text-foreground/75">{w.worker_code}</span>
                      {w.category ? ` · ${w.category}` : ""}
                      {accName ? ` · ${accName}` : ""}
                    </div>
                    {(w.monthly_rent_paise ?? 0) > 0 && (
                      <div className="truncate text-[11px] text-muted-foreground mt-0.5">
                        {t("Room rent")}: {formatINR(w.monthly_rent_paise)}/{t("mo")}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="font-bold text-sm sm:text-base text-foreground">{rate ? formatINR(rate) : "—"}</div>
                      <div className="text-[10px] text-muted-foreground">{t("per day")}</div>
                    </div>
                    {w.mobile && (
                      <a
                        href={`tel:${w.mobile}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                        title={`${t("Call")} ${w.full_name}`}
                        aria-label={`${t("Call")} ${w.full_name}`}
                      >
                        <Phone className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {canManageWorkers(active.role) && (
        <div className="fixed bottom-20 right-4 z-40 sm:hidden">
          <Button asChild size="lg" className="h-12 rounded-full px-5 shadow-lg shadow-primary/25">
            <Link to="/app/workers/new">
              <Plus className="mr-1.5 h-5 w-5" />
              <span>{t("Add worker")}</span>
            </Link>
          </Button>
        </div>
      )}

      <WorkerPhotoDialog
        open={!!previewPhoto}
        onOpenChange={(open) => !open && setPreviewPhoto(null)}
        photoUrl={previewPhoto?.url}
        workerName={previewPhoto?.name ?? ""}
        workerCode={previewPhoto?.code}
      />
    </div>
  );
}

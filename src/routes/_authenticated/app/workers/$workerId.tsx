import { useT } from "@/lib/i18n";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Building2, Camera, Eye, FileText, FileUp, MessageCircle, Pencil, Phone, ZoomIn } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { myMembershipsQuery, pickActive } from "@/lib/company";
import { accommodationsQuery } from "@/lib/accommodations";
import { formatAadhaar, maskAadhaar, validateAadhaar } from "@/lib/aadhaar";
import {
  agreementsQuery, BUCKET, canChangeRate, canManageWorkers, canSeeAadhaar, documentsQuery, formatDate, formatINR,
  getCachedPhotoUrl, invalidatePhotoCache, rateOn, rupeesToPaise, signedPhotoUrls, statusHistoryQuery, todayISO, workersQuery, type Worker,
} from "@/lib/workers";
import { changeAadhaar, revealAadhaar } from "@/lib/workers.functions";
import { uploadAadhaarDoc, uploadWorkerPhoto } from "@/lib/worker-uploads";
import { useActiveMembership } from "../../app";
import { Field, StatusBadge, WorkerAvatar } from "@/components/workers/WorkerFields";
import { WorkerPhotoDialog } from "@/components/workers/WorkerPhotoDialog";
import { AadhaarDocDialog } from "@/components/workers/AadhaarDocDialog";
import { AadhaarInput } from "@/components/workers/AadhaarInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { WorkerAdvances, WorkerLedger } from "@/components/money/WorkerMoney";
import { WorkerRent } from "@/components/rent/WorkerRent";
import { WorkerAttendanceTab } from "@/components/attendance/WorkerAttendanceTab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { DateInput } from "@/components/ui/date-input";

export const Route = createFileRoute("/_authenticated/app/workers/$workerId")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Worker profile — BhaiBiz" },
      { name: "description", content: "Worker details, Aadhaar, daily rate history and status." },
      { property: "og:title", content: "Worker profile — BhaiBiz" },
      { property: "og:description", content: "Worker details, Aadhaar, daily rate history and status." },
    ],
  }),
  loader: async ({ context }) => {
    const active = pickActive(await context.queryClient.ensureQueryData(myMembershipsQuery()));
    if (!active) return;
    if (active.role === "operator") throw redirect({ to: "/app" });
    await Promise.all([
      context.queryClient.ensureQueryData(workersQuery(active.company_id)),
      context.queryClient.ensureQueryData(agreementsQuery(active.company_id)),
    ]);
  },
  component: WorkerProfile,
});

function WorkerProfile() {
  const t = useT();
  const { workerId } = Route.useParams();
  const { active } = useActiveMembership();
  const { data: workers } = useSuspenseQuery(workersQuery(active.company_id));
  const worker = workers.find((w) => w.id === workerId);
  if (!worker) {
    return (
      <div className="mx-auto max-w-3xl">
        <p className="text-muted-foreground">{t("Worker not found.")}</p>
        <Link to="/app/workers" className="text-sm text-primary underline">{t("Back to workers")}</Link>
      </div>
    );
  }
  return <Profile key={worker.id} worker={worker} />;
}

function Profile({ worker }: { worker: Worker }) {
  const t = useT();
  const { active } = useActiveMembership();
  const role = active.role;
  const cid = active.company_id;
  const qc = useQueryClient();
  const { data: allAgreements } = useSuspenseQuery(agreementsQuery(cid));
  const accQuery = useQuery(accommodationsQuery(cid));
  const acc = accQuery.data?.find((a) => a.id === worker.accommodation_id);
  const statusHistory = useQuery({
    ...statusHistoryQuery(worker.id),
    enabled: worker.status === "inactive",
  });
  const inactiveFrom =
    worker.status === "inactive"
      ? statusHistory.data?.find((h) => h.status === "inactive")?.effective_date ?? null
      : null;
  const agreements = allAgreements.filter((a) => a.worker_id === worker.id);
  const today = todayISO();
  const rate = rateOn(agreements, today);
  const photo = useQuery({
    queryKey: ["photo-url", worker.photo_path],
    queryFn: async () => (worker.photo_path ? (await signedPhotoUrls([worker.photo_path]))[worker.photo_path] : null),
    staleTime: 45 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    placeholderData: () => (worker.photo_path ? getCachedPhotoUrl(worker.photo_path) ?? null : null),
  });
  const photoInput = useRef<HTMLInputElement>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [tab, setTab] = useState("details");

  async function onPhoto(f: File | undefined) {
    if (!f) return;
    try {
      if (worker.photo_path) invalidatePhotoCache(worker.photo_path);
      await uploadWorkerPhoto(cid, worker.id, f);
      await qc.invalidateQueries({ queryKey: ["workers", cid] });
      await qc.invalidateQueries({ queryKey: ["photo-urls", cid] });
      toast.success(t("Photo updated"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    }
  }

  return (
    <div className="mx-auto max-w-3xl pb-24 sm:pb-8">
      <div className="flex items-center justify-between">
        <Link to="/app/workers" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> {t("Workers")}
        </Link>
        <span className="text-xs font-mono font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded">
          {worker.worker_code}
        </span>
      </div>

      <div className="mt-3 rounded-2xl border bg-card p-4 sm:p-5 shadow-[var(--shadow-soft)]">
        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
          <div className="flex items-center sm:items-start gap-3.5">
            <div className="relative shrink-0">
              {photo.data ? (
                <button
                  type="button"
                  onClick={() => setPhotoOpen(true)}
                  className="group relative block rounded-full focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 cursor-zoom-in"
                  title={t("Click to view full photo")}
                  aria-label={t("View full photo")}
                >
                  <WorkerAvatar name={worker.full_name} url={photo.data} size="lg" />
                  <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                    <ZoomIn className="h-6 w-6 text-white" />
                  </div>
                </button>
              ) : (
                <WorkerAvatar name={worker.full_name} url={photo.data} size="lg" />
              )}
              {canManageWorkers(role) && (
                <>
                  <Button
                    variant="outline"
                    size="icon"
                    type="button"
                    aria-label={t("Change photo")}
                    onClick={() => photoInput.current?.click()}
                    className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full border bg-card p-0 shadow"
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </Button>
                  <input ref={photoInput} type="file" accept="image/*" capture="user" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} />
                </>
              )}
            </div>

            <div className="min-w-0 flex-1 sm:hidden">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-xl font-bold capitalize text-foreground truncate">{worker.full_name}</h1>
                <StatusBadge status={worker.status} />
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {worker.category ? `${worker.category} · ` : ""}{t("Joined")} {formatDate(worker.joining_date)}
              </div>
              {worker.status === "inactive" && inactiveFrom && (
                <div className="text-xs font-medium text-destructive mt-0.5">
                  {t("Inactive from")} {formatDate(inactiveFrom)}
                </div>
              )}
              {acc && (
                <span className="mt-1 inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                  <Building2 className="h-3 w-3" />
                  <span>{acc.name}</span>
                </span>
              )}
            </div>
          </div>

          <div className="hidden sm:block min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold capitalize">{worker.full_name}</h1>
              <StatusBadge status={worker.status} />
              {acc && (
                <span className="inline-flex items-center gap-1 rounded-md border bg-muted/60 px-2 py-0.5 text-xs text-muted-foreground font-medium">
                  <Building2 className="h-3 w-3" />
                  <span>{acc.name}</span>
                </span>
              )}
            </div>
            <div className="text-sm text-muted-foreground">
              {worker.worker_code}{worker.category ? ` · ${worker.category}` : ""} · {t("Joined")} {formatDate(worker.joining_date)}
              {worker.status === "inactive" && inactiveFrom && (
                <span className="font-medium text-destructive"> · {t("Inactive from")} {formatDate(inactiveFrom)}</span>
              )}
            </div>
            <a href={`tel:${worker.mobile}`} className="mt-1 inline-flex items-center gap-1 text-sm text-primary">
              <Phone className="h-3.5 w-3.5" /> {worker.mobile}
            </a>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-4 sm:text-right">
            <div className="rounded-xl bg-primary/5 p-3 sm:bg-transparent sm:p-0">
              <div className="text-[11px] text-muted-foreground">{t("Today's rate")}</div>
              <div className="text-xl sm:text-2xl font-bold text-primary">{rate ? formatINR(rate) : "—"}</div>
              <div className="text-[10px] text-muted-foreground">{t("per worked day")}</div>
            </div>
            {(worker.monthly_rent_paise ?? 0) > 0 ? (
              <div className="rounded-xl bg-muted/40 p-3 sm:bg-transparent sm:p-0">
                <div className="text-[11px] text-muted-foreground">{t("Monthly rent")}</div>
                <div className="text-xl sm:text-xl font-bold text-foreground">{formatINR(worker.monthly_rent_paise!)}</div>
                <div className="text-[10px] text-muted-foreground">{t("per month")}</div>
              </div>
            ) : (
              <div className="rounded-xl bg-muted/40 p-3 sm:hidden">
                <div className="text-[11px] text-muted-foreground">{t("Monthly rent")}</div>
                <div className="text-xl font-bold text-muted-foreground/60">—</div>
                <div className="text-[10px] text-muted-foreground">{t("No rent")}</div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t">
          <a
            href={`tel:${worker.mobile}`}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            <Phone className="h-3.5 w-3.5 text-primary" />
            <span>{worker.mobile}</span>
          </a>
          {worker.mobile && (
            <a
              href={`https://wa.me/91${worker.mobile.replace(/\D/g, "")}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
              title="WhatsApp"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden sm:inline">WhatsApp</span>
            </a>
          )}
          {canManageWorkers(role) && (
            <>
              <Button variant="outline" size="sm" asChild className="h-8 text-xs">
                <Link to="/app/workers/$workerId/edit" params={{ workerId: worker.id }}><Pencil className="mr-1 h-3.5 w-3.5" /> {t("Edit details")}</Link>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setStatusOpen(true)} className="h-8 text-xs">
                {worker.status === "active" ? t("Mark inactive") : t("Mark active again")}
              </Button>
            </>
          )}
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="mt-4 sm:mt-5">
        <TabsList className="w-full justify-start overflow-x-auto no-scrollbar scroll-smooth flex p-1 bg-muted/60 rounded-xl">
          <TabsTrigger value="details" className="text-xs sm:text-sm">{t("Details")}</TabsTrigger>
          <TabsTrigger value="attendance" className="text-xs sm:text-sm">{t("Attendance")}</TabsTrigger>
          <TabsTrigger value="ledger" className="text-xs sm:text-sm">{t("Ledger")}</TabsTrigger>
          <TabsTrigger value="rent" className="text-xs sm:text-sm">{t("Rent")}</TabsTrigger>
          <TabsTrigger value="advances" className="text-xs sm:text-sm">{t("Advances")}</TabsTrigger>
          <TabsTrigger value="identity" className="text-xs sm:text-sm">{t("Aadhaar")}</TabsTrigger>
          <TabsTrigger value="rates" className="text-xs sm:text-sm">{t("Rate history")}</TabsTrigger>
          <TabsTrigger value="status" className="text-xs sm:text-sm">{t("Status history")}</TabsTrigger>
        </TabsList>
        <TabsContent value="details"><Details worker={worker} inactiveFrom={inactiveFrom} /></TabsContent>
        <TabsContent value="attendance">
          {tab === "attendance" && (
            <WorkerAttendanceTab worker={worker} accommodations={accQuery.data ?? []} />
          )}
        </TabsContent>
        <TabsContent value="ledger"><WorkerLedger workerId={worker.id} companyId={cid} role={active.role} /></TabsContent>
        <TabsContent value="rent">
          <WorkerRent
            workerId={worker.id}
            companyId={cid}
            role={active.role}
            monthlyRentPaise={worker.monthly_rent_paise ?? 0}
            joiningDate={worker.joining_date}
            accommodationId={worker.accommodation_id}
            workerName={worker.full_name}
          />
        </TabsContent>
        <TabsContent value="advances"><WorkerAdvances workerId={worker.id} companyId={cid} role={active.role} /></TabsContent>
        <TabsContent value="identity"><Identity worker={worker} /></TabsContent>
        <TabsContent value="rates"><Rates worker={worker} agreements={agreements} today={today} /></TabsContent>
        <TabsContent value="status"><StatusHistory workerId={worker.id} /></TabsContent>
      </Tabs>

      <StatusDialog worker={worker} open={statusOpen} onOpenChange={setStatusOpen} />
      <WorkerPhotoDialog
        open={photoOpen}
        onOpenChange={setPhotoOpen}
        photoUrl={photo.data}
        workerName={worker.full_name}
        workerCode={worker.worker_code}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  const t = useT();
  return (
    <div className="py-2.5">
      <div className="text-xs text-muted-foreground">{t(label)}</div>
      <div className="text-sm">{value?.trim() ? value : "—"}</div>
    </div>
  );
}

function Details({ worker, inactiveFrom }: { worker: Worker; inactiveFrom: string | null }) {
  const t = useT();
  const accQuery = useQuery(accommodationsQuery(worker.company_id));
  const acc = accQuery.data?.find((a) => a.id === worker.accommodation_id);
  return (
    <div className="grid rounded-xl border bg-card px-5 py-2 sm:grid-cols-2 sm:gap-x-6">
      <Row label="Accommodation" value={acc?.name ?? t("Unassigned")} />
      <Row label="Mobile" value={worker.mobile} />
      <Row label="Other mobile" value={worker.alt_mobile} />
      <Row label="Home state" value={worker.native_state} />
      <Row label="Home address" value={worker.native_address} />
      <Row label="Address in Kerala" value={worker.kerala_address} />
      <Row label="Work type" value={worker.category} />
      <Row label="Emergency contact" value={[worker.emergency_name, worker.emergency_phone].filter(Boolean).join(" · ")} />
      <Row label="Joining date" value={formatDate(worker.joining_date)} />
      {worker.status === "inactive" && inactiveFrom && (
        <Row label="Inactive from" value={formatDate(inactiveFrom)} />
      )}
      <Row label="Opening balance owed" value={formatINR(worker.opening_balance_paise ?? 0)} />
      <Row
        label="Monthly room rent"
        value={
          worker.monthly_rent_paise
            ? `${formatINR(worker.monthly_rent_paise)} / ${t("month")}${
                acc && acc.monthly_rent_paise > 0 && acc.monthly_rent_paise !== worker.monthly_rent_paise
                  ? ` (${t("Default")}: ${formatINR(acc.monthly_rent_paise)})`
                  : ""
              }`
            : acc && acc.monthly_rent_paise > 0
            ? `${t("None")} (${t("Default")}: ${formatINR(acc.monthly_rent_paise)})`
            : t("None")
        }
      />
      <div className="sm:col-span-2"><Row label="Notes" value={worker.notes} /></div>
    </div>
  );
}

function Identity({ worker }: { worker: Worker }) {
  const t = useT();
  const { active } = useActiveMembership();
  const cid = active.company_id;
  const owner = canSeeAadhaar(active.role);
  const qc = useQueryClient();
  const reveal = useServerFn(revealAadhaar);
  const change = useServerFn(changeAadhaar);
  const docs = useQuery(documentsQuery(worker.id));
  const [full, setFull] = useState<string | null>(null);
  const [changeOpen, setChangeOpen] = useState(false);
  const [newNo, setNewNo] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<{ url: string; fileName?: string | null; uploadedAt?: string } | null>(null);
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);
  const docInput = useRef<HTMLInputElement>(null);

  async function show() {
    try {
      const r = await reveal({ data: { workerId: worker.id } });
      setFull(r.aadhaar);
      setTimeout(() => setFull(null), 30_000);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not show number");
    }
  }

  async function saveNew() {
    const v = validateAadhaar(newNo);
    setErr(v);
    if (v) return;
    setBusy(true);
    try {
      await change({ data: { workerId: worker.id, aadhaar: newNo } });
      await qc.invalidateQueries({ queryKey: ["workers", cid] });
      toast.success(t("Aadhaar number updated"));
      setChangeOpen(false);
      setNewNo("");
      setFull(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not update");
    } finally {
      setBusy(false);
    }
  }

  async function openDoc(doc: { id: string; storage_path: string; file_name: string | null; uploaded_at: string }) {
    setLoadingDocId(doc.id);
    try {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(doc.storage_path, 300);
      if (error || !data) { toast.error(t("Could not open the document")); return; }
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { error: auditError } = await supabase.from("audit_log").insert({ company_id: cid, entity: "worker", entity_id: worker.id, action: "aadhaar_doc_viewed", actor_id: auth.user.id });
      if (auditError) { toast.error(t("Could not open the document")); return; }
      setViewingDoc({
        url: data.signedUrl,
        fileName: doc.file_name,
        uploadedAt: doc.uploaded_at,
      });
    } catch {
      toast.error(t("Could not open the document"));
    } finally {
      setLoadingDocId(null);
    }
  }

  async function onDocs(files: FileList | null | undefined) {
    if (!files || files.length === 0) return;
    try {
      for (const f of Array.from(files)) {
        await uploadAadhaarDoc(cid, worker.id, f);
      }
      await qc.invalidateQueries({ queryKey: ["worker-documents", worker.id] });
      toast.success(files.length > 1 ? t("Aadhaar copies uploaded") : t("Aadhaar copy uploaded"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-5">
        <div className="text-xs text-muted-foreground">{t("Aadhaar number")}</div>
        <div className="mt-1 font-mono text-lg tracking-wider">{full ?? maskAadhaar(worker.aadhaar_last4)}</div>
        {owner ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {!full && <Button size="sm" variant="outline" onClick={show}><Eye className="mr-1 h-3.5 w-3.5" /> {t("Show full number")}</Button>}
            <Button size="sm" variant="ghost" onClick={() => { setChangeOpen(true); setErr(null); }}>{t("Correct number")}</Button>
          </div>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">{t("Only the owner can see the full number.")}</p>
        )}
      </div>

      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between">
          <div className="font-medium">{t("Aadhaar copies")}</div>
          {canManageWorkers(active.role) && (
            <>
              <Button size="sm" variant="outline" onClick={() => docInput.current?.click()}><FileUp className="mr-1 h-3.5 w-3.5" /> {t("Upload")}</Button>
              <input ref={docInput} type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => onDocs(e.target.files)} />
            </>
          )}
        </div>
        {docs.data && docs.data.length > 0 ? (
          <ul className="mt-3 divide-y">
            {docs.data.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-2 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="flex-1 truncate">{d.file_name ?? "Aadhaar copy"} · {formatDate(d.uploaded_at)}</span>
                {owner && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={loadingDocId === d.id}
                    onClick={() => openDoc(d)}
                  >
                    {loadingDocId === d.id ? t("Loading…") : t("View")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{t("No copy uploaded. This is optional.")}</p>
        )}
      </div>

      <Dialog open={changeOpen} onOpenChange={setChangeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Correct Aadhaar number")}</DialogTitle>
            <DialogDescription>{t("Use this only if the number was entered wrongly. The change is recorded.")}</DialogDescription>
          </DialogHeader>
          <Field label="New Aadhaar number" required error={err ?? undefined}>
            <AadhaarInput
              value={newNo}
              onChange={(val) => {
                setNewNo(val);
                if (err) setErr(null);
              }}
              onClearError={() => {
                if (err) setErr(null);
              }}
              inputMode="numeric"
              placeholder="1234 5678 9012"
              className="font-mono tracking-wider"
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangeOpen(false)}>{t("Cancel")}</Button>
            <Button onClick={saveNew} disabled={busy}>{busy ? t("Saving…") : t("Save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AadhaarDocDialog
        open={Boolean(viewingDoc)}
        onOpenChange={(open) => !open && setViewingDoc(null)}
        url={viewingDoc?.url}
        fileName={viewingDoc?.fileName}
        uploadedAt={viewingDoc?.uploadedAt}
        workerName={worker.full_name}
        workerCode={worker.worker_code}
      />
    </div>
  );
}

function Rates({ worker, agreements, today }: { worker: Worker; agreements: { id: string; daily_rate_paise: number; effective_from: string; note: string | null }[]; today: string }) {
  const t = useT();
  const { active } = useActiveMembership();
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState(() => {
    if (!agreements.some((a) => a.effective_from === today)) return today;
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sorted = [...agreements].sort((a, b) => b.effective_from.localeCompare(a.effective_from));
  const current = sorted.find((a) => a.effective_from <= today);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const paise = rupeesToPaise(amount);
    if (!paise) { setErr("Enter the new daily commission in rupees."); return; }
    if (!from) { setErr("Pick the start date."); return; }
    setErr(null);
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setBusy(false); return; }
    const { error } = await supabase.from("commission_agreements").insert({
      company_id: worker.company_id, worker_id: worker.id, daily_rate_paise: paise, effective_from: from,
      note: note.trim() || null, created_by: u.user.id,
    });
    setBusy(false);
    if (error) {
      setErr(error.code === "23505" ? "A rate already starts on that date. Pick another date." : error.message);
      return;
    }
    toast.success(t("New rate saved"));
    setAmount(""); setNote("");
    qc.invalidateQueries({ queryKey: ["agreements", worker.company_id] });
    qc.invalidateQueries({ queryKey: ["reports"] });
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y rounded-xl border bg-card">
        {sorted.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3">
            <div>
              <div className="font-semibold">{formatINR(a.daily_rate_paise)} <span className="text-xs font-normal text-muted-foreground">{t("per day")}</span></div>
              <div className="text-xs text-muted-foreground">{t("From")}{formatDate(a.effective_from)}{a.note ? ` · ${a.note}` : ""}</div>
            </div>
            {a.id === current?.id && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{t("Current")}</span>}
            {a.effective_from > today && <span className="rounded-full bg-accent/20 px-2 py-0.5 text-xs font-medium text-accent-foreground">{t("Upcoming")}</span>}
          </li>
        ))}
      </ul>

      {canChangeRate(active.role) ? (
        <form onSubmit={add} className="rounded-xl border bg-card p-5">
          <div className="font-medium">{t("Change rate")}</div>
          <p className="text-xs text-muted-foreground">{t("Days before the start date keep their old rate.")}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="New daily commission (₹)" error={err ?? undefined}>
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
            </Field>
            <Field label="Starts from">
              <DateInput value={from} onChange={(v) => setFrom(v)} />
            </Field>
            <Field label="Note">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Optional")} />
            </Field>
          </div>
          <Button type="submit" className="mt-4" disabled={busy}>{busy ? t("Saving…") : t("Save new rate")}</Button>
        </form>
      ) : (
        <p className="text-xs text-muted-foreground">{t("Only the owner can change rates.")}</p>
      )}
    </div>
  );
}

function StatusHistory({ workerId }: { workerId: string }) {
  const t = useT();
  const { data } = useQuery(statusHistoryQuery(workerId));
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {(data ?? []).map((h) => (
        <li key={h.id} className="flex items-center justify-between gap-3 px-5 py-3">
          <div>
            <StatusBadge status={h.status} />
            <div className="mt-1 text-xs text-muted-foreground">{h.reason ?? t("No reason given")}</div>
          </div>
          <div className="text-sm">{t("From")}{formatDate(h.effective_date)}</div>
        </li>
      ))}
    </ul>
  );
}

function StatusDialog({ worker, open, onOpenChange }: { worker: Worker; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const qc = useQueryClient();
  const toInactive = worker.status === "active";
  const [date, setDate] = useState(todayISO());
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const { error } = await supabase.rpc("set_worker_status", {
      _worker: worker.id, _status: toInactive ? "inactive" : "active", _date: date, _reason: reason,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(toInactive ? "Marked inactive" : "Marked active");
    setReason("");
    onOpenChange(false);
    qc.invalidateQueries({ queryKey: ["workers", worker.company_id] });
    qc.invalidateQueries({ queryKey: ["worker-status-history", worker.id] });
    qc.invalidateQueries({ queryKey: ["company-status-history", worker.company_id] });
    qc.invalidateQueries({ queryKey: ["reports"] });
    qc.invalidateQueries({ queryKey: ["balances"] });
    qc.invalidateQueries({ queryKey: ["attendance"] });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="capitalize">{toInactive ? `${t("Mark inactive")}: ${worker.full_name}` : `${t("Mark active again")}: ${worker.full_name}`}</DialogTitle>
          <DialogDescription>
            {toInactive
              ? "They leave the daily attendance list and stop earning commission. Unpaid dues stay on record."
              : "They come back on the daily attendance list. Old dues are still visible."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="From date"><DateInput value={date} min={worker.joining_date} max={todayISO()} onChange={(v) => setDate(v)} /></Field>
          <Field label="Reason"><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={toInactive ? "Went home for 2 months" : "Returned"} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("Cancel")}</Button>
          <Button onClick={save} disabled={busy}>{busy ? t("Saving…") : t("Confirm")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

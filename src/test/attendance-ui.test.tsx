import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TileActionDialog } from "@/components/attendance/TileActionDialog";
import { addDays } from "@/lib/attendance";
import { todayISO } from "@/lib/workers";

const rpcMock = vi.fn().mockResolvedValue({ data: "pay-1", error: null });

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => Promise.resolve({ data: [], error: null }),
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        }),
      }),
    }),
    storage: {
      from: () => ({
        createSignedUrls: () => Promise.resolve({ data: [], error: null }),
      }),
    },
  },
}));

vi.mock("@/routes/_authenticated/app", () => ({
  useActiveMembership: () => ({
    active: {
      company_id: "c1",
      role: "owner",
      company: { id: "c1", name: "Test Co" },
    },
  }),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({
    useSearch: () => ({ date: "", accommodation: "" }),
    fullPath: "/app/attendance",
    options,
  }),
  useNavigate: () => vi.fn(),
  Link: ({
    children,
    to,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to?: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: width,
  });
}

function buildSeededQueryClient(
  today: string,
  initialMark: "worked" | "not_worked" | "pending" = "worked",
) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Infinity,
      },
    },
  });

  qc.setQueryData(["workers", "c1"], [
    {
      id: "w1",
      company_id: "c1",
      worker_code: "W001",
      full_name: "Ramesh Kumar",
      mobile: "9876543210",
      status: "active",
      joining_date: "2026-01-01",
      photo_path: null,
      accommodation_id: "a1",
      monthly_rent_paise: 0,
      opening_balance_paise: 0,
    },
  ]);
  qc.setQueryData(["agreements", "c1"], [
    {
      id: "ag1",
      worker_id: "w1",
      daily_rate_paise: 50000,
      effective_from: "2026-01-01",
      note: null,
      created_at: "2026-01-01T00:00:00Z",
    },
  ]);
  qc.setQueryData(["accommodations", "c1"], [
    { id: "a1", company_id: "c1", name: "North Camp", address: null, monthly_rent_paise: 0 },
  ]);
  qc.setQueryData(["my-profile"], { id: "u1", full_name: "Owner" });
  qc.setQueryData(["attendance", "c1", today], {
    byWorker: initialMark === "pending" ? {} : { w1: initialMark },
    earned: initialMark === "worked" ? 50000 : 0,
  });
  qc.setQueryData(["attendance-window", "c1", today, 7], {
    startDate: addDays(today, -6),
    endDate: today,
    dates: Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)),
    byWorkerDate: {
      w1: {
        [addDays(today, -1)]: "worked",
        ...(initialMark !== "pending" ? { [today]: initialMark } : {}),
      },
    },
  });
  qc.setQueryData(["reports", "c1", today], {
    workers: [],
    attendance: [],
    commission: [],
    payments: [],
    adjustments: [],
    advances: [],
    repayments: [],
    history: [],
    rentCharges: [],
    rentPayments: [],
  });
  qc.setQueryData(["balances", "c1"], [
    {
      worker_id: "w1",
      status: "active",
      opening_balance: 0,
      earned: initialMark === "worked" ? 150000 : 100000,
      collected: 0,
      adjusted: 0,
      outstanding: initialMark === "worked" ? 150000 : 100000,
      advance: 0,
    },
  ]);
  qc.setQueryData(["collected", "c1", today], 0);
  qc.setQueryData(["daily-payments", "c1", today], {
    entriesByWorker:
      initialMark === "worked" ? { w1: { id: "ce1", amount: 50000, allocated: 0 } } : {},
    paymentsByWorker: {},
  });
  qc.setQueryData(["unpaid-days", "w1"], [
    { id: "ce0", work_date: "2026-11-30", amount: 100000, unpaid: 100000 },
    ...(initialMark === "worked"
      ? [{ id: "ce1", work_date: today, amount: 50000, unpaid: 50000 }]
      : []),
  ]);

  return qc;
}

describe("TileActionDialog", () => {
  it("lets user mark Worked and toggle today's collection together before clicking Save & Collect", () => {
    const onSave = vi.fn();
    const onCollectOther = vi.fn();

    render(
      <TileActionDialog
        open
        onOpenChange={vi.fn()}
        worker={{ id: "w1", full_name: "Ramesh Kumar", worker_code: "W001" }}
        photoUrl={null}
        accommodationName="North Camp"
        date="2026-12-03"
        today="2026-12-03"
        dateLabel="03 Dec 2026"
        mark="pending"
        due={0}
        dayDue={0}
        dailyRate={50000}
        canCollect
        onSave={onSave}
        onCollectOther={onCollectOther}
        onViewReceipt={vi.fn()}
      />,
    );

    const saveBtn = screen.getByRole("button", { name: "Save" });
    expect(saveBtn).toBeDisabled();

    // Selecting Worked reveals projected day due (₹500) without closing the dialog
    fireEvent.click(screen.getByRole("button", { name: "Worked" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();

    // Toggle today's cash collection and submit both together
    fireEvent.click(screen.getByRole("button", { name: /Collect ₹500/i }));
    fireEvent.click(screen.getByRole("button", { name: "Save & Collect" }));

    expect(onSave).toHaveBeenCalledWith({
      status: "worked",
      reason: undefined,
      collectAmount: 50000,
    });
  });

  it("shows Collect and Other amount before marking today's attendance when older dues exist", () => {
    const onSave = vi.fn();
    const onCollectOther = vi.fn();

    render(
      <TileActionDialog
        open
        onOpenChange={vi.fn()}
        worker={{ id: "w1", full_name: "Ramesh Kumar", worker_code: "W001" }}
        photoUrl={null}
        date="2026-12-03"
        today="2026-12-03"
        dateLabel="03 Dec 2026"
        mark="pending"
        due={100000}
        dayDue={0}
        dailyRate={50000}
        canCollect
        onSave={onSave}
        onCollectOther={onCollectOther}
        onViewReceipt={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: /Collect ₹1,000/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Other amount" })).toBeInTheDocument();

    // Selecting Worked updates projected day due to ₹500 and total due to ₹1,500
    fireEvent.click(screen.getByRole("button", { name: "Worked" }));
    expect(screen.getByRole("button", { name: /Collect ₹500/i })).toBeInTheDocument();
    expect(screen.getByText("Total due: ₹1,500")).toBeInTheDocument();

    // Clicking Other amount carries the selected status forward
    fireEvent.click(screen.getByRole("button", { name: "Other amount" }));
    expect(onCollectOther).toHaveBeenCalledWith({ status: "worked", reason: undefined });
  });

  it("requires a reason inline when changing an already-marked past date", () => {
    const onSave = vi.fn();

    render(
      <TileActionDialog
        open
        onOpenChange={vi.fn()}
        worker={{ id: "w1", full_name: "Ramesh Kumar", worker_code: "W001" }}
        photoUrl={null}
        date="2026-12-01"
        today="2026-12-03"
        dateLabel="01 Dec 2026"
        mark="worked"
        due={50000}
        dayDue={50000}
        dailyRate={50000}
        canCollect
        onSave={onSave}
        onCollectOther={vi.fn()}
        onViewReceipt={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Not worked" }));
    const reasonInput = screen.getByPlaceholderText("Reason for the correction");
    const saveBtn = screen.getByRole("button", { name: "Save" });
    expect(saveBtn).toBeDisabled();

    fireEvent.change(reasonInput, { target: { value: "Left early" } });
    expect(saveBtn).toBeEnabled();
    fireEvent.click(saveBtn);
    expect(onSave).toHaveBeenCalledWith({
      status: "not_worked",
      reason: "Left early",
      collectAmount: null,
    });
  });
});

describe("AttendancePage Safe Mode tiles, view switcher, and combined Save & Collect", () => {
  beforeEach(() => {
    rpcMock.mockClear();
    window.localStorage.clear();
  });

  it("defaults to tile view on desktop and allows switching to list view", async () => {
    setViewportWidth(1024);
    const { Route } = await import("@/routes/_authenticated/app/attendance");
    const AttendancePage = Route.options.component as React.ComponentType;
    const today = todayISO();
    const qc = buildSeededQueryClient(today);

    render(
      <QueryClientProvider client={qc}>
        <AttendancePage />
      </QueryClientProvider>,
    );

    expect(screen.queryByRole("button", { name: "Quick tap" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tile view" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Ramesh Kumar: Worked" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(screen.getByRole("button", { name: "List view" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByRole("button", { name: "Ramesh Kumar: Worked" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Worked" })).toBeInTheDocument();
  });

  it("marks attendance and collects cash in one Save & Collect action, or opens sheet on Other amount", async () => {
    setViewportWidth(375);
    const { Route } = await import("@/routes/_authenticated/app/attendance");
    const AttendancePage = Route.options.component as React.ComponentType;
    const today = todayISO();
    const qc = buildSeededQueryClient(today, "pending");

    render(
      <QueryClientProvider client={qc}>
        <AttendancePage />
      </QueryClientProvider>,
    );

    const tile = screen.getByRole("button", { name: "Ramesh Kumar: Pending" });

    // Tapping tile opens Safe Mode dialog without mutating attendance
    fireEvent.click(tile);
    expect(rpcMock).not.toHaveBeenCalled();

    // Selecting Worked keeps dialog open and computes today's ₹500 collect button
    fireEvent.click(screen.getByRole("button", { name: "Worked" }));
    expect(rpcMock).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Select Collect ₹500 and submit both together
    fireEvent.click(screen.getByRole("button", { name: /Collect ₹500/i }));
    fireEvent.click(screen.getByRole("button", { name: "Save & Collect" }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenNthCalledWith(1, "mark_attendance", {
        _worker: "w1",
        _date: today,
        _status: "worked",
      });
      expect(rpcMock).toHaveBeenNthCalledWith(2, "record_payment", {
        _worker: "w1",
        _amount: 50000,
        _paid_on: today,
        _method: "cash",
        _reference: "",
      });
    });
    expect(screen.queryByText("Save payment")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Re-open tile dialog and click Other amount -> opens QuickCollectSheet
    fireEvent.click(tile);
    fireEvent.click(screen.getByRole("button", { name: "Other amount" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Save payment" })).toBeInTheDocument();
    });
  });

  it("shows 7-day mini strip and lazily opens the worker month calendar inside TileActionDialog", async () => {
    setViewportWidth(375);
    const { Route } = await import("@/routes/_authenticated/app/attendance");
    const AttendancePage = Route.options.component as React.ComponentType;
    const today = todayISO();
    const qc = buildSeededQueryClient(today, "worked");

    qc.setQueryData(["worker-attendance", "all", "w1"], [
      { id: "a1", worker_id: "w1", work_date: today, status: "worked" },
      { id: "a2", worker_id: "w1", work_date: addDays(today, -1), status: "not_worked" },
    ]);
    qc.setQueryData(["ledger", "w1"], {
      commission: [],
      payments: [],
      adjustments: [],
      advances: [],
      repayments: [],
    });
    qc.setQueryData(["worker-status-history", "w1"], []);

    render(
      <QueryClientProvider client={qc}>
        <AttendancePage />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ramesh Kumar: Worked" }));
    expect(screen.getByText("Last 7 days")).toBeInTheDocument();

    // Toggle full month calendar inside dialog
    fireEvent.click(screen.getByRole("button", { name: "Calendar" }));
    expect(screen.queryByText("All Workers")).not.toBeInTheDocument();
    expect(screen.getByText(/1 \/ 2 \(50%\)/)).toBeInTheDocument();

    // Toggle back to marking controls
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Worked" })).toBeInTheDocument();
  });
});

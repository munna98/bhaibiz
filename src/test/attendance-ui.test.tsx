import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TileActionDialog } from "@/components/attendance/TileActionDialog";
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

function buildSeededQueryClient(today: string) {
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
  qc.setQueryData(["accommodations", "c1"], [
    { id: "a1", company_id: "c1", name: "North Camp", address: null, monthly_rent_paise: 0 },
  ]);
  qc.setQueryData(["my-profile"], { id: "u1", full_name: "Owner" });
  qc.setQueryData(["attendance", "c1", today], {
    byWorker: { w1: "worked" },
    earned: 50000,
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
      earned: 150000,
      collected: 0,
      adjusted: 0,
      outstanding: 150000,
      advance: 0,
    },
  ]);
  qc.setQueryData(["collected", "c1", today], 0);
  qc.setQueryData(["daily-payments", "c1", today], {
    entriesByWorker: { w1: { id: "ce1", amount: 50000, allocated: 0 } },
    paymentsByWorker: {},
  });
  qc.setQueryData(["unpaid-days", "w1"], [
    { id: "ce0", work_date: "2026-11-30", amount: 100000, unpaid: 100000 },
    { id: "ce1", work_date: today, amount: 50000, unpaid: 50000 },
  ]);

  return qc;
}

describe("TileActionDialog", () => {
  it("renders day's collect button beside Other amount and fires direct collect or other flow", () => {
    const onMark = vi.fn();
    const onQuickCollect = vi.fn();
    const onCollectOther = vi.fn();

    render(
      <TileActionDialog
        open
        onOpenChange={vi.fn()}
        worker={{ id: "w1", full_name: "Ramesh Kumar", worker_code: "W001" }}
        photoUrl={null}
        accommodationName="North Camp"
        dateLabel="03 Dec 2026"
        mark="worked"
        due={150000}
        dayDue={50000}
        canCollect
        isPending={false}
        onMark={onMark}
        onQuickCollect={onQuickCollect}
        onCollectOther={onCollectOther}
        onViewReceipt={vi.fn()}
      />,
    );

    expect(screen.getByText("Ramesh Kumar")).toBeInTheDocument();
    expect(screen.getByText("W001")).toBeInTheDocument();
    expect(screen.getByText("North Camp")).toBeInTheDocument();
    expect(screen.getByText("Total due: ₹1,500")).toBeInTheDocument();

    const workedBtn = screen.getByRole("button", { name: "Worked" });
    const notWorkedBtn = screen.getByRole("button", { name: "Not worked" });
    expect(workedBtn).toBeDisabled();
    expect(notWorkedBtn).toBeEnabled();

    fireEvent.click(notWorkedBtn);
    expect(onMark).toHaveBeenCalledWith("not_worked");

    fireEvent.click(screen.getByRole("button", { name: /Collect ₹500/i }));
    expect(onQuickCollect).toHaveBeenCalledWith(50000);
    expect(onCollectOther).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Other amount" }));
    expect(onCollectOther).toHaveBeenCalledTimes(1);
  });

  it("shows Collect and Other amount buttons even before marking today's attendance when older dues exist", () => {
    const onQuickCollect = vi.fn();
    const onCollectOther = vi.fn();

    render(
      <TileActionDialog
        open
        onOpenChange={vi.fn()}
        worker={{ id: "w1", full_name: "Ramesh Kumar", worker_code: "W001" }}
        photoUrl={null}
        dateLabel="03 Dec 2026"
        mark="pending"
        due={100000}
        dayDue={0}
        canCollect
        isPending={false}
        onMark={vi.fn()}
        onQuickCollect={onQuickCollect}
        onCollectOther={onCollectOther}
        onViewReceipt={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Other amount" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Collect ₹1,000/i }));
    expect(onQuickCollect).toHaveBeenCalledWith(100000);
    expect(onCollectOther).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Other amount" }));
    expect(onCollectOther).toHaveBeenCalledTimes(1);
  });
});

describe("AttendancePage Safe Mode tiles, view switcher, and quick cash collect", () => {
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

    // Switch to List view
    fireEvent.click(screen.getByRole("button", { name: "List view" }));
    expect(screen.getByRole("button", { name: "List view" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByRole("button", { name: "Ramesh Kumar: Worked" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Worked" })).toBeInTheDocument();
  });

  it("opens Safe Mode dialog on mobile tile tap, collects day due directly, and opens sheet on Other amount", async () => {
    setViewportWidth(375);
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
    const tile = screen.getByRole("button", { name: "Ramesh Kumar: Worked" });

    // Tapping tile opens Safe Mode dialog instead of mutating attendance
    fireEvent.click(tile);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Clicking today's collect button records cash payment directly without opening QuickCollectSheet
    fireEvent.click(screen.getByRole("button", { name: /Collect ₹500/i }));
    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("record_payment", {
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
    expect(screen.getByRole("button", { name: "Save payment" })).toBeInTheDocument();
  });
});

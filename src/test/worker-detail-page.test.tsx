import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route } from "@/routes/_authenticated/app/workers/$workerId";
import { todayISO } from "@/lib/workers";

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual("@tanstack/react-router");
  return {
    ...actual,
    Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => (
      <a href={to} className={className}>
        {children}
      </a>
    ),
    useNavigate: () => vi.fn(),
  };
});

vi.mock("@/routes/_authenticated/app", () => ({
  useActiveMembership: () => ({
    active: {
      company_id: "c1",
      role: "owner",
      company_name: "Test Farm",
      company: { name: "Test Farm" },
    },
  }),
}));

const baseWorker = {
  company_id: "c1",
  mobile: "9876543210",
  alt_mobile: null,
  category: "Mason",
  joining_date: "2026-11-01",
  native_state: null,
  native_address: null,
  kerala_address: null,
  emergency_name: null,
  emergency_phone: null,
  notes: null,
  photo_path: null,
  aadhaar_last4: "1234",
  accommodation_id: null,
  opening_balance_paise: 0,
  monthly_rent_paise: 0,
  created_by: "u1",
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
};

describe("WorkerProfile detail page", () => {
  it("shows inactive onwards date in header and details for inactive workers", () => {
    vi.spyOn(Route, "useParams").mockReturnValue({ workerId: "w1" });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    qc.setQueryData(
      ["workers", "c1"],
      [
        {
          ...baseWorker,
          id: "w1",
          full_name: "Ramesh Kumar",
          worker_code: "BB-0101",
          status: "inactive",
        },
      ],
    );
    qc.setQueryData(["agreements", "c1"], []);
    qc.setQueryData(["accommodations", "c1"], []);
    qc.setQueryData(["photo-url", null], null);
    qc.setQueryData(
      ["worker-status-history", "w1"],
      [
        {
          id: "sh2",
          status: "inactive",
          effective_date: "2026-11-20",
          reason: "Went home",
          changed_at: "2026-11-20T10:00:00Z",
        },
        {
          id: "sh1",
          status: "active",
          effective_date: "2026-11-01",
          reason: null,
          changed_at: "2026-11-01T08:00:00Z",
        },
      ],
    );

    const ProfileComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <ProfileComponent />
      </QueryClientProvider>,
    );

    // Shown in header (mobile + desktop) and in Details row
    expect(screen.getAllByText(/Inactive from 20-11-2026/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Inactive from")).toBeDefined();
    expect(screen.getByText("20-11-2026")).toBeDefined();
  });

  it("does not show inactive onwards date for active workers", () => {
    vi.spyOn(Route, "useParams").mockReturnValue({ workerId: "w2" });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    qc.setQueryData(
      ["workers", "c1"],
      [
        {
          ...baseWorker,
          id: "w2",
          full_name: "Suresh Babu",
          worker_code: "BB-0102",
          status: "active",
        },
      ],
    );
    qc.setQueryData(["agreements", "c1"], []);
    qc.setQueryData(["accommodations", "c1"], []);
    qc.setQueryData(["photo-url", null], null);
    qc.setQueryData(
      ["worker-status-history", "w2"],
      [
        {
          id: "sh1",
          status: "inactive",
          effective_date: "2026-11-10",
          reason: "Short break",
          changed_at: "2026-11-10T10:00:00Z",
        },
      ],
    );

    const ProfileComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <ProfileComponent />
      </QueryClientProvider>,
    );

    expect(screen.queryByText(/Inactive from/)).toBeNull();
  });

  it("renders the worker attendance calendar inside the Attendance tab without multi-worker filters", () => {
    vi.spyOn(Route, "useParams").mockReturnValue({ workerId: "w1" });

    const today = todayISO();
    const month = today.slice(0, 7);
    const day1 = `${month}-01`;
    const day2 = `${month}-02`;

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });

    qc.setQueryData(
      ["workers", "c1"],
      [
        {
          ...baseWorker,
          id: "w1",
          full_name: "Ramesh Kumar",
          worker_code: "BB-0101",
          joining_date: day1,
          status: "active",
        },
      ],
    );
    qc.setQueryData(["agreements", "c1"], []);
    qc.setQueryData(["accommodations", "c1"], []);
    qc.setQueryData(["photo-url", null], null);
    qc.setQueryData(["worker-status-history", "w1"], []);
    qc.setQueryData(["worker-attendance", "all", "w1"], [
      { id: "a1", worker_id: "w1", work_date: day1, status: "worked" },
      { id: "a2", worker_id: "w1", work_date: day2, status: "not_worked" },
    ]);
    qc.setQueryData(["ledger", "w1"], {
      commission: [
        { id: "c1", work_date: day1, kind: "earn", amount_paise: 25000, created_at: `${day1}T10:00:00Z`, reversed_at: null },
      ],
      payments: [
        { id: "p1", paid_on: day1, amount_paise: 25000, method: "cash", reference: null, receipt_no: "RCPT-2026-0001", voided_at: null, void_reason: null, created_at: `${day1}T18:00:00Z` },
      ],
      adjustments: [],
      advances: [],
      repayments: [],
    });

    const ProfileComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <ProfileComponent />
      </QueryClientProvider>,
    );

    const attendanceTab = screen.getByRole("tab", { name: "Attendance" });
    fireEvent.mouseDown(attendanceTab);
    fireEvent.click(attendanceTab);

    // Multi-worker filter bar should be hidden in singleWorker mode
    expect(screen.queryByText(/All Workers/)).toBeNull();
    // Attendance rate (1 worked / 2 marked = 50%) and earned commission should show
    expect(screen.getByText(/1 \/ 2 \(50%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Earned: ₹250/)).toBeInTheDocument();
  });
});

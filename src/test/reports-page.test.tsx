import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route } from "@/routes/_authenticated/app/reports";
import type { ReportData } from "@/lib/report-data";

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual("@tanstack/react-router");
  return {
    ...actual,
    Link: ({ children, to, className }: any) => <a href={to} className={className}>{children}</a>,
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

const mockReportData: ReportData = {
  workers: [
    {
      id: "w1",
      full_name: "Ramesh Kumar",
      worker_code: "BB-0101",
      status: "active",
      joining_date: "2026-11-01",
      accommodation_id: "acc1",
    },
    {
      id: "w2",
      full_name: "Suresh Patel",
      worker_code: "BB-0102",
      status: "inactive",
      joining_date: "2026-11-01",
    },
  ],
  attendance: [],
  commission: [],
  payments: [],
  adjustments: [],
  advances: [],
  repayments: [],
  history: [],
  rentCharges: [],
  rentPayments: [],
};

describe("ReportsPage component loading", () => {
  it("renders ReportsPage without crashing", async () => {
    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    const today = new Date().toISOString().slice(0, 10);
    qc.setQueryData(["reports", "c1", today], mockReportData);
    qc.setQueryData(["accommodations", "c1"], [{ id: "acc1", name: "Camp Alpha" }]);

    // Mock Route.useSearch
    vi.spyOn(Route, "useSearch").mockReturnValue({
      kind: "outstanding",
      from: "",
      to: today,
      status: "active",
      worker: "",
      only_due: "",
      accommodation: "",
      month: "",
      view: "",
    } as any);

    const ReportsComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <ReportsComponent />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Reports")).toBeDefined();
    expect(screen.getAllByText("All workers").length).toBeGreaterThan(0);
  });

  it("renders register report view without crashing", async () => {
    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    const today = new Date().toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const [y, m] = month.split("-").map(Number);
    const lastDay = y && m ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 30;
    const monthEndISO = `${month}-${String(lastDay).padStart(2, "0")}`;
    qc.setQueryData(["reports", "c1", today], mockReportData);
    qc.setQueryData(["reports", "c1", monthEndISO], mockReportData);
    qc.setQueryData(["accommodations", "c1"], [{ id: "acc1", name: "Camp Alpha" }]);

    vi.spyOn(Route, "useSearch").mockReturnValue({
      kind: "register",
      from: "",
      to: today,
      status: "active",
      worker: "",
      only_due: "",
      accommodation: "",
      month,
      view: "",
    } as any);

    const ReportsComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <ReportsComponent />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Reports")).toBeDefined();
  });

  it("uses full month calendar and hides From/To and short presets on attendance report", async () => {
    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    const today = new Date().toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const [y, m] = month.split("-").map(Number);
    const lastDay = y && m ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 30;
    const monthEndISO = `${month}-${String(lastDay).padStart(2, "0")}`;
    qc.setQueryData(["reports", "c1", today], mockReportData);
    qc.setQueryData(["reports", "c1", monthEndISO], mockReportData);
    qc.setQueryData(["accommodations", "c1"], [{ id: "acc1", name: "Camp Alpha" }]);

    vi.spyOn(Route, "useSearch").mockReturnValue({
      kind: "attendance",
      from: "",
      to: "",
      status: "active",
      worker: "",
      only_due: "",
      accommodation: "",
      month,
      view: "",
    } as any);

    const ReportsComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <ReportsComponent />
      </QueryClientProvider>,
    );

    expect(screen.getAllByText("This Month").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Last Month").length).toBeGreaterThan(0);
    expect(screen.queryByText("Last 30 Days")).toBeNull();
    expect(screen.queryByText("Last 7 Days")).toBeNull();
    expect(screen.queryByText("Today")).toBeNull();
    expect(screen.queryByLabelText("From")).toBeNull();
    expect(screen.queryByLabelText("To")).toBeNull();
    expect(screen.getAllByLabelText("Month").length).toBeGreaterThan(0);
    // Full month days including the last day of the month are rendered
    expect(screen.getAllByText(String(lastDay)).length).toBeGreaterThan(0);
  });
});

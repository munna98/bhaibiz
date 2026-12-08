import type { ReactNode } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route } from "@/routes/_authenticated/app/collect";

let mockRole: "owner" | "manager" | "operator" | "accountant" = "owner";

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
      role: mockRole,
      company_name: "Test Farm",
      company: { name: "Test Farm" },
    },
  }),
}));

const mockWorkers = [
  {
    id: "w1",
    company_id: "c1",
    full_name: "Ramesh Kumar",
    worker_code: "BB-0101",
    status: "active",
    mobile: "9876543210",
    joining_date: "2026-11-01",
    monthly_rent_paise: 150000,
    accommodation_id: "acc1",
  },
  {
    id: "w2",
    company_id: "c1",
    full_name: "Suresh Babu",
    worker_code: "BB-0102",
    status: "active",
    mobile: "9876543211",
    joining_date: "2026-11-01",
    monthly_rent_paise: 200000,
    accommodation_id: "acc2",
  },
  {
    id: "w3",
    company_id: "c1",
    full_name: "Arun Das",
    worker_code: "BB-0103",
    status: "active",
    mobile: "9876543212",
    joining_date: "2026-11-01",
    monthly_rent_paise: 0,
    accommodation_id: null,
  },
];

const mockBalances = [
  { worker_id: "w1", outstanding: 50000 }, // ₹500
  { worker_id: "w2", outstanding: 30000 }, // ₹300
  { worker_id: "w3", outstanding: 20000 }, // ₹200
];

const mockRentBalances = [
  { worker_id: "w1", rent_due_paise: 150000 }, // ₹1,500
  { worker_id: "w2", rent_due_paise: 0 },
];

const mockAccommodations = [
  { id: "acc1", company_id: "c1", name: "Camp Alpha", address: null, monthly_rent_paise: 150000 },
  { id: "acc2", company_id: "c1", name: "Camp Beta", address: null, monthly_rent_paise: 200000 },
  { id: "acc3", company_id: "c1", name: "Camp Gamma", address: null, monthly_rent_paise: 100000 },
];

function createSeededClient() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
    },
  });

  qc.setQueryData(["workers", "c1"], mockWorkers);
  qc.setQueryData(["balances", "c1"], mockBalances);
  qc.setQueryData(["worker-rent-balances", "c1"], mockRentBalances);
  qc.setQueryData(["accommodations", "c1"], mockAccommodations);
  qc.setQueryData(["unpaid-days", "w1"], []);
  qc.setQueryData(["my-profile"], { id: "u1", full_name: "Operator", email: null, username: "op1" });
  qc.setQueryData(["operator-accommodations", "c1", "u1"], [
    { id: "oa1", company_id: "c1", user_id: "u1", accommodation_id: "acc1", created_at: "2026-01-01" },
  ]);

  return qc;
}

describe("CollectPage component", () => {
  beforeEach(() => {
    mockRole = "owner";
    window.localStorage.clear();
  });

  it("renders list and allows clicking a worker to open collect form", async () => {
    const qc = createSeededClient();

    const CollectComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <CollectComponent />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Collect")).toBeDefined();
    expect(screen.getByText("Ramesh Kumar")).toBeDefined();
    expect(screen.getByText("₹1,000")).toBeDefined();
    expect(screen.getByText("3 / 3")).toBeDefined();

    // Click on worker
    const workerBtn = screen.getByText("Ramesh Kumar").closest("button");
    expect(workerBtn).toBeDefined();
    fireEvent.click(workerBtn!);

    // Should show the collect form
    expect(screen.getByText("Due now")).toBeDefined();
    expect(screen.getByText("Save payment")).toBeDefined();
  });

  it("filters workers and totals by accommodation and resets to all", () => {
    const qc = createSeededClient();

    const CollectComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <CollectComponent />
      </QueryClientProvider>,
    );

    expect(screen.queryByRole("button", { name: "No accommodation" })).toBeNull();

    // Filter by Camp Alpha (mobile chip)
    fireEvent.click(screen.getByRole("button", { name: "Camp Alpha" }));
    expect(screen.getByText("Ramesh Kumar")).toBeDefined();
    expect(screen.queryByText("Suresh Babu")).toBeNull();
    expect(screen.queryByText("Arun Das")).toBeNull();
    expect(screen.getAllByText("₹500").length).toBe(2); // banner + worker row
    expect(screen.getByText("1 / 1")).toBeDefined();

    // Filter by empty Camp Gamma and use "Show all workers" reset button
    fireEvent.click(screen.getByRole("button", { name: "Camp Gamma" }));
    expect(screen.getByText("Nobody owes anything right now.")).toBeDefined();
    expect(screen.getByText("0 / 0")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Show all workers" }));
    expect(screen.getByText("Ramesh Kumar")).toBeDefined();
    expect(screen.getByText("Suresh Babu")).toBeDefined();
    expect(screen.getByText("Arun Das")).toBeDefined();
    expect(screen.getByText("3 / 3")).toBeDefined();
  });

  it("applies accommodation filter in Room rent mode as well", () => {
    const qc = createSeededClient();

    const CollectComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <CollectComponent />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Room rent" }));
    expect(screen.getByText("Ramesh Kumar")).toBeDefined();
    expect(screen.getByText("Suresh Babu")).toBeDefined();
    expect(screen.getByText("1 / 3")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Camp Beta" }));
    expect(screen.queryByText("Ramesh Kumar")).toBeNull();
    expect(screen.getByText("Suresh Babu")).toBeDefined();
    expect(screen.getByText("0 / 1")).toBeDefined();
  });

  it("scopes accommodation filter options to allocated accommodations for operators", () => {
    mockRole = "operator";
    const qc = createSeededClient();

    const CollectComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <CollectComponent />
      </QueryClientProvider>,
    );

    expect(screen.getByRole("button", { name: "All accommodations" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Camp Alpha" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Camp Beta" })).toBeNull();
    expect(screen.queryByRole("button", { name: "No accommodation" })).toBeNull();
  });

  it("persists accommodation filter and Room rent mode across navigation/remount", () => {
    const qc = createSeededClient();
    const CollectComponent = Route.options.component!;

    const firstMount = render(
      <QueryClientProvider client={qc}>
        <CollectComponent />
      </QueryClientProvider>,
    );

    // Switch to Room rent mode and select Camp Alpha
    fireEvent.click(screen.getByRole("button", { name: "Room rent" }));
    fireEvent.click(screen.getByRole("button", { name: "Camp Alpha" }));
    expect(screen.getByText("Ramesh Kumar")).toBeDefined();
    expect(screen.queryByText("Suresh Babu")).toBeNull();

    // Open a worker's rent collect form, then simulate navigating away (e.g. to rent receipt) and back
    fireEvent.click(screen.getByText("Ramesh Kumar").closest("button")!);
    expect(screen.getByText("Rent due now")).toBeDefined();
    firstMount.unmount();

    // Re-mount CollectPage (e.g. clicking "Collect another" on rent receipt or browser Back)
    render(
      <QueryClientProvider client={qc}>
        <CollectComponent />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Total Room Rent Dues")).toBeDefined();
    expect(screen.getByText("Ramesh Kumar")).toBeDefined();
    expect(screen.queryByText("Suresh Babu")).toBeNull();
    expect(screen.getByText("1 / 1")).toBeDefined();

    // Clearing filter back to All accommodations persists too
    fireEvent.click(screen.getByRole("button", { name: "All accommodations" }));
    expect(screen.getByText("Suresh Babu")).toBeDefined();
    expect(screen.getByText("1 / 3")).toBeDefined();
  });

  it("resets persisted accommodation filter if no longer available to an operator", () => {
    window.localStorage.setItem("bhaibiz.collect-mode.c1", "rent");
    window.localStorage.setItem("bhaibiz.collect-acc.c1", "acc2"); // Camp Beta, not allocated to operator
    mockRole = "operator";
    const qc = createSeededClient();
    const CollectComponent = Route.options.component!;

    render(
      <QueryClientProvider client={qc}>
        <CollectComponent />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Total Room Rent Dues")).toBeDefined();
    expect(screen.getByText("Ramesh Kumar")).toBeDefined();
    expect(window.localStorage.getItem("bhaibiz.collect-acc.c1")).toBeNull();
  });
});

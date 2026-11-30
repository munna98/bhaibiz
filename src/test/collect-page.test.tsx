import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route } from "@/routes/_authenticated/app/collect";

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
  },
];

const mockBalances = [
  {
    worker_id: "w1",
    outstanding: 50000,
  },
];

describe("CollectPage component", () => {
  it("renders list and allows clicking a worker to open collect form", async () => {
    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    qc.setQueryData(["workers", "c1"], mockWorkers);
    qc.setQueryData(["balances", "c1"], mockBalances);
    qc.setQueryData(["worker-rent-balances", "c1"], []);
    qc.setQueryData(["unpaid-days", "w1"], []);

    const CollectComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <CollectComponent />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Collect")).toBeDefined();
    expect(screen.getByText("Ramesh Kumar")).toBeDefined();

    // Click on worker
    const workerBtn = screen.getByText("Ramesh Kumar").closest("button");
    expect(workerBtn).toBeDefined();
    fireEvent.click(workerBtn!);

    // Should show the collect form
    expect(screen.getByText("Due now")).toBeDefined();
    expect(screen.getByText("Save payment")).toBeDefined();
  });
});

import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route } from "@/routes/_authenticated/app/workers/index";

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

const mockWorkers = [
  {
    id: "w1",
    company_id: "c1",
    full_name: "Ramesh Kumar",
    worker_code: "BB-0101",
    status: "active",
    mobile: "9876543210",
    category: "Mason",
    joining_date: "2026-11-01",
    monthly_rent_paise: 150000,
    photo_path: null,
    accommodation_id: null,
    aadhaar_last4: "1234",
  },
  {
    id: "w2",
    company_id: "c1",
    full_name: "Suresh Babu",
    worker_code: "BB-0102",
    status: "active",
    mobile: "9876543211",
    category: null,
    joining_date: "2026-11-02",
    monthly_rent_paise: 0,
    photo_path: null,
    accommodation_id: null,
    aadhaar_last4: "5678",
  },
];

describe("WorkersPage component", () => {
  it("shows room rent in small text on worker cards when monthly_rent_paise > 0", () => {
    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    qc.setQueryData(["workers", "c1"], mockWorkers);
    qc.setQueryData(["agreements", "c1"], [
      { id: "a1", worker_id: "w1", daily_rate_paise: 15000, effective_from: "2026-01-01", note: null, created_at: "2026-01-01" },
    ]);
    qc.setQueryData(["accommodations", "c1"], []);

    const WorkersComponent = Route.options.component!;
    render(
      <QueryClientProvider client={qc}>
        <WorkersComponent />
      </QueryClientProvider>,
    );

    const rentEl = screen.getByText(/Room rent: ₹1,500\/mo/);
    expect(rentEl).toBeDefined();
    expect(rentEl.className).toContain("text-[11px]");
    expect(screen.queryAllByText(/Room rent:/)).toHaveLength(1);
  });
});

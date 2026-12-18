import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TrialSupportDialog } from "@/components/TrialSupportDialog";
import { getSubscriptionStatus, TRIAL_SUPPORT_DIALOG_INTERVAL_MS } from "@/lib/subscription";
import { ShellContent } from "@/routes/_authenticated/app";
import type { MyMembership } from "@/lib/company";

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual("@tanstack/react-router");
  return {
    ...actual,
    Link: ({
      children,
      to,
      className,
    }: {
      children: ReactNode;
      to: string;
      className?: string;
    }) => (
      <a href={to} className={className}>
        {children}
      </a>
    ),
    Outlet: () => <div data-testid="outlet" />,
    useNavigate: () => vi.fn(),
    useLocation: () => ({ pathname: "/app", search: {} }),
  };
});

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

describe("TrialSupportDialog", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not render when showTrialSupportDialog is false", () => {
    const status = getSubscriptionStatus({
      created_at: new Date(Date.now() - 20 * ONE_DAY_MS).toISOString(),
    });

    render(<TrialSupportDialog status={status} companyId="c1" companyName="Alpha Labour" />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders immediately when trial is 30+ days after creation and reopens every 1 minute after closing", () => {
    vi.useFakeTimers();

    const status = getSubscriptionStatus({
      created_at: new Date(Date.now() - 35 * ONE_DAY_MS).toISOString(),
    });

    render(<TrialSupportDialog status={status} companyId="c1" companyName="Alpha Labour" />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Contact support")).toBeInTheDocument();
    expect(screen.getByText(/Alpha Labour/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Call 8086094070/ })).toHaveAttribute(
      "href",
      "tel:8086094070",
    );
    expect(screen.getByRole("link", { name: /WhatsApp Support/ })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/918086094070"),
    );

    // Dismiss the dialog
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]!);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Still closed at 59,999ms
    act(() => {
      vi.advanceTimersByTime(TRIAL_SUPPORT_DIALOG_INTERVAL_MS - 1);
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Re-opens at 60,000ms (1 minute)
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Dismiss again and verify it re-opens after another 1 minute
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]!);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(TRIAL_SUPPORT_DIALOG_INTERVAL_MS);
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("closes and cancels the timer when switching to a paid company", () => {
    vi.useFakeTimers();

    const trialStatus = getSubscriptionStatus({
      created_at: new Date(Date.now() - 40 * ONE_DAY_MS).toISOString(),
    });
    const paidStatus = getSubscriptionStatus({
      created_at: new Date(Date.now() - 40 * ONE_DAY_MS).toISOString(),
      subscription_expires_at: new Date(Date.now() + 200 * ONE_DAY_MS).toISOString(),
    });

    const { rerender } = render(
      <TrialSupportDialog status={trialStatus} companyId="c1" companyName="Trial Co" />,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]!);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(<TrialSupportDialog status={paidStatus} companyId="c2" companyName="Paid Co" />);

    act(() => {
      vi.advanceTimersByTime(TRIAL_SUPPORT_DIALOG_INTERVAL_MS);
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("AppShell TrialSupportDialog visibility across users", () => {
  it.each(["owner", "manager", "operator", "accountant"] as const)(
    "shows TrialSupportDialog for %s role when trial is 30+ days old",
    (role) => {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      qc.setQueryData(["my-profile"], {
        id: "u1",
        full_name: "Staff User",
        email: null,
        username: "staff1",
      });

      const membership: MyMembership = {
        company_id: "c1",
        company_name: "Overdue Trial Co",
        role,
        company: {
          id: "c1",
          name: "Overdue Trial Co",
          phone: null,
          address: null,
          receipt_prefix: "BB",
          created_at: new Date(Date.now() - 31 * ONE_DAY_MS).toISOString(),
          trial_ends_at: null,
          subscription_expires_at: null,
        },
      };

      render(
        <QueryClientProvider client={qc}>
          <ShellContent active={membership} all={[membership]} onSignOut={vi.fn()} />
        </QueryClientProvider>,
      );

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByText("Contact support")).toBeInTheDocument();

      if (role === "owner") {
        expect(screen.getByRole("alert", { hidden: true })).toBeInTheDocument();
      } else {
        expect(screen.queryByRole("alert", { hidden: true })).not.toBeInTheDocument();
      }
    },
  );

  it("does not show TrialSupportDialog during super admin impersonation", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(["my-profile"], {
      id: "admin1",
      full_name: "Admin",
      email: "admin@example.com",
      username: null,
    });

    const membership: MyMembership = {
      company_id: "c1",
      company_name: "Overdue Trial Co",
      role: "owner",
      company: {
        id: "c1",
        name: "Overdue Trial Co",
        phone: null,
        address: null,
        receipt_prefix: "BB",
        created_at: new Date(Date.now() - 31 * ONE_DAY_MS).toISOString(),
        trial_ends_at: null,
        subscription_expires_at: null,
      },
    };

    render(
      <QueryClientProvider client={qc}>
        <ShellContent active={membership} all={[membership]} onSignOut={vi.fn()} isImpersonating />
      </QueryClientProvider>,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

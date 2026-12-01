import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AttendanceStreakView } from "@/components/reports/AttendanceStreakView";
import { CommissionEarnedView } from "@/components/reports/CommissionEarnedView";
import { BalanceExposureView } from "@/components/reports/BalanceExposureView";
import { CollectionsDigestView } from "@/components/reports/CollectionsDigestView";
import { AccommodationRentView } from "@/components/reports/AccommodationRentView";
import type { ReportData } from "@/lib/report-data";

// Mock TanStack Router Link
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, params, className }: any) => (
    <a href={to} data-params={JSON.stringify(params)} className={className}>
      {children}
    </a>
  ),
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
      monthly_rent_paise: 200000,
    },
    {
      id: "w2",
      full_name: "Suresh Patel",
      worker_code: "BB-0102",
      status: "inactive",
      joining_date: "2026-11-01",
    },
  ],
  attendance: [
    { id: "a1", worker_id: "w1", work_date: "2026-11-01", status: "worked" },
    { id: "a2", worker_id: "w1", work_date: "2026-11-02", status: "worked" },
    { id: "a3", worker_id: "w1", work_date: "2026-11-03", status: "not_worked" },
  ],
  commission: [
    { id: "c1", worker_id: "w1", work_date: "2026-11-01", amount_paise: 25000 },
    { id: "c2", worker_id: "w1", work_date: "2026-11-02", amount_paise: 25000 },
    { id: "c3", worker_id: "w2", work_date: "2026-11-01", amount_paise: 50000 },
  ],
  payments: [
    {
      id: "p1",
      worker_id: "w1",
      paid_on: "2026-11-02",
      amount_paise: 20000,
      method: "cash",
      receipt_no: "RCPT-2026-0001",
      voided_at: null,
    },
    {
      id: "p2",
      worker_id: "w1",
      paid_on: "2026-11-03",
      amount_paise: 10000,
      method: "upi",
      receipt_no: "RCPT-2026-0002",
      voided_at: null,
    },
  ],
  adjustments: [],
  advances: [
    { id: "adv1", worker_id: "w1", given_on: "2026-11-01", amount_paise: 100000 },
  ],
  repayments: [
    { id: "rep1", worker_id: "w1", paid_on: "2026-11-02", amount_paise: 40000 },
  ],
  history: [],
  rentCharges: [
    {
      id: "rc1",
      worker_id: "w1",
      period: "2026-11",
      amount_paise: 200000,
      due_date: "2026-11-05",
      notes: null,
    },
  ],
  rentPayments: [
    {
      id: "rp1",
      worker_id: "w1",
      period: "2026-11",
      paid_on: "2026-11-04",
      amount_paise: 150000,
      method: "cash",
      receipt_no: "RENT-2026-0001",
      voided_at: null,
    },
  ],
};

const accMap = new Map([["acc1", "Camp Alpha"]]);

describe("Infographic Report Components", () => {
  it("AttendanceStreakView renders calendar squares with earned/cash, day inspection sheet, and details drawer", () => {
    render(
      <AttendanceStreakView
        data={mockReportData}
        from="2026-11-01"
        to="2026-11-04"
        status="active"
        accMap={accMap}
      />,
    );

    expect(screen.getByText("Ramesh Kumar")).toBeInTheDocument();
    expect(screen.getByText("BB-0101")).toBeInTheDocument();
    expect(screen.getByText("Camp Alpha")).toBeInTheDocument();

    // Check attendance rate badge (2 worked / 3 marked = 67%)
    expect(screen.getByText(/2 \/ 3 \(67%\)/)).toBeInTheDocument();

    // Check calendar weekday headers and Register Book style day squares (earned + cash + paid/partial/unpaid)
    expect(screen.getByText("Su")).toBeInTheDocument();
    expect(screen.getAllByText("₹250").length).toBeGreaterThan(0);
    expect(screen.getAllByText("₹200").length).toBeGreaterThan(0);
    expect(screen.getByTitle(/01-11-2026.*Paid/)).toBeInTheDocument();

    // Clicking a day square opens the single-day inspection drawer with receipts & settlement badge
    const nov2Square = screen.getByTitle(/02-11-2026.*Partially paid.*Cash/);
    fireEvent.click(nov2Square);
    expect(screen.getByText("Daily commission")).toBeInTheDocument();
    expect(screen.getByText("Partial")).toBeInTheDocument();
    expect(screen.getByText("RCPT-2026-0001")).toBeInTheDocument();

    // Close day drawer and open full period details drawer
    const closeBtns = screen.getAllByRole("button", { name: "Close" });
    fireEvent.click(closeBtns[closeBtns.length - 1]!);
    const detailsBtn = screen.getByText("Details");
    fireEvent.click(detailsBtn);

    expect(screen.getByText("Shift Log for this Period")).toBeInTheDocument();

    // Check unpaid commission filter replaces Active Streaks
    expect(screen.getByText(/Unpaid Commission/)).toBeInTheDocument();
    expect(screen.queryByText(/Active Streaks/)).not.toBeInTheDocument();

    // Check day selection pills 4, 5, 6, 7
    expect(screen.getByText("4d")).toBeInTheDocument();
    expect(screen.getByText("5d")).toBeInTheDocument();
    expect(screen.getByText("6d")).toBeInTheDocument();
    expect(screen.getByText("7d")).toBeInTheDocument();

    // Tap 5d to change selection
    fireEvent.click(screen.getByText("5d"));
    expect(screen.getByText("No worker records match this filter.")).toBeInTheDocument();
  });

  it("AttendanceStreakView renders full month with upcoming days after today and month navigation", () => {
    const onMonthChange = vi.fn();
    render(
      <AttendanceStreakView
        data={mockReportData}
        from="2026-12-01"
        to="2026-12-31"
        selectedMonth="2026-12"
        onMonthChange={onMonthChange}
        today="2026-12-01"
        status="active"
        accMap={accMap}
      />,
    );

    // All 31 days of December rendered even when today is Dec 1
    expect(screen.getByText("31")).toBeInTheDocument();
    // Dec 1 is pending, Dec 2..31 are Upcoming (not pending)
    expect(screen.getByText("1 pending")).toBeInTheDocument();
    expect(screen.getByTitle("31-12-2026: Upcoming")).toBeInTheDocument();

    // Month navigation buttons work
    fireEvent.click(screen.getByTitle("Previous month"));
    expect(onMonthChange).toHaveBeenCalledWith("2026-11");
    fireEvent.click(screen.getByTitle("Next month"));
    expect(onMonthChange).toHaveBeenCalledWith("2027-01");
  });

  it("BalanceExposureView renders outstanding risk cohorts and financial flow meters", () => {
    render(
      <BalanceExposureView
        data={mockReportData}
        kind="outstanding"
        to="2026-11-04"
        status="all"
        accMap={accMap}
      />,
    );

    expect(screen.getByText("Ramesh Kumar")).toBeInTheDocument();
    expect(screen.getByText("Suresh Patel")).toBeInTheDocument();

    // Inactive worker with due appears as flight risk
    expect(screen.getAllByText(/Flight Risk/).length).toBeGreaterThan(0);

    // Open ledger drawer
    const viewLedgerBtns = screen.getAllByText("View Ledger");
    fireEvent.click(viewLedgerBtns[0]!);

    expect(screen.getByText(/Financial statement through/)).toBeInTheDocument();
  });

  it("BalanceExposureView renders advances with repayment progress", () => {
    render(
      <BalanceExposureView
        data={mockReportData}
        kind="advances"
        to="2026-11-04"
        status="active"
        accMap={accMap}
      />,
    );

    expect(screen.getByText("Ramesh Kumar")).toBeInTheDocument();
    // 40,000 / 100,000 = 40%
    expect(screen.getByText("40%")).toBeInTheDocument();
  });

  it("CollectionsDigestView renders hero mode split and receipt chips", () => {
    render(
      <CollectionsDigestView
        data={mockReportData}
        from="2026-11-01"
        to="2026-11-04"
        status="active"
        accMap={accMap}
      />,
    );

    // Mode distribution
    expect(screen.getByText("Payment Mode Distribution")).toBeInTheDocument();
    expect(screen.getByText(/Cash: ₹200 \(67%\)/)).toBeInTheDocument();
    expect(screen.getByText(/UPI: ₹100 \(33%\)/)).toBeInTheDocument();

    // Worker group
    expect(screen.getByText("Ramesh Kumar")).toBeInTheDocument();
    expect(screen.getAllByText("₹300").length).toBe(2);

    // Open receipt inspection
    const receiptChip = screen.getByText("₹200");
    fireEvent.click(receiptChip);

    expect(screen.getAllByText("RCPT-2026-0001").length).toBeGreaterThan(0);
  });

  it("AccommodationRentView renders facility cards with recovery progress and tenants", () => {
    render(
      <AccommodationRentView
        data={mockReportData}
        to="2026-11-04"
        status="active"
        accMap={accMap}
      />,
    );

    expect(screen.getByText("Camp Alpha")).toBeInTheDocument();
    expect(screen.getByText("1 tenants")).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument(); // ₹1,500 / ₹2,000 = 75%
    expect(screen.getByText(/Due: ₹500/)).toBeInTheDocument();
  });

  it("CommissionEarnedView renders production cards with rankings, averages per shift, and entries drawer", () => {
    render(
      <CommissionEarnedView
        data={mockReportData}
        from="2026-11-01"
        to="2026-11-04"
        status="all"
        accMap={accMap}
      />,
    );

    // Summary Analytics
    expect(screen.getByText("Total Commission")).toBeInTheDocument();
    expect(screen.getByText("Total Shifts")).toBeInTheDocument();
    expect(screen.getByText("Active Earners")).toBeInTheDocument();

    // Worker cards
    expect(screen.getByText("Ramesh Kumar")).toBeInTheDocument();
    expect(screen.getByText("Suresh Patel")).toBeInTheDocument();

    // Rank badges
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("#2")).toBeInTheDocument();

    // Inspection entries drawer
    const inspectBtns = screen.getAllByText("Inspect entries");
    fireEvent.click(inspectBtns[0]!);

    expect(screen.getByText("Shift Commission Entries")).toBeInTheDocument();
  });
});

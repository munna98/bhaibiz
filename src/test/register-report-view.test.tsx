import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RegisterReportView } from "@/components/reports/RegisterReportView";
import { buildRegisterReport, type ReportData } from "@/lib/report-data";

// Mock @tanstack/react-router Link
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
    },
    {
      id: "w2",
      full_name: "Suresh Patel",
      worker_code: "BB-0102",
      status: "active",
      joining_date: "2026-11-01",
    },
  ],
  attendance: [
    { id: "a1", worker_id: "w1", work_date: "2026-11-01", status: "worked" },
    { id: "a2", worker_id: "w1", work_date: "2026-11-02", status: "not_worked" },
    { id: "a3", worker_id: "w2", work_date: "2026-11-01", status: "worked" },
  ],
  commission: [
    { id: "c1", worker_id: "w1", work_date: "2026-11-01", amount_paise: 20000 },
    { id: "c2", worker_id: "w2", work_date: "2026-11-01", amount_paise: 15000 },
  ],
  payments: [
    {
      id: "p1",
      worker_id: "w1",
      paid_on: "2026-11-01",
      amount_paise: 20000,
      method: "cash",
      receipt_no: "RCPT-2026-0001",
      voided_at: null,
    },
  ],
  adjustments: [],
  advances: [],
  repayments: [],
  history: [],
};

describe("RegisterReportView component", () => {
  const accMap = new Map([["acc1", "Camp Alpha"]]);

  it("renders Cards view with worker summary, calendar grid, X for present, A for absent, and cash badges", () => {
    const registerResult = buildRegisterReport(mockReportData, "2026-11", "all");
    const onModeChange = vi.fn();
    const onMonthChange = vi.fn();

    render(
      <RegisterReportView
        result={registerResult}
        selectedMonth="2026-11"
        viewMode="cards"
        onViewModeChange={onModeChange}
        onMonthChange={onMonthChange}
        accMap={accMap}
      />,
    );

    // Worker details
    expect(screen.getByText("Ramesh Kumar")).toBeInTheDocument();
    expect(screen.getByText("BB-0101")).toBeInTheDocument();
    expect(screen.getByText("Camp Alpha")).toBeInTheDocument();

    // Summary pills
    expect(screen.getAllByText(/1 Present \(X\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1 Absent \(A\)/).length).toBeGreaterThan(0);

    // Calendar grid shows X for Nov 1 and A for Nov 2
    expect(screen.getAllByText("X").length).toBeGreaterThan(0);
    expect(screen.getAllByText("A").length).toBeGreaterThan(0);

    // Earned commission and cash collection
    expect(screen.getAllByText("₹200").length).toBeGreaterThan(0);
    expect(screen.getAllByText("💵₹200").length).toBeGreaterThan(0);
  });

  it("opens inspection bottom sheet when a day is clicked", () => {
    const registerResult = buildRegisterReport(mockReportData, "2026-11", "all");

    render(
      <RegisterReportView
        result={registerResult}
        selectedMonth="2026-11"
        viewMode="cards"
        onViewModeChange={vi.fn()}
        onMonthChange={vi.fn()}
        accMap={accMap}
      />,
    );

    // Click on the first day cell of Ramesh Kumar
    const firstDayButtons = screen.getAllByRole("button").filter((btn) => btn.textContent?.includes("X"));
    expect(firstDayButtons.length).toBeGreaterThan(0);
    fireEvent.click(firstDayButtons[0]!);

    // Sheet should open showing details
    expect(screen.getByText("Daily commission")).toBeInTheDocument();
    expect(screen.getByText("RCPT-2026-0001")).toBeInTheDocument();
  });

  it("renders Register Book view with matrix table, sticky worker columns, and totals", () => {
    const registerResult = buildRegisterReport(mockReportData, "2026-11", "all");
    const onModeChange = vi.fn();

    render(
      <RegisterReportView
        result={registerResult}
        selectedMonth="2026-11"
        viewMode="book"
        onViewModeChange={onModeChange}
        onMonthChange={vi.fn()}
        accMap={accMap}
      />,
    );

    // Table elements
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("P (X)")).toBeInTheDocument();
    expect(screen.getByText("Daily Total")).toBeInTheDocument();

    // Jump to week shortcuts
    expect(screen.getByText("Jump to week:")).toBeInTheDocument();
    const w1Btn = screen.getByText(/W1 \(1–7\)/);
    expect(w1Btn).toBeInTheDocument();

    const scrollToSpy = vi.fn();
    Element.prototype.scrollTo = scrollToSpy;
    fireEvent.click(w1Btn);
    expect(scrollToSpy).toHaveBeenCalledWith({ left: 0, behavior: "smooth" });
  });

  it("handles month and view mode navigation events", () => {
    const registerResult = buildRegisterReport(mockReportData, "2026-11", "all");
    const onModeChange = vi.fn();
    const onMonthChange = vi.fn();

    render(
      <RegisterReportView
        result={registerResult}
        selectedMonth="2026-11"
        viewMode="cards"
        onViewModeChange={onModeChange}
        onMonthChange={onMonthChange}
        accMap={accMap}
      />,
    );

    // Click next month button
    const nextBtn = screen.getByTitle("Next month");
    fireEvent.click(nextBtn);
    expect(onMonthChange).toHaveBeenCalledWith("2026-12");

    // Click previous month button
    const prevBtn = screen.getByTitle("Previous month");
    fireEvent.click(prevBtn);
    expect(onMonthChange).toHaveBeenCalledWith("2026-10");

    // Click Book view toggle
    const bookViewBtn = screen.getByText("Book view");
    fireEvent.click(bookViewBtn);
    expect(onModeChange).toHaveBeenCalledWith("book");
  });
});

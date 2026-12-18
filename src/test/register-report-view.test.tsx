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
  it("renders Register Book matrix table with worker rows, X/A marks, cash badges, and totals", () => {
    const registerResult = buildRegisterReport(mockReportData, "2026-11", "all");

    render(
      <RegisterReportView
        result={registerResult}
        selectedMonth="2026-11"
        onMonthChange={vi.fn()}
      />,
    );

    // Table elements
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("P (X)")).toBeInTheDocument();
    expect(screen.getByText("Daily Total")).toBeInTheDocument();

    // Worker details
    expect(screen.getByText("Ramesh Kumar")).toBeInTheDocument();
    expect(screen.getAllByText("BB-0101").length).toBeGreaterThan(0);

    // Matrix shows X for Nov 1 and A for Nov 2, plus earned & cash
    expect(screen.getAllByText("X").length).toBeGreaterThan(0);
    expect(screen.getAllByText("A").length).toBeGreaterThan(0);
    expect(screen.getAllByText("₹200").length).toBeGreaterThan(0);

    // Jump to week shortcuts
    expect(screen.getByText("Jump to week:")).toBeInTheDocument();
    const w1Btn = screen.getByText(/W1 \(1–7\)/);
    expect(w1Btn).toBeInTheDocument();

    const scrollToSpy = vi.fn();
    Element.prototype.scrollTo = scrollToSpy;
    fireEvent.click(w1Btn);
    expect(scrollToSpy).toHaveBeenCalledWith({ left: 0, behavior: "smooth" });
  });

  it("opens inspection bottom sheet when a matrix day cell is clicked", () => {
    const registerResult = buildRegisterReport(mockReportData, "2026-11", "all");

    render(
      <RegisterReportView
        result={registerResult}
        selectedMonth="2026-11"
        onMonthChange={vi.fn()}
      />,
    );

    // Click on the first worked cell (Nov 1 for Ramesh Kumar)
    const workedCells = screen.getAllByTitle(/2026-11-01: Present \(X\)/);
    expect(workedCells.length).toBeGreaterThan(0);
    fireEvent.click(workedCells[0]!);

    // Sheet should open showing details
    expect(screen.getByText("Daily commission")).toBeInTheDocument();
    expect(screen.getByText("RCPT-2026-0001")).toBeInTheDocument();
  });

  it("handles month navigation events", () => {
    const registerResult = buildRegisterReport(mockReportData, "2026-11", "all");
    const onMonthChange = vi.fn();

    render(
      <RegisterReportView
        result={registerResult}
        selectedMonth="2026-11"
        onMonthChange={onMonthChange}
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
  });

  it("supports Cards view for mobile with clickable calendar day cells", () => {
    const registerResult = buildRegisterReport(mockReportData, "2026-11", "all");

    render(
      <RegisterReportView
        result={registerResult}
        selectedMonth="2026-11"
        onMonthChange={vi.fn()}
      />,
    );

    const cardsBtn = screen.getByRole("button", { name: "Cards" });
    fireEvent.click(cardsBtn);

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("Ramesh Kumar")).toBeInTheDocument();
    expect(screen.getByText("BB-0101")).toBeInTheDocument();

    const dayButtons = screen.getAllByRole("button", { name: /Ramesh Kumar, .*Present \(X\)/ });
    expect(dayButtons.length).toBeGreaterThan(0);
    fireEvent.click(dayButtons[0]!);

    expect(screen.getByText("Daily commission")).toBeInTheDocument();
    expect(screen.getByText("RCPT-2026-0001")).toBeInTheDocument();
  });

  it("supports zoom out, zoom in, reset zoom, and Totals jump in Book view", () => {
    const registerResult = buildRegisterReport(mockReportData, "2026-11", "all");

    render(
      <RegisterReportView
        result={registerResult}
        selectedMonth="2026-11"
        onMonthChange={vi.fn()}
      />,
    );

    const table = screen.getByRole("table");
    const zoomOutBtn = screen.getByRole("button", { name: "Zoom out" });
    const zoomInBtn = screen.getByRole("button", { name: "Zoom in" });
    const resetZoomBtn = screen.getByRole("button", { name: "Reset zoom" });

    expect(resetZoomBtn).toHaveTextContent("100%");
    expect(zoomInBtn).toBeDisabled();

    fireEvent.click(zoomOutBtn);
    expect(resetZoomBtn).toHaveTextContent("75%");
    expect(table.style.zoom).toBe("0.75");

    fireEvent.click(zoomOutBtn);
    expect(resetZoomBtn).toHaveTextContent("50%");
    expect(table.style.zoom).toBe("0.5");

    fireEvent.click(zoomOutBtn);
    expect(resetZoomBtn).toHaveTextContent("25%");
    expect(table.style.zoom).toBe("0.25");
    expect(zoomOutBtn).toBeDisabled();

    fireEvent.click(resetZoomBtn);
    expect(resetZoomBtn).toHaveTextContent("100%");

    // Totals jump button exists
    expect(screen.getByRole("button", { name: "Totals" })).toBeInTheDocument();
  });
});

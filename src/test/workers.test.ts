import { describe, expect, it } from "vitest";
import { maskAadhaar, validateAadhaar, verhoeffCheckDigit, verhoeffValid } from "@/lib/aadhaar";
import { decryptAadhaar, encryptAadhaar, hashAadhaar } from "@/lib/aadhaar-crypto";
import { formatINR, nonNegativeRupeesToPaise, normalizeMobile, rateOn, rupeesToPaise } from "@/lib/workers";

const withCheck = (eleven: string) => eleven + verhoeffCheckDigit(eleven);
const VALID = withCheck("23456789012");

describe("Aadhaar number is mandatory and validated", () => {
  it("rejects an empty number", () => {
    expect(validateAadhaar("")).not.toBeNull();
  });
  it("rejects numbers that are not 12 digits", () => {
    expect(validateAadhaar("12345")).toBe("Aadhaar number must be 12 digits.");
  });
  it("rejects numbers starting with 0 or 1", () => {
    expect(validateAadhaar(withCheck("12345678901"))).toBe("Aadhaar number cannot start with 0 or 1.");
  });
  it("accepts any 12-digit number starting with 2-9 (including test numbers)", () => {
    expect(validateAadhaar("232356789767")).toBeNull();
    expect(validateAadhaar("233243543389")).toBeNull();
  });
  it("verhoeff algorithm detects check digit typos", () => {
    const typo = VALID.slice(0, 11) + String((Number(VALID[11]) + 1) % 10);
    expect(verhoeffValid(typo)).toBe(false);
    expect(verhoeffValid(VALID)).toBe(true);
  });
  it("accepts a valid number with spaces", () => {
    expect(validateAadhaar(VALID.replace(/(\d{4})/g, "$1 "))).toBeNull();
  });
  it("staff see only the last 4 digits", () => {
    expect(maskAadhaar("9012")).toBe("XXXX XXXX 9012");
  });
});

describe("Aadhaar encryption", () => {
  it("round-trips and never stores the plain number", async () => {
    const c = await encryptAadhaar(VALID, "test-secret");
    expect(c).not.toContain(VALID);
    expect(await decryptAadhaar(c, "test-secret")).toBe(VALID);
  });
  it("same number gives the same duplicate-check hash", async () => {
    expect(await hashAadhaar(VALID, "k")).toBe(await hashAadhaar(VALID, "k"));
  });
});

describe("Daily rate with effective dates", () => {
  const agreements = [
    { daily_rate_paise: 10000, effective_from: "2026-01-01" },
    { daily_rate_paise: 15000, effective_from: "2026-03-15" },
  ];
  it("old days keep the old rate after a change", () => {
    expect(rateOn(agreements, "2026-03-14")).toBe(10000);
  });
  it("new rate applies from its start date", () => {
    expect(rateOn(agreements, "2026-03-15")).toBe(15000);
  });
  it("no rate before the first agreement", () => {
    expect(rateOn(agreements, "2025-12-31")).toBeNull();
  });
});

describe("Money and phone input", () => {
  it("₹150 is stored as 15000 paise", () => {
    expect(rupeesToPaise("150")).toBe(15000);
  });
  it("rejects zero or negative rates", () => {
    expect(rupeesToPaise("0")).toBeNull();
    expect(rupeesToPaise("-5")).toBeNull();
  });
  it("nonNegativeRupeesToPaise accepts zero and empty as 0 paise, and positive values", () => {
    expect(nonNegativeRupeesToPaise("")).toBe(0);
    expect(nonNegativeRupeesToPaise("0")).toBe(0);
    expect(nonNegativeRupeesToPaise("0.00")).toBe(0);
    expect(nonNegativeRupeesToPaise("500")).toBe(50000);
    expect(nonNegativeRupeesToPaise("₹ 1,500.50")).toBe(150050);
    expect(nonNegativeRupeesToPaise("-10")).toBeNull();
    expect(nonNegativeRupeesToPaise("abc")).toBeNull();
  });
  it("formats rupees in Indian style", () => {
    expect(formatINR(12345600)).toBe("₹1,23,456");
  });
  it("normalises +91 mobile numbers to 10 digits", () => {
    expect(normalizeMobile("+91 98765 43210")).toBe("9876543210");
    expect(normalizeMobile("12345")).toBeNull();
  });
  it("sorts workers alphabetically by full_name case-insensitively with worker_code tie-breaker", () => {
    const list = [
      { id: "3", full_name: "rahul sharma", worker_code: "BB-0003" },
      { id: "1", full_name: "Amit Kumar", worker_code: "BB-0002" },
      { id: "2", full_name: "Amit Kumar", worker_code: "BB-0001" },
      { id: "4", full_name: "Bikash Das", worker_code: "BB-0004" },
    ];
    const sorted = [...list].sort(
      (a, b) =>
        a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" }) ||
        a.worker_code.localeCompare(b.worker_code),
    );
    expect(sorted.map((w) => `${w.full_name} (${w.worker_code})`)).toEqual([
      "Amit Kumar (BB-0001)",
      "Amit Kumar (BB-0002)",
      "Bikash Das (BB-0004)",
      "rahul sharma (BB-0003)",
    ]);
  });
});

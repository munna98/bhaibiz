import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { Command, CommandInput } from "@/components/ui/command";
import { SearchInput } from "@/components/ui/search-input";

function ControlledSearchInput() {
  const [value, setValue] = useState("");
  return (
    <SearchInput
      placeholder="Search workers"
      value={value}
      onValueChange={setValue}
      clearLabel="Clear search"
    />
  );
}

describe("SearchInput", () => {
  it("shows clear icon only when input has text and clears on click", () => {
    render(<ControlledSearchInput />);

    const input = screen.getByPlaceholderText("Search workers") as HTMLInputElement;
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();

    fireEvent.change(input, { target: { value: "Ramesh" } });
    expect(input.value).toBe("Ramesh");

    const clearButton = screen.getByRole("button", { name: "Clear search" });
    fireEvent.click(clearButton);

    expect(input.value).toBe("");
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });
});

describe("CommandInput", () => {
  it("shows clear icon only when input has text and clears on click", () => {
    render(
      <Command>
        <CommandInput placeholder="Search worker..." clearLabel="Clear search" />
      </Command>,
    );

    const input = screen.getByPlaceholderText("Search worker...") as HTMLInputElement;
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();

    fireEvent.change(input, { target: { value: "Suresh" } });
    expect(input.value).toBe("Suresh");

    const clearButton = screen.getByRole("button", { name: "Clear search" });
    fireEvent.click(clearButton);

    expect(input.value).toBe("");
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });
});

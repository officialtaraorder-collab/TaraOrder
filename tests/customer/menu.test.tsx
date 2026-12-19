import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import CustomerApp from "@/components/customer-app";

describe("customer menu", () => {
  it("changes the rendered item list when categories switch", () => {
    render(<CustomerApp />);

    expect(screen.getByText("Espresso")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pastries" }));
    expect(screen.getByText("Butter Croissant")).toBeTruthy();
    expect(screen.queryByText("Espresso")).toBeNull();
  });

  it("adds a no-modifier item directly", () => {
    render(<CustomerApp />);

    fireEvent.click(screen.getByRole("button", { name: "Add Butter Croissant" }));
    expect(screen.getByText("1 item")).toBeTruthy();
  });
});

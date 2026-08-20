// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ReviewTabs } from "@/app/groups/[groupId]/review-tabs";
import type { ReviewScreenData } from "@/lib/review-screen";

vi.mock("@/app/groups/[groupId]/actions", () => ({
  saveGroupFeedbackAction: vi.fn(),
  saveIndividualFeedbackAction: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

const data: ReviewScreenData = {
  cycleId: "cycle-1",
  groupId: "group-1",
  groupName: "Group 1",
  weekLabel: "Week 1",
  pdfObjectPath: null,
  groupFeedback: { score: 8, comment: "Nice work" },
  members: [
    {
      userId: "u1",
      name: "Alice",
      email: "alice@example.com",
      hasIndividualFeedback: true,
      individualFeedback: { score: 9, comment: "Great" },
    },
    {
      userId: "u2",
      name: "Bob",
      email: "bob@example.com",
      hasIndividualFeedback: false,
      individualFeedback: null,
    },
  ],
};

describe("ReviewTabs", () => {
  it("shows the group tab by default, pre-filled with the existing group feedback", () => {
    render(<ReviewTabs data={data} />);

    expect(screen.getByRole("tab", { name: /gruppo/i }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByLabelText(/punteggio/i)).toHaveProperty("value", "8");
    expect(screen.getByLabelText(/commento/i)).toHaveProperty("value", "Nice work");
  });

  it("switches to the individual tab and shows the member review checklist", () => {
    render(<ReviewTabs data={data} />);

    fireEvent.click(screen.getByRole("tab", { name: /individuali/i }));

    expect(screen.getByText(/alice: valutato/i)).toBeTruthy();
    expect(screen.getByText(/bob: non ancora valutato/i)).toBeTruthy();
  });

  it("pre-fills the individual form with the selected student's existing feedback", () => {
    render(<ReviewTabs data={data} />);
    fireEvent.click(screen.getByRole("tab", { name: /individuali/i }));

    // Alice is selected by default (first member); her feedback is pre-filled.
    expect(screen.getByLabelText(/punteggio/i)).toHaveProperty("value", "9");
    expect(screen.getByLabelText(/commento/i)).toHaveProperty("value", "Great");
  });

  it("clears the form when switching the selected student to one with no feedback yet", () => {
    render(<ReviewTabs data={data} />);
    fireEvent.click(screen.getByRole("tab", { name: /individuali/i }));

    fireEvent.change(screen.getByLabelText(/studente/i), { target: { value: "u2" } });

    expect(screen.getByLabelText(/punteggio/i)).toHaveProperty("value", "");
    expect(screen.getByLabelText(/commento/i)).toHaveProperty("value", "");
  });
});

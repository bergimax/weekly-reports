// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FeedbackThread } from "@/app/groups/[groupId]/feedback/feedback-thread";
import type { MessagesClient, ThreadMessage } from "@/lib/messages-client";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function msg(id: string, body: string): ThreadMessage {
  return { id, body, createdAt: "2026-08-20T10:00:00.000Z", author: { id: "u1", name: "Alice" } };
}

describe("FeedbackThread", () => {
  it("loads and displays messages on mount", async () => {
    const client: MessagesClient = {
      listMessages: vi.fn(async () => [msg("m1", "Hello")]),
      sendMessage: vi.fn(),
    };
    render(<FeedbackThread feedbackId="f1" messagesClient={client} />);

    await waitFor(() => {
      expect(screen.getByText(/hello/i)).toBeTruthy();
    });
    expect(client.listMessages).toHaveBeenCalledWith("f1");
  });

  it("polls again after pollIntervalMs elapses", async () => {
    vi.useFakeTimers();
    const listMessages = vi.fn(async () => [msg("m1", "Hello")]);
    const client: MessagesClient = { listMessages, sendMessage: vi.fn() };

    render(<FeedbackThread feedbackId="f1" pollIntervalMs={1000} messagesClient={client} />);

    await act(async () => {
      await Promise.resolve();
    });
    expect(listMessages).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
    });
    expect(listMessages).toHaveBeenCalledTimes(2);
  });

  it("sends a new message and refreshes the list", async () => {
    let sent = false;
    const client: MessagesClient = {
      listMessages: vi.fn(async () => (sent ? [msg("m1", "Hi there")] : [])),
      sendMessage: vi.fn(async (_id, body) => {
        sent = true;
        return msg("m1", body);
      }),
    };
    render(<FeedbackThread feedbackId="f1" messagesClient={client} />);

    await waitFor(() => expect(client.listMessages).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText(/messaggio/i), { target: { value: "Hi there" } });
    fireEvent.click(screen.getByRole("button", { name: /invia/i }));

    await waitFor(() => {
      expect(client.sendMessage).toHaveBeenCalledWith("f1", "Hi there");
    });
    await waitFor(() => {
      expect(screen.getByText(/hi there/i)).toBeTruthy();
    });
  });

  it("shows an error message when loading the thread fails", async () => {
    const client: MessagesClient = {
      listMessages: vi.fn(async () => {
        throw new Error("Errore di rete.");
      }),
      sendMessage: vi.fn(),
    };
    render(<FeedbackThread feedbackId="f1" messagesClient={client} />);

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/errore di rete/i);
    });
  });
});

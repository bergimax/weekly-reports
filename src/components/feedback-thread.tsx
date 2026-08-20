"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createHttpMessagesClient,
  type MessagesClient,
  type ThreadMessage,
} from "@/lib/messages-client";

export type FeedbackThreadProps = {
  feedbackId: string;
  /** Default 20s, within the 15-30s range the issue asks for. */
  pollIntervalMs?: number;
  /** Injected in tests; defaults to the real HTTP client. */
  messagesClient?: MessagesClient;
};

export function FeedbackThread({
  feedbackId,
  pollIntervalMs = 20000,
  messagesClient,
}: FeedbackThreadProps) {
  const client = messagesClient ?? createHttpMessagesClient();
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await client.listMessages(feedbackId);
      setMessages(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedbackId]);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, pollIntervalMs);
    return () => clearInterval(interval);
  }, [refresh, pollIntervalMs]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const text = draft.trim();
      if (!text) return;
      try {
        await client.sendMessage(feedbackId, text);
        setDraft("");
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft, feedbackId, refresh],
  );

  return (
    <div>
      <ul>
        {messages.map((m) => (
          <li key={m.id}>
            <strong>{m.author.name}</strong>: {m.body}
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={handleSubmit}>
        <label>
          Messaggio
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <button type="submit">Invia</button>
      </form>
    </div>
  );
}

export type ThreadMessage = {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; name: string };
};

export type MessagesClient = {
  listMessages(feedbackId: string): Promise<ThreadMessage[]>;
  sendMessage(feedbackId: string, body: string): Promise<ThreadMessage>;
};

async function parseOrThrow(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error ?? `Richiesta fallita (${res.status}).`);
  }
  return data;
}

export function createHttpMessagesClient(): MessagesClient {
  return {
    async listMessages(feedbackId) {
      const res = await fetch(`/api/feedback/${feedbackId}/messages`);
      const data = await parseOrThrow(res);
      return data.messages;
    },
    async sendMessage(feedbackId, body) {
      const res = await fetch(`/api/feedback/${feedbackId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = await parseOrThrow(res);
      return data.message;
    },
  };
}

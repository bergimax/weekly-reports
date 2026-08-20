"use client";

import { useState } from "react";
import type { SyncResult } from "@/lib/classroom-sync";

export function SyncButton() {
  const [state, setState] = useState<
    { status: "idle" } | { status: "loading" } | { status: "done"; result: SyncResult } | { status: "error"; message: string }
  >({ status: "idle" });

  async function handleSync() {
    setState({ status: "loading" });
    try {
      const res = await fetch("/api/classroom/sync", { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        setState({ status: "error", message: body.error ?? `Request failed with ${res.status}` });
        return;
      }
      setState({ status: "done", result: body as SyncResult });
    } catch (err) {
      setState({ status: "error", message: err instanceof Error ? err.message : String(err) });
    }
  }

  return (
    <div>
      <button onClick={handleSync} disabled={state.status === "loading"}>
        {state.status === "loading" ? "Sincronizzazione…" : "Sincronizza"}
      </button>
      {state.status === "done" && (
        <p>
          Corsi sincronizzati: {state.result.coursesSynced}, studenti: {state.result.studentsSynced}, professori: {state.result.teachersSynced}
          {state.result.errors.length > 0 && (
            <>
              <br />
              Errori: {state.result.errors.map((e) => e.message).join("; ")}
            </>
          )}
        </p>
      )}
      {state.status === "error" && <p>Errore: {state.message}</p>}
    </div>
  );
}

"use client";

import { useState } from "react";
import type { ReviewScreenData } from "@/lib/review-screen";
import { saveGroupFeedbackAction, saveIndividualFeedbackAction } from "./actions";

export function ReviewTabs({ data }: { data: ReviewScreenData }) {
  const [tab, setTab] = useState<"group" | "individual">("group");
  const [selectedStudentId, setSelectedStudentId] = useState(data.members[0]?.userId ?? "");

  const selectedMember = data.members.find((m) => m.userId === selectedStudentId);

  return (
    <div>
      <div role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "group"}
          onClick={() => setTab("group")}
        >
          Valutazione di Gruppo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "individual"}
          onClick={() => setTab("individual")}
        >
          Valutazioni Individuali
        </button>
      </div>

      {tab === "group" && (
        <form action={saveGroupFeedbackAction}>
          <input type="hidden" name="cycleId" value={data.cycleId} />
          <input type="hidden" name="groupId" value={data.groupId} />
          <label>
            Punteggio
            <input
              type="number"
              name="score"
              defaultValue={data.groupFeedback?.score ?? ""}
              required
            />
          </label>
          <label>
            Commento
            <textarea name="comment" defaultValue={data.groupFeedback?.comment ?? ""} required />
          </label>
          <button type="submit">Salva valutazione di gruppo</button>
        </form>
      )}

      {tab === "individual" && (
        <div>
          <label>
            Studente
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
            >
              {data.members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name} {m.hasIndividualFeedback ? "(valutato)" : ""}
                </option>
              ))}
            </select>
          </label>

          <ul>
            {data.members.map((m) => (
              <li key={m.userId}>
                {m.name}: {m.hasIndividualFeedback ? "Valutato" : "Non ancora valutato"}
              </li>
            ))}
          </ul>

          {selectedMember && (
            <form action={saveIndividualFeedbackAction} key={selectedMember.userId}>
              <input type="hidden" name="cycleId" value={data.cycleId} />
              <input type="hidden" name="groupId" value={data.groupId} />
              <input type="hidden" name="targetUserId" value={selectedMember.userId} />
              <label>
                Punteggio
                <input
                  type="number"
                  name="score"
                  defaultValue={selectedMember.individualFeedback?.score ?? ""}
                  required
                />
              </label>
              <label>
                Commento
                <textarea
                  name="comment"
                  defaultValue={selectedMember.individualFeedback?.comment ?? ""}
                  required
                />
              </label>
              <button type="submit">Salva valutazione individuale</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

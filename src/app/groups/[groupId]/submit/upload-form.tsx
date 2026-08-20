"use client";

import { useCallback, useRef, useState } from "react";
import type { FileType } from "@prisma/client";
import {
  UPLOAD_CONTENT_TYPE,
  createHttpUploadClient,
  detectFileType,
  type UploadClient,
} from "@/lib/upload-client";

export type UploadFormProps = {
  cycleId: string;
  existingSubmission: { fileType: FileType; submittedAt: string } | null;
  /** Injected in tests; defaults to the real HTTP client against #6's endpoints. */
  uploadClient?: UploadClient;
};

type Status =
  | { kind: "idle" }
  | { kind: "uploading"; percent: number }
  | { kind: "success"; submittedAt: string }
  | { kind: "error"; message: string };

export function UploadForm({ cycleId, existingSubmission, uploadClient }: UploadFormProps) {
  const client = uploadClient ?? createHttpUploadClient();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    async (file: File) => {
      const fileType = detectFileType(file);
      if (!fileType) {
        setStatus({ kind: "error", message: "Sono ammessi solo file PDF o Word (.docx)." });
        return;
      }

      setStatus({ kind: "uploading", percent: 0 });
      try {
        const { uploadUrl, objectPath } = await client.requestUploadUrl(cycleId, fileType);
        await client.putFile(uploadUrl, file, UPLOAD_CONTENT_TYPE[fileType], (percent) =>
          setStatus({ kind: "uploading", percent }),
        );
        const { submittedAt } = await client.completeSubmission(cycleId, fileType, objectPath);
        setStatus({ kind: "success", submittedAt });
      } catch (err) {
        setStatus({ kind: "error", message: err instanceof Error ? err.message : String(err) });
      }
    },
    [cycleId, client],
  );

  return (
    <div>
      {existingSubmission && status.kind !== "success" && (
        <p>
          Hai già consegnato un file {existingSubmission.fileType} il{" "}
          {new Date(existingSubmission.submittedAt).toLocaleString()}. Un nuovo caricamento lo
          sostituirà.
        </p>
      )}

      <div
        role="button"
        tabIndex={0}
        data-testid="dropzone"
        aria-label="Trascina un file qui o clicca per selezionarlo"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files[0];
          if (file) handleFile(file);
        }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
        style={{
          border: dragOver ? "2px solid #2563eb" : "2px dashed #9ca3af",
          padding: "1.5rem",
          cursor: "pointer",
        }}
      >
        Trascina qui il file (PDF o Word) oppure clicca per selezionarlo
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx"
        style={{ display: "none" }}
        aria-label="Seleziona file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = "";
        }}
      />

      {status.kind === "uploading" && <p role="status">Caricamento in corso… {status.percent}%</p>}
      {status.kind === "success" && (
        <p role="status">
          Consegna effettuata con successo il {new Date(status.submittedAt).toLocaleString()}.
        </p>
      )}
      {status.kind === "error" && <p role="alert">{status.message}</p>}
    </div>
  );
}

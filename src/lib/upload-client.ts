import type { FileType } from "@prisma/client";

export const UPLOAD_CONTENT_TYPE: Record<FileType, string> = {
  PDF: "application/pdf",
  DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export function detectFileType(file: File): FileType | null {
  const name = file.name.toLowerCase();
  if (file.type === UPLOAD_CONTENT_TYPE.PDF || name.endsWith(".pdf")) return "PDF";
  if (file.type === UPLOAD_CONTENT_TYPE.DOCX || name.endsWith(".docx")) return "DOCX";
  return null;
}

export type UploadClient = {
  requestUploadUrl(
    cycleId: string,
    fileType: FileType,
  ): Promise<{ uploadUrl: string; objectPath: string }>;
  putFile(
    uploadUrl: string,
    file: File,
    contentType: string,
    onProgress: (percent: number) => void,
  ): Promise<void>;
  completeSubmission(
    cycleId: string,
    fileType: FileType,
    objectPath: string,
  ): Promise<{ submittedAt: string }>;
};

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error ?? `Richiesta fallita (${res.status}).`);
  }
  return data;
}

/** Real implementation, talking to the #6 endpoints. XHR (not fetch) for the
 * PUT so upload progress events are available. */
export function createHttpUploadClient(): UploadClient {
  return {
    async requestUploadUrl(cycleId, fileType) {
      const data = await postJson("/api/submissions/upload-url", { cycleId, fileType });
      return { uploadUrl: data.uploadUrl, objectPath: data.objectPath };
    },

    putFile(uploadUrl, file, contentType, onProgress) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", uploadUrl);
        xhr.setRequestHeader("Content-Type", contentType);
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            onProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Caricamento fallito (${xhr.status}).`));
        };
        xhr.onerror = () => reject(new Error("Errore di rete durante il caricamento."));
        xhr.send(file);
      });
    },

    async completeSubmission(cycleId, fileType, objectPath) {
      const data = await postJson("/api/submissions/complete", { cycleId, fileType, objectPath });
      return { submittedAt: data.submittedAt };
    },
  };
}

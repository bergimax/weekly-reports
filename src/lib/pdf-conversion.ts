import type { FileType } from "@prisma/client";
import type { ObjectStore } from "@/lib/storage";

export interface ConversionService {
  convertToPdf(fileBytes: Buffer, filename: string): Promise<Buffer>;
}

/** Where the converted PDF is saved, alongside the original submission object. */
export function buildConvertedObjectPath(cycleId: string): string {
  return `submissions/${cycleId}/converted.pdf`;
}

/**
 * Talks to a Gotenberg (https://gotenberg.dev) instance's LibreOffice route.
 * See _docs/services/pdf-conversion.md for how/where this service is deployed.
 */
export function createGotenbergConversionService(
  baseUrl = process.env.PDF_CONVERTER_URL,
  sharedSecret = process.env.PDF_CONVERTER_SECRET,
): ConversionService {
  if (!baseUrl) {
    throw new Error("PDF_CONVERTER_URL is not configured.");
  }

  return {
    async convertToPdf(fileBytes, filename) {
      const form = new FormData();
      form.append("files", new Blob([new Uint8Array(fileBytes)]), filename);

      const res = await fetch(`${baseUrl}/forms/libreoffice/convert`, {
        method: "POST",
        headers: sharedSecret ? { "X-Conversion-Secret": sharedSecret } : undefined,
        body: form,
      });

      if (!res.ok) {
        throw new Error(`Conversion service responded ${res.status}: ${await res.text()}`);
      }

      return Buffer.from(await res.arrayBuffer());
    },
  };
}

export type ConversionOutcome =
  | { status: "skipped"; reason: string }
  | { status: "converted"; pdfObjectPath: string }
  | { status: "failed"; error: string };

/**
 * Conversion trigger: automatic, synchronous, called right after a
 * Submission is recorded (see the /api/submissions/complete route) — not a
 * separate job/queue. Chosen for MVP simplicity; a failed conversion does
 * NOT fail the submission itself, since the original file is still usable
 * and #8 (viewer) can be pointed at whichever object exists.
 */
export async function convertSubmissionIfNeeded(
  deps: { store: ObjectStore; conversion: ConversionService },
  cycleId: string,
  fileType: FileType,
  objectPath: string,
): Promise<ConversionOutcome> {
  if (fileType !== "DOCX") {
    return { status: "skipped", reason: "Only DOCX submissions require conversion." };
  }

  try {
    const original = await deps.store.download(objectPath);
    const pdfBytes = await deps.conversion.convertToPdf(original, "submission.docx");
    const pdfObjectPath = buildConvertedObjectPath(cycleId);
    await deps.store.upload(pdfObjectPath, pdfBytes, "application/pdf");
    return { status: "converted", pdfObjectPath };
  } catch (err) {
    return { status: "failed", error: err instanceof Error ? err.message : String(err) };
  }
}

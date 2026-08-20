import { describe, expect, it, vi } from "vitest";
import type { ObjectStore } from "@/lib/storage";
import { buildConvertedObjectPath, convertSubmissionIfNeeded, type ConversionService } from "@/lib/pdf-conversion";

function fakeStore(files: Record<string, Buffer> = {}): ObjectStore & { files: Record<string, Buffer> } {
  return {
    files,
    download: vi.fn(async (path: string) => {
      const data = files[path];
      if (!data) throw new Error(`not found: ${path}`);
      return data;
    }),
    upload: vi.fn(async (path: string, data: Buffer) => {
      files[path] = data;
    }),
  };
}

describe("convertSubmissionIfNeeded", () => {
  it("skips PDF submissions without touching storage or the conversion service", async () => {
    const store = fakeStore();
    const conversion: ConversionService = { convertToPdf: vi.fn() };

    const outcome = await convertSubmissionIfNeeded(
      { store, conversion },
      "cycle-1",
      "PDF",
      "submissions/cycle-1/submission.pdf",
    );

    expect(outcome).toEqual({ status: "skipped", reason: expect.any(String) });
    expect(store.download).not.toHaveBeenCalled();
    expect(conversion.convertToPdf).not.toHaveBeenCalled();
  });

  it("downloads, converts, and uploads a DOCX submission to the converted path", async () => {
    const original = Buffer.from("fake docx bytes");
    const converted = Buffer.from("fake pdf bytes");
    const store = fakeStore({ "submissions/cycle-1/submission.docx": original });
    const conversion: ConversionService = { convertToPdf: vi.fn(async () => converted) };

    const outcome = await convertSubmissionIfNeeded(
      { store, conversion },
      "cycle-1",
      "DOCX",
      "submissions/cycle-1/submission.docx",
    );

    expect(outcome).toEqual({ status: "converted", pdfObjectPath: buildConvertedObjectPath("cycle-1") });
    expect(conversion.convertToPdf).toHaveBeenCalledWith(original, "submission.docx");
    expect(store.files[buildConvertedObjectPath("cycle-1")]).toEqual(converted);
  });

  it("reports a failed outcome instead of throwing when the conversion service errors", async () => {
    const store = fakeStore({ "submissions/cycle-1/submission.docx": Buffer.from("x") });
    const conversion: ConversionService = {
      convertToPdf: vi.fn(async () => {
        throw new Error("conversion service 500");
      }),
    };

    const outcome = await convertSubmissionIfNeeded(
      { store, conversion },
      "cycle-1",
      "DOCX",
      "submissions/cycle-1/submission.docx",
    );

    expect(outcome).toEqual({ status: "failed", error: expect.stringContaining("500") });
  });

  it("reports a failed outcome when the original object can't be downloaded", async () => {
    const store = fakeStore(); // empty: download will throw "not found"
    const conversion: ConversionService = { convertToPdf: vi.fn() };

    const outcome = await convertSubmissionIfNeeded(
      { store, conversion },
      "cycle-1",
      "DOCX",
      "submissions/cycle-1/submission.docx",
    );

    expect(outcome.status).toBe("failed");
    expect(conversion.convertToPdf).not.toHaveBeenCalled();
  });
});

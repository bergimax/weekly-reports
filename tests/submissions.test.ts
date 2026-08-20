import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { UploadUrlIssuer } from "@/lib/storage";
import {
  CycleNotFoundError,
  InvalidFileTypeError,
  ObjectPathMismatchError,
  assertValidFileType,
  completeSubmission,
  getCycleGroupId,
  issueSubmissionUploadUrl,
} from "@/lib/submissions";

describe("assertValidFileType", () => {
  it("accepts PDF and DOCX", () => {
    expect(assertValidFileType("PDF")).toBe("PDF");
    expect(assertValidFileType("DOCX")).toBe("DOCX");
  });

  it("rejects anything else, including client-controlled strings", () => {
    expect(() => assertValidFileType("EXE")).toThrow(InvalidFileTypeError);
    expect(() => assertValidFileType("pdf")).toThrow(InvalidFileTypeError); // case-sensitive, matches the Prisma enum
    expect(() => assertValidFileType(undefined)).toThrow(InvalidFileTypeError);
  });
});

describe("getCycleGroupId", () => {
  it("returns the groupId for an existing cycle", async () => {
    const db = {
      feedbackCycle: { findUnique: vi.fn(async () => ({ groupId: "g1" })) },
    } as unknown as PrismaClient;
    await expect(getCycleGroupId(db, "c1")).resolves.toBe("g1");
  });

  it("throws CycleNotFoundError for a missing cycle", async () => {
    const db = {
      feedbackCycle: { findUnique: vi.fn(async () => null) },
    } as unknown as PrismaClient;
    await expect(getCycleGroupId(db, "missing")).rejects.toBeInstanceOf(CycleNotFoundError);
  });
});

describe("issueSubmissionUploadUrl", () => {
  it("issues a signed URL for the deterministic per-cycle object path", async () => {
    const issuer: UploadUrlIssuer = {
      getUploadUrl: vi.fn(async (objectPath, contentType) => ({
        url: `https://signed.example/${objectPath}?ct=${contentType}`,
        expiresAt: new Date("2030-01-01T00:00:00Z"),
      })),
    };

    const result = await issueSubmissionUploadUrl(issuer, "cycle-1", "PDF");

    expect(result.objectPath).toBe("submissions/cycle-1/submission.pdf");
    expect(result.fileType).toBe("PDF");
    expect(result.uploadUrl).toContain("submissions/cycle-1/submission.pdf");
  });

  it("rejects an invalid fileType before calling the issuer", async () => {
    const issuer: UploadUrlIssuer = { getUploadUrl: vi.fn() };
    await expect(issueSubmissionUploadUrl(issuer, "cycle-1", "EXE")).rejects.toBeInstanceOf(
      InvalidFileTypeError,
    );
    expect(issuer.getUploadUrl).not.toHaveBeenCalled();
  });
});

describe("completeSubmission", () => {
  function fakeDb() {
    const rows = new Map<string, { cycleId: string; fileUrl: string; fileType: string }>();
    return {
      rows,
      db: {
        submission: {
          upsert: vi.fn(async ({ where, create, update }: any) => {
            const existing = rows.get(where.cycleId);
            const row = existing ? { ...existing, ...update } : { cycleId: where.cycleId, ...create };
            rows.set(where.cycleId, row);
            return row;
          }),
        },
      } as unknown as PrismaClient,
    };
  }

  it("creates a Submission on first upload", async () => {
    const { db, rows } = fakeDb();
    const result = await completeSubmission(db, "cycle-1", "PDF", "submissions/cycle-1/submission.pdf");
    expect(result.fileUrl).toBe("submissions/cycle-1/submission.pdf");
    expect(rows.size).toBe(1);
  });

  it("overwrites the existing Submission on a second upload for the same cycle (explicit upsert behavior)", async () => {
    const { db, rows } = fakeDb();
    await completeSubmission(db, "cycle-1", "PDF", "submissions/cycle-1/submission.pdf");
    await completeSubmission(db, "cycle-1", "PDF", "submissions/cycle-1/submission.pdf");

    expect(rows.size).toBe(1); // still one row, not two
    expect(db.submission.upsert).toHaveBeenCalledTimes(2);
  });

  it("rejects an objectPath that doesn't match the expected deterministic path", async () => {
    const { db } = fakeDb();
    await expect(
      completeSubmission(db, "cycle-1", "PDF", "submissions/some-other-cycle/submission.pdf"),
    ).rejects.toBeInstanceOf(ObjectPathMismatchError);
  });

  it("rejects an invalid fileType", async () => {
    const { db } = fakeDb();
    await expect(
      completeSubmission(db, "cycle-1", "EXE", "submissions/cycle-1/submission.pdf"),
    ).rejects.toBeInstanceOf(InvalidFileTypeError);
  });
});

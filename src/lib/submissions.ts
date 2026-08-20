import type { FileType, PrismaClient, Submission } from "@prisma/client";
import {
  CONTENT_TYPE_BY_FILE_TYPE,
  buildSubmissionObjectPath,
  type UploadUrlIssuer,
} from "@/lib/storage";

const VALID_FILE_TYPES: readonly FileType[] = ["PDF", "DOCX"];

export class InvalidFileTypeError extends Error {
  constructor(value: unknown) {
    super(`Unsupported file type: ${String(value)}. Only PDF and DOCX are accepted.`);
    this.name = "InvalidFileTypeError";
  }
}

export class CycleNotFoundError extends Error {
  constructor(cycleId: string) {
    super(`FeedbackCycle ${cycleId} does not exist.`);
    this.name = "CycleNotFoundError";
  }
}

export class ObjectPathMismatchError extends Error {
  constructor() {
    super("objectPath does not match the expected path for this cycle/fileType.");
    this.name = "ObjectPathMismatchError";
  }
}

export function assertValidFileType(value: unknown): FileType {
  if (typeof value !== "string" || !VALID_FILE_TYPES.includes(value as FileType)) {
    throw new InvalidFileTypeError(value);
  }
  return value as FileType;
}

export async function getCycleGroupId(db: PrismaClient, cycleId: string): Promise<string> {
  const cycle = await db.feedbackCycle.findUnique({
    where: { id: cycleId },
    select: { groupId: true },
  });
  if (!cycle) throw new CycleNotFoundError(cycleId);
  return cycle.groupId;
}

export async function issueSubmissionUploadUrl(
  issuer: UploadUrlIssuer,
  cycleId: string,
  fileTypeInput: unknown,
): Promise<{ uploadUrl: string; objectPath: string; fileType: FileType; expiresAt: Date }> {
  const fileType = assertValidFileType(fileTypeInput);
  const objectPath = buildSubmissionObjectPath(cycleId, fileType);
  const { url, expiresAt } = await issuer.getUploadUrl(objectPath, CONTENT_TYPE_BY_FILE_TYPE[fileType]);
  return { uploadUrl: url, objectPath, fileType, expiresAt };
}

/**
 * Records a Submission after the client has finished uploading directly to
 * GCS. A second submission for the same cycle overwrites the first: the
 * object path is deterministic per (cycleId, fileType), and this is an
 * upsert on Submission.cycleId (which is @unique, i.e. one Submission per
 * cycle) rather than a rejection. This is the explicit, chosen behavior for
 * a repeat upload on the same FeedbackCycle.
 */
export async function completeSubmission(
  db: PrismaClient,
  cycleId: string,
  fileTypeInput: unknown,
  objectPath: string,
): Promise<Submission> {
  const fileType = assertValidFileType(fileTypeInput);
  const expectedPath = buildSubmissionObjectPath(cycleId, fileType);
  if (objectPath !== expectedPath) {
    throw new ObjectPathMismatchError();
  }

  return db.submission.upsert({
    where: { cycleId },
    create: { cycleId, fileUrl: objectPath, fileType },
    update: { fileUrl: objectPath, fileType, submittedAt: new Date() },
  });
}

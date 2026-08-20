import { Storage } from "@google-cloud/storage";
import type { FileType } from "@prisma/client";

export const CONTENT_TYPE_BY_FILE_TYPE: Record<FileType, string> = {
  PDF: "application/pdf",
  DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export const EXTENSION_BY_FILE_TYPE: Record<FileType, string> = {
  PDF: "pdf",
  DOCX: "docx",
};

/** Deterministic per-cycle path: a re-upload overwrites the same object. */
export function buildSubmissionObjectPath(cycleId: string, fileType: FileType): string {
  return `submissions/${cycleId}/submission.${EXTENSION_BY_FILE_TYPE[fileType]}`;
}

export interface UploadUrlIssuer {
  getUploadUrl(
    objectPath: string,
    contentType: string,
  ): Promise<{ url: string; expiresAt: Date }>;
}

export interface ReadUrlIssuer {
  getReadUrl(objectPath: string): Promise<{ url: string; expiresAt: Date }>;
}

export interface ObjectStore {
  download(objectPath: string): Promise<Buffer>;
  upload(objectPath: string, data: Buffer, contentType: string): Promise<void>;
}

function createStorageClient(): Storage {
  const keyJson = process.env.GCS_SERVICE_ACCOUNT_KEY;
  if (keyJson) {
    return new Storage({ credentials: JSON.parse(keyJson) });
  }
  // Falls back to Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS, etc).
  return new Storage();
}

let cachedStorage: Storage | undefined;

export function createGcsUploadUrlIssuer(bucketName = process.env.GCS_BUCKET): UploadUrlIssuer {
  if (!bucketName) {
    throw new Error("GCS_BUCKET is not configured.");
  }
  cachedStorage ??= createStorageClient();
  const bucket = cachedStorage.bucket(bucketName);

  return {
    async getUploadUrl(objectPath, contentType) {
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      const [url] = await bucket.file(objectPath).getSignedUrl({
        version: "v4",
        action: "write",
        expires: expiresAt,
        contentType,
      });
      return { url, expiresAt };
    },
  };
}

export function createGcsReadUrlIssuer(bucketName = process.env.GCS_BUCKET): ReadUrlIssuer {
  if (!bucketName) {
    throw new Error("GCS_BUCKET is not configured.");
  }
  cachedStorage ??= createStorageClient();
  const bucket = cachedStorage.bucket(bucketName);

  return {
    async getReadUrl(objectPath) {
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      const [url] = await bucket.file(objectPath).getSignedUrl({
        version: "v4",
        action: "read",
        expires: expiresAt,
      });
      return { url, expiresAt };
    },
  };
}

export function createGcsObjectStore(bucketName = process.env.GCS_BUCKET): ObjectStore {
  if (!bucketName) {
    throw new Error("GCS_BUCKET is not configured.");
  }
  cachedStorage ??= createStorageClient();
  const bucket = cachedStorage.bucket(bucketName);

  return {
    async download(objectPath) {
      const [data] = await bucket.file(objectPath).download();
      return data;
    },
    async upload(objectPath, data, contentType) {
      await bucket.file(objectPath).save(data, { contentType });
    },
  };
}

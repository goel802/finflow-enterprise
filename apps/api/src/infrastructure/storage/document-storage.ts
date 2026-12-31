import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export class DocumentStorageError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, message: string, statusCode = 500) {
    super(message);
    this.name = "DocumentStorageError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface SaveDocumentOptions {
  mimeType: string;
  maxSizeBytes?: number;
}

export interface StoredDocumentResult {
  storageKey: string;
  fileSize: number;
  checksum: string;
}

export interface DocumentStorageAdapter {
  save(
    storageKey: string,
    content: Buffer,
    options: SaveDocumentOptions,
  ): Promise<StoredDocumentResult>;
  get(storageKey: string): Promise<Buffer>;
  exists(storageKey: string): Promise<boolean>;
  delete(storageKey: string): Promise<void>;
  getMetadata(storageKey: string): Promise<{ fileSize: number; checksum: string }>;
}

export function computeSha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

/**
 * Local filesystem storage adapter for development and testing.
 * Stores files outside any publicly served directory and prevents path traversal.
 * Production deployments should swap in an S3/GCS ObjectStorageAdapter implementing
 * DocumentStorageAdapter.
 */
export class LocalDocumentStorageAdapter implements DocumentStorageAdapter {
  private readonly explicitRootDir?: string;

  constructor(rootDir?: string) {
    this.explicitRootDir = rootDir ? path.resolve(rootDir) : undefined;
  }

  private getRootDir(): string {
    if (this.explicitRootDir) {
      return this.explicitRootDir;
    }
    return path.resolve(
      process.env.DOCUMENT_STORAGE_ROOT ??
        path.resolve(process.cwd(), "storage", "documents"),
    );
  }

  private resolveSafePath(storageKey: string): string {
    if (
      !storageKey ||
      storageKey.includes("\0") ||
      storageKey.includes("..") ||
      path.isAbsolute(storageKey)
    ) {
      throw new DocumentStorageError(
        "INVALID_STORAGE_KEY",
        "Invalid document storage key",
        400,
      );
    }

    const normalized = storageKey.replace(/\\/g, "/");
    if (!/^[a-zA-Z0-9._/-]+$/.test(normalized)) {
      throw new DocumentStorageError(
        "INVALID_STORAGE_KEY",
        "Storage key contains unsupported characters",
        400,
      );
    }

    const rootDir = this.getRootDir();
    const resolved = path.resolve(rootDir, normalized);
    const rootWithSep = rootDir.endsWith(path.sep)
      ? rootDir
      : `${rootDir}${path.sep}`;

    if (!resolved.startsWith(rootWithSep)) {
      throw new DocumentStorageError(
        "PATH_TRAVERSAL_BLOCKED",
        "Resolved storage path escapes storage root",
        400,
      );
    }

    return resolved;
  }

  async save(
    storageKey: string,
    content: Buffer,
    options: SaveDocumentOptions,
  ): Promise<StoredDocumentResult> {
    if (options.mimeType !== "application/pdf") {
      throw new DocumentStorageError(
        "INVALID_MIME_TYPE",
        `Unsupported MIME type "${options.mimeType}". Expected application/pdf.`,
        400,
      );
    }

    if (!storageKey.toLowerCase().endsWith(".pdf")) {
      throw new DocumentStorageError(
        "INVALID_FILE_EXTENSION",
        "Storage key must end with .pdf",
        400,
      );
    }

    const maxBytes = options.maxSizeBytes ?? MAX_DOCUMENT_SIZE_BYTES;
    if (content.length === 0) {
      throw new DocumentStorageError(
        "EMPTY_DOCUMENT",
        "Cannot store an empty document",
        400,
      );
    }
    if (content.length > maxBytes) {
      throw new DocumentStorageError(
        "FILE_TOO_LARGE",
        `Document size (${content.length} bytes) exceeds maximum (${maxBytes} bytes)`,
        400,
      );
    }

    const targetPath = this.resolveSafePath(storageKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, content);

    return {
      storageKey,
      fileSize: content.length,
      checksum: computeSha256(content),
    };
  }

  async get(storageKey: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      return await fs.readFile(targetPath);
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code === "ENOENT") {
        throw new DocumentStorageError(
          "DOCUMENT_FILE_MISSING",
          "Stored document file could not be found",
          404,
        );
      }
      throw new DocumentStorageError(
        "STORAGE_READ_ERROR",
        "Failed to read stored document",
        500,
      );
    }
  }

  async exists(storageKey: string): Promise<boolean> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.access(targetPath);
      return true;
    } catch {
      return false;
    }
  }

  async delete(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.unlink(targetPath);
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code !== "ENOENT") {
        throw new DocumentStorageError(
          "STORAGE_DELETE_ERROR",
          "Failed to delete stored document",
          500,
        );
      }
    }
  }

  async getMetadata(
    storageKey: string,
  ): Promise<{ fileSize: number; checksum: string }> {
    const content = await this.get(storageKey);
    return {
      fileSize: content.length,
      checksum: computeSha256(content),
    };
  }
}

export const defaultDocumentStorage: DocumentStorageAdapter =
  new LocalDocumentStorageAdapter();

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DocumentStorageError,
  LocalDocumentStorageAdapter,
} from "./document-storage.js";

describe("LocalDocumentStorageAdapter", () => {
  const testRoot = path.join(os.tmpdir(), `finflow-storage-test-${Date.now()}`);
  const storage = new LocalDocumentStorageAdapter(testRoot);

  after(async () => {
    await fs.rm(testRoot, { recursive: true, force: true });
  });

  it("saves, reads, checks existence, reads metadata, and deletes valid PDFs", async () => {
    const content = Buffer.from("%PDF-1.4\n%test\n%%EOF");
    const key = "org-test/invoices/inv-1/test.pdf";

    const saved = await storage.save(key, content, {
      mimeType: "application/pdf",
    });
    assert.equal(saved.fileSize, content.length);
    assert.equal(saved.checksum.length, 64);

    assert.equal(await storage.exists(key), true);
    const readBack = await storage.get(key);
    assert.deepEqual(readBack, content);

    const meta = await storage.getMetadata(key);
    assert.equal(meta.checksum, saved.checksum);

    await storage.delete(key);
    assert.equal(await storage.exists(key), false);
  });

  it("blocks path traversal, invalid MIME type, invalid extension, empty, and oversized files", async () => {
    const content = Buffer.from("%PDF-1.4\n");

    await assert.rejects(
      () => storage.save("../escape.pdf", content, { mimeType: "application/pdf" }),
      (err: unknown) =>
        err instanceof DocumentStorageError && err.code === "INVALID_STORAGE_KEY",
    );

    await assert.rejects(
      () => storage.save("org/a.pdf", content, { mimeType: "text/plain" }),
      (err: unknown) =>
        err instanceof DocumentStorageError && err.code === "INVALID_MIME_TYPE",
    );

    await assert.rejects(
      () => storage.save("org/a.exe", content, { mimeType: "application/pdf" }),
      (err: unknown) =>
        err instanceof DocumentStorageError && err.code === "INVALID_FILE_EXTENSION",
    );

    await assert.rejects(
      () => storage.save("org/empty.pdf", Buffer.alloc(0), { mimeType: "application/pdf" }),
      (err: unknown) =>
        err instanceof DocumentStorageError && err.code === "EMPTY_DOCUMENT",
    );

    await assert.rejects(
      () =>
        storage.save("org/big.pdf", Buffer.alloc(200), {
          mimeType: "application/pdf",
          maxSizeBytes: 100,
        }),
      (err: unknown) =>
        err instanceof DocumentStorageError && err.code === "FILE_TOO_LARGE",
    );
  });
});

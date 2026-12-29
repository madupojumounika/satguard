import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export interface ZenodoFileMeta {
  key: string;
  sizeBytes: number;
  checksum: string | null;
  checksumAlgorithm: string | null;
  expectedHash: string | null;
  downloadUrl: string;
  isLargeFile: boolean;
}

export interface ZenodoRecordMetadata {
  recordId: string;
  title: string;
  doi: string;
  license: string;
  version: string | null;
  publicationDate: string | null;
  recordUrl: string;
  retrievedAt: string;
  files: ZenodoFileMeta[];
}

export type DownloadJobPhase =
  | 'idle'
  | 'awaiting_confirmation'
  | 'downloading'
  | 'verifying'
  | 'ingesting'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface DownloadJobStatus {
  datasetId: string;
  phase: DownloadJobPhase;
  fileKey: string | null;
  downloadedBytes: number;
  totalBytes: number;
  progressPct: number;
  availableDiskBytes: number | null;
  checksumAlgorithm: string | null;
  expectedChecksum: string | null;
  computedChecksum: string | null;
  checksumVerified: boolean | null;
  duplicateSkipped: boolean;
  validationStatus: 'pending' | 'verified' | 'failed' | 'unverified';
  ingestionStatus: 'pending' | 'ingested' | 'failed';
  ingestedRecords: number;
  ingestedChannels: number;
  rejectedRows: number;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export const LARGE_FILE_CONFIRM_BYTES = 100 * 1024 * 1024;

let datasetsRootOverride: string | null = null;

export function setDatasetsStorageRoot(dirPath: string | null) {
  datasetsRootOverride = dirPath;
}

export function getDatasetsStorageRoot(): string {
  if (datasetsRootOverride) return datasetsRootOverride;
  if (process.env.SATGUARD_DATASETS_DIR) {
    return path.resolve(process.env.SATGUARD_DATASETS_DIR);
  }
  return path.resolve(process.cwd(), '..', 'datasets');
}

const ZENODO_METADATA_CACHE = new Map<string, { fetchedAt: number; meta: ZenodoRecordMetadata }>();
const DOWNLOAD_JOBS = new Map<string, DownloadJobStatus>();
const ACTIVE_ABORTS = new Map<string, AbortController>();

export function clearZenodoMetadataCache() {
  ZENODO_METADATA_CACHE.clear();
  DOWNLOAD_JOBS.clear();
}

function parseChecksum(raw: unknown): {
  checksum: string | null;
  algorithm: string | null;
  hash: string | null;
} {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { checksum: null, algorithm: null, hash: null };
  }
  const idx = raw.indexOf(':');
  if (idx === -1) {
    return { checksum: raw.trim(), algorithm: 'md5', hash: raw.trim().toLowerCase() };
  }
  const algo = raw.slice(0, idx).trim().toLowerCase();
  const hash = raw.slice(idx + 1).trim().toLowerCase();
  return { checksum: raw.trim(), algorithm: algo, hash };
}

export function getDownloadStatus(datasetId: string): DownloadJobStatus {
  return (
    DOWNLOAD_JOBS.get(datasetId) ?? {
      datasetId,
      phase: 'idle',
      fileKey: null,
      downloadedBytes: 0,
      totalBytes: 0,
      progressPct: 0,
      availableDiskBytes: null,
      checksumAlgorithm: null,
      expectedChecksum: null,
      computedChecksum: null,
      checksumVerified: null,
      duplicateSkipped: false,
      validationStatus: 'pending',
      ingestionStatus: 'pending',
      ingestedRecords: 0,
      ingestedChannels: 0,
      rejectedRows: 0,
      error: null,
      startedAt: null,
      completedAt: null,
    }
  );
}

export function updateDownloadStatus(
  datasetId: string,
  patch: Partial<DownloadJobStatus>
): DownloadJobStatus {
  const next: DownloadJobStatus = {
    ...getDownloadStatus(datasetId),
    ...patch,
    datasetId,
  };
  DOWNLOAD_JOBS.set(datasetId, next);
  return next;
}

export function cancelActiveDownload(datasetId: string): boolean {
  const controller = ACTIVE_ABORTS.get(datasetId);
  if (!controller) return false;
  controller.abort();
  ACTIVE_ABORTS.delete(datasetId);
  updateDownloadStatus(datasetId, {
    phase: 'cancelled',
    error: 'Download cancelled by operator.',
    completedAt: new Date().toISOString(),
  });
  return true;
}

export async function fetchZenodoRecordMetadata(
  recordId: string,
  forceRefresh = false
): Promise<ZenodoRecordMetadata> {
  const cached = ZENODO_METADATA_CACHE.get(recordId);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < 3600 * 1000) {
    return cached.meta;
  }

  const response = await fetch(`https://zenodo.org/api/records/${recordId}`, {
    signal: AbortSignal.timeout(10000),
    headers: {
      Accept: 'application/json',
      'User-Agent': 'SatGuardAI/1.0',
    },
  });
  if (!response.ok) {
    throw new Error(`Zenodo API returned HTTP ${response.status} for record ${recordId}.`);
  }

  const payload = (await response.json()) as {
    doi?: string;
    metadata?: {
      title?: string;
      license?: { id?: string };
      version?: string;
      publication_date?: string;
    };
    files?: Array<{
      key?: string;
      size?: number;
      checksum?: string;
      links?: { self?: string; content?: string };
    }>;
  };

  const files: ZenodoFileMeta[] = (payload.files ?? []).map((f) => {
    const key = f.key ?? 'unknown';
    const sizeBytes = Number(f.size ?? 0);
    const parsedCs = parseChecksum(f.checksum);
    const selfUrl = f.links?.self;
    const isDirectContentSelf =
      typeof selfUrl === 'string' &&
      (selfUrl.includes('/content') || selfUrl.includes('download=1'));
    const downloadUrl =
      f.links?.content ||
      (isDirectContentSelf ? selfUrl : undefined) ||
      `https://zenodo.org/records/${recordId}/files/${encodeURIComponent(key)}?download=1`;

    return {
      key,
      sizeBytes,
      checksum: parsedCs.checksum,
      checksumAlgorithm: parsedCs.algorithm,
      expectedHash: parsedCs.hash,
      downloadUrl,
      isLargeFile: sizeBytes > LARGE_FILE_CONFIRM_BYTES,
    };
  });

  const meta: ZenodoRecordMetadata = {
    recordId,
    title: payload.metadata?.title ?? `Zenodo Record ${recordId}`,
    doi: payload.doi ?? `10.5281/zenodo.${recordId}`,
    license: payload.metadata?.license?.id ?? 'See Zenodo Record',
    version: payload.metadata?.version ?? null,
    publicationDate: payload.metadata?.publication_date ?? null,
    recordUrl: `https://zenodo.org/records/${recordId}`,
    retrievedAt: new Date().toISOString(),
    files,
  };

  ZENODO_METADATA_CACHE.set(recordId, { fetchedAt: Date.now(), meta });
  return meta;
}

export async function getAvailableDiskBytes(targetDir: string): Promise<number | null> {
  try {
    await fs.mkdir(targetDir, { recursive: true });
    const stats = await fs.statfs(targetDir);
    return Number(stats.bavail) * Number(stats.bsize);
  } catch {
    return null;
  }
}

export async function computeFileDigest(
  filePath: string,
  algorithm = 'md5'
): Promise<string> {
  const fh = await fs.open(filePath, 'r');
  try {
    const hasher = crypto.createHash(algorithm);
    const buf = Buffer.alloc(1024 * 512);
    let offset = 0;
    while (true) {
      const { bytesRead } = await fh.read(buf, 0, buf.length, offset);
      if (bytesRead === 0) break;
      hasher.update(buf.subarray(0, bytesRead));
      offset += bytesRead;
    }
    return hasher.digest('hex').toLowerCase();
  } finally {
    await fh.close();
  }
}

export async function downloadAndVerifyZenodoFile(options: {
  datasetId: string;
  file: ZenodoFileMeta;
  confirmLargeDownload?: boolean;
  overwrite?: boolean;
}): Promise<{
  filePath: string;
  duplicateSkipped: boolean;
  computedChecksum: string | null;
  checksumVerified: boolean;
  sizeBytes: number;
}> {
  const { datasetId, file, confirmLargeDownload = false, overwrite = false } = options;
  if (ACTIVE_ABORTS.has(datasetId)) {
    throw new Error('A download is already in progress for this dataset.');
  }

  const targetDir = path.join(getDatasetsStorageRoot(), datasetId);
  await fs.mkdir(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, path.basename(file.key));
  const partPath = `${targetPath}.part`;

  const availableDiskBytes = await getAvailableDiskBytes(targetDir);

  if (file.isLargeFile && !confirmLargeDownload) {
    updateDownloadStatus(datasetId, {
      phase: 'awaiting_confirmation',
      fileKey: file.key,
      downloadedBytes: 0,
      totalBytes: file.sizeBytes,
      progressPct: 0,
      availableDiskBytes,
      checksumAlgorithm: file.checksumAlgorithm,
      expectedChecksum: file.expectedHash,
      computedChecksum: null,
      checksumVerified: null,
      duplicateSkipped: false,
      validationStatus: 'pending',
      ingestionStatus: 'pending',
      error: `Large file confirmation required (${(file.sizeBytes / (1024 * 1024)).toFixed(1)} MB).`,
      startedAt: new Date().toISOString(),
      completedAt: null,
    });
    throw new Error('LARGE_FILE_CONFIRMATION_REQUIRED');
  }

  if (availableDiskBytes !== null && availableDiskBytes < file.sizeBytes * 1.1) {
    const errMsg = `Insufficient storage space: need ${(
      (file.sizeBytes * 1.1) /
      (1024 * 1024)
    ).toFixed(1)} MB, available ${(availableDiskBytes / (1024 * 1024)).toFixed(1)} MB.`;
    updateDownloadStatus(datasetId, {
      phase: 'failed',
      fileKey: file.key,
      totalBytes: file.sizeBytes,
      availableDiskBytes,
      validationStatus: 'failed',
      error: errMsg,
      completedAt: new Date().toISOString(),
    });
    throw new Error(errMsg);
  }

  if (!overwrite) {
    try {
      const existingStat = await fs.stat(targetPath);
      if (file.sizeBytes === 0 || existingStat.size === file.sizeBytes) {
        const algo = file.checksumAlgorithm || 'md5';
        const existingHash = await computeFileDigest(targetPath, algo);
        if (!file.expectedHash || existingHash === file.expectedHash) {
          updateDownloadStatus(datasetId, {
            phase: 'ingesting',
            fileKey: file.key,
            downloadedBytes: existingStat.size,
            totalBytes: existingStat.size,
            progressPct: 100,
            availableDiskBytes,
            checksumAlgorithm: algo,
            expectedChecksum: file.expectedHash,
            computedChecksum: existingHash,
            checksumVerified: file.expectedHash ? existingHash === file.expectedHash : true,
            duplicateSkipped: true,
            validationStatus: 'verified',
            error: null,
          });
          return {
            filePath: targetPath,
            duplicateSkipped: true,
            computedChecksum: existingHash,
            checksumVerified: file.expectedHash ? existingHash === file.expectedHash : true,
            sizeBytes: existingStat.size,
          };
        }
      }
    } catch {
      // File does not yet exist locally
    }
  }

  const controller = new AbortController();
  ACTIVE_ABORTS.set(datasetId, controller);
  const startedAt = new Date().toISOString();

  updateDownloadStatus(datasetId, {
    phase: 'downloading',
    fileKey: file.key,
    downloadedBytes: 0,
    totalBytes: file.sizeBytes,
    progressPct: 0,
    availableDiskBytes,
    checksumAlgorithm: file.checksumAlgorithm ?? 'md5',
    expectedChecksum: file.expectedHash,
    computedChecksum: null,
    checksumVerified: null,
    duplicateSkipped: false,
    validationStatus: 'pending',
    ingestionStatus: 'pending',
    error: null,
    startedAt,
    completedAt: null,
  });

  let ws: ReturnType<typeof createWriteStream> | null = null;

  try {
    const response = await fetch(file.downloadUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'SatGuardAI/1.0',
        Accept: 'application/octet-stream, text/csv, */*',
      },
    });
    if (!response.ok || !response.body) {
      throw new Error(`Zenodo download failed with HTTP ${response.status} (${file.downloadUrl}).`);
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (
      file.key.toLowerCase().endsWith('.csv') &&
      (contentType.includes('application/json') || contentType.includes('text/html'))
    ) {
      throw new Error(
        `Zenodo returned unexpected content-type "${contentType}" instead of CSV for ${file.key}.`
      );
    }

    const headerLen = Number(response.headers.get('content-length') ?? 0);
    const totalBytes = file.sizeBytes > 0 ? file.sizeBytes : headerLen;

    const algo = file.checksumAlgorithm ?? 'md5';
    const hasher = crypto.createHash(algo);
    ws = createWriteStream(partPath);
    const reader = response.body.getReader();
    let downloadedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        hasher.update(value);
        const ok = ws.write(Buffer.from(value));
        if (!ok) {
          await new Promise<void>((resolve) => ws!.once('drain', resolve));
        }
        downloadedBytes += value.byteLength;
        const pct =
          totalBytes > 0
            ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100))
            : 0;
        updateDownloadStatus(datasetId, {
          downloadedBytes,
          totalBytes,
          progressPct: pct,
        });
      }
    }

    await new Promise<void>((resolve, reject) => {
      ws!.end(() => resolve());
      ws!.on('error', reject);
    });
    ws = null;

    updateDownloadStatus(datasetId, {
      phase: 'verifying',
      downloadedBytes,
      totalBytes: totalBytes || downloadedBytes,
      progressPct: 100,
    });

    if (file.sizeBytes > 0 && downloadedBytes !== file.sizeBytes) {
      throw new Error(
        `Downloaded size mismatch: expected ${file.sizeBytes} bytes, got ${downloadedBytes} bytes.`
      );
    }

    const computedChecksum = hasher.digest('hex').toLowerCase();
    const checksumVerified = file.expectedHash
      ? computedChecksum === file.expectedHash
      : true;

    if (!checksumVerified) {
      throw new Error(
        `Checksum verification failed (${algo}): expected ${file.expectedHash}, computed ${computedChecksum}.`
      );
    }

    await fs.rename(partPath, targetPath);
    await fs.writeFile(
      `${targetPath}.meta.json`,
      JSON.stringify(
        {
          datasetId,
          fileKey: file.key,
          sizeBytes: downloadedBytes,
          checksumAlgorithm: algo,
          expectedChecksum: file.expectedHash,
          computedChecksum,
          checksumVerified,
          downloadUrl: file.downloadUrl,
          downloadedAt: new Date().toISOString(),
        },
        null,
        2
      ),
      'utf8'
    );

    updateDownloadStatus(datasetId, {
      phase: 'ingesting',
      computedChecksum,
      checksumVerified,
      validationStatus: file.expectedHash ? 'verified' : 'unverified',
    });

    return {
      filePath: targetPath,
      duplicateSkipped: false,
      computedChecksum,
      checksumVerified,
      sizeBytes: downloadedBytes,
    };
  } catch (err) {
    if (ws) {
      ws.destroy();
    }
    await fs.rm(partPath, { force: true }).catch(() => {});
    const message =
      err instanceof Error ? err.message : 'Download interrupted or failed.';
    if (getDownloadStatus(datasetId).phase !== 'cancelled') {
      updateDownloadStatus(datasetId, {
        phase: 'failed',
        validationStatus: 'failed',
        error: message,
        completedAt: new Date().toISOString(),
      });
    }
    throw err;
  } finally {
    ACTIVE_ABORTS.delete(datasetId);
  }
}

export async function extractBoundedCsvFromZip(
  zipPath: string,
  options?: { maxBytesPerEntry?: number; maxEntries?: number }
): Promise<Array<{ fileName: string; content: string }>> {
  const maxBytes = options?.maxBytesPerEntry ?? 6 * 1024 * 1024;
  const maxEntries = options?.maxEntries ?? 3;
  const fh = await fs.open(zipPath, 'r');

  try {
    const stat = await fh.stat();
    const tailLen = Math.min(stat.size, 65557);
    const tailBuf = Buffer.alloc(tailLen);
    await fh.read(tailBuf, 0, tailLen, stat.size - tailLen);

    let eocdOffset = -1;
    for (let i = tailLen - 22; i >= 0; i -= 1) {
      if (tailBuf.readUInt32LE(i) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) {
      throw new Error('Invalid ZIP archive: End of Central Directory not found.');
    }

    const cdSize = tailBuf.readUInt32LE(eocdOffset + 12);
    const cdOffset = tailBuf.readUInt32LE(eocdOffset + 16);
    if (cdOffset === 0xffffffff || cdSize === 0xffffffff) {
      throw new Error('ZIP64 archives larger than 4 GB offset require external unzip.');
    }

    const cdBuf = Buffer.alloc(Math.min(cdSize, 8 * 1024 * 1024));
    await fh.read(cdBuf, 0, cdBuf.length, cdOffset);

    const results: Array<{ fileName: string; content: string }> = [];
    let ptr = 0;

    while (ptr + 46 <= cdBuf.length && results.length < maxEntries) {
      if (cdBuf.readUInt32LE(ptr) !== 0x02014b50) break;
      const compressionMethod = cdBuf.readUInt16LE(ptr + 10);
      const compressedSize = cdBuf.readUInt32LE(ptr + 20);
      const nameLen = cdBuf.readUInt16LE(ptr + 28);
      const extraLen = cdBuf.readUInt16LE(ptr + 30);
      const commentLen = cdBuf.readUInt16LE(ptr + 32);
      const localHeaderOffset = cdBuf.readUInt32LE(ptr + 42);
      const fileName = cdBuf.toString('utf8', ptr + 46, ptr + 46 + nameLen);

      ptr += 46 + nameLen + extraLen + commentLen;

      if (!fileName.toLowerCase().endsWith('.csv')) continue;
      if (compressedSize === 0 || compressedSize > maxBytes * 4) continue;

      const lhBuf = Buffer.alloc(30);
      await fh.read(lhBuf, 0, 30, localHeaderOffset);
      if (lhBuf.readUInt32LE(0) !== 0x04034b50) continue;
      const lhNameLen = lhBuf.readUInt16LE(26);
      const lhExtraLen = lhBuf.readUInt16LE(28);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;

      const readLen = compressedSize;
      let text = '';

      if (compressionMethod === 0) {
        const compBuf = Buffer.alloc(Math.min(readLen, maxBytes));
        await fh.read(compBuf, 0, compBuf.length, dataStart);
        text = compBuf.toString('utf8');
      } else if (compressionMethod === 8) {
        text = await new Promise<string>((resolve) => {
          const rs = createReadStream(zipPath, {
            start: dataStart,
            end: dataStart + readLen - 1,
          });
          const inflate = zlib.createInflateRaw();
          const chunks: Buffer[] = [];
          let collected = 0;
          let finished = false;

          const finish = () => {
            if (finished) return;
            finished = true;
            rs.destroy();
            inflate.destroy();
            resolve(Buffer.concat(chunks).toString('utf8', 0, Math.min(collected, maxBytes)));
          };

          inflate.on('data', (chunk: Buffer) => {
            chunks.push(chunk);
            collected += chunk.length;
            if (collected >= maxBytes) {
              finish();
            }
          });
          inflate.on('end', finish);
          inflate.on('error', finish);
          rs.on('error', finish);
          rs.pipe(inflate);
        });
      }

      if (text.length > 0) {
        const lastNewline = text.lastIndexOf('\n');
        results.push({
          fileName: path.basename(fileName),
          content: lastNewline > 0 ? text.slice(0, lastNewline) : text,
        });
      }
    }

    return results;
  } finally {
    await fh.close();
  }
}

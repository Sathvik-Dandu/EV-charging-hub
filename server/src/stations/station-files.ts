import { BadRequestException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { BUSINESS_RULES } from '../common/business-rules';

/** The part of an uploaded file the API uses (filled in by Multer). */
export interface UploadedPdf {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/**
 * Proof documents are private (they contain PAN / Aadhaar), so they are kept on disk outside any public folder
 * and are only sent through the API to the station owner, admins and managers.
 * Folder: server/uploads/station-documents (change with UPLOAD_DIR).
 */
const ROOT = resolve(process.env.UPLOAD_DIR ?? 'uploads', 'station-documents');

export function assertPdf(file: UploadedPdf | undefined): asserts file is UploadedPdf {
  if (!file) throw new BadRequestException('Choose a PDF file to upload');
  if (file.size > BUSINESS_RULES.MAX_DOCUMENT_MB * 1024 * 1024) {
    throw new BadRequestException(`The PDF must be ${BUSINESS_RULES.MAX_DOCUMENT_MB} MB or smaller`);
  }
  // Check the real file content, not just the name: every PDF starts with "%PDF-"
  if (file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    throw new BadRequestException('Only PDF files are accepted. Merge your scans or photos into one PDF.');
  }
}

export async function saveStationFile(stationId: number, type: string, buffer: Buffer): Promise<string> {
  const folder = join(ROOT, String(stationId));
  await mkdir(folder, { recursive: true });
  const storedName = `${type.toLowerCase()}-${randomBytes(8).toString('hex')}.pdf`;
  await writeFile(join(folder, storedName), buffer);
  return storedName;
}

export function readStationFile(stationId: number, storedName: string): Promise<Buffer> {
  return readFile(join(ROOT, String(stationId), storedName));
}

export async function deleteStationFile(stationId: number, storedName: string) {
  await unlink(join(ROOT, String(stationId), storedName)).catch(() => undefined);
}

import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { resolveInsideDirectory } from './imageValidation.js';

export const providerCitizenshipUploadDirectory = resolve(
  process.env.PROVIDER_CITIZENSHIP_UPLOAD_DIR ?? join(process.cwd(), 'uploads', 'provider-citizenship')
);

export type StoredCitizenshipImage = {
  filename: string;
  url: string;
  path: string;
};

export async function storeCitizenshipImage(
  buffer: Buffer,
  extension: string
): Promise<StoredCitizenshipImage> {
  const filename = `${randomUUID()}.${extension}`;
  const path = resolveInsideDirectory(providerCitizenshipUploadDirectory, filename);
  if (!path) {
    throw new Error('Unable to resolve a safe path for the stored citizenship image.');
  }
  await mkdir(providerCitizenshipUploadDirectory, { recursive: true });
  await writeFile(path, buffer, { flag: 'wx' });

  return {
    filename,
    url: `/api/admin/provider-citizenship/${filename}`,
    path
  };
}

export async function removeCitizenshipImage(path: string): Promise<void> {
  await unlink(path);
}

export async function removeCitizenshipImageByUrl(url: string): Promise<void> {
  const prefix = '/api/admin/provider-citizenship/';
  const filename = url.startsWith(prefix) ? url.slice(prefix.length) : '';
  if (basename(filename) !== filename || !/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(filename)) {
    throw new Error('Invalid stored citizenship image URL.');
  }

  const filePath = resolveInsideDirectory(providerCitizenshipUploadDirectory, filename);
  if (!filePath) {
    throw new Error('Invalid stored citizenship image URL.');
  }
  try {
    await unlink(filePath);
  } catch (error) {
    if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'ENOENT') {
      throw error;
    }
  }
}

export async function readCitizenshipImage(filename: string): Promise<Buffer | null> {
  if (basename(filename) !== filename || !/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(filename)) {
    return null;
  }

  const filePath = resolveInsideDirectory(providerCitizenshipUploadDirectory, filename);
  if (!filePath) {
    return null;
  }
  try {
    return await readFile(filePath);
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

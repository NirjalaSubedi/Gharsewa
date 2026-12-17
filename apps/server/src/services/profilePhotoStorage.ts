import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { resolveInsideDirectory } from './imageValidation.js';

export const profilePhotoUploadDirectory = resolve(
  process.env.PROFILE_PHOTO_UPLOAD_DIR ?? join(process.cwd(), 'uploads', 'profile-photos')
);

export type StoredProfilePhoto = {
  url: string;
  path: string;
};

export async function storeProfilePhoto(buffer: Buffer, extension: string): Promise<StoredProfilePhoto> {
  const filename = `${randomUUID()}.${extension}`;
  const path = resolveInsideDirectory(profilePhotoUploadDirectory, filename);
  if (!path) {
    throw new Error('Unable to resolve a safe path for the stored profile photo.');
  }
  await mkdir(profilePhotoUploadDirectory, { recursive: true });
  await writeFile(path, buffer, { flag: 'wx' });

  return {
    url: `/uploads/${filename}`,
    path
  };
}

export async function removeProfilePhoto(path: string): Promise<void> {
  await unlink(path);
}

export async function removeProfilePhotoByUrl(url: string): Promise<void> {
  const prefixes = ['/uploads/', '/api/auth/profile-photo/'];
  const prefix = prefixes.find((candidate) => url.startsWith(candidate));
  if (!prefix) {
    throw new Error('Invalid stored profile photo URL.');
  }

  const filename = url.slice(prefix.length);
  if (basename(filename) !== filename || !/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(filename)) {
    throw new Error('Invalid stored profile photo URL.');
  }

  const filePath = resolveInsideDirectory(profilePhotoUploadDirectory, filename);
  if (!filePath) {
    throw new Error('Invalid stored profile photo URL.');
  }

  try {
    await unlink(filePath);
  } catch (error) {
    if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'ENOENT') {
      throw error;
    }
  }
}

export async function readProfilePhoto(filename: string): Promise<Buffer | null> {
  if (basename(filename) !== filename || !/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(filename)) {
    return null;
  }

  const filePath = resolveInsideDirectory(profilePhotoUploadDirectory, filename);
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

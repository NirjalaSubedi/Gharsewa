import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

export const profilePhotoUploadDirectory = resolve(
  process.env.PROFILE_PHOTO_UPLOAD_DIR ?? join(process.cwd(), 'uploads', 'profile-photos')
);

export type StoredProfilePhoto = {
  url: string;
  path: string;
};

export async function storeProfilePhoto(buffer: Buffer, extension: string): Promise<StoredProfilePhoto> {
  const filename = `${randomUUID()}.${extension}`;
  const path = join(profilePhotoUploadDirectory, filename);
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

export async function readProfilePhoto(filename: string): Promise<Buffer | null> {
  if (basename(filename) !== filename || !/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(filename)) {
    return null;
  }

  try {
    return await readFile(join(profilePhotoUploadDirectory, filename));
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

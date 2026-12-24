// The photo of a rink's scoreboard, kept in private storage.
import { AppError, request } from './backend.js';

const LONG_SIDE = 1600;
const QUALITY = 0.8;
const files = (db) => db.storage.from('rbc-scoreboards');

// Makes the photo small enough for mobile data. Drawing it again also leaves out where it was taken.
export async function shrink(file) {
  const address = URL.createObjectURL(file);
  try {
    const picture = new Image();
    picture.src = address;
    await picture.decode();
    const scale = Math.min(1, LONG_SIDE / Math.max(picture.naturalWidth, picture.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(picture.naturalWidth * scale);
    canvas.height = Math.round(picture.naturalHeight * scale);
    canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
    const small = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', QUALITY); });
    if (!small) throw new Error('Empty picture');
    return small;
  } catch {
    throw new AppError('This file does not open as a photo. Please choose another one.', { refused: true });
  } finally {
    URL.revokeObjectURL(address);
  }
}

// Returns { name, picture }, or null when there is no photo for this person to see.
export async function loadPhoto(rinkId) {
  const name = await request((db) => db.rpc('rbc_rink_photo', { at_rink: rinkId }));
  return name && { name, picture: await request((db) => files(db).download(name)) };
}

export async function savePhoto(rinkId, picture, replaced) {
  const name = `${rinkId}/${crypto.randomUUID()}.jpg`;
  await request((db) => files(db).upload(name, picture, { contentType: 'image/jpeg' }));
  await setPhoto(rinkId, name);
  if (replaced) deleteFiles([replaced.name]);
  return { name, picture };
}

export async function removePhoto(rinkId, { name }) {
  await setPhoto(rinkId, null);
  deleteFiles([name]);
}

const setPhoto = (rinkId, name) => request((db) => db.rpc('rbc_set_photo', { at_rink: rinkId, photo_name: name }));

// Deletes photos that are past their time. Runs quietly when an admin opens the app.
export async function tidyPhotos() {
  const old = await request((db) => db.rpc('rbc_old_photos')).catch(() => []);
  if (old.length) deleteFiles(old);
}

// If this fails, tidyPhotos finds the file again later.
const deleteFiles = (names) => request((db) => files(db).remove(names)).catch(() => {});

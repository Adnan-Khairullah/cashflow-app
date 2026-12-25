/**
 * Bill photo storage. This is the only file that knows where photos live.
 */
const crypto = require('crypto');
const { supabase, call } = require('./db');

const BUCKET = 'bill-photos';
const LINK_SECONDS = 300;
const MAX_BYTES = 1024 * 1024;

function isJpeg(buffer) {
  return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

// sendId stays the same when the phone sends the same bill again
function photoPath(laborerId, sendId = crypto.randomUUID()) {
  return `${laborerId}/${sendId}.jpg`;
}

async function savePhoto(path, buffer) {
  // upsert: an earlier try may have saved the photo but not the bill
  const { error } = await supabase.storage.from(BUCKET).upload(path, buffer, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
}

async function removePhoto(path) {
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) console.error('Could not remove unused photo:', path, error.message);
}

// Frees storage once bills have their final approval. Also picks up any photo that
// an earlier approval failed to delete. Never throws: the approval itself is done.
async function deleteApprovedPhotos(actorId) {
  try {
    const photos = await call('photos_to_delete', {});
    if (photos.length === 0) return true;
    const { error } = await supabase.storage.from(BUCKET).remove(photos.map(photo => photo.path));
    if (error) throw error;
    await call('mark_photos_deleted', { p_bill_ids: photos.map(photo => photo.id), p_actor: actorId });
    return true;
  } catch (err) {
    console.error('Could not delete approved photos, will retry at the next approval:', err.message);
    return false;
  }
}

async function getPhotoLink(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}

module.exports = { MAX_BYTES, isJpeg, photoPath, savePhoto, removePhoto, deleteApprovedPhotos, getPhotoLink };

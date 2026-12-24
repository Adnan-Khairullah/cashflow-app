/**
 * Bill photo storage. This is the only file that knows where photos live.
 */
const crypto = require('crypto');
const { supabase } = require('./db');

const BUCKET = 'bill-photos';
const LINK_SECONDS = 300;
const MAX_BYTES = 1024 * 1024;

function isJpeg(buffer) {
  return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

async function savePhoto(laborerId, buffer) {
  const path = `${laborerId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, buffer, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

async function removePhoto(path) {
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) console.error('Could not remove unused photo:', path, error.message);
}

async function getPhotoLink(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}

module.exports = { MAX_BYTES, isJpeg, savePhoto, removePhoto, getPhotoLink };

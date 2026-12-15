import {requireSupabase} from './supabase';

const signedUrlCache = new Map<string, {url: string; expiresAt: number}>();

export async function getProfile(userId: string) {
  const {data, error} = await requireSupabase().from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateProfile(userId: string, values: Record<string, unknown>) {
  const {data, error} = await requireSupabase().from('profiles').update(values).eq('id', userId).select().single();
  if (error) throw error;
  return data;
}

/** Resize and encode in the browser so large originals never reach Supabase. */
export async function compressImage(file: File, options: {maxDimension?: number; quality?: number} = {}): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  const maxDimension = options.maxDimension ?? 1920;
  const quality = options.quality ?? 0.82;
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose an image smaller than 20 MB.');

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('This image format cannot be processed by your browser. Please use JPG, PNG or WebP.');
  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not prepare this image.');
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(result => result ? resolve(result) : reject(new Error('Image compression failed.')), 'image/webp', quality);
    });
    const base = file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-_]/gi, '-').slice(0, 70) || 'image';
    return new File([blob], `${base}.webp`, {type: 'image/webp', lastModified: Date.now()});
  } finally {
    bitmap.close();
  }
}

export async function uploadImage(file: File, userId: string, folder: string) {
  const isCover = folder === 'covers' || folder === 'storybook-covers';
  const isEditorialImage = folder === 'storybook-stories' || folder === 'storybook-chapter-media' || folder === 'status-stories';
  const compressed = await compressImage(file, {maxDimension: folder === 'avatars' ? 640 : isCover || isEditorialImage ? 1600 : 1920, quality: folder === 'avatars' ? 0.8 : 0.82});
  const maxBytes = folder === 'avatars' ? 500 * 1024 : isCover ? 800 * 1024 : 1200 * 1024;
  if (compressed.size > maxBytes) throw new Error(`This image is still too large after compression (${(compressed.size / 1024).toFixed(0)} KB). Choose a simpler image.`);
  const path = `${userId}/${folder}/${crypto.randomUUID()}.webp`;
  const {error} = await requireSupabase().storage.from('black-media').upload(path, compressed, {upsert: false, contentType: 'image/webp', cacheControl: '31536000'});
  if (error) throw error;
  return {path, file: compressed};
}

export async function deleteStoredImage(path?: string | null) {
  if (!path) return;
  const {error} = await requireSupabase().storage.from('black-media').remove([path]);
  if (error) throw error;
  signedUrlCache.delete(path);
}

export async function toggleLike(postId: string, userId: string, liked: boolean) {
  const result = liked
    ? await requireSupabase().from('likes').delete().eq('post_id', postId).eq('user_id', userId)
    : await requireSupabase().from('likes').insert({post_id: postId, user_id: userId});
  if (result.error) throw result.error;
}

export async function toggleBookmark(postId: string, userId: string, saved: boolean) {
  const result = saved
    ? await requireSupabase().from('bookmarks').delete().eq('user_id', userId).eq('post_id', postId)
    : await requireSupabase().from('bookmarks').insert({user_id: userId, post_id: postId});
  if (result.error) throw result.error;
}


export async function signedMediaMany(paths: string[]) {
  const unique = [...new Set(paths)];
  const missing = unique.filter(path => { const cached = signedUrlCache.get(path); return !cached || cached.expiresAt <= Date.now() + 60_000; });
  if (missing.length) {
    const {data, error} = await requireSupabase().storage.from('black-media').createSignedUrls(missing, 3600);
    if (error) throw error;
    for (const item of data || []) {
      if (item.path && item.signedUrl) signedUrlCache.set(item.path, {url:item.signedUrl, expiresAt:Date.now() + 55 * 60 * 1000});
      if (item.error) throw new Error(item.error);
    }
  }
  return paths.map(path => { const cached = signedUrlCache.get(path); if (!cached) throw new Error('An image could not be loaded.'); return cached.url; });
}

export async function signedMedia(path: string) {
  const cached = signedUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.url;
  const {data, error} = await requireSupabase().storage.from('black-media').createSignedUrl(path, 3600);
  if (error) throw error;
  signedUrlCache.set(path, {url: data.signedUrl, expiresAt: Date.now() + 55 * 60 * 1000});
  return data.signedUrl;
}

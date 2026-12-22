import { api, poll } from './api';
import { uploadBakedImage } from './cloudinary';
import type { CreatorDocument } from '../types';

/** Creator group badge shared by the Creators + Upload pages. */
export type CreatorBadge = 'Girls' | null;

export function resolveCreatorBadge(explicit: 'girls' | undefined, girls: number): CreatorBadge {
  if (explicit === 'girls') return 'Girls';
  if (girls === 0) return null;
  return 'Girls';
}

export function subscribeToCreators(
  onData: (creators: CreatorDocument[]) => void,
  onError?: (err: Error) => void,
) {
  return poll('creators', 300_000, (rows) => {
    const items: CreatorDocument[] = (rows || []).map((r) => ({
      id: r.id,
      username: r.username || 'Unnamed',
      avatarUrl: r.avatarUrl || '',
      is_active: typeof r.is_active === 'boolean' ? r.is_active : true,
      category: r.category === 'girls' ? r.category : undefined,
      created_at: r.created_at || new Date(),
    }));
    items.sort((a, b) => {
      const tA = new Date(a.created_at as any).getTime() ?? 0;
      const tB = new Date(b.created_at as any).getTime() ?? 0;
      return tB - tA;
    });
    onData(items);
  }, onError);
}

export async function uploadCreatorAvatar(file: File, creatorId: string): Promise<string> {
  // Downscale client-side first: a phone photo (3-10MB) becomes a ~256px
  // JPEG (~20-40KB), so the upload finishes in a fraction of the time.
  let body: Blob = file;
  let contentType = file.type || 'image/jpeg';
  let ext = file.name.split('.').pop() || 'jpg';
  try {
    const small = await downscaleToJpeg(file, 256, 0.82);
    if (small) {
      body = small;
      contentType = 'image/jpeg';
      ext = 'jpg';
    }
  } catch {
    // Keep the original file — upload must never fail because of resize.
  }

  const formData = new FormData();
  formData.append('file', body, `avatar.${ext}`);
  formData.append('upload_preset', 'shortxx_preview');
  const res = await fetch('https://api.cloudinary.com/v1_1/nonzehj3/image/upload', {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error('Cloudinary upload failed');
  const data = await res.json();
  return data.secure_url;
}

async function downscaleToJpeg(file: File, maxDim: number, quality: number): Promise<Blob | null> {
  if (!file.type.startsWith('image/')) return null;
  if (file.size <= 80 * 1024) return null;
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  const bitmap = await createImageBitmap(file);
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (!longest) return null;
    const scale = Math.min(1, maxDim / longest);
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, w, h);
    return await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
      } catch {
        resolve(null);
      }
    });
  } finally {
    try { bitmap.close(); } catch {}
  }
}

export async function saveCreatorDoc(data: {
  id?: string;
  username: string;
  avatarUrl?: string;
  category?: 'girls';
}): Promise<string> {
  const username = data.username.trim();
  if (!username) throw new Error('Username is required');
  const payload: Record<string, unknown> = {
    username,
    avatarUrl: data.avatarUrl || '',
    is_active: true,
  };
  if (data.category === 'girls') payload.category = data.category;
  if (!data.id) payload.created_at = new Date().toISOString();

  const rowId = data.id || crypto.randomUUID();
  await api(`creators/${rowId}`, 'POST', payload);
  return rowId;
}

export async function deleteCreatorDoc(id: string): Promise<void> {
  await api(`creators/${id}`, 'DELETE');
}

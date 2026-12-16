// Server-side only. All Webflow Data API v2 calls go through here.
import { config } from './config';

const API = 'https://api.webflow.com/v2';

export class WebflowError extends Error {
  constructor(public status: number, public code: string, message: string, public details: unknown = null) {
    super(message);
  }
}

async function wf<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token } = config();
  const res = await fetch(API + path, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { message: text.slice(0, 200) }; }
  if (!res.ok) {
    const msg = body?.message || `Webflow API error ${res.status}`;
    throw new WebflowError(res.status, body?.code || 'unknown', msg, body?.details ?? null);
  }
  return body as T;
}

export interface Person { id: string; name: string }

export async function listPeople(): Promise<Person[]> {
  const { peopleCollectionId } = config();
  const people: Person[] = [];
  for (let offset = 0; offset < 2000; offset += 100) {
    const page = await wf<{ items: any[]; pagination: { total: number } }>(
      `/collections/${peopleCollectionId}/items?limit=100&offset=${offset}`,
    );
    for (const it of page.items) {
      if (!it.isArchived) people.push({ id: it.id, name: it.fieldData?.name ?? it.id });
    }
    if (offset + 100 >= page.pagination.total) break;
  }
  return people.sort((a, b) => a.name.localeCompare(b.name));
}

export async function isPersonId(id: string): Promise<boolean> {
  const { peopleCollectionId } = config();
  try {
    await wf(`/collections/${peopleCollectionId}/items/${encodeURIComponent(id)}`);
    return true;
  } catch (e) {
    if (e instanceof WebflowError && (e.status === 404 || e.status === 400)) return false;
    throw e;
  }
}

/** True if a staged item in the Blogs collection already uses this slug. */
export async function slugTaken(slug: string): Promise<boolean> {
  const { blogsCollectionId } = config();
  const page = await wf<{ items: any[] }>(
    `/collections/${blogsCollectionId}/items?slug=${encodeURIComponent(slug)}&limit=1`,
  );
  return page.items.some((it) => it.fieldData?.slug === slug);
}

export async function suggestSlug(slug: string): Promise<string | null> {
  const base = slug.replace(/-\d+$/, '').slice(0, 250);
  for (let n = 2; n <= 10; n++) {
    const candidate = `${base}-${n}`;
    if (!(await slugTaken(candidate))) return candidate;
  }
  return null;
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface UploadedAsset { id: string; url: string }

/**
 * Webflow asset upload:
 * 1. POST /v2/sites/{site_id}/assets with fileName + MD5 fileHash -> uploadUrl + uploadDetails
 * 2. POST the bytes to uploadUrl as multipart form: every uploadDetails field, then "file" last.
 */
export async function uploadAsset(file: File): Promise<UploadedAsset> {
  const { siteId } = config();
  const bytes = await file.arrayBuffer();
  // MD5 is supported by crypto.subtle on Cloudflare Workers (non-standard).
  const fileHash = hex(await crypto.subtle.digest('MD5', bytes));
  const safeName = file.name.replace(/[^\w.\-]+/g, '-').slice(-90);
  const meta = await wf<{ id: string; uploadUrl: string; uploadDetails: Record<string, string>; hostedUrl: string }>(
    `/sites/${siteId}/assets`,
    { method: 'POST', body: JSON.stringify({ fileName: safeName, fileHash, size: bytes.byteLength }) },
  );
  const form = new FormData();
  for (const [k, v] of Object.entries(meta.uploadDetails)) form.append(k, v);
  form.append('file', new Blob([bytes], { type: file.type }), safeName);
  const s3 = await fetch(meta.uploadUrl, { method: 'POST', body: form });
  if (!s3.ok) {
    throw new WebflowError(s3.status, 'asset_upload_failed', `Image upload to storage failed (${s3.status}).`);
  }
  return { id: meta.id, url: meta.hostedUrl };
}

export interface CreateItemInput {
  name: string;
  slug: string;
  title: string;
  subheading: string;
  author: string;
  lede: string;
  mainContent: string;
  thumbnail: (UploadedAsset & { alt: string }) | null;
  readingTime: number;
  summary: string;
  newDate: string | null;
}

/** Creates a staged DRAFT item. Never publishes. */
export async function createDraftItem(input: CreateItemInput): Promise<{ id: string }> {
  const { blogsCollectionId } = config();
  const fieldData: Record<string, unknown> = {
    name: input.name,
    slug: input.slug,
    title: input.title,
    subheading: input.subheading,
    author: input.author,
    lede: input.lede,
    'main-content': input.mainContent,
    'reading-time': input.readingTime,
    summary: input.summary,
  };
  if (input.thumbnail) {
    fieldData['thumbnail-image'] = { fileId: input.thumbnail.id, url: input.thumbnail.url, alt: input.thumbnail.alt };
  }
  if (input.newDate) fieldData['new-date'] = input.newDate;
  // No cmsLocaleId: the API creates the item in the site's primary locale.
  return wf<{ id: string }>(`/collections/${blogsCollectionId}/items?skipInvalidFiles=false`, {
    method: 'POST',
    body: JSON.stringify({ isDraft: true, isArchived: false, fieldData }),
  });
}

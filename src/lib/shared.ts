// Shared by browser and server. No secrets here.

export const SLUG_PATTERN = /^[_a-zA-Z0-9][-_a-zA-Z0-9]*$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
// Webflow Assets: images max 4 MB (developers.webflow.com/data/docs/working-with-assets).
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const TITLE_SOFT_MAX = 60;
export const SUMMARY_SOFT_MIN = 150;
export const SUMMARY_SOFT_MAX = 200;

export interface PostInput {
  email: string;
  title: string;
  subheading: string;
  author: string;
  lede: string;
  mainContent: string;
  readingTime: number;
  summary: string;
  newDate: string; // YYYY-MM-DD or ''
  slug: string;
}

export type FieldErrors = Partial<Record<keyof PostInput | 'thumbnail', string>>;

export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 256);
}

export function htmlToText(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
}

export function readingTimeFromHtml(html: string): number {
  const words = htmlToText(html).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 250));
}

export function emailDomainAllowed(email: string, allowedDomain: string): boolean {
  if (!allowedDomain) return true;
  return email.toLowerCase().endsWith('@' + allowedDomain.toLowerCase().replace(/^@/, ''));
}

export function validatePost(p: PostInput, allowedDomain: string): FieldErrors {
  const e: FieldErrors = {};
  const req = (k: keyof PostInput, label: string) => {
    if (!String(p[k] ?? '').trim()) e[k] = `${label} is required.`;
  };
  if (!p.email.trim()) e.email = 'Your email is required.';
  else if (!EMAIL_PATTERN.test(p.email.trim())) e.email = 'Enter a valid email address.';
  else if (!emailDomainAllowed(p.email.trim(), allowedDomain)) e.email = `Use an @${allowedDomain} email address.`;

  req('title', 'Title');
  if (!e.title && p.title.length > 256) e.title = 'Title must be 256 characters or fewer.';
  if (!e.title && /[\r\n]/.test(p.title)) e.title = 'Title must be a single line.';
  req('subheading', 'Subheading');
  if (!e.subheading && /[\r\n]/.test(p.subheading)) e.subheading = 'Subheading must be a single line.';
  req('author', 'Author');
  req('lede', 'Lede');
  if (!e.lede && /[\r\n]/.test(p.lede)) e.lede = 'Lede must be a single line.';
  if (!htmlToText(p.mainContent).trim()) e.mainContent = 'Main content is required.';
  req('summary', 'Summary');
  if (!Number.isInteger(p.readingTime) || p.readingTime < 1) e.readingTime = 'Reading time must be a whole number of 1 or more.';
  if (p.newDate && !/^\d{4}-\d{2}-\d{2}$/.test(p.newDate)) e.newDate = 'Use a valid date.';
  req('slug', 'Slug');
  if (!e.slug && p.slug.length > 256) e.slug = 'Slug must be 256 characters or fewer.';
  if (!e.slug && !SLUG_PATTERN.test(p.slug)) e.slug = 'Use letters, numbers, hyphens, and underscores only. Start with a letter or number.';
  return e;
}

export function imageFileError(file: { type: string; size: number; name: string }): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type) || !IMAGE_EXTENSIONS.includes(ext)) {
    return 'Use a JPG, PNG, WebP, or GIF image.';
  }
  if (file.size > MAX_IMAGE_BYTES) return 'Image must be 4 MB or smaller.';
  if (file.size === 0) return 'Image file is empty.';
  return null;
}

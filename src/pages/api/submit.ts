import type { APIRoute } from 'astro';
import { config, cmsItemUrl, missingConfig } from '../../lib/config';
import { validatePost, imageFileError, type PostInput, type FieldErrors } from '../../lib/shared';
import { sanitizeRichText } from '../../lib/sanitize';
import { createDraftItem, isPersonId, slugTaken, suggestSlug, uploadAsset, WebflowError, type UploadedAsset } from '../../lib/webflow';
import { writeLog } from '../../lib/log';
import { json } from '../../lib/http';

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export const POST: APIRoute = async ({ request }) => {
  const missing = missingConfig();
  if (missing.length) return json({ ok: false, error: `Server is missing configuration: ${missing.join(', ')}` }, 500);

  let form: FormData;
  try { form = await request.formData(); } catch { return json({ ok: false, error: 'Invalid request.' }, 400); }

  let raw: Record<string, unknown> = {};
  try { raw = JSON.parse(str(form.get('post'))); } catch { return json({ ok: false, error: 'Invalid request.' }, 400); }

  const post: PostInput = {
    email: str(raw.email).trim(),
    title: str(raw.title).trim(),
    subheading: str(raw.subheading).trim(),
    author: str(raw.author).trim(),
    lede: str(raw.lede).trim(),
    mainContent: str(raw.mainContent),
    readingTime: Number(raw.readingTime),
    summary: str(raw.summary).trim(),
    newDate: str(raw.newDate).trim(),
    slug: str(raw.slug).trim(),
  };
  const thumbnailAlt = str(raw.thumbnailAlt).trim() || post.title;
  const thumbFile = form.get('thumbnail');
  const thumbnail = thumbFile instanceof File && thumbFile.size > 0 ? thumbFile : null;

  const assetIds: string[] = [];
  const fail = async (status: number, error: string, extra: Record<string, unknown> = {}) => {
    try {
      await writeLog({
        submitter_email: post.email || '(none)',
        title: post.title || null,
        slug: post.slug || null,
        author_id: post.author || null,
        webflow_item_id: null,
        status: 'failed',
        error_message: error,
        asset_ids: assetIds,
      });
    } catch { /* never block the response on the log */ }
    return json({ ok: false, error, ...extra }, status);
  };

  // 1. Validate (same rules as the browser).
  const fieldErrors: FieldErrors = validatePost(post, config().allowedEmailDomain);
  if (thumbnail) {
    const te = imageFileError(thumbnail);
    if (te) fieldErrors.thumbnail = te;
  }
  const clean = sanitizeRichText(post.mainContent);
  if (!fieldErrors.mainContent && clean.problems.length) fieldErrors.mainContent = clean.problems.join(' ');
  if (!fieldErrors.mainContent && !clean.html.replace(/<[^>]*>/g, '').trim()) fieldErrors.mainContent = 'Main content is required.';
  if (Object.keys(fieldErrors).length) return fail(400, 'Some fields need attention.', { fieldErrors });

  try {
    if (!(await isPersonId(post.author))) {
      return fail(400, 'Some fields need attention.', { fieldErrors: { author: 'Pick an author from the list.' } });
    }
    if (await slugTaken(post.slug)) {
      const suggestedSlug = await suggestSlug(post.slug);
      return fail(409, `The slug "${post.slug}" is already used by another blog post.`, {
        fieldErrors: { slug: 'This slug is already used.' },
        suggestedSlug,
      });
    }

    // 2. Upload images (inline images were uploaded at insert time).
    assetIds.push(...clean.imageAssetIds);
    let thumb: UploadedAsset | null = null;
    if (thumbnail) {
      thumb = await uploadAsset(thumbnail);
      assetIds.unshift(thumb.id);
    }

    // 3-5. Create the draft item. Never publish.
    const item = await createDraftItem({
      name: post.title,
      slug: post.slug,
      title: post.title,
      subheading: post.subheading,
      author: post.author,
      lede: post.lede,
      mainContent: clean.html,
      thumbnail: thumb ? { ...thumb, alt: thumbnailAlt } : null,
      readingTime: post.readingTime,
      summary: post.summary,
      newDate: post.newDate ? new Date(post.newDate + 'T00:00:00.000Z').toISOString() : null,
    });

    // 6. Log success.
    await writeLog({
      submitter_email: post.email,
      title: post.title,
      slug: post.slug,
      author_id: post.author,
      webflow_item_id: item.id,
      status: 'success',
      error_message: null,
      asset_ids: assetIds,
    });
    return json({ ok: true, itemId: item.id, name: post.title, cmsUrl: cmsItemUrl(item.id) });
  } catch (e) {
    if (e instanceof WebflowError) {
      if (/slug/i.test(e.message) || /slug/i.test(JSON.stringify(e.details ?? ''))) {
        const suggestedSlug = await suggestSlug(post.slug).catch(() => null);
        return fail(409, `Webflow rejected the slug: ${e.message}`, { fieldErrors: { slug: 'This slug is already used.' }, suggestedSlug });
      }
      return fail(502, `Webflow error (${e.status}): ${e.message}`);
    }
    return fail(500, 'Something went wrong while creating the draft.');
  }
};

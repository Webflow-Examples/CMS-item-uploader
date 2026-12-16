import type { APIRoute } from 'astro';
import { slugTaken, suggestSlug } from '../../lib/webflow';
import { SLUG_PATTERN } from '../../lib/shared';
import { missingConfig } from '../../lib/config';
import { json } from '../../lib/http';

export const GET: APIRoute = async ({ url }) => {
  if (missingConfig().length) return json({ error: 'Server is not configured.' }, 500);
  const slug = url.searchParams.get('slug') ?? '';
  if (!SLUG_PATTERN.test(slug)) return json({ taken: false });
  try {
    const taken = await slugTaken(slug);
    return json({ taken, suggestion: taken ? await suggestSlug(slug) : null });
  } catch {
    return json({ error: 'Could not check the slug.' }, 502);
  }
};

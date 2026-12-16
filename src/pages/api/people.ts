import type { APIRoute } from 'astro';
import { listPeople, WebflowError } from '../../lib/webflow';
import { missingConfig } from '../../lib/config';
import { json } from '../../lib/http';

export const GET: APIRoute = async () => {
  const missing = missingConfig();
  if (missing.length) return json({ error: `Server is missing configuration: ${missing.join(', ')}` }, 500);
  try {
    return json({ people: await listPeople() });
  } catch (e) {
    const detail = e instanceof WebflowError ? ` (${e.status}: ${e.message})` : '';
    return json({ error: `Could not load authors from Webflow${detail}.` }, 502);
  }
};

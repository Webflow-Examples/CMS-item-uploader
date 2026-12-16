// Upload one inline body image to Webflow Assets at insert time.
import type { APIRoute } from 'astro';
import { uploadAsset, WebflowError } from '../../lib/webflow';
import { imageFileError } from '../../lib/shared';
import { missingConfig } from '../../lib/config';
import { json } from '../../lib/http';

export const POST: APIRoute = async ({ request }) => {
  const missing = missingConfig();
  if (missing.length) return json({ error: `Server is missing configuration: ${missing.join(', ')}` }, 500);
  let form: FormData;
  try { form = await request.formData(); } catch { return json({ error: 'Send the image as form data.' }, 400); }
  const file = form.get('file');
  if (!(file instanceof File)) return json({ error: 'No image file received.' }, 400);
  const err = imageFileError(file);
  if (err) return json({ error: err }, 400);
  try {
    const asset = await uploadAsset(file);
    return json(asset);
  } catch (e) {
    const msg = e instanceof WebflowError ? e.message : 'Image upload failed.';
    return json({ error: msg }, 502);
  }
};

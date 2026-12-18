import type { APIRoute } from 'astro';
import { fail, json } from '../../../lib/api';
import { saveImageInfo, saveUpload } from '../../../lib/content';

export const POST: APIRoute = async ({ request, locals }) => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('No file received.');
  }
  const file = form.get('file');
  if (!(file instanceof File)) return fail('No file received.');
  try {
    const item = await saveUpload(file, locals.admin!.email);
    // Description (alt text) and title typed in the upload box, for search engines and screen readers.
    const alt = String(form.get('alt') || '');
    const title = String(form.get('title') || '');
    const info = alt.trim() || title.trim() ? await saveImageInfo(item.url, { alt, title }, locals.admin!.email) : null;
    return json({ ok: true, ...item, alt: info?.alt || '', title: info?.title || '' });
  } catch (err) {
    return fail((err as Error).message);
  }
};

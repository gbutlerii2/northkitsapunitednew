import type { APIRoute } from 'astro';
import { fail, json, readJson } from '../../../lib/api';
import { getImageInfo, saveImageInfo } from '../../../lib/content';

export const GET: APIRoute = async () => json({ info: await getImageInfo() });

// POST { src, alt, title } sets one picture's description and title. Both empty clears them.
export const POST: APIRoute = async ({ request, locals }) => {
  const body = await readJson<{ src?: string; alt?: string; title?: string }>(request);
  try {
    const info = await saveImageInfo(body.src || '', body, locals.admin!.email);
    return json({ ok: true, info });
  } catch (err) {
    return fail((err as Error).message);
  }
};

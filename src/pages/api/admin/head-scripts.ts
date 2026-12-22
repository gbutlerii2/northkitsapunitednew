import type { APIRoute } from 'astro';
import { fail, json, readJson } from '../../../lib/api';
import { listHeadScripts, saveHeadScripts, type HeadScript } from '../../../lib/content';

export const GET: APIRoute = async () => json({ scripts: await listHeadScripts() });

// POST { scripts: [{ id, name, enabled, placement, pages, code }] } replaces the whole list.
export const POST: APIRoute = async ({ request, locals }) => {
  const body = await readJson<{ scripts?: Partial<HeadScript>[] }>(request);
  try {
    const scripts = await saveHeadScripts(body.scripts || [], locals.admin!.email);
    return json({ ok: true, scripts });
  } catch (err) {
    return fail((err as Error).message);
  }
};

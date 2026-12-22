import type { APIRoute } from 'astro';
import { FORM_KINDS, findSubmissions, pacificDate, submissionFilter } from '../../../lib/content';

// GET /api/admin/submissions.csv?from=YYYY-MM-DD&to=YYYY-MM-DD&kind=zeffy
// Every kept submission that matches (same filter as Admin > Forms & emails > Recent submissions),
// as a CSV file that opens in Excel or Google Sheets. Login required (see middleware).
const humanizeKey = (k: string) => k.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v ?? ''));
const cell = (v: unknown) => {
  let t = show(v);
  // Stop spreadsheet apps from running a value as a formula.
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

export const GET: APIRoute = async ({ url }) => {
  const filter = submissionFilter(url.searchParams);
  const subs = await findSubmissions(filter);
  const skip = new Set(['page', 'via']);
  // One column per field, in the order fields first appear (oldest form first reads most naturally).
  const fields: string[] = [];
  const labels: Record<string, string> = {};
  for (const sub of [...subs].reverse()) {
    for (const k of Object.keys(sub.data)) {
      if (skip.has(k) || fields.includes(k)) continue;
      fields.push(k);
      labels[k] = (sub.labels[k] || humanizeKey(k)).replace(/\s*\*\s*$/, '');
    }
  }
  const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' });
  const head = ['Date (Pacific)', 'Time', 'Form', ...fields.map((k) => labels[k]), 'Page', 'Emailed to', 'Email error'];
  const rows = subs.map((sub) => [
    pacificDate(sub.at), time(sub.at), FORM_KINDS[sub.kind] || sub.kind,
    ...fields.map((k) => sub.data[k]),
    sub.data.page, sub.emailedTo.join('; '), sub.emailError || '',
  ]);
  const csv = '﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  const name = ['nku-form-submissions', filter.kind, filter.from, filter.to && filter.to !== filter.from ? 'to-' + filter.to : ''].filter(Boolean).join('-');
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
};

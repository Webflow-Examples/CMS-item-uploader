import { config } from './config';

export interface LogRow {
  id: number;
  created_at: string;
  submitter_email: string;
  title: string | null;
  slug: string | null;
  author_id: string | null;
  webflow_item_id: string | null;
  status: 'success' | 'failed';
  error_message: string | null;
  asset_ids: string;
}

export async function writeLog(row: Omit<LogRow, 'id' | 'created_at' | 'asset_ids'> & { asset_ids: string[] }) {
  const { db } = config();
  await db
    .prepare(
      `INSERT INTO upload_log (created_at, submitter_email, title, slug, author_id, webflow_item_id, status, error_message, asset_ids)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      new Date().toISOString(),
      row.submitter_email.slice(0, 320),
      row.title?.slice(0, 256) ?? null,
      row.slug?.slice(0, 256) ?? null,
      row.author_id,
      row.webflow_item_id,
      row.status,
      row.error_message ? row.error_message.slice(0, 500) : null,
      JSON.stringify(row.asset_ids),
    )
    .run();
}

export async function readLog(opts: { email?: string; status?: string; page: number; pageSize: number }) {
  const { db } = config();
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.email) { where.push('submitter_email LIKE ?'); params.push(`%${opts.email}%`); }
  if (opts.status === 'success' || opts.status === 'failed') { where.push('status = ?'); params.push(opts.status); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = (await db.prepare(`SELECT COUNT(*) AS n FROM upload_log ${w}`).bind(...params).first<{ n: number }>())?.n ?? 0;
  const { results } = await db
    .prepare(`SELECT * FROM upload_log ${w} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
    .bind(...params, opts.pageSize, (opts.page - 1) * opts.pageSize)
    .all<LogRow>();
  return { rows: results, total };
}

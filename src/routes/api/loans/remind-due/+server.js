import { json } from '@sveltejs/kit';
import { adminPocketBase } from '../../../../lib/server/pocketbase.js';
import { AppError, jsonErrorResponse } from '#lib/server/error';
import { resolveBorrowerEmail, sendDueReminderEmail } from '../../../../lib/server/notification.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function isAuthorized(request, url) {
  const secret = String(process.env.CRON_SECRET || '').trim();
  if (!secret) {
    // Allow local dev/cron calls when CRON_SECRET is not configured
    const host = url.hostname || '';
    return host === 'localhost' || host === '127.0.0.1';
  }
  const authHeader = request.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const querySecret = url.searchParams.get('secret') || '';
  return bearer === secret || querySecret === secret;
}

export async function GET({ request, url, locals }) {
  if (!isAuthorized(request, url)) {
    return jsonErrorResponse(
      new AppError('ไม่มีสิทธิ์เรียกใช้งานการแจ้งเตือนกำหนดคืน', {
        status: 401,
        code: 'UNAUTHORIZED',
      }),
      { requestId: locals.requestId, scope: 'api/loans/remind-due' },
    );
  }

  try {
    const pb = await adminPocketBase();
    const records = await pb.collection('loan_requests').getFullList({
      filter: 'status = "approved" && pickup_status = "picked_up"',
      expand: 'requester',
    });

    const now = Date.now();
    let sent = 0;
    let skipped = 0;
    const errors = [];

    for (const rec of records) {
      if (rec.due_reminder_sent) {
        skipped += 1;
        continue;
      }
      const dueTime = new Date(rec.dueDate || '').getTime();
      if (!Number.isFinite(dueTime)) {
        skipped += 1;
        continue;
      }
      const diffMs = dueTime - now;
      if (diffMs > ONE_DAY_MS) {
        skipped += 1;
        continue;
      }

      const to = resolveBorrowerEmail(rec, rec.expand?.requester);
      if (!to) {
        skipped += 1;
        continue;
      }

      try {
        const ok = await sendDueReminderEmail({
          to,
          requestRecord: rec,
          isOverdue: diffMs < 0,
        });
        if (ok) {
          sent += 1;
          try {
            await pb.collection('loan_requests').update(rec.id, {
              due_reminder_sent: true,
            });
          } catch (updateErr) {
            console.warn(
              '[api/loans/remind-due] failed to mark due_reminder_sent:',
              updateErr?.message || updateErr,
            );
          }
        } else {
          skipped += 1;
        }
      } catch (err) {
        errors.push({ id: rec.id, error: err?.message || 'Failed to send' });
      }
    }

    return json({
      ok: true,
      checked: records.length,
      sent,
      skipped,
      errors,
    });
  } catch (err) {
    return jsonErrorResponse(err, {
      status: 500,
      code: 'DUE_REMINDER_FAILED',
      message: 'ไม่สามารถประมวลผลการแจ้งเตือนกำหนดคืนได้',
      requestId: locals.requestId,
      scope: 'api/loans/remind-due',
    });
  }
}

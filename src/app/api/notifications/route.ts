import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export interface NotificationItem {
  id: string;
  user_id: string;
  employee_id: string | null;
  type: string;
  title: string;
  message: string;
  link_url: string;
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
}

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [notifications, unreadRes] = await Promise.all([
      query<NotificationItem>(
        `SELECT id, user_id, employee_id, type, title, message, link_url, entity_id, is_read, created_at
         FROM public.notifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 25`,
        [auth.userId]
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM public.notifications
         WHERE user_id = $1 AND is_read IS FALSE`,
        [auth.userId]
      ),
    ]);

    return NextResponse.json(
      {
        notifications,
        unreadCount: parseInt(unreadRes[0]?.count || '0', 10),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Notifications GET error:', err);
    return NextResponse.json({ error: 'Failed to load notifications' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { id, markAllRead } = body as { id?: string; markAllRead?: boolean };

    if (markAllRead) {
      await query(
        'UPDATE public.notifications SET is_read = true WHERE user_id = $1 AND is_read IS FALSE',
        [auth.userId]
      );
    } else if (id) {
      await query(
        'UPDATE public.notifications SET is_read = true WHERE id = $1 AND user_id = $2',
        [id, auth.userId]
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Notifications PATCH error:', err);
    return NextResponse.json({ error: 'Failed to update notifications' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import { AttendanceRecord } from '@/lib/supabase/types';
import { getPayrollSettings } from '@/lib/payroll/monthly-automation';
import { createAdminClient } from '@/lib/supabase/admin';
import fs from 'fs/promises';
import path from 'path';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const employeeId = auth.employeeId;
    if (!employeeId) {
      return NextResponse.json({ error: 'No active employee profile associated with this account' }, { status: 400 });
    }

    const body = await request.json();
    const {
      latitude,
      longitude,
      address,
      selfie_url,
      selfie_base64,
      notes,
    } = body;

    // 1. Mandatory Location Enforcement
    if (
      latitude === undefined ||
      latitude === null ||
      longitude === undefined ||
      longitude === null ||
      isNaN(Number(latitude)) ||
      isNaN(Number(longitude))
    ) {
      return NextResponse.json(
        { error: 'Location permission is required. Check-in cannot be recorded without GPS coordinates.' },
        { status: 400 }
      );
    }

    // 2. Mandatory Selfie Enforcement
    let finalSelfieUrl = selfie_url;
    if (!finalSelfieUrl && !selfie_base64) {
      return NextResponse.json(
        { error: 'Live camera selfie is required. Gallery uploads are disabled.' },
        { status: 400 }
      );
    }

    // Handle base64 camera snapshot: local disk -> Supabase Storage -> inline data URL fallback
    if (!finalSelfieUrl && selfie_base64) {
      const rawDataUrl = String(selfie_base64);
      const base64Data = rawDataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');
      if (!buffer || buffer.length < 100) {
        return NextResponse.json(
          { error: 'Captured selfie image was empty. Please retake your live selfie.' },
          { status: 400 }
        );
      }
      const timestamp = Date.now();
      const filename = `selfie-${timestamp}.jpg`;
      try {
        const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'attendance', auth.userId);
        await fs.mkdir(uploadDir, { recursive: true });
        await fs.writeFile(path.join(uploadDir, filename), buffer);
        finalSelfieUrl = `/uploads/attendance/${auth.userId}/${filename}`;
      } catch (fsErr) {
        console.warn('Local attendance selfie write failed, trying Supabase Storage:', fsErr);
        try {
          const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
          if (supabaseUrl && !supabaseUrl.includes('placeholder')) {
            const adminSupabase = createAdminClient();
            const storagePath = `${auth.userId}/${filename}`;
            const { error: upErr } = await adminSupabase.storage
              .from('attendance')
              .upload(storagePath, buffer, { contentType: 'image/jpeg', upsert: true });
            if (!upErr) {
              const { data: urlData } = adminSupabase.storage.from('attendance').getPublicUrl(storagePath);
              finalSelfieUrl = urlData.publicUrl;
            }
          }
        } catch (sbErr) {
          console.warn('Supabase attendance selfie upload failed, using data URL fallback:', sbErr);
        }
        if (!finalSelfieUrl) {
          finalSelfieUrl = rawDataUrl.startsWith('data:image/')
            ? rawDataUrl
            : `data:image/jpeg;base64,${base64Data}`;
        }
      }
    }

    // 3. Strict Single Check-in Per Day Enforcement (IST Calendar Date)
    const todayCheck = await query<{ id: string; check_in: string; time_str: string }>(
      `SELECT id, check_in, TO_CHAR(check_in AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM') as time_str 
       FROM public.attendance 
       WHERE employee_id = $1 AND date = (now() AT TIME ZONE 'Asia/Kolkata')::date`,
      [employeeId]
    );

    if (todayCheck.length > 0 && todayCheck[0].check_in) {
      return NextResponse.json(
        {
          error: `You have already checked in today at ${todayCheck[0].time_str}. A second check-in is not permitted.`,
        },
        { status: 400 }
      );
    }

    // 4. Determine On-Time vs Late (Default: 10:00 AM + 15m Grace = 10:15 AM IST; >= 10:16 AM is Late)
    const settings = await getPayrollSettings();
    const startH = Number(settings.office_start_hour ?? 10);
    const startM = Number(settings.office_start_minute ?? 0);
    const graceM = Number(settings.late_grace_minutes ?? 15);
    const cutoffTotalMinutes = startH * 60 + startM + graceM;

    const now = new Date();
    const istTime = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
    const istHours = istTime.getUTCHours();
    const istMinutes = istTime.getUTCMinutes();
    const checkInTotalMinutes = istHours * 60 + istMinutes;

    const isLate = checkInTotalMinutes > cutoffTotalMinutes;
    const status = isLate ? 'late' : 'present';
    const cutoffHour12 = Math.floor(cutoffTotalMinutes / 60) % 12 || 12;
    const cutoffMinStr = String(cutoffTotalMinutes % 60).padStart(2, '0');
    const cutoffAmPm = Math.floor(cutoffTotalMinutes / 60) >= 12 ? 'PM' : 'AM';
    const cutoffLabel = `${cutoffHour12}:${cutoffMinStr} ${cutoffAmPm}`;

    const finalAddress = address && address.trim() 
      ? address.trim() 
      : `GPS: ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`;

    const sql = `
      INSERT INTO public.attendance (
        employee_id,
        date,
        check_in,
        check_in_selfie_url,
        check_in_latitude,
        check_in_longitude,
        check_in_address,
        status,
        is_late,
        notes
      ) VALUES ($1, (now() AT TIME ZONE 'Asia/Kolkata')::date, now(), $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (employee_id, date) DO UPDATE SET
        check_in = now(),
        check_in_selfie_url = EXCLUDED.check_in_selfie_url,
        check_in_latitude = EXCLUDED.check_in_latitude,
        check_in_longitude = EXCLUDED.check_in_longitude,
        check_in_address = EXCLUDED.check_in_address,
        status = EXCLUDED.status,
        is_late = EXCLUDED.is_late,
        notes = EXCLUDED.notes
      RETURNING *
    `;

    const rows = await query<AttendanceRecord>(sql, [
      employeeId,
      finalSelfieUrl,
      Number(latitude),
      Number(longitude),
      finalAddress,
      status,
      isLate,
      notes || (isLate ? `Checked in late (after ${cutoffLabel})` : 'On-time check-in'),
    ]);

    return NextResponse.json({
      success: true,
      message: isLate
        ? `Check-in recorded (Late Mark — after ${cutoffLabel})`
        : 'Check-in recorded successfully (Present)',
      attendance: rows[0],
    });
  } catch (err: unknown) {
    console.error('Check-in error:', err);
    return NextResponse.json({ error: 'Failed to record check-in' }, { status: 500 });
  }
}

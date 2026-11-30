import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import fs from 'fs/promises';
import path from 'path';

export const dynamic = 'force-dynamic';

// Max file size: 10MB
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'application/pdf',
];

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Only image files (JPG, PNG, WebP) or PDF documents are accepted' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'File size exceeds maximum allowed limit of 10MB' },
        { status: 400 }
      );
    }

    const fileExt = file.name.split('.').pop() || (file.type === 'application/pdf' ? 'pdf' : 'jpg');
    const safeExt = fileExt.toLowerCase().replace(/[^a-z0-9]/g, '');
    const timestamp = Date.now();
    const randomHex = Math.random().toString(36).substring(2, 9);
    const safeFileName = `proj_${timestamp}_${randomHex}.${safeExt}`;
    const storagePath = `public-submissions/${safeFileName}`;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let publicUrl: string | null = null;
    let uploadedViaSupabase = false;

    // 1. Try Supabase Storage if configured
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (
      supabaseUrl &&
      !supabaseUrl.includes('placeholder') &&
      !supabaseUrl.includes('localhost:54321')
    ) {
      try {
        const adminSupabase = createAdminClient();
        const { error: uploadError } = await adminSupabase.storage
          .from('property-photos')
          .upload(storagePath, buffer, {
            contentType: file.type,
            upsert: true,
          });

        if (!uploadError) {
          const { data: urlData } = adminSupabase.storage
            .from('property-photos')
            .getPublicUrl(storagePath);
          publicUrl = urlData?.publicUrl || null;
          uploadedViaSupabase = true;
        } else {
          console.warn('Supabase storage upload returned error, falling back:', uploadError.message);
        }
      } catch (sbErr) {
        console.warn('Supabase upload exception, falling back to local storage:', sbErr);
      }
    }

    // 2. Local filesystem storage fallback with resilient Data URL fallback for read-only serverless
    if (!uploadedViaSupabase) {
      try {
        const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'project-submissions');
        await fs.mkdir(uploadDir, { recursive: true });
        const localFilePath = path.join(uploadDir, safeFileName);
        await fs.writeFile(localFilePath, buffer);
        publicUrl = `/uploads/project-submissions/${safeFileName}`;
      } catch (fsErr) {
        console.warn('Local filesystem write failed (read-only serverless environment), falling back to Data URL:', fsErr);
        // Resilient fallback for serverless environments (Vercel)
        publicUrl = `data:${file.type};base64,${buffer.toString('base64')}`;
      }
    }

    return NextResponse.json({
      success: true,
      url: publicUrl,
      fileName: file.name,
      size: file.size,
      mimeType: file.type,
    });
  } catch (err: unknown) {
    console.error('Public project upload error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to upload project media' },
      { status: 500 }
    );
  }
}

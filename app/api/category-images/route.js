import { NextResponse } from 'next/server';
import { getPublicCategoryImages } from '@/app/lib/server/siteContentCache';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await getPublicCategoryImages(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Category images read failed', error);
    return NextResponse.json(
      { error: 'Kategori görselleri yüklenemedi.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

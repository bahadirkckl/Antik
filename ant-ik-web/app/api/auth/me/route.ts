import { NextResponse } from 'next/server';
import { adminFromRequest } from '@/app/lib/admin-auth';
import { ROL_ETIKET } from '@/app/lib/yetki';

// Oturum açmış admin kullanıcısının kimlik/rol bilgisini döner (client gating için).
// Her durumda JSON döner; hata olsa bile düz HTML hata sayfası dönmez.
export async function GET(request: Request) {
  try {
    const user = await adminFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Oturum bulunamadı.' }, { status: 401 });
    }
    return NextResponse.json({
      id: user.id,
      role: user.role,
      full_name: user.full_name,
      rolEtiket: ROL_ETIKET[user.role] ?? user.role,
    });
  } catch (error) {
    console.error('auth/me hatası:', error);
    return NextResponse.json({ error: 'Oturum bilgisi alınamadı.' }, { status: 500 });
  }
}

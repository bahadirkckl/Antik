import { APIRequestContext, APIResponse, request, expect } from '@playwright/test';
import { ADMIN_CREDS } from './db';

const BASE_URL = process.env.E2E_BASE_URL || `http://localhost:${process.env.E2E_PORT || 3000}`;

/** Boş (oturumsuz) bir API context'i — her aktör için ayrı cookie kavanozu. */
export async function yeniContext(): Promise<APIRequestContext> {
  return request.newContext({ baseURL: BASE_URL });
}

/** Admin (rol=admin) oturumu açılmış context döner. */
export async function adminContext(): Promise<APIRequestContext> {
  const ctx = await yeniContext();
  const res = await ctx.post('/api/auth/login', {
    data: { phone_number: ADMIN_CREDS.phone, password: ADMIN_CREDS.sifre, account_type: 'admin' },
  });
  expect(res.ok(), `Admin girişi başarısız: ${res.status()} ${await res.text()}`).toBeTruthy();
  return ctx;
}

/** Personel (staff) oturumu açılmış context döner. */
export async function personelContext(telefon: string, sifre: string): Promise<APIRequestContext> {
  const ctx = await yeniContext();
  const res = await ctx.post('/api/auth/login', {
    data: { phone_number: telefon, password: sifre, account_type: 'staff' },
  });
  expect(res.ok(), `Personel girişi başarısız: ${res.status()} ${await res.text()}`).toBeTruthy();
  return ctx;
}

/** Dinamik süpervizör oturumu (spv-... kullanıcı adı + üretilmiş şifre). Ham yanıtı da döner. */
export async function spvContext(kullanici: string, sifre: string): Promise<{ ctx: APIRequestContext; res: APIResponse }> {
  const ctx = await yeniContext();
  const res = await ctx.post('/api/auth/login', {
    data: { phone_number: kullanici, password: sifre, account_type: 'staff' },
  });
  return { ctx, res };
}

/** Süpervizör girişini doğrulayıp context döndüren yardımcı (başarılı senaryo için). */
export async function spvGirisBasarili(kullanici: string, sifre: string): Promise<APIRequestContext> {
  const { ctx, res } = await spvContext(kullanici, sifre);
  expect(res.ok(), `SPV girişi başarısız: ${res.status()} ${await res.text()}`).toBeTruthy();
  return ctx;
}

export { BASE_URL };

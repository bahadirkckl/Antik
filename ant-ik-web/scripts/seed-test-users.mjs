// =========================================================================
// TEST HESAPLARI SEED SCRIPTİ
// Her rol için örnek giriş hesabı oluşturur. Şifreler bcrypt ile hash'lenir.
// Çalıştırma:  node scripts/seed-test-users.mjs
// =========================================================================
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const SIFRE = 'Ant123!';

const db = await mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'antik_db',
});

const hash = await bcrypt.hash(SIFRE, 10);

// --- Yönetim paneli rolleri (admin_users) ---
const adminHesaplar = [
  { full_name: 'Admin Test', email: 'admin@antik.com', phone: '5550000001', role: 'admin' },
  { full_name: 'Projeci Test', email: 'projeci@antik.com', phone: '5550000002', role: 'projeci' },
  { full_name: 'Finans Test', email: 'finans@antik.com', phone: '5550000003', role: 'finans' },
  { full_name: 'İK Test', email: 'ik@antik.com', phone: '5550000004', role: 'ik' },
];

for (const h of adminHesaplar) {
  await db.query(
    `INSERT INTO admin_users (full_name, email, phone_number, password, role)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), password = VALUES(password),
       role = VALUES(role), phone_number = VALUES(phone_number)`,
    [h.full_name, h.email, h.phone, hash, h.role]
  );
  console.log(`admin_users  ✓ ${h.email} (${h.role})`);
}

// --- Mobil/saha rolleri (profiles) ---
const profilHesaplar = [
  { first: 'Süpervizör', last: 'Test', email: 'spv@antik.com', phone: '5550000005', role: 'supervizor', ref: 'SPVTEST01' },
  { first: 'Personel', last: 'Test', email: 'personel@antik.com', phone: '5550000006', role: 'staff', ref: 'PERTEST01' },
];

for (const p of profilHesaplar) {
  await db.query(
    `INSERT INTO profiles (first_name, last_name, email, phone_number, password, role, badge_type, guven_endeksi, referans_kodu)
     VALUES (?, ?, ?, ?, ?, ?, 'Elmas', 100, ?)
     ON DUPLICATE KEY UPDATE first_name = VALUES(first_name), last_name = VALUES(last_name),
       email = VALUES(email), password = VALUES(password), role = VALUES(role)`,
    [p.first, p.last, p.email, p.phone, hash, p.role, p.ref]
  );
  console.log(`profiles     ✓ ${p.email} (${p.role})`);
}

console.log('\nTüm test hesapları hazır. Ortak şifre: ' + SIFRE);
await db.end();

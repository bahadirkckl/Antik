import mysql from 'mysql2/promise';

// Bilgisayarımızda çalışan XAMPP MySQL veri tabanına bağlanma ayarları
export const db = mysql.createPool({
  host: 'localhost',
  user: 'root',       // XAMPP varsayılan kullanıcı adı root'tur
  password: '',       // XAMPP varsayılan şifresi boştur
  database: 'antik_db', // Az önce oluşturduğumuz veri tabanı adı
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});
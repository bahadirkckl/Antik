-- Rol & Vardiya mimarisi: her ilanın altında birden çok rol/vardiya kırılımı
CREATE TABLE IF NOT EXISTS ilan_vardiyalari (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ilan_id INT NOT NULL,
  rol_adi VARCHAR(120) NOT NULL,
  baslangic VARCHAR(5) NOT NULL,          -- HH:MM
  bitis VARCHAR(5) NOT NULL,              -- HH:MM
  gerekli_sayi INT NOT NULL DEFAULT 0,
  yevmiye DECIMAL(10,2) NOT NULL DEFAULT 0,
  sira INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ilan (ilan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Başvuran personelin seçtiği vardiya
ALTER TABLE basvurular
  ADD COLUMN vardiya_id INT NULL AFTER ilan_id;

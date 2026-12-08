# Panduan Deployment VPS Ubuntu — Nirwana River Cafe & Resto

Paket ZIP ini berisi seluruh *source code* dan konfigurasi build/production tanpa `node_modules`, database produksi (`data/`), folder `uploads/`, ataupun kredensial rahasia.

---

## 1. Kebutuhan Server (Ubuntu 22.04 / 24.04)

- **Node.js 20 LTS atau 22 LTS** + `npm`
- **Build tools** untuk native module `better-sqlite3`:
  ```bash
  sudo apt update
  sudo apt install -y build-essential python3 unzip nginx
  ```
- **PM2** (process manager):
  ```bash
  sudo npm install -g pm2
  ```

---

## 2. Instalasi Awal di VPS

Misal aplikasi diletakkan di `/var/www/nirwana-river`:

```bash
sudo mkdir -p /var/www/nirwana-river
sudo chown -R $USER:$USER /var/www/nirwana-river
cd /var/www/nirwana-river

# Ekstrak file ZIP ke folder aplikasi
unzip nirwana-river-cafe-resto-vps.zip

# Salin template environment dan isi SESSION_SECRET yang kuat
cp .env.example .env
nano .env
```

Isi minimal pada `.env`:
```env
PORT=3000
SESSION_SECRET=ganti-dengan-output-openssl-rand-hex-32
APP_URL=https://domain-anda.com
ADMIN_PASSWORD=
```
> Untuk membuat `SESSION_SECRET` aman: jalankan `openssl rand -hex 32`.

Install dependensi dan build aplikasi frontend + PWA:

```bash
npm ci
npm run build
```

Jalankan server produksi via PM2:

```bash
pm2 start ecosystem.config.cjs --env production
pm2 save
pm2 startup
```

---

## 3. Update / Redeploy Aman Tanpa Menimpa `data/` & `uploads/`

Paket ZIP ini **tidak menyertakan** folder `data/` dan `uploads/`, sehingga mengekstraknya tidak akan menimpa database produksi maupun foto unggahan Anda.

Langkah aman saat melakukan update kode di VPS:

```bash
cd /var/www/nirwana-river

# 1. Backup database & uploads terlebih dahulu
tar -czf ~/backup-nirwana-$(date +%Y%m%d-%H%M%S).tar.gz data uploads .env

# 2. Ekstrak ZIP update (-o hanya menimpa file source code, data/ dan uploads/ aman)
unzip -o nirwana-river-cafe-resto-vps.zip

# 3. Install dependensi & rebuild
npm ci
npm run build

# 4. Restart PM2
pm2 restart nirwana-river --update-env
```

> **Catatan:** Aplikasi otomatis membuat `data/nirwana.db` dan `uploads/` jika belum ada, dan hanya menambahkan tabel/kolom baru secara non-destruktif tanpa menghapus data menu, meja, pesanan, maupun foto yang sudah ada.

---

## 4. Konfigurasi Nginx Reverse Proxy + WebSocket + Upload

Buat konfigurasi Nginx (misal `/etc/nginx/sites-available/nirwana-river`):

```nginx
server {
    listen 80;
    server_name domain-anda.com www.domain-anda.com;

    client_max_body_size 10M;

    location /ws/admin {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Aktifkan konfigurasi & pasang SSL HTTPS gratis (wajib agar PWA & Service Worker aktif di domain):

```bash
sudo ln -s /etc/nginx/sites-available/nirwana-river /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d domain-anda.com -d www.domain-anda.com
```

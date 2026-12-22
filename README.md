# GamePass

Bağımsız geliştiricilerin oyun yüklediği, oyuncuların demo kredisiyle satın aldığı oyun mağazası.

## Çalıştırma

Node 22.13 ya da üstü gerekir. Veritabanı kurulumu yoktur.

```bash
npm install
```

```bash
npm run dev
```

Geliştirme adresi `http://localhost:5173`. Yayın için `npm run build`, ardından `npm start` (`http://localhost:8787`). Testler: `npm test`.

## Nasıl işler

- **Hesap:** Ad, `@gmail.com` adresi ve platforma özel bir şifre. Her hesap $1.000 krediyle başlar. Aynı Gmail kutusuyla (noktalı ya da `+etiketli` yazımlar dahil) ikinci hesap açılamaz.
- **Geliştirici hesabı:** Kayıt sırasında seçilir ya da var olan hesaba stüdyo adı eklenerek açılır.
- **Satış:** Kredi alıcıdan düşer ve tamamı geliştiricinin hesabına geçer. İşlem tek veritabanı hareketidir.
- **Oyun dosyası:** `.zip`. Kökünde ya da ilk klasöründe `index.html` varsa tarayıcıda oynanır, yoksa yalnızca indirilir.
- **Yayından kaldırma:** Oyun mağazadan çıkar, alanların kütüphanesinde kalır. Satılmış oyun silinemez.

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `src` | React arayüzü |
| `server` | Hono API, SQLite, dosya yükleme, testler |
| `shared` | İki tarafın ortak kuralları ve tipleri |
| `data` | Veritabanı ve yüklenen dosyalar (git dışında, yedeklenmesi gereken tek yer) |

## Ayarlar

| Değişken | Varsayılan | Anlamı |
| --- | --- | --- |
| `PORT` | `8787` | Sunucu portu |
| `DATA_DIR` | `data` | Kalıcı veri klasörü |
| `MAX_BUILD_MB` | `1024` | En büyük oyun dosyası |

## Yayına alma

`Dockerfile` hazırdır. Kalıcı disk bağlayabildiğin bir sunucu gerekir (`/data`). Dosyalar ve SQLite diskte durduğu için Vercel gibi kalıcı diski olmayan ortamlarda bu haliyle çalışmaz.

## Herkese açmadan önce

- Gmail adresinin gerçekten kişiye ait olduğu doğrulanmıyor. "Google ile giriş" ya da doğrulama e-postası eklenmeli.
- Şifre sıfırlama yok.
- Yüklenen dosyalar virüs taramasından geçmiyor ve oyunlar yayından önce incelenmiyor.
- Tarayıcı oyunları yalıtılmış çerçevede çalışır. `localStorage` kullanamazlar, yani tarayıcıda kayıt tutamazlar.

## Sunucusuz önizleme

`npm run preview:demo` komutu `dist-demo` klasörüne tek başına açılan bir önizleme çıkarır. Hesaplar ve yüklenenler yalnızca o tarayıcıda durur, gerçek platform yerine geçmez.

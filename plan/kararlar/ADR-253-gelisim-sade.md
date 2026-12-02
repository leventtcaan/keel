# ADR-253 · Gelişim sade: "4 sinyalden kaçı yolunda", 10'luk puan yok

- **Durum:** KABUL (Levent, 2 Ara 2026: "üstte 4 sinyalden 3'ü yolunda (tartı eğilimi, güç, antrenman tutarlılığı, protein/adım); 10'luk puan YOK
  (uyku/HRV okunmuyor); dokununca ayrıntı; fotoğraf ve kilo trendi kalır; güç en fazla 3 hareket; kas haritası ayrıntıya". Biçim agent önerisi.)
- **Kart:** K-1454 · **Sürüm:** 1.0.2 · **İlgili:** ADR-078 (Gelişim), ADR-094 Ek 3, ADR-098 #4 (uyku/HRV okunmaz), urun-haritasi BOSLUKLAR (a)

## Kullanıcı senaryosu
Can ayın sonunda Gelişim'i açıyor: "iyi gidiyor muyum?". Eskiden beş blok ve beş grafik vardı. Şimdi en üstte "3 of 4 signals on track", altında
dört satır: Kilo ✓ hedefin yönünde · Güç ✓ yerinde · Antrenman ✓ geçen hafta tamam · Protein ve adım ○ planın gerisinde. Fotoğraflar ve kilo
eğilimi yerinde. Güç grafiği ve kas haritası "Strength and muscles" dokunuşunda açılır; güç en çok üç hareket.

## Karar · dört sinyal, sayfa sırası
1. **Dört sinyal, sunucuda** (`ProgressSignals`, `GET /v1/consistency` içinde `signals`), her biri kaynaklı bir kuraldan:
   - **Kilo:** karar penceresi (`decision_window_days`, J1 D1) boyunca trend, evrenin istediği yönde (kesim aşağı, kazanım yukarı; G2 K-17).
   - **Güç:** set kaydının çok eklemli hareket okuması (H3 B15, G2 ağacı): artıyor ya da yerinde = yolunda, düşüyor = henüz değil.
   - **Antrenman:** geçen tam haftanın seansları, `on_track_min_ratio` (0,7; G2 K-60).
   - **Protein ve adım:** aynı haftanın protein ve adım günleri, aynı oran (ADR-020 L-6).
   Okunacak verisi olmayan sinyal UNKNOWN: sayılmaz, "eksik" denmez (U7). Başlık "3 of 4", bilinmeyen varsa "2 of 3 (4 watched)".
2. **10 üzerinden puan yok:** dört eşit ağırlık bile kaynaksız bir seçim olurdu (U14); WHOOP/Oura puanları sensör verisinden (HRV, uyku) gelir,
   biz okumuyoruz (ADR-098 #4). "Recovery" adı kullanılmaz.
3. **Sayfa sırası (ilk karardan sonra):** üst cümle → sinyaller → fotoğraflar → (açıksa) güç ve kas haritası → kilo eğilimi → kararlar.
   İlk karardan önce sinyal yok, sayfa eskisi gibi.
4. **Güç en çok `strength_lifts_shown` (3) hareket:** programın sırasıyla ilk üçü.
5. Renk: yolunda petrol işareti, henüz değil boş daire, bilinmeyen eksi; kırmızı yok.

## Codex incelemesinden
Uygulandı: kilo, pencerenin ilk ve son haftasının trendi, kararın okuduğu tartılarla (ilk kararın geçmişi dahil); kesimde kayıp tavanını
(G2 K-17, H3 Ç1) aşan düşüş "yolunda" sayılmaz; geçen tam hafta rekordan ayrı okunur (ilk karardan önceki hafta da); güç kartı gösterilen üç
hareketten seçilir; metinler eşiğin söylediğini söyler ("on plan", "not read"); büyük yazıda düğme etiketi satır kırar.

## Doğrulama
`ProgressSignalsTests` (kesim 3/4, kazanım ve düşen güç, bilinmeyen sayılmaz, beyan edilen hafta), telefonda `progress-signals.test.tsx`.
Simülatör kareleri `1.0.2/urun-cekirdegi/5-gelisim/`.

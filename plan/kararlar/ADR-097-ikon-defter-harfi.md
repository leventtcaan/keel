# ADR-097 · Uygulama ikonu: defter harfi (Sıcak defter)
- **Durum:** YERİNİ ALDI → ADR-288 §4 (Levent, 29 Ara 2026: "A · Harf"); önce KABUL (Levent, 28 Kas 2026: "A · Defter harfi"). Çizimleri
  (`docs/magaza/icon/v2-defter/`) depodan kalktı, git geçmişinde
- **Tarih:** 2026-11-28 · **Karar veren:** Levent (öneren: agent; çizim: Codex gpt-6.2-sol, görsel brif `docs/magaza/icon/v2-defter/`)

## Bağlam
1.0'ın ikonu ADR-070 dilindeydi: siyah zemin, turkuaz kalın "N", beyaz kare. ADR-094 o dilin yerini aldı ("sert, tutarsız, itici");
mağaza yüzü (ikon, açılış ekranı, ekran görüntüleri) 1.0.1'e kadar eski dilde kaldı. İkon derlemeye gömülüdür: 1.0.1 derlemesinden önce seçilmeli.

## Karar
Üç yön çizildi (`docs/magaza/icon/v2-defter/yonler.jpg`): A · Defter harfi, B · Hafta yolu, C · Karar çizgisi. **A seçildi.**
1. Kâğıt zemin `#F7F5F0`, petrol serif küçük "n" (`#1F6B73`, elle çizilmiş yol; font dosyası gömülü değil), yanında mercan nokta (`#CF6647`):
   karar petrol, "bugün / karar anı" mercan, ADR-094 rol tablosu aynen.
2. iOS üç görünüm: açık (kâğıt), koyu (`#17191B` zemin, `#5FB3BB` harf, `#F08C70` nokta), tek renk (tinted). `app.json › ios.icon`
   `{ light, dark, tinted }` (Expo SDK 57 dokümanı, 28 Kas okundu). Her biri 1024 kare, saydamsız.
3. Açılış ekranı aynı işaret: açıkta kâğıt zemin, koyuda `#17191B` ve koyu işaret (`expo-splash-screen` `dark.image`, kurulu 57.0.9 tipleri).

## Neden
A 60 px'te okunur; "n." adı (Next Call) ve mercan nokta uygulamanın içindeki "buradasın" işaretini taşır; mağazadaki yeşil/siyah, dambıl ve alev
ikonlarından ayrışır. C (inen kilo çizgisi) kilo almak isteyen kişiye yanlış söz verir; B 60 px'te noktalara dönüşür.

## Sonuçlar
Yeni derleme gerekir (ikon OTA ile değişmez). Android uyarlanabilir ikonları eski dilde kaldı (uygulama yalnız iOS'ta yayında; Android
yayını gelince ayrı iş). Ekran görüntüleri ve mağaza metni bu dille yeniden yapılır (1.0.1 mağaza işi).

## Doğrulama
`app-config.test.ts` › "the icon and the splash in the warm notebook": üç ikon 1024 kare ve saydamsız, açılış zemini `palettes` kâğıt rengi
(açık ve koyu), koyu işaret ayrı dosya ve saydam.

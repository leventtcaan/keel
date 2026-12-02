# ADR-255 · Konumlandırma: "Log like you do. Every Monday, it tells you what to change, and why."

- **Durum:** KABUL (Levent, 2 Ara 2026: "mağaza ve paywall metni gerçek farkı söylesin (kalori, adım, antrenman yükü ve güvenlik tek kararda,
  kaynağıyla); aday: 'Log like you do. Every Monday, it tells you what to change, and why.' EN ve TR; ASC'ye yükleme yok".)
- **Kart:** K-1456 · **Sürüm:** 1.0.2 · **İlgili:** ADR-080 (mağaza), ADR-101 (abonelik), ADR-254 #3 (satılan liste), urun-haritasi BOSLUKLAR (d)

## Karar
1. **Promosyon metni (170):** (Codex sonrası son hâli aşağıda) ilk taslak EN "Log like you do. Every Monday, it tells you what to change, and why: calories, steps, training load and safety in
   one call." TR "Kaydını yine yap. Her pazartesi neyi değiştireceğini ve nedenini söyler: kalori, adım, antrenman yükü ve güvenlik tek kararda."
2. **Açıklama:** tez cümlesinin hemen altına tek paragraf: haftanın kararı kalori, adım, antrenman yükü ve güvenliği birlikte tartar, her parçası
   dayandığı kuralı söyler; "Monday (or the day you pick)". GELİŞİM'e karar defteri. Abonelik paragrafında yürüyüş haritası yerine karar defteri
   (ADR-254). Apple'ın 4000 karakter sınırı için TR'den "PDF'ten program" maddesi çıktı (EN'de duruyor); iki dilde "vaktin az" maddesi de çıktı.
3. **Abonelik açıklaması (45):** "Weekly calls and full tracking" yanıltıcıydı (kayıt ücretsiz): "Weekly calls, the ledger, trends, monthly/yearly";
   TR "Haftalık kararlar, defter, eğilim, aylık/yıllık".
4. **Paywall:** ADR-254 #3 ile aynı satırlar (karar, defter, yıllık eğilimler).
5. **Söylenmeyen:** "başka hiçbir uygulama" gibi üstünlük iddiası (rakip araştırması yokluğu kanıtlamıyor, BOSLUKLAR d); koç; kişi adı.
6. **ASC'ye yükleme yok:** metinler depoda; yükleme Levent'in ya da yayın oturumunun işi.

## Codex incelemesinden
Uygulandı: "her pazartesi değiştir" sözü yerine haftalık değerlendirme (kişinin günü, değişiklik sözü yok, U3); kararın okuduğu doğru
anlatılır (önce güvenlik; tek karar planı korur ya da değiştirir, kullandığı kuralı söyler); defter "son kararlar ve açık olanların
sonucu" der; abonelik açıklamasında kaydın satılmadığını bir test tutar; kart K-1455'e bağlı. Levent'in aday cümlesinin ilk yarısı
("Log like you do.") aynen kaldı; "Every Monday, it tells you what to change" U3 ile çeliştiği için "Each week, on your day, one call" oldu.

## Doğrulama
`store-subscription-words.test.ts`, `forbidden-phrases.test.ts` (U4, U6, Apple sınırları, kapalı özellik reklamı yok), `copy-tr.test.ts`, `copy-dashes.test.ts`.

# ADR-255 · Konumlandırma: "Log like you do. Every Monday, it tells you what to change, and why."

- **Durum:** KABUL (Levent, 2 Ara 2026: "mağaza ve paywall metni gerçek farkı söylesin (kalori, adım, antrenman yükü ve güvenlik tek kararda,
  kaynağıyla); aday: 'Log like you do. Every Monday, it tells you what to change, and why.' EN ve TR; ASC'ye yükleme yok".)
- **Kart:** K-1456 · **Sürüm:** 1.0.2 · **İlgili:** ADR-080 (mağaza), ADR-101 (abonelik), ADR-254 #3 (satılan liste), urun-haritasi BOSLUKLAR (d)

## Karar
1. **Promosyon metni (170):** EN "Log like you do. Every Monday, it tells you what to change, and why: calories, steps, training load and safety in
   one call." TR "Kaydını yine yap. Her pazartesi neyi değiştireceğini ve nedenini söyler: kalori, adım, antrenman yükü ve güvenlik tek kararda."
2. **Açıklama:** tez cümlesinin hemen altına tek paragraf: haftanın kararı kalori, adım, antrenman yükü ve güvenliği birlikte tartar, her parçası
   dayandığı kuralı söyler; "Monday (or the day you pick)". GELİŞİM'e karar defteri. Abonelik paragrafında yürüyüş haritası yerine karar defteri
   (ADR-254). Apple'ın 4000 karakter sınırı için TR'den "PDF'ten program" maddesi çıktı (EN'de duruyor).
3. **Abonelik açıklaması (45):** "Weekly calls and full tracking" yanıltıcıydı (kayıt ücretsiz): "Weekly calls, the ledger, trends, monthly/yearly";
   TR "Haftalık kararlar, defter, eğilim, aylık/yıllık".
4. **Paywall:** ADR-254 #3 ile aynı satırlar (karar, defter, yıllık eğilimler).
5. **Söylenmeyen:** "başka hiçbir uygulama" gibi üstünlük iddiası (rakip araştırması yokluğu kanıtlamıyor, BOSLUKLAR d); koç; kişi adı.
6. **ASC'ye yükleme yok:** metinler depoda; yükleme Levent'in ya da yayın oturumunun işi.

## Doğrulama
`forbidden-phrases.test.ts` (U4, U6, Apple sınırları, kapalı özellik reklamı yok), `copy-tr.test.ts`, `copy-dashes.test.ts`.

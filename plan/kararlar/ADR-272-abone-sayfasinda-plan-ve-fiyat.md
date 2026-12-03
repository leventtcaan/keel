# ADR-272 · Abone sayfasında planın adı ve fiyatı, mağazadan

- **Durum:** KABUL (teknik/arayüz; 1.0.2 açıkları, ADR-260 "Açık kalan" #3, sahibin tam yetkisi)
- **Kart:** K-1472 · **Sürüm:** 1.0.2 · **İlgili:** ADR-057 D1/D4 (RevenueCat, yönetim Apple'ın sayfası), ADR-101 Ek 2 (deneme ve fiyat),
  ADR-260 #5 (abone sayfası), K6 (kurulu sürümde doğrula)

## Bağlam
Aboneyken paywall ve Ayarlar › Subscription yalnız durumu ve tarihi söylüyordu ("Renews on Nov 12"); planın adı (yıllık/aylık) ve fiyatı
yoktu. Sunucunun aboneliği (`GET /v1/subscription`) ürünü taşımaz (`active`, `appUserId`, `status`, `accessUntil`). Kod yorumu (ADR-101 Ek 2)
"RevenueCat'in müşteri bilgisi de fiyat vermez" diyordu.

## Kurulu sürümde doğrulama (K6)
`react-native-purchases` 10.11.0, `@revenuecat/purchases-typescript-internal` 19.5.0 (`node_modules/.../dist/*.d.ts` okundu):
- `CustomerInfo.activeSubscriptions: string[]`: etkin ürün kimlikleri. `subscriptionsByProductIdentifier[id]` (`PurchasesSubscriptionInfo`):
  tarih, `willRenew`, `periodType`, `displayName`, **fiyat yok**. Yorum bu yüzden doğruydu: müşteri bilgisi tek başına fiyat vermez.
- `getOfferings().current.annual/monthly.product`: `identifier`, `priceString`. `getProducts(ids)`: `PurchasesStoreProduct` → `priceString`,
  `subscriptionPeriod` (ISO 8601, "P1Y", "P1M").
Sonuç: ürünü müşteri bilgisi söyler, fiyatı teklif (ya da ürün) söyler. İkisi birlikte planın adını ve fiyatını verir.

## Karar
1. `SubscriptionStore.held()`: hesap olarak tanıtıldıktan sonra `getCustomerInfo` → etkin ürün; mevcut teklifte o ürünü taşıyan paket
   (yıllık/aylık) → `{ period, price: priceString }`; teklifte yoksa `getProducts([id])` ve `subscriptionPeriod` P1Y/P1M. Etkin ürün yok,
   başka bir dönem ya da hata → yok (hata yalnız adıyla raporlanır, V3).
2. Ayarlar › Subscription: durum satırının altında "Yearly plan, list price $59.99 a year" (TR "Yıllık plan, liste fiyatı yılda $59.99").
   Paywall'ın abone hâli aynı satırı yazar. Fiyat **liste fiyatı** diye söylenir: kişiye uygulanan tutar (geri kazanma teklifi, ADR-101) ya da
   bekleyen bir plan değişikliği sonraki tahsilatı değiştirebilir; telefon bunu doğrulayamaz. Denemenin "sonra" satırı bu yüzden fiyatsız
   kalır ("It renews on Oct 11 unless you cancel"); fiyatlı `trialThen` yalnız bu ekranda satın alınan planla.
3. Yalnız App Store'da süren abonelikte okunur (`hasStoreSubscription`); okunamazsa satır yok, tahmin yok (U1'in ruhu: sayı uydurulmaz).
4. **Fiyatın anlamı:** gösterilen, o ürünün kişinin mağazasındaki güncel fiyatı. App Store fiyat artışında mevcut aboneye eski fiyatı
   koruyabilir; bugüne dek fiyat değişmedi, bu yüzden aynıdır. Fiyat değişirse bu satır yeniden değerlendirilir (sunucu webhook'tan
   ürün ve fiyatı tutabilir).
5. **Paywall'ın yönetim bağlantısı (Codex P2, ADR-260):** Apple'ın sayfası açılamazsa "Couldn't open your App Store subscription…" satırı
   (Ayarlar'ın metni) çıkar ve hata adıyla raporlanır; sayfadan dönünce abonelik yeniden okunur. Mağazanın bildirimi sunucuya gecikebilir:
   sunucunun tuttuğu (durum + bitiş) sheet'tekinden farklı olana dek `subscription_confirm_attempts` kez, `subscription_confirm_interval_ms`
   arayla bakılır (satın alma onayının parametreleri, ADR-057 D2), sonra sheet tuttuğunu gösterir.

## Codex incelemesinden (#1172)
Doğrulandı ve uygulandı: (P2) denemede bekleyen plan değişikliği varken fiyatlı "sonra" satırı yanlış planı söyleyebilirdi → fiyatsız; (P2)
liste fiyatı ödenen tutar gibi görünüyordu (geri kazanma teklifi) → "list price" diye etiketli; (P2) iptal bildirimi gecikirse tek okuma eski
ACTIVE'i alıyordu → sınırlı yeniden bakış, test ilk ACTIVE sonra CANCELLED akışını bakar.

## Neden bu, diğerleri değil
| Seçenek | Neden değil |
|---|---|
| Sunucuya ürün/fiyat ekle (webhook) | Sözleşme + göç + üretim sunucusu değişikliği; 1.0.1 incelemede, sunucu kesintisiz kalmalı; telefon zaten biliyor |
| Yalnız `displayName` | Panelde ayarlı ad, fiyat yok; boşsa hiçbir şey |
| Fiyatı koda yaz | K2 |

## Doğrulama
`subscription-store.test.ts` (teklifteki ürün, teklif dışı ürün `getProducts` ile, etkin yoksa ve satılmayan dönemde yok, hesapsız
`NotIdentified`, hata kodla), `subscription-section.test.tsx` (plan satırı liste fiyatıyla, denemede yenileme satırı fiyatsız, okunamazsa yok + rapor, süresi bitmişte okunmaz),
`paywall-screen.test.tsx` (abone hâlinde plan satırı; yönetim açılamazsa not + rapor; dönüşte gecikmeli bildirim: ilk bakış ACTIVE, sonraki CANCELLED görünür). Simülatör kareleri `1.0.2/aciklar/3-abone/` (geliştirme önizleme mağazası).

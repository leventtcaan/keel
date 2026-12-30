# ADR-101 · Abonelik: fiyat iner, katman tek kalır, ücretli görünür olur, reklam yok
- **Durum:** KABUL (Levent 30 Kas otonom onay: "harness çalışsın ve hepsinin sonucuna göre ilgili aksiyonları otonom alsınlar, onayımdadır")
- **Tarih:** 2026-11-30 · **Karar veren:** agent, Levent'in önceden verdiği onayla (dış göz: Codex gpt-6.2-sol araştırma, Antigravity
  araştırma; konsey: savunucu, eleştirmen, olgu denetçisi Sonnet alt ajanlar; Opus doğruladı)

## Bağlam
Levent fiyatı sert buluyor, ücretlinin ayrıcalığı hissedilmiyor ve model kapalıyken ("AI'sız") aboneliği sorguluyor; reklamlı ücretsiz +
reklamsız abonelik de masaya kondu. Bugün (30 Kas, App Store Connect'ten okundu): ABD $12.99/ay, $59.99/yıl; İngiltere £12.99/£59.99;
Türkiye ₺699,99/₺2.999,99; 2 hafta deneme ilk kilitli kararda (ADR-091 Ek 7). Ücretsiz ve ücretli harita ADR-096'da. Koç ve yazıdan/fotoğraftan
öğün üretimde kapalı (model yok, K-1282), yani ücretli değer bugün: sonraki haftalık kararlar, uzun grafikler, serbest fotoğraf karşılaştırması,
yürüyüş haritası. Abone ve deneme sayıları (RevenueCat panosu, 30 Kas) fiyat deneyi için çok küçük; sayılar not klasöründe, depoda değil.

Rakip fiyatları, bölgesel fiyatlar, reklam ve AI bulguları ile konsey çıktıları depoda değil, paylaşılan not klasöründe (`abonelik/`; repo
public). Özet: kategori medyanı $9.99/ay ve ≈$39.94/yıl (RevenueCat State of Subscription Apps 2026, yıllık rakam daha az kesin); Türkiye
fiyatımız bu kategorideki yerel fiyatların çok üstündeydi.

## Karar sürücüleri
- Bugün ücretsiz olan kilitlenmez (ADR-096); güvenlik ve yük azaltma kilitsiz (ADR-091 Ek 3).
- Paywall yalnız bugün çalışanı satar; koç ya da AI vaadi yok (U1, Apple 2.3.1, 3.1.2; K-1268).
- Kullanıcı verisi üçüncü tarafa açık onaysız gitmez (V2).
- Sıfır abone varken fiyat indirimi fiilen geri alınabilir: zam yalnız mevcut aboneleri etkiler, onların da Apple kuralları var
  (developer.apple.com/help/app-store-connect/manage-subscriptions/manage-pricing-for-auto-renewable-subscriptions, 30 Kas okundu).

## Karar
1. **Tek katman.** İki seviye yok: model kapalıyken ikinci seviyeye koyacak şey yok, tek geliştirici ve analitiksiz kurulumda karmaşa.
2. **Fiyat iner** (ASC'de, bu turda uygulandı):

   | Bölge | Aylık | Yıllık | Yıllıkta tasarruf |
   |---|---|---|---|
   | ABD | $9.99 | $39.99 | %67 |
   | İngiltere | £8.99 | £34.99 | %68 |
   | Türkiye | ₺129,99 | ₺699,99 | %55 |
   | Diğer bölgeler | ABD fiyatından Apple eşitlemesi | ABD fiyatından Apple eşitlemesi | |

   Aylık kategori medyanında ve yıllığın çapası; yıllık medyanda. Türkiye MacroFactor'ın altında (ondan ince değer). Deneme 2 hafta, aynen.
3. **Reklam yok.** *(23 Ara 2026: Levent'in kararıyla değişti, ADR-283.)* 8.000 aylık aktif senaryosunda banner geliri ayda ≈$10-29, seyrek tam ekran ≈$19-76 (Codex senaryosu, eCPM varsayımı);
   reklam SDK'sı veri akışını App Privacy'ye sokar, hedefli reklam ATT ister (developer.apple.com/app-store/user-privacy-and-data-use);
   kayıt akışına reklam koymak ürünün "karar veren" tezine ve V2'ye ters. Yeniden açılırsa önce Levent'in tek cümlelik açık onayı (V2).
4. **Lifetime şimdilik yok.** Koçun maliyet yapısı belli olmadan ömür boyu erişim açık uçlu yükümlülük. Koç kararı verildiğinde yeniden bakılır.
5. **Koç kapalı kalır** (Levent'in 1.0.1 kararı aynen). Yerine LLM'siz değer: motorun zaten hesapladığı **ölçülen bakım kalorisi** (aralık,
   `IntakeCalibration`) aboneye ayrı bir okuma olarak gösterilir; veri yetmezse "henüz yok" (U3). Pencere 21/28 gün olduğundan 2 haftalık
   denemede görünmez: paywall onu vaat etmez, abonenin uzun vadeli değeri olarak söylenir. Kart K-1292.
6. **Ücretli görünür olur** (kart K-1291): Ayarlar › Abonelik abonede "aboneliğin bunları açık tutuyor" listesini, aboneliksizde "abonelik
   bunları açar" listesini gösterir (bugün yalnız durum cümlesi var); liste ADR-096 haritasından, yalnız çalışan yüzeyler (koç yalnız
   sunucunun modeli açıkken, K-1268); karar satırı "ilkinden sonra" der, altında kararların sağlık verisi onayı da istediği yazar (ADR-074).
   Kum kilitler (SandLock) aynen.

## Neden
- Fiyat medyanın üstündeyken değer medyanın altında (model kapalı). Rakipler arasında motor satan MacroFactor ve Carbon'un fiyatına
  çıkabilmek için onların AI öğün kaydı ve markası yok; Hevy/Strong ise çok daha ucuz.
- Konsey: savunucu fiyat düşüşünü ve aylık çapayı ($9.99) destekledi; eleştirmen "fiyat engel mi bilinmiyor, ölçmeden indirme" dedi.
  Bugünkü müşteri sayısıyla deney anlamlı sonuç vermez ve kaybedilecek abone geliri yok; indirim bugün geri alınabilir.
  Eleştirmenin ikinci uyarısı (bakım kalorisi denemede görünmez) #5'e girdi.
- Olgu denetçisi: fiyat düşüşü mevcut abonelere otomatik uygulanır; zam ABD'de çoğunlukla onaysız, bildirimli (yukarıdaki Apple sayfası).
- **Ayrışan dış göz (Antigravity):** ABD'de $59.99/yıl "sert değil" (MacroFactor yalnız beslenmeye $71.99 alıyor), fiyat yerine deneme
  süresini (7 / 14 gün) ve 6 aylık köprü planı dene dedi. Alınmadı: MacroFactor'ın fiyatı AI öğün kaydı, etiket tarayıcı ve marka
  taşıyor, bizde model kapalı; deneme ilk kilitli kararda başlar (ADR-091 Ek 7) ve 7 gün ikinci ücretli kararı göstermez; bugünkü sayılarla
  deney anlamsız. Türkiye'de elle düşük fiyat ve reklamsız kalmada iki dış göz hemfikir. Antigravity'nin altın özellik adayları
  (cihazda besin etiketi okuma, haftalık esnek kalori dağılımı) aday listesine girer, kart değil.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Fiyatı koru, önce RevenueCat Experiments | Bugünkü müşteri sayısıyla anlamlı sonuç yok; Levent'in "sert" bulgusu ve medyan verisi yönü zaten gösteriyor |
| $7.99/ay | Aylık çapayı düşürür, yıllığa geçişi zayıflatır (savunucu) |
| Reklamlı ücretsiz + reklamsız abonelik | Gelir ayda onlarca dolar; V2, ATT, App Privacy etiketi; düşük puanlı yorumların ≈%8'i reklam şikâyeti (rakip yayımlı örneklem) |
| İki katman (Plus + Koç) | Koç kapalı; ikinci katmanın içeriği yok |
| Lifetime ($74.99-99.99) | Koç açılırsa sınırsız maliyet; karar koç kararına bağlandı |
| Deneme 4 hafta | 2 hafta ilk kilitli kararı ve sonrakini kapsar (ADR-091 Ek 7); bakım kalorisi paywall'da satılmadığı için gerek yok |

## Sonuçlar
- Olumlu: Türkiye'de fiyat gerçekçi; ABD ve İngiltere medyanda; ücretli olan uygulamada adıyla görünür; yeni maliyet yok.
- Olumsuz: abone başına gelir düşer (yıllık $59.99 → $39.99, aynı gelir için %50 daha fazla abone); ölçüm yine yok.

## Geri dönmenin maliyeti
Düşük (bugün): abone yok, fiyat ASC'de değişir. Abone oluştuktan sonra zam Apple'ın bildirim/onay kurallarına girer.

## Etkilenen
- App Store Connect: "Next Call Monthly" (6823378596), "Next Call Yearly" (6823377002) fiyatları.
- `data/parameters/subscription.json` › paywall_preview_plans (yalnız geliştirme önizlemesi), `docs/magaza/asc-kurulum.md`.
- ADR-012 (fiyat satırı bu ADR ile değişti), ADR-096 (harita aynen), ADR-091 Ek 7 (deneme aynen).
- Kartlar: K-1290 (#893, örnek kişinin verisi gibi okunuyordu, düzeldi), K-1291 (Ayarlar'da ücretli listesi), K-1292 (ölçülen bakım kalorisi).

## Doğrulama
- ASC fiyat API'si yeni fiyatları üç bölgede döndürür (bu turda okundu).
- Paywall mağazanın fiyatını okur; kodda fiyat yok (K2, ADR-012).
- Üç ay sonra RevenueCat: paywall → deneme ve deneme → ücretli; deneme → ücretli medyanın (%37,7) çok altındaysa sorun fiyat değil değerdir.

## Ek 1 · Teklifler: abone olmayana, aboneye, ayrılana (30 Kas 2026; Levent'in ek kapsamı, aynı otonom onay)
Levent: Ayarlar › Abonelik'te abone olmayanı abone olmaya, aboneyi devama götüren bir şey yok; bırakana indirimli geri kazanma teklifi
yapıyor muyuz? Doğrulanan araçlar (K6): Apple geri kazanma teklifi (developer.apple.com/help/app-store-connect/manage-subscriptions/
set-up-win-back-offers; sistem Abonelikleri Yönet sayfası iOS 14.3+, uygulama içi sayfa ve App Store tanıtımı iOS 18+), tutma mesajı ve tutma
teklifi (…/configure-retention-messages; iptal başlatılınca görünür, başlık ve gövde teklif ya da fiyat söyleyemez, incelemeye gider),
promosyon teklifi (…/set-up-promotional-offers-for-auto-renewable-subscriptions), teklif kodu. Kurulu `react-native-purchases` 10.11.0:
`getEligibleWinBackOffersForPackage`, `purchasePackageWithWinBackOffer`, `getPromotionalOffer`, `presentCodeRedemptionSheet` var (tip dosyası).

1. **Abone olmayan:** görünür değer Ayarlar listesi (#6) + "Planları gör"; teklif ilk kilitli karardaki 2 hafta deneme (ADR-091 Ek 7).
   Ek indirim yok: giriş teklifi grupta bir kez; deneme zaten var.
2. **Abone:** "aboneliğin bunları açık tutuyor" listesi (#6). Rozet, sayaç, "kaybedeceklerin" dili yok (U7).
3. **Bırakmış (geri kazanma), ASC'de bu turda kuruldu, 1 Ara 2026 - 31 Ara 2028:** en az 1 ay ödemiş, 1-24 ay önce bitmiş, iki teklif
   arası 12 ay. Yıllık: ilk yıl peşin $19.99 / £17.49 / ₺349,99 (%50). Aylık: ilk 3 ay $4.99 / £4.49 / ₺64,99 (%50). Diğer bölgeler
   eşitleme. Uygulama kodu gerekmeden Apple'ın abonelik sayfasında görünür; uygulama içi gösterim kartı K-1293.
4. **Ayrılmak isteyen:** uygulama içinde araya girilmez: "Cancel or change plan" doğrudan Apple'ın sayfasını açar (ADR-057, U7). Tutma
   mesajı Apple'ın iptal ekranında, metin yalnız (teklif yok): ne açık kaldığını ve kaydın ücretsiz kaldığını söyler. İncelemeye gittiği
   için 1.0.1 onaylandıktan sonra gönderilir (kart K-1294, metin kartta).
5. **Promosyon teklifi ve teklif kodu şimdilik yok:** promosyon teklifi uygulama içinde iptali bekleten bir ekran ister (U7'ye ters);
   teklif kodu pazarlama başlayınca (mikro influencer) açılır.

## Ek 2 · Deneme süresi "Abonesin" demez (30 Kas 2026; 1.0.1 derleme 15, Levent'in tam yetkisiyle üst oturum kararı)
1. **Sorun:** satın almadan sonra paywall'un "aktif" adımı ve deneme sürerken açılan paywall "You're subscribed" diyordu; kişi ücretsiz
   denemede olduğunu ve ne zaman ücret başlayacağını görmüyordu.
2. **Karar:** sunucunun durumu `TRIAL` iken paywall "Free trial until {date}. Your weekly calls … are on." der; altında: bu ekranda az
   önce bir plan alındıysa "Then {price} a year from {date}, unless you cancel." (fiyat mağazanın o planı için verdiği metin), yoksa
   "It renews on {date} unless you cancel." Ayarlar › Abonelik'te "Free trial until {date}" satırının altına aynı yenileme satırı gelir.
   Satın alma görülünce abonelik bir kez daha okunur (aktif adım durumu bilmeden "subscribed" diyordu).
3. **Kaynak (K6, kurulu kodda doğrulandı):** deneme bilgisi sunucudan: `RevenueCatSubscriber` olayın `period_type` alanı `trial` ise
   `Status.TRIAL`, `SubscriptionState` aynı alanla; bitiş `accessUntil` (denemenin sonu). İstemci SDK'sında da
   `EntitlementInfo.periodType` ve deneme bitişi olarak `expirationDate` var (`@revenuecat/purchases-typescript-internal`
   `customerInfo.d.ts`), ama kaynak tek kalsın diye sunucununki kullanılır.
4. **Fiyat uydurulmaz:** ne sunucunun `Subscription`'ı ne `CustomerInfo` yürüyen aboneliğin fiyatını taşır; fiyat yalnız mağazanın
   teklif listesinde (`Plan.price`) var. Bu yüzden fiyat yalnız aynı ekranda alınan plan için söylenir; sonraki açılışlarda yalnız tarih.
   Ürün kimliğinden fiyatı teklif listesinden eşlemek mümkün ama sözleşmeye `productId` eklemek ister; şimdilik gerek görülmedi.

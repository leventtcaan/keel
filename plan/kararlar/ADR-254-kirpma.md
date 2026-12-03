# ADR-254 · Kırpma: karara değer katmayan yüzeyler ve satılan liste

- **Durum:** KABUL (Levent, 2 Ara 2026: "yürüyüş haritası, kardiyo süresi ayrıntısı, fotoğraf look yolu gibi değer vermeyenleri kaldır ya da
  sadeleştir; ADR'ye yaz; paywall listesi 'her hafta karar + karar defteri + uzun eğilimler'". Her maddenin seçimi agent önerisi.)
- **Kart:** K-1455 · **Sürüm:** 1.0.2 · **İlgili:** ADR-098 #4 (toplanan sinyal karara bağlanır ya da öne çıkarılmaz), ADR-093 (yürüyüş haritası),
  ADR-096 (para haritası), ADR-101 #6, ADR-245 (kardiyo süresi Health'ten), ADR-251 (karar defteri), urun-haritasi BOSLUKLAR (c)

## Ölçüt
Kullanıcının kararında bir şey değiştirmeyen, ama ekranda yer, bakım ve ücretli katmanın hikâyesinde ağırlık taşıyan yüzey kırpılır.

## Karar
1. **Yürüyüş haritası ürün yüzeyinden kalkar.** Bugünün yürüyüşü artık kalan adım, çubuk, dakika ve kişinin yürüyüşlerinden hangisinin
   karşıladığı; harita, kilit kartı ve "yer ekle" yok. Ayarlar › Yürüyüşlerim'de "harita" düğmesi yok. Yazılı yürüyüşler ve haritadan
   kalmış yerlerin adları durur. Abonelik listesinden çıkar.
   - **Silinmeyen (Levent'in K1 onayına):** `walk-map` rotası ve ekranı, `PaidWalkMap`, `WalkMapScreen`, `MapLock`, `MapMark`, `RouteSlip`,
     `react-native-maps` bağımlılığı ve onların testleri (`walks-map-screen.test.tsx`, `walks-today.test.tsx`'in harita bölümü,
     `places-module.test.ts`). Silmek testleri siler; test silme Levent'e sorulur (K1). Bu sürümde bunlara hiçbir yoldan ulaşılmaz.
   - `walks-today.test.tsx`'in harita testleri (6), haritanın olmadığını doğrulayan tek testle değişti (K1, ADR'den, gevşetmez).
2. **Kardiyo süresi kalır.** Aynı gün Levent ADR-245'i ("Health okunsun") kabul etti: saatle yapılan kardiyonun süresi ve türü tek dokunuşla
   gelir. Kardiyo karara girmez (HARITA 1.3); süre reçetenin yapıldığını kayda geçirir, ayrı bir ayrıntı ekranı yok. Bağlamak kaynaklı bir
   kural ister (U14); yok. Kırpılacak ayrıntı bulunmadı.
3. **Satılan liste (paywall ve Ayarlar › Abonelik):** paywall'da her haftanın kararı (nedeniyle), karar defteri, yıllık eğilimler; koç yalnız
   sunucunun modeli açıkken. "Kardiyo ve yemek haftana göre ayarlanır" satırı satılmaz (karar ücretsiz ilk kararda da bunu yapar).
   Ayarlar listesi: her haftanın kararı, karar defteri (ilk karardan sonrakilerin sonucu), uzun grafikler, iki fotoğraf günü yan yana.
   Yürüyüş haritası listeden çıktı.
4. **Fotoğraf "look" yolu** (`/v1/photo-checks`, `/v1/body-looks`, telefon kuyruğunun `photoCheck`/`bodyLook` türleri, omurganın "looks worse"
   dalı): hiçbir ekran beslemiyor, `Look` hep UNKNOWN; kullanıcıya görünmüyor. Kaldırmak motor ve uç testlerini siler: Levent'in K1 onayına,
   kod bu sürümde dokunulmadan kalır. Fotoğraflar arşiv olarak kalır (Levent).

## Codex incelemesinden
Uygulandı: eski `keel://walk-map` bağlantısı Bugünün yürüyüşüne yönlenir; sağlık verisi rızası olmayan paywall'da da yıllık eğilimler satırı;
kelime bütçesinin yüzleri yeni satırları sayar ("adjust" çıktı). Haritanın kilidi artık hiçbir koşulda çizilmez (erişim okunmuyor), ayrı test
gerekmedi.

## Sonuç
Olumlu: ücretli katman tezle anlatılır (karar, sonucu, eğilim); Bugünün yürüyüşü tek amaçlı. Olumsuz: haritayı kullanan az sayıdaki kişi
onu kaybeder; silinmeyen kod bir sürüm daha taşınır.

## Doğrulama
`walks-today.test.tsx` (harita yok), `subscription-section.test.tsx`, `paywall-coach-offer.test.tsx`, kelime bütçesi (paywall 104 içinde).
Simülatör kareleri `1.0.2/urun-cekirdegi/6-kirpma/`.

## Ek 1 · Yürüyüş haritası silindi (3 Ara 2026)
Levent (3 Ara, koordinatör aracılığıyla: "ne öneriyorsan onu yap"; öneri silmekti) onayıyla haritanın kodu (`walk-map` rotası, `PaidWalkMap`,
`WalkMapScreen`, `MapLock`, `MapMark`, `RouteSlip`, `mapAccess`, `places`, `route`), yerel `modules/places` (MapKit araması), `react-native-maps`
paketi, testleri (`walks-map-screen`, `places-module`, `walks-places-store`, `walks-route`), kopya anahtarları ve yalnız onların okuduğu dört
parametre kalktı. `walk-map` emekli rotalara girdi (bağlantı Bu hafta'yı açar). Telefonda kalmış yerler (`places.items`) uygulamanın açılışında
silinir. Apple Haritalar'a giden adres ve nokta da kalktı: gizlilik politikası ve veri envanteri güncellendi; App Privacy beyanı değişmez (konum
zaten toplanmıyordu). Yerel modül ve paket kalktığı için sonraki derlemeyle gider.
## Ek 2 · Fotoğraf "look" yolu silindi (3 Ara 2026)
Levent (3 Ara, koordinatör aracılığıyla: "ne öneriyorsan onu yap"; öneri silmekti) onayıyla: `POST /v1/photo-checks` ve `POST /v1/body-looks`
uçları, sözleşmedeki şemaları ve check-in cevabındaki LOOK; motorda `CheckIn.Look`, omurganın "looks worse" dalı (eğitim/toparlanma/genetik
sınır alt ağacı, kural kimlikleri `training_first`, `recovery_poor`, `genetic_limit` ve metinleri), `FatEstimate`'in görünüş girdisi ve üç
`look_level*` parametresi; telefon kuyruğunun `photoCheck`/`bodyLook` türleri; yalnız bunları sınayan testler ve "looks worse" senaryoları
(WC-05/06/07/24, GS-18/19) kalktı. Yağ tahmini artık yalnız belden (RFM). Hiçbir ekran bunları beslemediği için üretimdeki kararlar değişmez.
**Kalan:** `measurement.photo_check` ve `measurement.body_look` tabloları (göç yok) ve hesabın dışa aktarma/silme yolu, eski satırlar varsa
veri hakları için. Omurgada artık ulaşılmayan toparlanma sorusu (`check_in_needed_recovery`) ve kalori merdiveninin "geri çek" adımı duruyor;
silinmeleri ayrı karar. Sağlık verisi rıza metni hâlâ "seçtiğin görünüş"ten söz ediyor: metin sürümlü, değişikliği yeniden onay ister,
Levent'e bırakıldı.


## Ek 3 · Ulaşılmayan toparlanma sorusu ve "geri çek" adımı silindi (3 Ara 2026)
Levent (3 Ara, "ne öneriyorsan onu yap") onayıyla Ek 2'de kalanlar silindi: omurganın `check_in_needed_recovery` kuralı ve
`Missing.RECOVERY`, check-in cevabının `RECOVERY` türü (sözleşmede `QuestionKind`, `Answers`, `CheckInQuestions`), telefondaki soru metinleri.
Kalori merdiveni artık yalnız omurganın istediği iki yönü yapar: kesimde aşağı, bulk'ta yukarı; kesimde yukarı ve bulk'ta aşağı
`IllegalArgumentException`. Eski kararların metinleri (`decision.no_decision_yet.check_in_needed_recovery.*`), `CheckIn.Recovery`
(set kaydından okunur), `Action.FixRecovery` ve saklı görüntülerin `recovery` alanı eski kayıtlar için durur.
**Codex incelemesinden (#1175):** (P2, uygulandı) ADR-024 `/v1`'i bozmaz: eski sözleşmeyle `RECOVERY` cevabı gönderen istemcinin check-in'i
reddediliyordu → `RECOVERY` sözleşmede "emekli" olarak kalır, cevabı kabul edilir ve motora girmez (`CheckInPartsTests`). (P3, alınmadı) eski
kayıtların `check_in_needed_recovery` gerekçe cümlesi: kural yalnız "looks worse" dalında üretiliyordu ve `Look` üretimde hep UNKNOWN'dı, yani
saklı hiçbir kararda bu gerekçe yok; #1163'ün kaldırdığı kuralların cümleleri gibi silindi.

# ADR-091 · Evre 8 kararları: kayıt bedava, karar ücretli; motor düzeltmeleri; AI form gösterimi
- **Durum:** KABUL (Levent, 2026-11-24, sohbette dört soruya cevap) · K-3 kuralları tek tek ayrıca onaylanır
- **Tarih:** 2026-11-24 · **Karar veren:** Levent (öneren: agent)

## Bağlam
Levent 1.0'ı bir süre kullandı: "rakiplerinin yaptığı işi yapamıyor ve para istiyoruz, acımasız." Dört kod denetimi bunu doğruladı
(`plan/evre-8-butun-urun.md` §1): premium yalnız AI yollarını açıyor (`coach/Explanation.java:92`, `coach/MealDraft.java:114`), AI ise üretimde
kapalı (`application-prod.yml` › `coach.provider: "off"`); hiç abone olmamış hesap kapatılamayan paywall görüyor (ADR-058 #107), aboneliği
bitmiş hesap ise her şeyi bedava kullanıyor. Motorun ilk yemek kararı ~5. haftada; haftada 4 tartı şartı tek kaçan sabahta 3 check-in'i
düşürüyor; hedef kayıp hızı yok. Rakip araştırması: `arastirma/ham/rakip-ozellik-2026-11-24.md` (doğrulama turu ayrı dosyada).

## Karar sürücüleri
- Ücretsiz katmanın sunucu maliyeti ≈0 olmalı (AI dışında; `arastirma/ham/K5-fiyat-kota-maliyet.md`).
- Satılan şey taklit edilmesi zor olmalı: motor (pazar-kullanici-sesi #6: insanlar verilerini zaten ChatGPT'ye döküyor).
- Ücretsiz katman rakip ücretsizleri seviyesinde olmalı (Hevy, Strong, Cronometer: sınırsız kayıt, ücretsiz barkod).
- U1, U2, U14 aynen: karar motordan, kural kaynaktan.

## Karar
1. **Para modeli B: kayıt bedava, karar ücretli.** Zorunlu paywall kalkar. Ücretsiz: antrenman kaydı ve program, dinlenme sayacı, yemek kaydı,
   arama ve barkod, kilo trendi, adım, Türkçe, **başlangıç kararı ve ilk tam haftalık karar**. Ücretli (`premium`): sonraki haftalık kararlar
   (kalori, hacim, deload), "neden" ve what-if, konuşan koç, fotoğraf/metinle öğün, ses. Kota bitince deterministik mod ve "kredi" sözcüğü
   yasağı (ADR-012) korunur. Yükseltme anları: ilk tam karardan sonraki karar günü, "neden?" dokunuşu, elle üçüncü öğün kaydında fotoğraf önerisi.
2. **1.0 yayında** (Levent, 24 Kas). Evre 8a düzeltmeleri **1.0.1 güncellemesi** olarak gider; yayından sonra Levent geliştirici alışkanlıklarını
   (uygulamayı izleme, tanıdığa verme, test) öğrenmek istiyor → ayrı araştırma ve rehber.
3. **Motor düzeltmeleri önerilecek (sağlık):** ilk açık 1. günden, eldeki tartıların ortalamasıyla esnek veri yeterliliği, kiloya oranlı hedef
   kayıp hızı (%0,5-1/hafta aralığı). Her kural `kural-ekle` ile: önce `arastirma/ham/guray/`, yoksa [literatür] kaynak; ADR eki + test;
   **eşik ve kural metni Levent onayına gelir**.
4. **ADR-017'nin AI yasağı kalkar, video dahil.** Codex ile üretilen form görseli ve kısa döngü videosu kullanılabilir; her biri
   `docs/hareket-cekim-kontrol-listesi.md`'den geçer, `review` kaydına Levent'in onayı yazılır (`by: levent`). Yüz yok, gerçek kişiye
   benzeyen figür yok; üretildiği ve modeli dosya kaydına yazılır.

## Neden
Ödenen şeyin bugün karşılığı yok: bu hem kullanıcıya haksızlık hem App Review/yorum riski. B, tek benzersiz varlığı (motor) ücretli tutar,
"kayıt bedava" ile rakip seviyesinde kullanılabilir bir uygulama bırakır. Sert paywall'un dönüşüm avantajı (RevenueCat: %10,7'ye %2,1,
35. gün; K5'te ve rakip raporunda, doğrulama turunda yeniden bakılıyor) çekirdek değer kilitli kaldığı için kısmen korunur.
Motor bulguları golden senaryolarla gösterildi (GS-01/02, GS-07, GS-20). Klip çekimi 40 hareketin 40'ında bekliyor; pilot
(`~/Documents/keel-arastirma/hareket-pilot/lat_pulldown_v1.png`) çizim kalitesinin kurulum kartına yettiğini gösterdi.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| A · motor bedava, AI ücretli | Satılan şey metalaşan ve her kullanıcıda LLM maliyeti taşıyan şey; motorun değeri bedava dağılır |
| Zorunlu paywall'u koru | Ödenen şeyin karşılığı yok; Levent "acımasız" dedi |
| Motoru olduğu gibi bırak | İlk karar 5. haftada, haftada bir tartan hiç karar almıyor |
| Klipleri yalnız Levent çeksin (ADR-017) | 40/40 bekliyor; Levent kararı değiştirdi |

## Sonuçlar
Olumlu: ücretsiz kullanıcı gerçek bir uygulama alır, ücretli kullanıcı karar alır; form gösterimi kısa sürede 40 harekete çıkar.
Olumsuz: dönüşüm sert paywall'dan düşük olabilir (ölçülecek); AI videoda biyomekanik hata riski (Stanford HumanScore, Nisan 2026, ADR-017)
insan denetimine yüklenir; karar kilidi ilk tam karardan sonra geldiği için motor düzeltmeleri önce bitmeli.

## Geri dönmenin maliyeti
Orta. Kilit bir sunucu kontrolü + `gate.ts` dalı; paywall metni ve mağaza açıklaması değişir. Medya katalogdan bağımsız (ADR-017).

## Etkilenen
ADR-058 #107 (YERİNİ ALDI → ADR-091 #1), ADR-012 (kota kuralları kalır; "kota bitince deterministik mod" ücretsiz katmanın tanımına dönüşür),
ADR-017 "AI üretimi kullanılmaz" maddesi (YERİNİ ALDI → ADR-091 #4), ADR-069 (aha = başlangıç kararı, bedava kalır).
Kod: `subscription/gate.ts`, `subscription/Entitlements`, `decision/` okuma uçları, `data/exercises/*.yaml`, `tools/clip.py`, `data/copy/en.json`, `store.en.json`.

## Doğrulama
- Hiç abone olmamış hesap onboarding'den sonra sekmelere ulaşır (gate testi); ikinci tam haftalık kararın ayrıntısı premium yokken 403 `ENTITLEMENT_REQUIRED`.
- Barkod, arama, kayıt, trend premium olmadan çalışır (sunucu testleri).
- Her yeni motor kuralı `kural-ekle` testleriyle ve kaynağıyla; golden senaryolar güncellenir (beklenti değişikliği K1 listesinde Levent'e).
- Her medya dosyasında `review: {by: levent, checklist: pass}` ve üretim notu; katalog testi.

---

## Ek 1 · K-1201: kayıt bedava, karar ücretli, sunucu yetkisi
- **Durum:** KABUL (agent, teknik karar, ADR-019; ürün kararı #1 Levent'indir ve yukarıda kabul edildi) · **Tarih:** 2026-11-24 · **Kart:** K-1201 (#709)

### Ne kilitlenir, ne kilitlenmez
Bedava kalan (hiçbirine yetki kontrolü eklenmez): antrenman/set, yemek, barkod, arama, tartı, kardiyo kaydı; kilo trendi; hedefler
(`/v1/targets`, `/v1/targets/starting`); onboarding'in başlangıç kararı; dışa aktarma ve hesap silme (App Review 5.1.1(v)).
Kilitlenebilen tek şey: **tam karar** ("full call") — ayrıntısı, gerekçesi, `/basis`, `/what-if`, planı değiştirmesi.

### "Tam karar" ayrımı
Tam karar = kararın verildiği hafta **karar penceresi okunmuş** olan check-in kararı: `DecisionPipeline.windowRead(snapshot, parameters)`
true (haftalık omurga çalıştı, K-519 aynı bayrağı "neden"in satırları için kullanır; ikinci bir koşul kopyası yok). Bu yüzden sayılmaz:
ilk haftayı kapatan antrenman-yalnız karar (`firstWeek`), "bakımda gözlem" ve `window_not_full` / `data_insufficient` "henüz yok"
kararları, bildirilen durum haftası, mini kesim dönüşü, faz kapısı, antrenman merdiveninin dinlenme/toparlanma çağrıları.
Bunlar `windowRead = false` döner ve **asla kilitlenmez**. Güvenlik ağı (`SafetyNet`, kalıcı kayıtta `safety` işareti ya da
`SafetyNet.RULES` içinde bir gerekçe; `SafetyCalls.restsOnTheSafetyNet`) ve döngü sorusu bekleyen karar (`CYCLE_CHECK_NEEDED`, V4) tam
karar olsa bile **hiçbir hesapta kilitlenmez, her zaman uygulanır** (U6, sağlık) ve ücretsiz hakkı da harcamaz.
Pencere okunmuş olsa bile hiçbir "henüz yok" (`NO_DECISION_YET`) tam karar değildir: **Ek 8**.

### Ücretsiz hak
`data/parameters/quota.yaml › free_full_calls: 1` (tag `urun`, kaynak ADR-091 #1; K2: kodda sayı yok). Hesabın ömür boyu ilk
`free_full_calls` tam kararı kilitsizdir (ilk tam haftalık karar, ADR-091 #1). Sonrakiler, **o an** `Entitlements.active` değilse
kilitlidir (`held_back`). Abonelik bitince yeni tam kararlar yine kilitlenir; hak yenilenmez (abone iken verilen tam kararlar da sayılır).
Harcanan hak **sağlık verisinin dışında**, `subscription.free_call_use` sayacında tutulur (`FreeCallUse`, `checkIn` her tam karar
saklandığında artırır): kararlar sağlık verisidir ve onay geri çekilince silinir; sayım onlardan yapılsaydı veriyi silmek hakkı yenilerdi.
Yük azaltan çağrılar (`DELOAD`, `FULL_REST_WEEK`, `STOP_LOAD_INCREASE`, `FIX_RECOVERY`) tam karar sayılmaz: asla tutulmaz, hakkı harcamaz
(yorgun kullanıcıya deload esirgenmez; **Levent'in onayı gerekir**; ADR-091 #1 "deload ücretli" demişti, bu istisna onunla çelişir).
Sayaç yalnız hesapla birlikte silinir (V6), dışa aktarmada `freeCallsUsed`, veri envanterinde sağlık-dışı hesap verisi.

### Kilit istemciye değil hesaba bağlı (sürüm uyumu ve tehdit modeli)
Mağazadaki 1.0 kilitli görünümü tanımaz (`.action` okur). Ama `X-Keel-Features: locked-calls` başlığı istemcinin kendi sözüdür: kapı
olamaz, yoksa başlığı göndermeyen herkes duvarı sonsuza dek aşar. Bu yüzden:
- Başlığı bir kez gönderen hesap sunucuda **işaretlenir** (`subscription.locked_calls_client`, sağlık dışı hesap verisi, hesapla silinir;
  `LockedCallsClients`). İşaretli hesapta başlık sonradan eksik olsa da kilit açıktır; check-in eskisi gibi tutar.
- `quota.yaml › legacy_clients_unlocked_until` (tırnaklı tarih, başlangıç **2027-01-15**, **Levent'in onayı gerekir**; 1.0.1 benimsenince
  Levent ayarlar): o günün sonuna dek hiç işaretlenmemiş hesap (yalnız 1.0 kullanan) bugünkü gibi sunulur: tutulmaz, tam görünüm,
  403 yok. Tarihten sonra başlık önemsizdir: ücretsiz hakkı geçmiş her abonesiz hesap kilitlidir. Başlık adı ve belirteç de
  `quota.yaml`'da (`client_features_header`, `locked_calls_feature_token`; K2); sözleşmede `ClientFeatures` isteğe bağlı başlık.
- Kilitli bir kararı başlıksız (eski) istemci okuyunca indirgenmiş şekil **verilmez** (çökerdi): 1.0'ın zaten işlediği 403
  `ENTITLEMENT_REQUIRED` (current, `/{id}`, `/basis`, `/what-if`, apply/undo/decline ve o kararı üreten check-in cevabı); defter o çağrıyı
  atlar. Kilitsiz çağrılar tam görünümde gelir. Başlıklı (yeni) istemci indirgenmiş görünümü alır.
- apply/undo/decline/basis/what-if tutulan çağrıda başlığa bakmadan 403 verir: abonesiz hesapta tutulan çağrı asla uygulanmaz.
- Başlıksız ve işaretsiz istemcinin (tarihten önce) tam kararı da **sayılır** (hak cihazlar arasında tutarlı), yalnız tutulmaz.

### Kilit nerede
Karar yine **hesaplanır ve saklanır** (abone olunca açılsın). Kilit sunucuda, üç yerde:
1. **Yazma:** `DecisionService.checkIn` kilitli kararı saklar ama `appliedByDefault` çağırmaz: plan hedefleri olduğu gibi kalır
   (`application` PENDING ya da NOT_NEEDED, değişmez). `apply` / `undo` / `decline` kilitli karar için 403 `ENTITLEMENT_REQUIRED`.
2. **Okuma:** `GET /v1/decisions/current`, `/v1/decisions/{id}` ve defter (`/v1/decisions`) kilitli çağrıyı indirgenmiş biçimde
   döner: `id`, `madeOn`, `weekOf`, `nextCallOn`, `locked: true`; `action`, `changes`, `reasons`, `confidence`, `application` yok.
   `/basis` ve `/what-if` 403 `ENTITLEMENT_REQUIRED` (mevcut hata şekli). Koç (`CallReader`) kilitli çağrıyı hiç görmez.
3. **Hedefler:** kilitli karar uygulanmadığı için `/v1/targets` değişmez; bedava katman bugünkü planla çalışır.

Kilit **okuma anında** hesaplanır (`held_back` ve abonelik şimdi), kayıtta kalıcı "kilitli" hüküm yok: abonelik webhook'u zaten
`Entitlements`'ı belirler (ADR-056).

### Abone olunca
Karar okuma uçlarından biri ya da check-in cevabı çağrıldığında (`releaseHeld`, tek işlemde; hatası `HeldRelease` ile warn olarak, hesapsız
loglanır ve okumayı düşürmez, çağrılar tutulu kalıp sonraki okumada yeniden denenir; abonelik süresi dolunca kilit geri gelir, yenilenince açılır): abone hesabın bütün `held_back` işaretleri kalkar; **yalnız
en son çağrı ve yalnız içinde bulunulan hafta ise** normal varsayılan-uygula yoluyla uygulanır. Eski kilitli çağrılar geçmiş olarak
görünür hâle gelir ama geriye dönük uygulanmaz (`apply` zaten yalnız en son çağrıyı kabul eder). Abonelik sonra düşse bile
işareti kalkmış çağrılar açık kalır: ödenmiş şeydir.

### Veri ve bağımlılık
- Göçler: `V55__decision_held_back_calls.sql` (`decision.weekly_call.held_back`, varsayılan false), `V56__subscription_free_call_use.sql`
  (sayaç). Sayaç eski hesaplar için 0'dan başlar: 1.0 kullanıcıları bir ücretsiz tam karar daha alır (kabul).
- Modül sınırı: `decision` → `subscription` bağımlılığı `allowedDependencies`'e eklenir (K5; `subscription` `decision`'a bağlı değil, döngü yok).
- Dışa aktarma: kullanıcının kendi verisi olarak kilitli çağrılar dahil **olduğu gibi** çıkar (veri sahibinin erişim hakkı, 5.1.1(v)).
  Bu, ücret duvarını dışa aktarmayla aşmanın yolunu açık bırakır; **bilinçli** (erişim hakkı), Levent'in bilgisine.

### Doğrulama
`FreeCallsTests` (tam karar ayrımı, hak, güvenlik ağı hiç kilitlenmez), `LockedCallViewTests` (indirgenmiş şekil), `ClientFeaturesTests` (başlık, eski istemci), `FreeCallUseTests`, `LockedCallsApiTests` (eski istemci değişmez; sağlık verisi silinince hak yenilenmez;
ikinci tam karar 403/okuma/uygulanmama, abone olunca açılma; veritabanı, CI), `ContractTests` (`locked` alanı), parametre kaynağı.

---

## Ek 2 · K-1202: telefon tarafı, paywall isteğe bağlı
- **Durum:** KABUL (agent, teknik karar, ADR-019) · **Tarih:** 2026-11-24 · **Kart:** K-1202 (#710)

### Karar
1. **Kapı kalkar.** `subscription/gate.ts` hiç abone olmamış hesabı artık kapatmaz (`required` üretilmez); onboarding sonrası sekmeler açılır.
   **Yumuşak teklif (ADR-072 #7):** onboarding biter bitmez kapatılabilir `/paywall` bir kez, kullanıcının az önce gördüğü plan önizlemesiyle açılır
   (`planPreviews.takeOffer`, yalnız bellekte); Kapat → sekmeler; kendiliğinden bir daha açılmaz, yeni açılışta hiç açılmaz.
   *(YERİNİ ALDI → Ek 7 #1, 28 Kas 2026: kendiliğinden teklif yok, deneme ilk kilitli kararda.)*
   Gate yalnız "hesabın aboneliği ne" sorusunu sorar (deneme hatırlatması okur, K-707). Kök yerleşimde `subscribe` ekranı emekli grupta;
   `/paywall` sıradan, kapatılabilir ekran, deneme teklifi aynı.
2. **Başlık tek yerde:** `api/client.ts` her isteğe `X-Keel-Features: locked-calls` koyar (fetch sarmalayıcısında; 401 sonrası yeniden denemede de).
   Ad ve belirteç `data/parameters/subscription.json`'da (telefon YAML okuyamaz); sunucunun `quota.yaml` değerleriyle aynı olduğunu
   `api-client.test.ts` tutar (kayma olursa kırılır).
3. **Sözleşme `oneOf`:** karar okuyan 200 cevapları `CallView` = `Decision | LockedDecision`. Telefon cevabı alınan yerde
   `readCall` ile böler (`ready` tam karar, `locked` kilitli); `action`/`reasons`'a `locked` dalı olmadan dokunan kod derlenmez.
4. **Kilitli karar arayüzü:** This week kahramanı ve karar ekranı aynı bileşeni (`LockedCallView`) gösterir: "Your call is ready", hafta tarihi, tek satır, tek
   düğme (See plans). Eylem, sayı, gerekçe yok; "kredi" sözcüğü yok.
5. **Yükseltme anları:** (a) kilitli karar kendisi, (b) "neden"/what-if'te 403 `ENTITLEMENT_REQUIRED` → paywall'a giden not + düğme (kodlandı ama `why` ve `what-if` ekranları emekli olduğu sürece **ulaşılamaz**; ekranlar dönünce çalışır), (c) günün elle üçüncü
   öğününde fotoğraf/cümle önerisi: `photo_suggestion_after_manual_meals: 3`, yalnız AI açıksa. AI açıklığı: telefonda tek anahtar, `meal-photo` ekranının
   emekli listesinden (`RETIRED`) çıkması (`food/aiLogging.ts`); bugün kapalı, hiçbir şey çizilmez.
6. **Paywall metni:** satılan şey haftalık karar ("Every call after your first one"); kayıt, program, ağırlıklar ücretsiz olduğu için satılmaz; koç yalnız ekranı açıksa
   anılır. Mağaza açıklaması aynı çizgiye çekildi.

### Açık nokta
Hukuk sitesi `terms.md` "Coaching needs a subscription" diyor; ücretsiz katmanla uyum için Levent'in gözünden geçmeli (metin ürün/hukuk).

## Ek 3 · Levent onayları (2026-11-24, Part 8a-1 sonu)
- Ücretsiz katmanda ilk tam haftalık karardan sonraki kararlar saklanır ama plana **uygulanmaz** (plan donar); abone olunca yalnız bu haftanın kararı açılır ve uygulanır (Ek 1). **KABUL.**
- Yükü azaltan kararlar (deload, tam dinlenme, yük artışını durdur, toparlanmayı düzelt) ücretsizde de açık, kilitlenmez ve ücretsiz hakkı harcamaz (#1'deki "deload ücretli" ifadesinin yerine). **KABUL.**
- `legacy_clients_unlocked_until: "2027-01-15"`. **KABUL.**
- Onboarding sonunda kullanıcının kendi plan önizlemesiyle kapatılabilir teklif bir kez (ADR-072 #7 yumuşak hâli); ana ekran sözcük bütçesi 68 → 70. **KABUL.** *(Teklif kısmı YERİNİ ALDI → Ek 7 #1.)*
- Agent kararı (bilgi için): dışa aktarma kilitli kararları da içerir (kullanıcının kendi verisine erişim hakkı). Bekleyen: `terms.md` taslağı (`plan/evre-8-terms-taslak.diff`) 1.0.1 gönderiminde (K-1209) Levent'e.

## Ek 4 · Motor kararları (Levent, 2026-11-24; öneri `plan/evre-8-motor-onerisi.md`)
- **K-1203:** Güray G2 K-8'e sadık kalınır: maintenance gözlemi **en çok 2 hafta** (K-8'in üst sınırı); kilo sabitse açık 15. günde başlar. "1. günden açık" seçilmedi (kaynaksız, K-8'e aykırı).
- **K-1204:** Veri yeterliliği esner: gürültü payı kenar haftalardaki gerçek tartı sayısıyla hesaplanır (ADR-020 L-10 türetiminin n'e genellemesi, H1 §3.4), veri seyrekse pencere en çok 6 haftaya uzar. Güray sessiz (G2 B-7); parametreler [türetilmiş]/[seçim] etiketli. Kayıp tavanı (SafetyNet) yoğun veri şartını korur.
- **K-1205:** Kesimde kiloya oranlı hedef hız tabanı %0,5/hafta ([literatür] H3 B3; G2 K-15 konuşmacısı belirsiz olduğu için "Güray kuralı" diye etiketlenmez); tabanın altında ve uyum iyiyse kalori adımı 500 kcal (Güray G7 K-97); adım güvenlik tavanını aşacaksa atılmaz. GS-23'ün "devam" beklentisi "-500"e döner (ADR-027 #0 bu noktada yerini aldı; K1, Levent onaylı). Uygulama notu (motor incelemesi): K-97'nin 500 kcal adımı ve tavan koruması birlikte olunca kural yalnız hız ≤ min(1,0; 0,01·VA) − 0,5 olduğunda tetiklenir (80 kg'da ≈0,29-0,30 kg/hafta, ≤60 kg'da hiç); "tutarlı yavaş" ayrıca her hafta spine'ın hareket payı (0,29) ile taban arasında ve tüm pencere haftaları yoğun tartılı olmalı. Zararsız bırakıldı, Levent için işaretlendi.
- **Ek 4 devamı (Levent, 2026-11-24):** K-1203'e "emin değilsek kesme" koruması (`observation_flat_fraction: 0.5`; kilo hedefe doğru payın yarısından fazla oynadıysa 21 günlük okuma sürer) ve bunun 8 golden sonucu (GS-03/04/05/21/22/33/34/35) **KABUL**. Kayıp tavanı seyrek veriyle de çalışacak → K-1226. K-1205'e süreklilik şartı (`cut_pace_slow_weeks: 2`, agent kararı: tek duraklayan hafta adım attırmaz).
- **K-1226 uygulaması (agent kararı, Levent onayı kapsamında):** seyrek veride (son iki haftanın biri `min_weighins_per_week`'ten az) kayıp tavanı 1..`loss_cap_sparse_max_span_weeks` (5) hafta geriye bakar; k haftalık kayıp, k·tavan + NoiseMargin(kenar tartı sayıları) değerini aşarsa ve trend hâlâ bir hafta öncesinden düşükse güvenlik kararı. Tek haftalık fark seyrekte tavanı gürültüden ayıramaz (2+2 tartıda pay 0,82 kg; GS-27'nin 1,2 kg'ı tavanın yalnız 0,2 üstünde), k hafta geriye bakınca haftalık pay 1/k'ya düşer. Yoğun veri aynen eski kural (payı yok). Kalori adımı AŞAĞI için yoğun veri şartı (#740) bu PR'da korundu; kaldırmak ayrı iş. GS-27: tavan 9. hafta yerine 5. haftada yakalar (golden değişti, K1).
- **K1 onayı (Levent, 2026-11-24):** #740, #742, #744, #738, #741 PR gövdelerindeki test beklentisi değişiklikleri **KABUL**. K-1205'in dar çalışma aralığı şimdilik kalır (gerçek kullanımda yeniden bakılır).

## Ek 5 · AI sağlayıcısı, adım önerisi, yürüyüş hatırlatması (Levent, 2026-11-25)
- **AI koç sağlayıcısı: OpenAI.** Doğrudan DeepSeek API'si reddedildi (veri Çin'de, ZDR ve DPA yok, Garante yasağı: `arastirma/ham/deepseek-dogrulama-2026-11-24.md`). Levent: "uğraşmayalım" → OpenAI'nin standart API koşulları (API verisi eğitimde kullanılmaz; kötüye kullanım izleme için sınırlı saklama) kabul; ZDR başvurusu zorunlu değil (ADR-041/044'ün ZDR şartı bu sağlayıcı için gevşetildi, rıza metni sağlayıcıyı adıyla ve saklama koşuluyla söyler, V2). **Maliyet kuralı:** en düşük maliyetli, eski nesil küçük model; en yeni/büyük modeller kullanılmaz; aylık harcama tavanı ve kullanıcı başına kota zorunlu. Model adı ve fiyatı resmî dokümandan doğrulanmadan koda girmez (K6). Anahtar `~/.secrets/nextcall/openai-api-key` (600), depoda/logda yok (V5); VPS'e `KEEL_OPENAI_API_KEY` olarak Levent onayıyla.
- **Adım önerisi ilk ekranda** (ana ekran bütçesi 70 → 74). **Yürüyüş hatırlatması** beşinci tür, varsayılan kapalı (ADR-090'ın dört tür sınırı bu kadar genişler).
- **Yeni istek (K-1227):** kayıtlı yerler (ev, salon) arasında harita üzerinde noktalı yürüme rotası ve adım karşılığı; yerler cihazda, konum takibi yok, rıza metni güncellenir.

## Ek 6 · Form döngü klibi: dokuz kare, tek görsel (Levent, 25 Kas 2026)
- **Neden bu yol:** #4 "video dahil" dedi; Codex'te video üretme aracı yok (25 Kas, Codex'e soruldu: yalnız `image_gen` var, görselden
  video yok). Levent seçti: Codex kareleri + döngü (Sora API ücretli seçenek ve "yalnız görsel" seçenekleri elendi).
- **Yöntem:** hareketin onaylı form görseli referans verilir; Codex tek görselde 3 × 3 ızgara çizer (kare 1 başlangıç, 9 bitiş, arası
  eşit adım; `prompt-template.md` › loop bloğu). Tek görsel, mankenin, kameranın ve zeminin kareler arasında kaymasını önler (pilot:
  ±5 px). `tools/media_loop.py` kareleri keser, 1→9→1 oynatır, kısa çapraz geçişle sessiz MP4 yazar (`data/exercises/media/loop.json`).
  Pilot (squat): 4 kare kare-kare aktı, uzun geçiş iki pozu üst üste bindirdi; 9 kare + 0,1 sn geçiş seçildi.
- **Kapı:** `loop` + `loop_review` (görselden ayrı inceleme); sunucu klibi yalnız inceleme geçince verir, klip form görseli olmadan
  olamaz. Ham ızgaralar depoya girmez (`~/Documents/keel-media/loops/`).
- **Uygulamada:** `expo-video` (SDK 57 listesinde ~57.0.5, 25 Kas doğrulandı), sessiz döngü, durdur/oynat düğmesi (WCAG 2.2.2: 5 sn'den
  uzun hareket durdurulabilmeli), Hareketi Azalt açıkken yalnız görsel.

## Ek 7 · Deneme ilk kilitli kararda başlar (Levent, 28 Kas 2026; K-1255, #827)
- **Durum:** KABUL (para kararı Levent'in, 28 Kas sohbet: seçenek A; teknik ayrıntı agent, ADR-019) · **Tarih:** 2026-11-28

### Bağlam
Karar penceresi erkekte 21, kadında 28 gün (`data/parameters/windows.yaml › decision_window_days`), deneme 14 gün (ADR-071 #1), ilk tam karar
ücretsiz (`quota.yaml › free_full_calls: 1`). Deneme bugün onboarding'in sonunda teklif ediliyor (Ek 2 #1, ADR-072 #7): orada başlayan deneme
ilk tam karar gelmeden biter, ilk ücretli karar 4-5. haftaya düşer. Kişi ücretli hiçbir şey görmeden ödemeye başlar (iade ve şikâyet riski,
dönüşüm kaybı). Bulgu 28 Kas dış göz raporunda (Codex + agy, ayrı ayrı), Opus repo dosyalarıyla doğruladı.

### Karar
Deneme, satılan şeyin ilk göründüğü anda teklif edilir: **ilk kilitli karar**. Onboarding sonunda kendiliğinden teklif yok.
1. **Onboarding sonu sakin:** kendiliğinden açılan paywall (`?offer=1`, `planPreviews.takeOffer`, `FirstOffer`) kalkar; plan ekranından sonra
   sekmeler açılır. Paywall bir daha kendiliğinden açılmaz (Ek 2 #1'in "kendiliğinden bir daha açılmaz" çizgisi şimdi ilk kez için de geçerli).
   **Kişinin planı (YourPlanCard, ADR-094 Ek 8 #2) kaybolmaz:** aynı açılışta ve aynı gün paywall nereden açılırsa açılsın (Ayarlar, bir özellik)
   kahraman o plandır (ertesi gün planın "bugün" antrenmanı ve ilk karar tarihi bayatlar, plan bırakılır); yalnız sunucu kilitli kararı doğrulayınca
   kahraman "Kararın hazır" olur, doğrulanmayan bir `?week=` planı silmez.
2. **Kilitli karar kartı denemeyi söyler** (`LockedCallView`, Bu hafta ve karar ekranı aynı blok): mağaza bu kişiye deneme veriyorsa
   (`purchases.plans()` › varsayılan seçili planın `trial`'ı, paywall'ın açılışta gösterdiği plan) satır "Ücretsiz deneme onu hemen açar",
   düğme "2 hafta ücretsiz dene" (süre mağazanın). Okunamazsa, mağaza yoksa, yasal adresler eksikse ya da kişi denemesini kullanmışsa bugünkü
   satır ve "Planları gör" kalır. Ekran her odağa geldiğinde yeniden sorulur (arada kullanılmış deneme vaat edilmez). Düğme yine paywall'ı haftasıyla açar: satın alma, fiyat ve şartlar yalnız paywall'da (Apple 3.1.2).
3. **Paywall takviminin ilk satırı** kilitli karardan açılıp sunucu kararı doğrulayınca: denemeyle "Kararın açılır. Ücret yok.", denemesiz
   "Kararın açılır. {fiyat}, bugün alınır." Hatırlatma (K-707, `trial_reminder_days_before`) ve ücret günü satırları aynen.
4. **Satın alınca:** ADR-057 D2 döngüsü sunucuda aboneliği görünce o haftanın kararı bir kez daha okunur (okuma `releaseHeld`'i tetikler,
   Ek 1 › Abone olunca); **yalnız sunucu kararı kilitsiz ve aynı haftayla döndürürse** "{tarih} haftasının kararı açıldı" + "Kararını gör"
   (ekranı kapatır). Dönmezse yalnız abonelik satırı (iddia yok, U1). Karar ekranı kilitli kararı odakta yeniden okur, kapanınca açılmış hâli gelir.

### Neden
Deneme satılan şeyi (ikinci ve sonraki tam karar) en az bir kez göstermeli; 14 gün, ilk kilitli kararı ve ondan sonraki bir ya da iki kararı
kapsar (pencere ne olursa olsun karar haftalık gelir, ADR-072 #1). Kilitli kart "Kararın hazır" diyor (K-1253): merak ve sahiplik orada; teklifi
oraya koymak baskı değil, bilgi (U7: kayıp dili, geri sayım yok). Apple tarafı: kişi bir abonelik grubunda bir kez giriş teklifi alabilir
[resmî: developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-introductory-offers-for-auto-renewable-subscriptions, 28 Kas okundu:
"each person is only eligible to redeem one introductory offer per subscription group"]; teklifin ilk satın almada kendiliğinden uygulandığı
resmî sayfada bulunamadı **[doğrulanmadı]**, uygulama bunu varsaymaz: denemeyi yalnız mağaza "uygun" dediğinde söyler (ADR-057 D3). Yani denemenin
ne zaman başlayacağını uygulama seçemez, yalnız **teklifin ne zaman yapılacağını** seçer; bu karar o zamanı seçer. Ayarlar'dan erken abone olan
kişi denemesini o an alır (yasak değil, öne çıkarılmaz).

### Seçilmeyenler
| Seçenek | Neden değil |
|---|---|
| B · deneme 1 ay (Apple sabit süreleri: 3 gün, 1 hafta, 2 hafta, 1 ay…) | Kadında 28 günlük pencereyle yine sınırda; ücretsiz süre uzar, ilk tam karar zaten ücretsiz |
| C · olduğu gibi | Deneme ilk tam karardan önce biter; kişi ücretli bir şey görmeden öder |
| (a) içinde: onboarding sonunda denemeyi anmayan sakin bir plan ekranı | Plan ekranı (`ob-plan`) planı az önce gösterdi; aynı kart ikinci kez bir adım ekler, satın alma olmadan bir şey satmaz. Denemeyi gizleyen ama satın almaya izin veren ekran ise olamaz: uygun kişide deneme yine başlar ve 3.1.2 şartları söylenmemiş olur |
| Kilitli kartta doğrudan satın alma | Fiyat ve yenileme şartı satın almadan önce görünmeli (Apple 3.1.2, "In the purchase flow for a free trial, clearly indicate how long the free trial lasts and the price billed once the free trial is over", developer.apple.com/app-store/subscriptions, 28 Kas) |

### Sonuçlar
Olumlu: kişi ödemeye başlamadan en az bir ücretli kararı görür; deneme ilk kilitli kararla birlikte açılır. Olumsuz (kabul): onboarding'den
hemen sonra abone olacak az sayıda kişi artık teklifi kendiliğinden görmez (Ayarlar'da yol açık); ölçüm yok (analitik yok, dış göz #4).
Geri dönmenin maliyeti düşük: tek kök bileşen ve kart metni.

### Etkilenen
Ek 2 #1 (yumuşak teklif) ve Ek 3'ün dördüncü maddesi ("onboarding sonunda kapatılabilir teklif bir kez") **YERİNİ ALDI → Ek 7 #1**; ADR-072 #7
(paywall'ın onboarding sonundaki yeri) aynı. Kod: `app/_layout.tsx`, `app/paywall.tsx`, `subscription/planPreview.ts`, `subscription/paywall.ts`,
`subscription/words.ts`, `subscription/PaywallView.tsx`, `today/LockedCallView.tsx`, `app/call.tsx`; `data/copy/en.json`, `tr.json`, `word-budgets.json`.

### Doğrulama
`navigation.test.tsx` (onboarding sonrası sekmeler, paywall kendiliğinden yok), `plan-preview.test.ts` (plan yalnız o gün), `trial-at-locked-call.test.tsx` (kart: deneme okununca süreyle,
okunamazsa "Planları gör"), `paywall-timeline.test.ts` (ilk satır), `paywall-warm-notebook.test.tsx` (plan kahramanı aynı açılışta; satın alınca
yalnız sunucu açık dönerse "açıldı"), `call-screen.test.tsx` (odakta yeniden okuma), kopya ve bütçe testleri; simülatörde önce/sonra fotosu.

## Ek 8 · "Henüz yok" ücretsiz hakkı harcamaz, hiç kilitlenmez (2 Ara 2026)
- **Durum:** KABUL (agent; Levent'in yönergesiyle, para/adalet hatası düzeltmesi) · **Tarih:** 2026-12-02

### Bağlam
Ek 1 "tam karar"ı `windowRead` ile tanımladı ve `quota.yaml` notu "'henüz yok' sayılmaz" dedi; ama motor pencereyi okuduktan **sonra**
da `NO_DECISION_YET` verebiliyor: haftalık omurganın "bir hafta daha" (`wait_one_more_week`), "bu hafta antrenman yok"
(`no_training_this_week`), check-in cevabı gereken (`check_in_needed_*`) kararları; kalori adımının `profile_needed`,
`fat_estimate_needed` (belini girmemiş kadın), `plan_target_needed`, `calorie_change_too_soon` ve kesimin yoğun veri bekleyen
`data_insufficient`'ı. `FreeCalls.full` bunları tam sayıyordu: kişinin tek ücretsiz kararı bir "henüz yok"la gidiyor, ilk gerçek
öneri kilitleniyordu. Kişi ücretli hiçbir şey görmeden ödemeye itiliyordu (Ek 7'nin "kişi ödemeye başlamadan en az bir ücretli kararı
görür" sözüyle de çelişki).

### Karar
1. `NO_DECISION_YET`, sebebi ne olursa olsun, **tam karar değildir**: ücretsiz hakkı harcamaz, hak bitmiş olsa da **asla kilitlenmez**,
   gerekçesi ("bel ölçüsü lazım" gibi) her zaman açık görünür. Ücretsiz hak yalnız bir öneri veren (eylem içeren) kararda kullanılır.
   Kod: `FreeCalls.full` (tür `NO_DECISION_YET` ise false), `FreeCalls.use` (checkIn'in tek yolu: harcar mı, tutulur mu).
2. Her karar artık hakkı harcayıp harcamadığını saklar: `decision.weekly_call.spent_free_call` (V75, yalnız sütun ekler; eski imaj
   üstünde çalışır). Geçmişin düzeltmesi göçte değil, karar modülünde `NotYetRefund`'da, her açılışta: `spent_free_call` boş "henüz
   yok"ları (düzeltmeden önce ya da bir geri dönüşte eski imajın sakladıkları) okur; okunmuş pencerede harcamış her birinin hakkını
   `FreeCallUse.giveBack` ile geri verir; tutulmamış bir "henüz yok"un aldığı yer kadar hesabın tutulan gerçek kararlarını (en eskiden)
   açar, uygulamadan, `PENDING` olarak ("Bu kararı kullan" uygular); tutulan her "henüz yok"u açar ve hepsini okundu (`false`) işaretler.
   İdempotent ve eşzamanlılığa dayanıklı: bir çağrıyı okundu işaretleyen tek `UPDATE … RETURNING` onu sahiplenir (satır kilidiyle),
   geri verme yalnız gerçekten değişen satırlara; her hesap kendi işleminde (`TransactionTemplate`) ve check-in'in aldığı hesap kilidiyle
   (`CallStore.lockTargets`), yani açılışta aynı anda gelen bir check-in sayacı iadenin ya önünde ya ardında okur; ikinci koşu ya da aynı anda açılan ikinci sunucu 0 satır alır. Hangi "henüz yok"un harcadığı gerekçesinden okunur (yukarıdaki liste; `data_insufficient`
   yalnız kesimde ve bir sonraki bakış tam bir hafta sonraysa, yani yoğun veri adımı); sayaçtan (V56) önceki kararlar hiç harcamamıştır.
   Neden göç değil: göç yalnız kendi modülünün şemasına dokunur (ADR-023, `MigrationConventionTests`); geri verme hem `decision` hem
   `subscription` verisidir, modül sınırı karar modülünün `subscription` API'sinden geçer. Bir geri dönüşte eski imajın harcattığı hak
   da, sütun boş kaldığı için, düzeltilmiş imaj açılınca geri verilir.
3. Sayım `deploy/not-yet-free-calls.sql`: salt okunur oturum, yalnız sayılar (V56 ile V75 arası). **2 Ara 2026 üretim: 0 hesap
   etkilenmiş** (`decision.weekly_call` boş, `subscription.free_call_use` boş).

### Neden
"Henüz yok" bir öneri değil, eksik ya da bekleyen veriyi söyler; onu satmak ya da gizlemek U3'ün ("henüz karar yok" diyebilir) ve U2'nin
(kararı veri değiştirir) ruhuna aykırı: kişi neyi girmesi gerektiğini görmeli. Hak bir kez verildiği için yanlış harcanması geri dönmez.

### Seçilmeyenler
| Seçenek | Neden değil |
|---|---|
| Yalnız bazı sebepleri ("bel", "profil") muaf tutmak | Her sebep aynı: öneri yok; liste büyüdükçe yeni bir sebep yine hakkı yer |
| Geçmişi düzeltmemek | Etkilenen kişi hakkını geri alamaz; üretimde 0 olsa da göç 1.0.1 yayınına kadar oluşabilecek kaydı da kapsar |
| Geri vermeyi bir SQL göçünde yapmak | Göç iki modülün şemasına dokunurdu (ADR-023); bir kez çalıştığı için geri dönüşte eski imajın harcattığını kaçırırdı |
| İzin sayısını (`free_full_calls`) okumak | "Aldığı yer kadar aç" kuralı sayıya ihtiyaç duymaz |

### Sonuçlar
Olumlu: ilk ücretsiz karar her zaman gerçek bir öneri. Olumsuz (kabul): geçmiş düzeltmesi gerekçeden okur, `windowRead` saklanmadığı için
yaklaşık: erken `data_insufficient` bir sonraki bakışı tam bir hafta sonraya düşerse hak fazladan geri verilir; o an abone olan ya da kilit
göstermeyen telefondaki bir "henüz yok" sonradan tutulan bir kararı açabilir (kişi lehine, en fazla bir karar). Sağlık onayıyla silinmiş
kararların harcaması okunamaz, geri verilmez.

### Etkilenen
Ek 1 "Tam karar ayrımı" (bu ek ile tamamlandı) · `data/parameters/quota.yaml › free_full_calls` notu · `FreeCalls`, `DecisionService.checkIn`,
`CallStore.keep`, `NotYetRefund`, `FreeCallUse.giveBack` · V75 · `docs/yasal/veri-envanteri.json` (`spent_free_call`).

### Doğrulama
`FreeCallsTests` (her "henüz yok" sebebi için: tam değil, hakkı harcamaz, ardından gelen ilk gerçek karar ücretsiz ve açık, hak bittikten
sonra kilitlenmez) · `NotYetRefundTests` (geri verme, ilk gerçek kararın açılması, erken ve döngü "henüz yok"una, düzeltilmiş sunucunun
kararına ve V56 öncesine dokunmama, ikinci koşuda değişiklik yok; CI'da, Docker).

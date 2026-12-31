# ADR-283 · Ücretsiz kullanıcıya tek reklam: biten antrenmanın ekranının en altında, kimlikler gelene kadar kapalı

- **Durum:** ürün kararı KABUL (Levent, 23 Ara 2026: ücretsiz kullanıcılara AdMob eklensin). Teknik kararlar KABUL (ADR-019).
  Metinler, "İzleme: Hayır" ve Avrupa formunun iki ayarı KABUL (Levent, 30 Ara 2026, `DURUM.md` 11. tur). 1.1.0 reklam açık çıkar, AdMob
  doğrulaması gönderimi bekletmez (Levent, 31 Ara 2026). Sıra: `docs/magaza/reklamli-surum.md`.
- **Tarih:** 2026-12-23 · **Kart:** K-1554
- **Değiştirdiği:** ADR-101 #3 ("Reklam yok"). ADR-101'in geri kalanı aynen.
- **Dayanak:** V2, V3, V5, K2, K6; Apple 2.5.18 ve 5.1.3(i) (developer.apple.com/app-store/review/guidelines, 23 Ara okundu).

## Bağlam
ADR-101 reklamı reddetmiş, yeniden açılmasını Levent'in açık onayına bağlamıştı; onay geldi. Yayındaki gizlilik politikası ise bugün reklam
olmadığını söylüyor. Bu yüzden kod hazırlanır ama kapalı kalır: açmak ayrı ve bilinçli bir adımdır.

## Karar maddeleri
1. **Paket:** `react-native-google-mobile-ads` **17.6.1** (17 Ara 2026). `peerDependencies`: `react-native >=0.86.0`, `expo >=47`; bizde RN 0.86.3,
   Expo 57. Yalnız New Architecture (podspec eskisini reddeder; Expo 57 zaten yeni). Bakımlı: depo 22 Ara'da güncellendi, arşivli değil. İçindeki
   Google Mobile Ads iOS SDK 13.13.0, UMP 3.1.0. Sürüm sabit yazıldı: haftada bir sürüm çıkıyor, tipler elle daraltıldı (`src/ads/adDoor.ts`).
2. **Tek yer:** antrenman bitince açılan ekranın (`workout-end`) en altı: kişinin yaptığı her şeyin ve ekranın son eyleminin (Done, Share) altında.
   Onboarding, onay, tartı, bel, fotoğraf, yemek, koç, haftalık karar, paywall ve antrenman/dinlenme sırasında asla. Tam ekran yok, ödüllü yok.
   - **Done ve Share'in yeri:** bugün ekranın dibinde sabit duruyorlar (ADR-070 Ek 2 #1). Reklam sayfanın sonuna konsa sabit Done'ın tam üstüne
     gelir ve yanlış dokunma toplar; AdMob kuralına aykırı. Bu yüzden **yalnız reklam görebilecek kişide** Done ve Share sayfanın sonuna iner, 56 pt boşluktan
     sonra reklam gelir. Abonede, denemede ve reklam kapalıyken ekran birebir aynı.
   - Bu yerleşim sayılar gelirken **bir kez** kararlaşır. Abonelik cevabı o ana yetişmediyse o ekranda reklam yok; sonradan hiçbir düğme kaymaz.
     Google'ın formunu daha önce reddetmiş kişide de düğmeler yerinde kalır. Bilerek kabul edilen hal: form o an reddedilir ya da Google reklam vermezse düğmeler
     o ekranda aşağıda kalır; geri sıçramaları yanlış dokunma demekti.
   - **Kayıt sürerken yok:** yalnız sunucu antrenmanı aldıktan sonra. "Bekliyor" ve "okunamadı" halinde ve reddedilen bitişte reklam yok.
   - **Yeni rekorda yok:** rekor kartı kutlamanın kendisidir ve Apple'ın puan penceresi yalnız rekorlu bitişte istenir (ADR-095). Pencerenin açılıp
     kapandığını Apple söylemez; o yüzden rekorlu bitişte hiç reklam yok.
   - Reklamın kendi satırı ("Report this ad") da reklamdan 18 pt uzakta.
   - 29 Ara'daki yeni bitiş ekranında (K-1590) Done ve Share yan yanadır; ikisi birlikte iner, kural aynı.
   Test, SDK'yı `src/ads` dışında anan, başka biçim kullanan ya da reklamı başka ekrana koyan dosyayı yakalar.
3. **Boyut:** satır içi uyarlanır banner (`INLINE_ADAPTIVE_BANNER`), sütun genişliğinde, en çok 250 pt. Google kaydırılan içerik için bunu öneriyor;
   sabit 300×250, 320 pt genişlikte (Display Zoom) kenar boşluğuyla sığmaz. Tavansız hali ekran boyunda olabilir.
4. **Kime:** aboneliği ve denemesi olmayana. İptal edilmiş ama süresi süren, ödemesi yeniden denenen ve duraklatılmış abonelik de "abone" sayılır.
   Abonelik okunamıyorsa (çevrimdışı, sunucu hatası) reklam yok.
5. **İstek:** yalnız `requestNonPersonalizedAdsOnly: true`. Anahtar kelime, içerik adresi, hesap kimliği, sağlık/antrenman verisi yok; test, isteğin
   tamamını birebir karşılaştırır. İçerik derecesi `G` (en sıkı). ATT penceresi ve `NSUserTrackingUsageDescription` yok, yani IDFA sıfırdır.
   - **Konum (30 Ara):** SDK, konum izni olan uygulamadan 13.12.0'dan beri kendiliğinden yaklaşık konum topluyor; anahtarı Info.plist'te değil, yalnız kodda:
     `requestConfiguration.coarseLocationCollectionEnabled` (developers.google.com/admob/ios/targeting, /rel-notes). Paket 17.6.1 bunu açmıyor; Google'ın uygulama
     başına kendi kimliğini kapatan `setPublisherFirstPartyIdEnabled` ise pakette boş bir taslak (`src/MobileAds.ts`). İkisini kendi yerel modülümüz
     (`modules/ad-privacy`) SDK başlamadan kapatır; kapandığı okunamazsa SDK başlamaz, reklam yok. Modül SDK'yı bağlamaz, sınıfı adıyla arar.
     Uygulamanın konum izni de yok; ikisi de testli. IP'den çıkan yaklaşık konum bununla kapanmaz, metinde yazar.
6. **Onay (UMP):** SDK başlamadan önce. Kişiselleştirilmemiş reklam da sıklık sınırı, toplu rapor ve sahtecilik için cihazda kimlik kullanır; EEA, İngiltere ve
   İsviçre'de **TCF amaç 1 onayı** ister, amaç 2, 7, 9, 10 meşru menfaat ya da onayla (support.google.com/admob/answer/9760862, /7676680).
   - UMP `canRequestAds`, onayın *toplandığını* söyler, *verildiğini* değil; ret sonrası Google "limited ads" gösterebilir. Biz ayrıca amaç 1'e bakarız:
     **ret, bilinmeyen ya da okunamayan onay = reklam yok.**
   - Google'ın formu kendiliğinden açılır; ekran bu arada bırakıldıysa açılmaz (başka ekranın üstüne binmesin).
   - Cevap **Ayarlar › About › "Ad choices"** satırından değişir ya da geri alınır (bitiş ekranı geri açılamıyor, GDPR 7(3)). Satır yalnız formu cevaplamış kişide
     çıkar; cevap telefondan okunur, Ayarlar'ı açmak Google'a istek atmaz. Reddedene bitiş ekranında hiçbir şey çizilmez.
7. **Apple 2.5.18:** reklamın üstünde "Ad" ve neye göre seçilebildiği yazar, altında "Report this ad" (mevcut geri bildirim ekranı).
8. **Kapalı:** `data/parameters/ads.json › ads_enabled = false` **ve** derleme ortamından kimlikler (`KEEL_ADMOB_IOS_APP_ID`,
   `EXPO_PUBLIC_ADMOB_WORKOUT_END_UNIT_ID`). Biri eksikse SDK başlamaz, ağa çıkılmaz, bir şey çizilmez, abonelik bile sorulmaz.
9. **Açma kapısı:** `tools/test_veri_envanteri.py`, `ads_enabled` açıkken envanterde Google "active" değilse ya da politika hâlâ aşağıdaki iki cümleyi
   söylüyorsa kırılır. Active olan alıcının politikada adıyla geçmesi zaten zorunlu.
10. **Geliştirmede** yalnız Google'ın test birimi (`TestIds.ADAPTIVE_BANNER`), ortamda gerçek kimlik olsa bile.

## Kimliksiz çökme nasıl önlenir
Paketin eklentisi ve derleme betiği, kimlik (`GADApplicationIdentifier`) yoksa SDK'nın iOS'ta çökeceğini söylüyor (`plugin/build/index.js`,
`ios_config.sh`). Seçilen yol: **kimlik yoksa SDK ikilide hiç yok.** `admob.build.js` tek kaynaktır; `app.config.ts` (eklenti, Info.plist) ve
`react-native.config.js` (bağlama) aynı cevabı okur, yani "SDK var, kimlik yok" hali kurulamaz. Biçimi bozuk kimlik derlemeyi durdurur.

| Seçenek | Neden / neden değil |
|---|---|
| **Bağlamayı koşula bağla (seçilen)** | Çökecek kod yok; ikili büyümez; SDK'nın gizlilik bildirimi pakete girmez |
| Yalnız eklentiyi koşula bağla | SDK yine ikilide, kimlik yok: tam çökme hali |
| Geç başlatma | Kimlik denetiminin başlatmadan önce çalışıp çalışmadığı Google belgesinde yazmıyor `[doğrulanmadı]` |
| Google'ın örnek uygulama kimliği | Çökmez ama mağaza ikilisine kullanılmayan reklam SDK'sı ve başkasının kimliği girer |

23 Ara'da kopya bir klasörde gerçek araçlarla denendi: Expo autolinking kapalıyken 14, açık ve kimlikliyken 15 kütüphane bağladı; RN codegen kapalıyken
reklam bileşeni üretmedi (0), açıkken 6; Info.plist yalnız ikinci halde `GADApplicationIdentifier` aldı; iOS JS paketi derlendi.

**30 Ara 2026, gerçek native derleme (`sim-app.yml`, SDK 13.13.0) ve Google'ın test reklamıyla simülatör turu:** uygulama açılıyor, konum ve uygulama
kimliği kapatması gerçek SDK'da çalışıyor, reklam Done ve Share'in altında (EN/TR, açık/koyu, iPhone SE). Google'ın Avrupa denemesinde form geliyor; ret
reklamsız ve sonraki bitişte düğmeler yerinde; Ayarlar'dan "evet" denince reklam geliyor. Aynı hesap denemeye geçince reklam yok. Sunucu cevap vermezken
reklam yok. Bulunan hata: Ayarlar'daki form, Google onu yüklemeden istenince açılmıyordu (yaklaşık 1 sn); şimdi sınırlı süre yeniden isteniyor.

## App Privacy farkı (yalnız reklam açılınca)
Kaynak: Google'ın veri açıklaması (developers.google.com/admob/ios/privacy/data-disclosure). Bugünkü etiket aynen doğru, bugün değişmez.

| Apple veri türü | Bugün | Reklam açılınca | Amaç | Kimliğe bağlı | İzleme |
|---|---|---|---|---|---|
| Location › Coarse Location | yok | **eklenir** (IP'den) | Third-Party Advertising | Evet `[doğrulanmadı]` | aşağıya bak |
| Identifiers › Device ID | yok | **eklenir** (IDFA değil; uygulama/geliştirici kapsamlı kimlik) | Third-Party Advertising, Analytics | Evet `[doğrulanmadı]` | aşağıya bak |
| Usage Data › Advertising Data | yok | **eklenir** | Third-Party Advertising, Analytics | Evet `[doğrulanmadı]` | aşağıya bak |
| Usage Data › Product Interaction | var (App Functionality, Analytics) | amaç **genişler** | + Third-Party Advertising | Evet | aşağıya bak |
| Diagnostics › Crash Data | var (App Functionality) | amaç **genişler** | + Third-Party Advertising, Analytics | Evet | aşağıya bak |
| Diagnostics › Performance Data | var (Analytics) | amaç **genişler** | + Third-Party Advertising | Evet | aşağıya bak |
| Diagnostics › Other Diagnostic Data | açma PR'ında bakılır | **eklenir** ya da amaç genişler | + Third-Party Advertising, Analytics | Hayır (SDK bildirimi) | aşağıya bak |
| Health & Fitness (ikisi de) | var | **değişmez**, Google'a gitmez | | | Hayır |

**Açık risk: "İzleme: Hayır" denebilir mi?** `[doğrulanmadı]` Apple'ın izleme örneklerinden biri, uygulamadaki veriyi başka geliştiricilerin verisiyle
reklam ölçümü için birleştiren bir SDK'yı "bu amaçla kullanmasanız bile" sayıyor (developer.apple.com/app-store/user-privacy-and-data-use). IDFA'sız,
kişiselleştirilmemiş istek için Google'dan "birleştirmiyoruz" diyen bir cümle bulunamadı. "Evet" çıkarsa ATT penceresi gerekir ve bu ADR'nin #5'i yeniden
karara gelir. 

**30 Ara 2026, okundu:** SDK 13.13.0'ın kendi gizlilik bildirimi Device ID'yi izleme için **evet** sayıyor, öteki türleri hayır; `NSPrivacyTracking` ve
izleme alan adı yok. Coarse Location, Device ID, Advertising Data ve Product Interaction "bağlı", çökme, performans ve öteki tanı "bağlı değil". Google'ın
veri sayfası ve Apple'ın sayfaları kişiselleştirilmemiş reklam için ayrı bir şey demiyor. Yani "Hayır" Google'ca tam desteklenmiyor.

**KARAR (Levent, 30 Ara 2026): "İzleme: Hayır", ATT penceresi yok.** #5 aynen kalır.
- **Dayanak:** izlemeye yarayan ve kapatılabilen her şey kapalı: IDFA'ya erişim yok, istek kişiselleştirilmemiş, SDK'nın konum toplaması ve uygulama başına
  kimliği kodla kapalı, uygulamadan hiçbir veri geçmiyor. Google'ın bildirimi uygulama için "izleme yapıyor" demiyor ve izleme alan adı vermiyor.
- **Bilinen risk, bilerek alındı:** bu kanıtlanmış değil, savunulan bir cevap. SDK'nın bildirimi Device ID'yi izleme sayıyor; Apple, SDK'nın veriyi başka
  geliştiricilerinkiyle birleştirmesini "bu amaçla kullanmasanız bile" izleme sayıyor. Apple cevabı sorgulayabilir, düzeltme isteyebilir ya da sürümü reddedebilir.
- **Olursa:** ya "Evet" + ATT penceresi (politikadaki "izlemeyiz" cümlesi çıkar, #5 yeniden karara gelir, mağaza sayfasında "seni izlemek için kullanılan
  veri" yazar) ya da `ads_enabled: false` ile yeni derleme. İkisi de Levent'e sorulur.
- AdMob desteğine yazılı soru sorulmadı (Levent'in onayı yok).

**Avrupa onay formu (30 Ara 2026, AdMob › Avrupa tüzükleri › Ayarlar):** reklam ortağı yalnız Google (198'den 1'e, liste kendiliğinden güncellenmez); "meşru
menfaat" kontrolleri formda durur ama varsayılanı kapalı. İkisi hesap düzeyinde ayardır ve bu hesaptaki her uygulamanın mesajını etkiler; bugün tek mesaj
bizimki. Mesaj taslakta, yayında değil. Politikadaki "Nobody else receives your data" ortak listesi yalnız Google kaldığı sürece doğrudur.

Yaş derecelendirmesi sorusu "Advertising": **No → Yes**. İnceleme notuna eklenen bölüm ve gönderim gününün sırası: `docs/magaza/reklamli-surum.md`.

## Önce değişmesi gereken gizlilik cümleleri
`docs/yasal/site/` bu PR'da **değişmedi** (birleşince yayınlanır). Reklam açılmadan önce `privacy.md`'de şunlar değişmeli:
- "We never sell your data, **never use it for ads**, and don't track you across other apps or websites." (kısa özet)
- "**We don't use analytics, advertising or crash-reporting services**: the app's own counts and error reports go only to our server" (recipients)
- "Nobody else receives your data." (recipients; Google eklenince listenin altında kalabilir)
- "There is no analytics service and **no tracking in the app**" (data-technical; yukarıdaki açık riske bağlı)

Doğru kalanlar: "Counts and errors are … never used for ads" ve sağlık onayındaki "We never sell it or use it for ads": bu verilerin hiçbiri Google'a gitmez.

**Onaylanan metin** `docs/yasal/site/privacy.md` ve `privacy.tr.md`'de, açma PR'ıyla yayınlanır. İlk öneri (23 Ara):

> *Short version:* We never sell your data and never use what you log for ads. If you don't have a subscription, one ad may show at the bottom of the
> screen after you finish a workout. It isn't personalized, and nothing you log is given to the ad company.
>
> *Recipients:* **Google** (Google Ireland Limited for the European Economic Area and Switzerland; Google LLC elsewhere) shows that ad through its
> AdMob software. It isn't set up at all if you have a subscription or a trial. When an ad is asked for, Google's software receives your IP address
> (which gives an approximate location), an app-level identifier, your device and iOS version, which ads were shown or tapped, and crash and
> performance data. We ask for non-personalized ads only and never ask for permission to track you. We don't give Google your account, your weight,
> your food, your workouts or anything from Apple Health. In the European Economic Area, the United Kingdom and Switzerland, Google first asks for
> your consent; if you say no, no ad is shown. You can change your answer at any time under Ad choices in Settings.
>
> *Recipients, closing line:* Nobody else receives your data. We don't use analytics or crash-reporting services: the app's own counts and error
> reports go only to our server.

**İngiltere (30 Ara 2026, okundu): Google LLC.** Google'ın gizlilik politikası veri sorumlusunu AEA ve İsviçre için Google Ireland Limited, Birleşik Krallık için
Google LLC diye yazar (policies.google.com/privacy, "Data controller"); reklam ürünlerinin veri koşulları da aynısını söyler
(business.safety.google/adscontrollerterms, "Google End Controllers"). Metindeki "Google LLC elsewhere" doğru, değişmedi.

## Levent'in adımları (sırayla)
Agent hesap açmaz, sözleşme kabul etmez, ödeme bilgisi girmez.
1. **Hesap:** admob.google.com'da hesap; ülke, para birimi ve ödeme bilgisi. Ülke ve para birimi sonradan değişmeyebilir `[doğrulanmadı]`.
2. **Uygulama:** Apps › Add app › iOS › mağazada yayında: evet › uygulamayı ara ve seç. Çıkan **uygulama kimliği** `~` içerir.
3. **Reklam birimi:** Banner, adı ör. "workout end". Otomatik yenileme **kapalı**. Çıkan **birim kimliği** `/` içerir.
4. **Hassas kategoriler** (Blocking controls › uygulama; adlar support.google.com/admob/answer/3150953): **Weight loss** (diyet ürünleri burada) ·
   **Drugs & supplements** (diyet hapı, takviye) · **Dating** · **Social Casino Games** · Get rich quick · Cosmetic procedures & body modification ·
   Reference to sex · Sexual and reproductive health. **Gambling & Betting** ve **Alcohol** varsayılan kapalı: öyle kalsın. Engelleme yalnız
   desteklenen dillerdeki reklamda çalışır, %100 değildir.
5. **app-ads.txt:** AdMob'un verdiği satır, App Store'daki Marketing URL'nin **kök** adresinde durmalı (support.google.com/admob/answer/9363762). Site
   `…github.io/keel/` altında, kök ise başka bir depo (`<hesap>.github.io`): ya o depo açılır ya da alan adı alınır. Satırdaki yayıncı kimliği doğası
   gereği herkese açıktır.
6. **UMP mesajı:** Privacy & messaging › European regulations › Create: bu uygulama, İngilizce ve Türkçe, **"Do not consent" açık**, hedef EEA + İngiltere +
   İsviçre, gizlilik politikası adresi, Publish. Reklam ortakları listesini mümkünse yalnız Google'a indir. **IDFA mesajı oluşturma** (ATT istemiyoruz).
7. **EAS ortam değişkenleri** (production): `KEEL_ADMOB_IOS_APP_ID` (`~` içeren) ve `EXPO_PUBLIC_ADMOB_WORKOUT_END_UNIT_ID` (`/` içeren). Depoya yazılmaz.
8. **Açma PR'ı (agent, Levent onayıyla):** gizlilik metni + envanterde Google active + App Privacy taslağı + `ads_enabled: true`; geliştirme derlemesinde
   test birimiyle simülatör turu (EEA onay/ret dahil). Sonra yeni mağaza derlemesi (OTA yetmez), ASC'de etiket ve yaş sorusu.

## Alternatifler
- **`expo-ads-admob`:** Expo'dan kalktı. **Yalnız Google SDK'sıyla kendi modülümüz:** bakım yükü, kazancı yok.
- **Eski antrenmanın özeti (`session-summary`):** bu ADR'nin ilk hali buradaydı. O ekran biten antrenmandan sonra değil, Antrenman sekmesinde eski bir
  kayıt açılınca görünür; istenen yer değildi. Kaldırıldı.
- **Bitiş ekranında sabit Done'ın altına ya da üstüne:** düğmenin hemen yanında kalır, ekranı kalıcı kaplar. Seçilmedi.
- **Rekorlu bitişte de, gecikmeyle:** puan penceresinin ne zaman kapandığı bilinemez. Seçilmedi; görüntüleme azalır, bilerek.

## Sonuçlar
- Olumlu: mağazadaki ve bugünkü derlemelerde hiçbir şey değişmez; açmak tek parametre, iki ortam değişkeni ve dürüst bir politika ister.
- Olumsuz: reklam gören kişide Done başparmağın altında sabit değil, sayfanın sonunda. Google'ın onay formu (EEA, İngiltere, İsviçre) ilk seferde bitiş
  ekranının üstüne açılır (30 Ara'da simülatörde görüldü).
- Olumsuz: yeni bağımlılık (+2 geçişli paket: `@iabtcf/core`, `use-deep-compare-effect`); JS paketine kullanılmasa da girer. Açılınca gizlilik etiketi büyür.
- `react-native.config.js` yeni bir dosya: autolinking'e başka koşul eklenecekse yeri burası.

## Geri dönmenin maliyeti
Düşük: `ads_enabled: false` ve yeni derleme SDK'yı ikiliden çıkarır.

## Ek 1 (31 Ara 2026): reklam 14 Ocak 2027'den önce başlamaz
- **Neden:** yeni politika, hesabı daha önce açılmış üyeye yayından 14 gün sonra geçerli olur. O güne kadar onun için geçerli metin "never use it for ads" diyor.
- **Karar (teknik, ADR-019):** `ads.json › ads_start_day = 2027-01-14`. O günden önce **kimseye** reklam yok: SDK yüklenmez, UMP formu sorulmaz, Google'a istek
  gitmez, bitiş ekranında düğmeler yerinde kalır, "Ad choices" satırı çıkmaz. Yeni üyeye ayrı yol yok, tek kural.
- **An:** gün dünyanın her yerinde başlayınca (UTC-12'de gece yarısı, 12:00 UTC; Türkiye'de 15:00). Telefonun saat dilimi kapıyı erken açamaz. Geliştirme
  derlemesi de aynı kurala uyar. Telefonun saati elle ileri alınırsa kapı açılır; bilerek kabul edildi, sunucuya sorulmaz.
- **Bağ:** gün, `last_updated` + `notice_days`'ten erken olamaz; `test_veri_envanteri.py` sınar. Yayın günü kayarsa ikisi birlikte değişir.
- Kapı açılınca yeni derleme gerekmez. Apple incelemede reklamı görmeyebilir; inceleme notu bunu söyler.

## Testler (kabul ↔ test)
- `ad-start-day.test.ts`: bir gün önce, aynı gün, sonrası; saat dilimi sınırları; okunamayan gün ya da saat kapalı; uygulamanın kendi kapısı parametreye bağlı.
- `ad-build.test.ts`: switch ya da kimlik yoksa eklenti yok, `ios: null`; ikisi varsa kimlik, geciktirilmiş ölçüm, ATT metni yok; bozuk kimlik durdurur.
- `ad-door.test.ts`: kapalıyken paket yüklenmez; sıra onay → derece → başlatma; ret/bilinmeyen/hata reklamsız; geliştirmede test birimi.
- `workout-end-ad.test.tsx`: abone, deneme, okunamayan abonelik, açık antrenman reklamsız; istek birebir; etiket yalnız yüklenince; bildir ve tercih; tek yerleşim.
- `workout-end-ad-place.test.tsx`: reklam Done ve Share'den sonra, sayfanın sonunda; kayıt sürerken, rekorda, abonede ve geç cevapta yok, Done yerinde;
  bugünkü haliyle ekran reklam için hiçbir istek atmaz.
- `test_veri_envanteri.py`: politika değişmeden açılamaz.

# ADR-230 · Ölçüm ve geri bildirim: birinci taraf ürün olayları, JS hata raporu, geri bildirim kutusu, kararın tek sorusu

- **Durum:** KABUL (teknik ve birinci taraf, ADR-019 yetkisiyle; üçüncü taraf seçenekleri UYGULANMADI, karar notu Levent'te)
- **Tarih:** 2026-11-30 · **Kartlar:** K-1430 (sunucu), K-1431 (mobil kuyruk + hata), K-1432 (geri bildirim + kararın sorusu), K-1433 (rapor betiği),
  K-1434 (native çökme: Apple'ın yolu)
- **Dayanak:** ADR-081 ("Olay tablosu ne zaman gerekir"), ADR-060 (veri envanteri), ADR-065 (saklama), ADR-095 (puan isteme), V2, V3, V6, U7, K2.
- **Değiştirdiği:** ADR-081 #4'ün "olay tablosu yok" cümlesi; ADR-081 kendi şartını koymuştu (özellik kullanım sayısı, ekran adımları tablolardan çıkmaz), bu ADR o şartları uygular.

## Bağlam
Levent (30 Kas): "ölçemediğimiz şeyi nasıl geliştireceğiz, kullanıcıdan nasıl geri bildirim alacağız; App Store yaşam döngüsünde benim yerime düşün."
1.0.1 incelemede; 1.0.2 ilk gerçek kullanıcı kitlesine gidecek. Bugün ne biliyoruz, ne bilmiyoruz:

### Envanter: bugün ölçülen
| Kaynak | Ne verir | Sınırı |
|---|---|---|
| Sunucu istek günlüğü (`RequestLogFilter`, journald 14 gün) | rota şablonu, durum, süre; 5xx'ler | hesap yok, telefonun gördüğü gecikme ve hata yok; okuyan bir şey yok |
| `BackgroundFailures` | arka plan görevi hatası (tür ve yer) | yalnız sunucu |
| `deploy/weekly-report.sql` (ADR-081) | kayıt haftası başına başlayan, ilk gerçek karara gün, 2. hafta tutma, "plan değişti"yi gören | 4. hafta yok; huni adımları yok; elle, terminalde |
| ASC App Analytics | gösterim, ürün sayfası, indirme, oturum, aktif cihaz, 1/7/28. gün tutma, çökme sayısı | yalnız Apple'la paylaşmayı açan kullanıcı; ekran ve özellik yok; 1-2 gün gecikmeli |
| ASC Sales/Subscriptions, RevenueCat paneli | deneme, ücretliye geçiş, iptal, MRR, kohort | paywall'ı kimin, nereden, kaç kez gördüğü yok |
| Xcode Organizer (ASC'nin parçası) | native çökme, takılma, açılış süresi, pil | paylaşmayı açan kullanıcı; JS hatası Hermes'te çoğu zaman "RCTFatal" tek satırı |

### Envanter: bugün ölçülmeyen
Onboarding adım adım kayıp · paywall görüntüsü ve kaynağı → satın alma başlatma → bitiş (denemeye dönüşüm oranı paywall'dan) · özellik kullanımı (barkod,
belgeden program, Strong/Hevy içe aktarma, yürüyüş haritası, koç) · yemek aramasının telefondan görünen gecikmesi ve başarısızlığı · JS hatası (ölümcül
olan ve olmayan) · 4. hafta tutma · kararın işe yarayıp yaramadığı · kullanıcının sesi (mağaza yorumundan başka kanal yok).

## Kuzey yıldızı ve huni
- **Kuzey yıldızı: haftalık gerçek karar alan kişi.** Bir ISO haftasında `NO_DECISION_YET` olmayan bir karar alan hesap sayısı. Ürün tezi "kararı biz
  veririz"; bir karar ancak kişi o hafta veri girdiyse çıkar, yani bu sayı hem değeri hem bağlılığı tek sayıda tutar. Tablolardan türetilir (olay gerekmez).
- **Huni** (kayıt haftası kohortu, `deploy/product-report.sql`): hesap → onboarding bitti (profil) → ilk antrenman → ilk tartı → ilk öğün → ilk gerçek
  karar → 2. hafta aktif → 4. hafta aktif. Para hunisi: paywall gören → satın alma başlatan → deneme → ücretli (deneme ve ücretli sunucunun
  `subscription.subscription`/`webhook_event` tablolarından; ilk ikisi olaydan).
- **Olaylardan:** onboarding adım kaybı, paywall kaynağı, özellik kullanımı (kişi ve sayı), arama gecikmesi p50/p95 ve başarısızlık oranı, hata
  sayısı sürüm sürüm, kararın sorusu (işe yaradı / emin değilim / yaramadı; planı değiştiren ve değiştirmeyen karar ayrı).

## Karar maddeleri
1. **Birinci taraf, kendi sunucumuz.** Telefon olayı, hatayı ve geri bildirimi yalnız `api.getlure.xyz`'e gönderir. Üçüncü taraf analitik,
   çökme ya da geri bildirim SDK'sı **yok** (V2; seçenekler `KARAR-NOTU`'nda Levent'e). Yeni dış bağlantı yok (EgressRuleTests değişmez).
2. **Kimlik: hesabın rastgele UUID'si (takma kimlik).** Ad, e-posta, Apple kimliği, IP, cihaz kimliği saklanmaz. Ayrı bir "kurulum kimliği"
   seçilmedi: (a) Apple etiketinde ayrıca Identifiers › Device ID gerektirir, (b) hesap silinince silinemez (V6), (c) olayları tablolarla
   (paywall → deneme, özellik → tutma) birleştirmek ancak hesapla olur. Hesap UUID'si GDPR Md. 4(5) anlamında takma addır: kişiye ancak
   `identity.account` üzerinden, Apple'ın kimliğiyle bağlanır ve rapor hiçbir zaman kimlik basmaz. Oturum açmadan önceki olaylar telefonda kuyrukta bekler,
   oturum açılınca o hesapla gider; oturum açmadan bırakan kişi görünmez (ASC'nin indirme sayısı ile `identity.account` farkı o kaybı verir).
3. **Sağlık değeri yok, serbest metin yok (V3).** Olay sözleşmede kapalı bir listedir (`ProductEventName`), alanları yalnız enum, boolean ve
   sınırlı tam sayıdır (süre, ms). Kilo, kalori, yemek adı, arama metni, hareket adı, set yükü **taşınamaz**: sözleşmede böyle bir alan yok, sunucu
   bilinmeyen alanı saklamaz (tablo açık sütunlardır, jsonb yok). Kararın sorusu kararın yönünü değil yalnız "planı değiştirdi mi"yi taşır.
4. **Hata raporu:** global JS işleyicisi (ErrorUtils, ölümcül ve değil) + React hata sınırı → telefonda kuyruk → `POST /v1/telemetry/errors`.
   Taşınan: tür adı, mesaj, en çok 10 yığın satırı, ekran şablonu, ölümcül mü, sürüm. Mesaj ve satırlar **iki yerde temizlenir** (telefonda ve
   sunucuda): rakam dizileri `#`, tırnak içi metin `"…"`, e-posta ve adres kalıpları atılır, uzunluk kısılır; bir hata mesajına karışmış kullanıcı
   girdisi (arama metni, sayı) böylece saklanmaz. Ölümcül hata uygulama kapanmadan dosyaya eşzamanlı yazılır, sonraki açılışta gönderilir.
5. **Geri bildirim:** Ayarlar › About › "Send feedback": tek metin kutusu (en çok 2000 karakter), altında gönderilecek olanın açık listesi (uygulama
   sürümü, iOS sürümü, cihaz modeli). `POST /v1/feedback`. Hesaba bağlı, hesapla silinir, dışa aktarımda görünür; yanıt kanalı yok (e-posta istenmez).
   Metnin altında: "Leave out anything you'd rather keep private." (kişi kendi verisini yazabilir; analitik değildir, okuyan yalnız sorumlu kişi).
6. **Kararın tek sorusu (U7):** haftalık karar ekranında, kişi kararı okuyup eylemini seçtikten sonra (uyguladı / eski planla devam), aynı ekranın
   sonunda tek satır: "Did this call help?" · Helped / Not sure / Didn't help. Cevaplamamak serbest, hatırlatma yok, ikinci kez sorulmaz (karar
   başına bir), seri yok, suçlama yok, kötü cevaba "üzgünüz" gösterisi yok: tek sakin "Thanks, noted." Cevap `CALL_FEEDBACK` olayıdır.
   **Puan isteğiyle çakışmaz:** puan yalnız antrenman bitişinde (ADR-095 A), bu soru yalnız karar ekranında; ADR-095 B (karardan sonra puan) zaten
   seçilmedi. Aynı gün hem soru hem puan çıkabilir ama aynı ekranda asla.
7. **Kapatılabilir, varsayılan açık.** Ayarlar › About › "Share usage and error reports" anahtarı. Kapalıyken olay ve hata kuyruğa girmez, kuyruk
   silinir. Geri bildirim ve kararın sorusu kişinin kendi eylemidir, anahtar onları durdurmaz (cevap verilirse olay olarak değil, kişinin açık seçimi
   olarak gider; anahtar kapalıyken kararın sorusu gösterilmez, böylece "kapattım ama gitti" olmaz). Hukuki dayanak meşru menfaat (Md. 6(1)(f)),
   itiraz anahtarla (Md. 21); sağlık verisi olmadığı için Md. 9 rızası gerekmez. `[doğrulanmadı: ePrivacy 5(3) yorumu — CNIL'in kitle ölçümü istisnası
   (birinci taraf, toplu istatistik, 25 ay altı saklama, başka işlemeyle birleştirmeme) ölçüt alındı; hukukçu görüşü değildir]`.
8. **Saklama (K2, `keel.telemetry.*`):** olay 90 gün, hata 90 gün, geri bildirim 365 gün; gece temizliği (03:20 UTC). Hesap silme hepsini siler
   (V6, `AccountDeletionRequested`), dışa aktarma hepsini verir.
9. **Kötüye kullanım:** iki uç da oturum ister; hız sınırı hesap başına (`TELEMETRY`, `FEEDBACK` grupları). Toplu gönderim en çok 100 olay / 20 hata;
   30 günden eski ya da bir günden ileri zamanlı olay sessizce düşer (saat kayması), yanıt yine 204.
10. **Telefon kuyruğu:** SQLite'ta ayrı tablo (`telemetry_queue`), en çok 500 satır (eskisi düşer), 30 günden eski gönderilmemiş satır silinir;
    gönderim: uygulama öne gelince, oturum açılınca, 20 olay birikince; 2xx ve 400'de satırlar silinir (400 bir daha düzelmez), ağ hatası/429/5xx'te kalır.
    Parametreler `data/parameters/telemetry.json` (K2).
11. **Native çökme:** üçüncü taraf (Sentry, Crashlytics, Bugsnag) uygulanmadı (V2). Apple'ın yolu: Xcode Organizer kurulum istemez (paylaşmayı açan
    kullanıcıların native çökmeleri ve takılmaları, EAS derlemesi sembol dosyasını ASC'ye yükler `[doğrulanmadı: EAS'ın dSYM yüklemesi 1.0.2
    derlemesinde Organizer'da sembollü satırla kontrol edilecek]`). **MetricKit** (MXMetricManager, iOS 14+ çökme teşhisi) kendi yerel modülümüzle,
    yükü yalnız kendi sunucumuza: K-1434 (`modules/metric-diagnostics`, 1 Ara; native, yeni derleme ister).
12. **Rapor:** `tools/olcum_raporu.py` SSH ile salt okunur oturumda iki SQL'i (`deploy/weekly-report.sql`, `deploy/product-report.sql`) koşar,
    **tek Markdown sayfa** yazar; varsayılan yer depo dışı (`~/Documents/LeventOS/keel-olcum/<gün>.md`), depo içine yazmayı reddeder (repo public).
    5'ten küçük grup sayı göstermez (ADR-081 kuralı); geri bildirim metinleri hesap olmadan, son 30 gün.

## Apple App Privacy etkisi (`docs/yasal/app-store-beyanlari.md`, 1.0.2 gönderiminden önce ASC'de)
| Apple veri türü | Amaç | Kimliğe bağlı | İzleme | Neden |
|---|---|---|---|---|
| Usage Data › Product Interaction | App Functionality, **Analytics** (yeni amaç) | Evet | Hayır | `telemetry.product_event` (tür zaten beyanlı: `daily_use`) |
| Diagnostics › Crash Data (yeni) | App Functionality | Evet | Hayır | `telemetry.client_error` |
| Diagnostics › Performance Data (yeni) | Analytics | Evet | Hayır | aramanın süresi (`duration_ms`) |
| Diagnostics › Other Diagnostic Data (yeni) | App Functionality | Evet | Hayır | sürüm, iOS sürümü, cihaz modeli (hata ve geri bildirimle) |
| User Content › Customer Support (yeni) | App Functionality | Evet | Hayır | `telemetry.feedback` |
İzleme yok, reklam yok, üçüncü tarafla paylaşım yok. Gizlilik politikası (`#data-technical`, yeni `#data-feedback`) ve "We don't use analytics…"
cümlesi düzeltildi: "analitik ya da çökme **hizmeti** yok; kendi sunucumuzda sayarız".

## Alternatifler
- **Yalnız tablolardan türetmek (ADR-081'in yolu):** huninin yarısı çıkar; paywall, onboarding adımı, özellik, gecikme, hata çıkmaz. Yetmez.
- **Üçüncü taraf analitik (PostHog Cloud, Amplitude, Firebase) / çökme (Sentry, Crashlytics):** hazır panel, sembollü yığın, oturum tekrarı; ama
  V2 (Levent onayı), App Privacy'de ek alıcı, politika "alıcılar" bölümü, veri ABD'ye. Karar notunda.
- **Kendi barındırdığımız PostHog/Plausible:** birinci taraf olur ama ikinci bir sunucu, bellek ve bakım; bugünkü ölçek için ağır. Hacim büyürse yeniden bakılır.
- **Kurulum kimliği (hesapsız) olaylar:** etiket "Not Linked" olurdu ama Device ID beyanı, silinemezlik ve birleştirilemezlik (#2).

## Sonuçlar
- Pozitif: 1.0.2'den sonra ilk haftada huni, para hunisi, özellik ve hata sayıları okunur; kullanıcının sesi uygulamanın içinden gelir.
- Negatif: üç tablo ve envanter, politika ve etiket bakımı; JS yığın satırı sembolsüzdür (Hermes bayt kodu konumu; kaynak haritası ile çözülür,
  `npx expo export --dump-sourcemap` aynı derlemeden); 1.0.2 yeni derleme ister (yerel `expo-device`/dosya yazımı zaten kurulu, yeni paket yok).
- Kendi hesabımız ve test hesapları sayılara girer (ADR-081 ile aynı).

## Testler (kabul ↔ test)
- Sözleşme: olay alanlarının hepsi enum/boolean/sınırlı tam sayı (`TelemetryContractTests`), serbest metin alanı yok.
- Sunucu: kabul, saat sınırı, toplu sınır, temizleme, silme ve dışa aktarma (`TelemetryApiTests`, `EndToEndDeletionTests`), temizleyici (`ClientTextTests`).
- Rapor: `ProductReportTests` (sentetik satırlarda huni, küçük grup, salt okunur), `tools/test_olcum_raporu.py` (depo içine yazmaz, kimlik basmaz).
- Mobil: kuyruk (sınır, yaş, anahtar kapalı, 400 ve 5xx), hata temizleyici, geri bildirim formu, kararın sorusu (bir kez, U7 sözcükleri yok).
- Envanter: `tools/test_veri_envanteri.py` üç tabloyu, politika bölümünü ve etiket taslağını bağlar.

## Ek 1 (5 Ara 2026, K-1489): haftalık rapor sayfası için veri; yeni olay yok
Levent: telefonda açtığı haftalık bir rapor sayfası, insanların nerede bıraktığını ve işlerin doğru gidip gitmediğini göstersin. Sayfa claude.ai
Artifact'ı (özel, depo dışı); bu ek yalnız veri tarafıdır. Ekranlar sahibin incelemesinden sonra değişebilir, bu yüzden **telefona yeni olay eklenmedi**.

1. **JSON:** `tools/olcum_raporu.py --json <yol>` aynı koşudan Markdown sayfanın yanına tek nesne yazar:
   `{asOf, minCell, sections: {ad: {title, explanation, columns, rows}}}`. Gizlenen hücre sayfadaki sözüyle kalır ("under 5") ya da `null`'dur,
   hiçbir zaman ham sayı değildir. Yol depo içindeyse reddedilir (#12 ile aynı bekçi). `minCell` koşuya `set keel.min_cell` ile verilir, yani JSON'daki
   değer kullanılanın kendisidir. Geri bildirim metni JSON'da yazıldığı gibidir: gösteren sayfa onu metin olarak basmalıdır.
2. **Geri gelen (`retention`):** kayıt haftası başına (son `cohort_weeks`), hesabın UTC gününden sonraki 1., 7. ve 30. günde geri gelenin payı.
   "Geri geldi" = o gün aktif (huni tanımı) **ya da** `APP_OPENED`. Birleşim, çünkü ikisi de ayrı ayrı eksik sayar: `APP_OPENED` yalnız sayan
   derlemeden beri ve yalnız "Share usage" açıkken gelir; uygulamayı açıp hiçbir şey kaydetmeyen kişi de vardır. Gün bitmeden sayılmaz; 5'ten küçük
   hafta "under 5", payı yok; toplam satırı yok (ADR-081 Ek 1). Yalnız pay basılır, geri gelen sayısı basılmaz.
3. **Onboarding adım kaybı:** `onboarding_steps` her adım için ulaşan kişiye ek olarak `went_on` (bu adımın kişilerinden akış sırasında **daha
   ileri** bir adımda görülen; akış dallandığı için "bir sonraki" değil) ve payını verir, son 30 gün. Adımın kendi grubu 5'ten küçükse üçü de boş.
4. **Hâlâ telefon olayı isteyenler** (sahibin ekran incelemesinden sonra, ayrı kart):
   - `PAYWALL_DISMISSED`: paywall görülüp kapatıldı mı; bugün yalnız "gördü → başlattı" farkından çıkarılıyor.
   - Koç kartı: gösterildi, kaydedildi, düzenlendi (ADR-277'nin taslak kartları); bugün yalnız `COACH_MESSAGE_SENT` var.
   - Yürüyüş haritası: `WALK_MAP_OPENED` sözleşmede var ama hiçbir ekran çağırmıyor (harita yüzeyden kalktı, ADR-254); ya bağlanır ya listeden çıkar.
   - Oturum açmadan önceki kayıp görünmez (#2): yalnız App Store indirmesi eksi `identity.account` olarak okunur.
- **Testler:** `ProductReportTests` (1/7/30. gün payı, olay ile etkinlik birleşimi, bitmemiş gün boş, küçük hafta, adımın `went_on`'u),
  `tools/test_olcum_raporu.py` (JSON biçimi, gizli hücre söz olarak, metin sayıya dönmez, depo içine JSON yazılmaz).

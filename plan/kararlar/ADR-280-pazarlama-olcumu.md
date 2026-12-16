# ADR-280 · Pazarlama ölçümü: "Nereden duydun?", oturum öncesi anonim sayım, paylaşım ve özet olayları, giriş hız sınırı

- **Durum:** KABUL (teknik ve birinci taraf, ADR-019 yetkisiyle). **#6 (RevenueCat'e kaynak ve AdServices) UYGULANDI AMA KAPALI:**
  kullanıcı verisinin üçüncü tarafa yeni bir alanla gitmesi Levent'in kararı; açmak tek parametre (`storeAttribution`).
  **Gizlilik politikası eklemesi Levent'in incelemesine işaretli** (PR metninde).
- **Tarih:** 2026-12-16 · **Kartlar:** K-1527 (giriş hız sınırı), K-1528 (sözleşme + sunucu), K-1529 (mobil olaylar + soru), K-1530 (rapor),
  K-1531 (kampanya bağlantıları belgesi)
- **Dayanak:** ADR-230 (birinci taraf ölçüm; #2 kimlik, #3 V3, #7 anahtar), ADR-081 (5'ten küçük grup), ADR-082 (hız sınırı), ADR-056 #3
  (RevenueCat yalnız paywall açılınca), V2, V3, V6, K2.
- **Değiştirdiği:** ADR-230 #2'nin "oturum açmadan bırakan kişi görünmez" sonucu (kimlik kararı aynen kalır: kurulum kimliği yine yok);
  ADR-230 Ek 1 #4'ün "oturum açmadan önceki kayıp" maddesi bu ADR ile kapanır. `application.yml` `sign-in` grubu.

## Bağlam
TikTok, Reels, Reddit ve X'te pazarlama başlıyor. Gece denetimi (`side-session-notes/local_db405007…/pazarlama/gece/DENETIM.md`, ölçüm satırı):
hangi kanalın kullanıcı getirdiği bilinmiyor; karşılama ekranı ile Sign in with Apple arasındaki kayıp görünmez (oturum öncesi olay kuyrukta bekler,
oturum açılmazsa telefonda kalır, `telemetry/telemetry.ts:5,117`); paylaşım kartı ve "arada nasıl geçti" özeti sayılmıyor; giriş sınırı bir IP'ye
20 + 30 saniyede 1, mobil operatörün ortak adresinde (CGNAT, TR'de yaygın) viral bir anda ilk adımda 429 verir.

## Karar maddeleri
1. **"How did you hear about Next Call?" — isteğe bağlı, tek dokunuş, hesaba bağlı ürün olayı.** Plan hazırlama ekranında (`onboarding/preparing`),
   plan hazır olunca "See my plan"ın üstünde tek satır soru ve sabit seçenekler (ilk görünümde değil: ekranın 20 kelimelik bütçesi,
   `word-budgets.json`, aynen kalır): TikTok, Instagram, YouTube, Reddit, X, App Store search,
   A friend, Other. Cevaplamamak serbest (atla düğmesi yok, "See my plan" her zaman açık; akışa yeni adım eklenmez, onboarding huni uzamaz).
   Değiştirilebilir; rapor hesabın son cevabını alır. Cevap `SOURCE_ANSWERED` olayıdır, alanı `channel` (`AcquisitionChannel`, kapalı enum).
   - **Neden profil alanı değil:** olay zaten silme, dışa aktarma, 90 gün saklama ve anahtarla durdurmaya bağlı (ADR-230 #7, #8); profil alanı
     göç, sözleşmede profil şekli ve süresiz saklama ister, pazarlama huni için 90 gün yeter (kohort 4. haftaya kadar).
   - **Anahtar kapalıysa soru gösterilmez** (ADR-230 #7'nin kararın sorusu kuralı: "kapattım ama gitti" olmasın).
   - Serbest metin yok: "Other" bir seçenek, yazı kutusu açmaz (V3).
2. **Yeni ürün olayları (hesaba bağlı, kuyrukla, V3):**
   - `STICKER_SHARED` (`kind`: `ShareKind` = WORKOUT, PR, STREAK, PROGRESS): paylaşım sayfası kartı iOS paylaşım sayfasına verdi. Paylaşımın
     nereye gittiği ve gerçekten gönderilip gönderilmediği bilinmez, sorulmaz.
   - `RECAP_ANSWERED`: "arada nasıl geçti" özeti gönderildi (ADR-278). Cevaplar taşınmaz (yön ve sayılar sağlık verisidir, V3).
   - `SOURCE_ANSWERED` (`channel`): #1.
3. **Oturum öncesi huni: anonim günlük sayım, kimliksiz.** Yeni açık uç `POST /v1/auth/steps` (oturum istemez; `/v1/auth/` altında, çünkü açık uç kuralı ve güvenlik zinciri yalnız orayı açık sayar, ikisi de değişmez). Telefon yalnız üç
   kilometre taşı gönderir (`AnonymousEventName`): `WELCOME_VIEWED` (karşılama ekranı, kurulum başına bir kez), `SIGN_IN_STARTED` (Apple
   düğmesine ilk dokunuş, kurulum başına bir kez), `SIGN_IN_FINISHED` (`outcome`: SUCCESS, CANCELLED, FAILED, OFFLINE, RATE_LIMITED; her
   deneme). Sunucu satır tutmaz, **sayaç** tutar: `telemetry.anonymous_count (day, app_version, name, outcome, count)`; gün sunucunun UTC
   günüdür (telefonun saati alınmaz), hesap, cihaz kimliği, IP, iOS sürümü yok. Bir gövde bir kişiye bağlanamaz, çünkü kaydedilen yalnız bir sayıdır.
   - **"Kurulum başına bir kez"** telefonda bir bayrakla (`kv`): bayrak cihazdan çıkmaz, bir kimlik değildir, gönderilmez. Böylece sayılar kurulum
     sayısına yaklaşır: karşılamayı gören → düğmeye basan → giriş başarılı oranları okunur. Oturum kapanınca bayrak gider (ADR-230'un telefon
     ayarları kuralı); çıkış yapıp tekrar giren bir kez daha sayılır, bu kabul edilen küçük şişme.
   - **Neden kurulum kimliği değil:** ADR-230 #2'nin üç gerekçesi aynen (Device ID beyanı, silinemezlik, birleştirilemezlik). Kişi başı huni
     gerekmiyor; oranlar sayaçtan çıkar. Kuyruk yok: gönderilemeyen sayım düşer (sayı yaklaşıktır; karşılama ekranı çevrimdışı nadirdir).
   - Gönderimden önce anahtar okunur: oturum öncesi Ayarlar görünmez, varsayılan açıktır (ADR-230 #7); çıkış yapan kişi kapatmışsa ve tekrar
     girmeden önce sayılırsa, anahtar o sırada zaten varsayılana dönmüştür (`forget`). Hukuki dayanak meşru menfaat; kişisel veri yoktur
     (sayaç) `[doğrulanmadı: ePrivacy 5(3) ve telefondaki bayrak — ADR-230 #7'nin CNIL kitle ölçümü ölçütü; hukukçu görüşü değildir]`.
   - **Kötüye kullanım:** bir betik sayıları şişirebilir; adres başına hız sınırı (`ANONYMOUS_TELEMETRY`, `ADDRESS`) ve toplu gönderim en çok 3
     olay; bir gün en çok `anonymous-versions-per-day` (20) sürümü ayrı tutar, ötesi "other" sayılır (açık uç tabloyu sınırsız büyütemez). Sayılar karar verdirmez, eğilim okutur; şişirme raporu bozar ama kimseye zarar vermez.
   - Hesaba bağlı `ONBOARDING_STEP WELCOME` aynen kalır (oturum açanın ilk adımı); iki tablo ayrı okunur, toplanmaz.
4. **Giriş hız sınırı:** `sign-in` 20 + 30 sn'de 1'den **60 + 2 sn'de 1**'e (dakikada 30 sürekli, saatte ~1.800) adres başına. Gerekçe:
   (a) CGNAT'ta bir operatör adresinin arkasında yüzlerce abone olabilir; viral bir saatte TR'de binlerce kurulum birkaç düzine adresten
   gelebilir; (b) sınır bir maliyeti korumaz: giriş geçerli bir Apple kimlik jetonu ister, betik hesap açamaz, doğrulama önbellekli anahtarla ucuzdur;
   sınır yalnız döngüyü durdurur; (c) bellek sınırı (`max-address-keys` 10.000) değişmez. Aynı değer anonim sayım grubu için. Test: üretim
   yapılandırmasının bir adrese bir dakikada en az 60 + 30 girişe izin verdiği (`SignInRateLimitTests`).
5. **Rapor (`deploy/product-report.sql`):** iki yeni bölüm. `sources`: son `recent_days` içinde kanal başına cevap veren hesap, onboarding bitiren,
   ilk gerçek kararı alan, paywall gören, şu an deneme ya da ücretli; 5'ten küçük kanal "under 5", toplam satırı yok (ADR-081 Ek 1).
   `before_sign_in`: son `recent_days` günün sayaç toplamı (ad ve sonuç); 5'ten küçük hücre boş. Kişi yok, kimlik yok.
6. **RevenueCat (KAPALI, Levent):** kurulu `react-native-purchases` 10.11.0'da (`dist/purchases.d.ts`) `setAttributes({[key]: string|null})`
   ve `enableAdServicesAttributionTokenCollection()` var (K6: dosyada doğrulandı). Açılırsa: SDK yalnız paywall'da kurulur (ADR-056 #3 aynen),
   kurulduğu anda kanal `acquisition_channel` özniteliği olarak ve AdServices jetonu toplama açılır; paywall'ı açmayan kişi RevenueCat'e yine hiçbir
   şey göndermez. `data/parameters/telemetry.json` › `storeAttribution: false`. Açmadan önce: politika "recipients" bölümüne RevenueCat'in
   kanal cevabını ve Apple Search Ads atıf jetonunu aldığı cümlesi, envanterin RevenueCat satırı, App Privacy'de değişiklik yok (izleme değil,
   aynı alıcı) `[doğrulanmadı: AdServices jetonunun App Privacy'de "Identifiers" sayılıp sayılmadığı — Apple belgesinde okunmalı]`.
   Kendi raporumuz kanala göre ücretliyi zaten verir (#5, birinci taraf); RevenueCat paneli yalnız kolaylık.
7. **Kampanya bağlantıları:** kanal başına App Store kampanya bağlantısı (`pt` sağlayıcı, `ct` kampanya) ve kitle başına Custom Product Page,
   ASC App Analytics'te okunur (kodsuz, kimliksiz). Nasıl kurulduğu `docs/magaza/kampanya-baglantilari.md`; sır yok.

## Apple App Privacy etkisi
Değişmez: `SOURCE_ANSWERED`, `STICKER_SHARED`, `RECAP_ANSWERED` "Usage Data › Product Interaction" (Analytics, kimliğe bağlı) altında zaten
beyanlı. Anonim sayım kişisel veri değildir (birleştirilmiş sayaç); Apple'ın "collect" tanımına girse bile aynı tür beyanlıdır.

## Alternatifler
- **Profil alanı (`profile.acquisition_channel`):** süresiz, göç ve sözleşme şekli; seçilmedi (#1).
- **Sorunun akışta ayrı adımı:** onboarding'e bir ekran daha; kayıp ölçmeye çalıştığımız huniyi uzatır. Seçilmedi.
- **Sorunun oturumdan önce:** cevap hesaba bağlanamaz, ücretliye kadar izlenemez. Seçilmedi.
- **Anonim kurulum kimliği:** ADR-230 #2 ile reddedildi; sayaç yeter.
- **Üçüncü taraf atıf (AppsFlyer, Adjust, Branch):** V2, ATT, maliyet; bugünkü ölçekte kampanya bağlantısı + kendi sorumuz yeter.

## Sonuçlar
- Pozitif: kanal → onboarding → karar → ücretli bir tabloda; oturum öncesi kayıp oranı görünür; viral anda giriş hatası olasılığı düşer.
- Negatif: cevap öz beyandır (yanlış hatırlama, "Other"); anonim sayıyı betik şişirebilir; yeni derleme ister (1.0.3).
- Kendi hesaplarımız sayılara girer (ADR-230 ile aynı).

## Testler (kabul ↔ test)
- Sözleşme: yeni alanlar kapalı enum (`TelemetryContractTests`), anonim olayda zaman, kimlik ve sürüm dışı alan yok.
- Sunucu: anonim uç oturumsuz kabul eder, sayacı artırır, aynı gün aynı anahtar tek satır; bilinmeyen ad 400; adres başına sınır (`TelemetryApiTests`,
  `AnonymousCountTests`); yeni sütunlar dışa aktarımda.
- Hız sınırı: `SignInRateLimitTests` (üretim değeri bir dakikada 90 girişe izin verir, sınırsız değildir).
- Rapor: `ProductReportTests` (kanal kırılımı, küçük kanal gizli, sayaç bölümü).
- Mobil: soru anahtar kapalıyken görünmez, dokunuş `SOURCE_ANSWERED` sayar; anonim gönderim kurulum başına bir kez ve anahtar kapalıyken hiç;
  giriş sonucu eşlemesi; paylaşım ve özet olayları; RevenueCat öznitelikleri parametre kapalıyken çağrılmaz.
- Envanter: `tools/test_veri_envanteri.py` yeni tabloyu ve politika cümlesini bağlar.

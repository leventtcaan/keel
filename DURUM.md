---
guncelleme: 2026-12-29
---
# DURUM

> Oturum başında ilk okunan dosya (skill `oturum-baslat`). Oturum sonunda güncellenir (skill `oturum-kapat`).

## ▶ 1.0.4 YAYINDA + YÖN DEĞİŞİKLİĞİ (28 Ara — Levent: "piyasa ne istiyorsa onu yapmamız lazım")
**1.0.4 (derleme 40) MAĞAZADA, 29 Ara 08:17** (etiket `app/1.0.4-40`). Yalnız mağaza metni: ad
"Next Call: Gym Log & Macros", TR "Next Call: Antrenman Programı" (ADR-080 Ek 3, K-1579, #1275, #1276). Arama sırası 19 Ocak 2027 günü tabanla karşılaştırılır.
#1255 (duvar web sayfası) bekletiliyor: Duvar kalkıyor (ADR-286 #4), bu PR kapanacak.
**Reklam geri (Levent, 29 Ara; ADR-286 Ek 1):** AdMob hesabı açıldı, Google doğruluyor; kod main'de ve **kapalı** (#1369, K-1554; #1253 kapandı).
Metinler ve "izleme" cevabı onaylandı (11. tur). Açmak için kalan: AdMob doğrulaması, açma PR'ı, reklamlı sürümden önce metinlerin ve onay mesajının yayını. Yeni bağımlılık: her kopyada `npm ci` gerekir. 1.0.4 yayınlanınca
AdMob'da uygulama doğrulanır (kayıt `donus/ADMOB.md`). **18+ onayı** herkese (K-1588).
**Yön:** rakip ürün, tutan video, mağaza ve kendi envanterimiz incelendi; çıktı depo dışında (`side-session-notes/local_db405007…/donus/`: URUN, BIZIM, VIDEO,
REKLAM, MAGAZA, OLCUM). **Levent dört kararı onayladı (28 Ara): ADR-286**, kartlar K-1580…K-1592. **Görsel yön seçildi (29 Ara):
Demir, telefonun temasını izler (ADR-288, K-1580 bitti).** Yemek ölçümü eşiği geçti (arama 48/50, barkod 25/30; K-1581); canlıya yeni ürünler
3 Ocak 03:00 UTC indirmesiyle gelir, **ondan önce yemek duyurulmaz**. Sunucuda hesaptan önce plan (ADR-287) ve dambıl programı (ADR-289) hazır.
Süren: set tablosu (K-1585: #1283, #1284, sonra dinlenme çubuğu ve boş antrenman) · bench seçeneği ve aletsiz program (K-1583, K-1593).
**Yeni sürümün ön şartı:** girişten önce sağlık verisi gönderildiğini söyleyen gizlilik metni (Levent 29 Ara onayladı), plan ucunu çağıran sürüm
gönderilmeden önce yayınlanır; PR o güne kadar taslak kalır.
**K1 ONAYLANDI (Levent, 29 Ara):** #1283, #1284 (yeni ekran) ve #1279 (`FoodRegionTests` 2, `test_deploy.py` 1; onaydan önce birleşmişti).
**K1 ONAYLANDI (Levent, 29 Ara, 2. tur):** #1285, #1286, #1289 (öğe sınırlarının yükselmesi dahil), #1300, birleşmiş #1290, #1291, #1294-#1302 gövdelerindeki listeler. Ayrıca:
benchli kitin 8 hareketi · aletsiz kit, barfiks demiri sorulmaz · gizlilik cümlesinin düzeltilmişi (#1292; yeni sürüm gönderilmeden önce birleşir, şimdi değil).
**K1 ONAYLANDI (Levent, 29 Ara, 3. tur):** #1307, #1303 (27 test yeni beklentiye; 7'si kalkan bloklarla K-1591'de silinir), #1314, #1315 (Progress; simülatörde
gezilip kareleri görülmeden birleşmez).
**İkon seçildi (Levent, 29 Ara):** A · Harf, turuncu zeminde siyah "n."; sonraki sürümle çıkar.
**K1 ONAYLANDI (Levent, 29 Ara, 4. tur):** #1316 (bitiş ekranı, 6 beklenti; tekrar eden eski kutular kalkar) · yerini yenisi alan eski Today, Progress, `app/call`, `app/check-in`
testleriyle silinir (K-1591); hâlâ geçerli testler önce yeni ekrana taşınır.
**K1 ve ürün ONAYLANDI (Levent, 29 Ara, 5. tur):** #1321 (ikon; `brand-mark`, `app-config`) · kullanılmayan parçalar testleriyle silinir: `SetTable` 2, `CountUp` 1,
`weighIn/step` 3 test; `RangeText`, `StepsCall`, `stepsAccess`; koçun günlük yürüyüş hatırlatması, `handedSets`, `weighIn/handoff` (akşam yürüyüşü hatırlatması kalır) ·
eski `share` ekranı iki test dosyasıyla silinir · çok büyük yazı boyutunda ekran başlıklarının büyüme sınırı düşer · teklif sayfasının altındaki boşluk kalkar ·
`consent.health_data` yeni sözcüklere geçer (başlık "Your health data, for your plan", düğme 6. turda "Continue" kaldı; kapsam aynı, eski izin geçerli, yeniden sorulmaz) ·
iPhone adım sayacının ayrı izni kalkar, adım yalnız Apple Health üzerinden gelir.
**K1 ve ürün ONAYLANDI (Levent, 29 Ara, 6. tur):** #1337 (`text-scale` 2 test; ekran başlığı en çok 1,25 kat büyür) ve #1339 (`paywall-v2` 1 test; alttaki boşluk kalkar), kareleri
görülünce birleşir · izin düğmesi "Continue" kalır (5. turdaki "I agree" geri alındı: ADR-083, ADR-150 #1) · `consent.health_data` amaç cümlesi "whether the weekly updates work" /
"haftalık güncellemelerin işe yarayıp yaramadığını" · kaldırılan ağırlık her yerde aynı yuvarlanır (#1349; lb beklentisi 9.435 yerine 9.436) · internetsizken okunamayan kilo için "No weight yet" denmez
(`today-numbers`, `today-rules`).
**K1 ONAYLANDI (Levent, 29 Ara, 7. tur):** #1353 (`non-text-contrast` 1 test; biten hareket yeşil) · #1359 (`edit-program-screen` 4, `train-screen` 1 test; "moves" yerine "exercises").
**ONAYLANDI (Levent, 30 Ara, 8. tur):** mağaza kareleri (EN lb, EN kg, TR; yeni sürümle yüklenir, şimdi değil) · #1363 (`bold-text` 1 testin yazı boyutu ayarı, beklenti aynı) ·
`stall_window` sıfır değişimde "Your weight has not changed in 3 weeks" der (`call-changes` 1 beklenti) · #1339 kareleri için yerel `.env`'e örnek fiyat ayarı (yalnız simülatör).
**ONAYLANDI (Levent, 30 Ara, 9. tur):** yeni sürümün mağaza metni, inceleme notu ve abonelik açıklaması · #1292'deki 38 hukuk metni değişikliği (`test_veri_envanteri.py` 2 sözcük;
gönderimden hemen önce birleşir) ve sitedeki eski sözcükler · canlı sayfadaki dört hata ayrı PR ile şimdi düzelir · sağlık izni geri çekilince boy, cinsiyet, doğum yılı ve hareket düzeyi de
silinir (1.0.4 takılıyorsa Levent'e dönülür) · şartlar ya da politika değişince uygulamada bir kez tek satır bilgi · yaş anketinde User-Generated Content ve Social Media yeni sürümle "No".
Mağazaya gönderim ayrı onay ister.
**ONAYLANDI (Levent, 30 Ara, 10. tur):** sağlık izni geri çekilince boy, cinsiyet, doğum yılı ve aktivite silinir: yeni sürümde hemen, 1.0.4 ve öncesinde hesap yeni sürümle ilk
açıldığında (politika bunu yazar) · #1292 gönderimden önce yayınlanır, mevcut üyeler için 14 gün sonra geçerli olur · Instagram'daki eski Vaka 2–6 kopyaları silinir · gizlilik,
koşullar ve sağlık bildiriminin Türkçesi hazırlanır (yayından önce metni Levent görür). TestFlight derlemesi profil silme işi `main`'e girince başlar.
**ONAYLANDI (Levent, 30 Ara, 11. tur):** Türkçe gizlilik, koşullar ve sağlık bildirimi bu haliyle (#1374; fark olursa İngilizce metin esas, hukukçu okumadı; #1292 ile
birlikte, gönderimden hemen önce yayınlanır) · sağlık izni metni sürüm 9'da kalır · reklam metinleri (yalnız reklamlı sürüm gönderilmeden önce yayınlanır) · Apple'ın "izleme"
sorusuna "Hayır" (ADR-283) · Avrupa onay formunda tek ortak Google, "meşru menfaat" varsayılanı kapalı. Mağazaya gönderim yine ayrı onay ister.
**K1 ve metin ONAYLANDI (Levent, 30 Ara, 12. tur):** #1376 (reklamı açan taslak PR): Türkçe politikadaki reklam cümleleri ("hangi reklamların gösterildiğini, hangilerine
dokunulduğunu" düzeltmesiyle) · `ad-build.test.ts` depoda reklamı "açık" bekler · `test_veri_envanteri.py` "There is no analytics service in the app" arar. Yalnız reklamlı sürümle birleşir.
**1.1.0 GÖNDERİMİ (Levent, 31 Ara):** telefon denemesi beklenmez, sürüm en hızlı şekilde ve reklam açık çıkar. Expo'nun aylık iOS derleme hakkı 1 Ocak 03:00'te
yenilenir (plan yükseltmek para kararıdır, Levent'te). O gece sıra: hukuk ve reklam PR'ları (#1374, #1292, #1376) `main`'e · AdMob onay mesajı yayında ·
`cd apps/mobile && npx eas-cli build -p ios --profile production --auto-submit --non-interactive` · App Privacy ve yaş anketi · incelemeye gönderim.
AdMob uygulama doğrulaması gönderimi bekletmez; reklam, Google onaylayınca dolar [doğrulanmadı]. Reklam açık paket gönderimden önce simülatörde denenir.
Yayın türü: Apple onaylayınca kendiliğinden (Levent, 31 Ara). Mağaza taslağı App Store Connect'te dolu; App Privacy'nin
reklamlı cevapları (7 yeni tür + Product Interaction, izleme "Hayır") ONAYLANDI (Levent, 31 Ara); taslak tutulmadığı için gizlilik metni yayınlandıktan sonra girilip yayınlanır.
**1.1.0, son hal (31 Ara 11:45):** #1376 `main`'de (`3eb9bd09`, CI yeşil), #1292 kapandı. Hukuk metinleri canlı: 31 Aralık 2026 tarihli, mevcut üyeler için
14 Ocak 2027. Reklam 14 Ocak'ta başlar (ADR-283 Ek 1); tarihler artık değişmez. Kalan: App Privacy yayını · AdMob onay mesajı (gönderim günü) · derleme · gönderim.
İki aboneliğin yeni açıklaması (en-US, tr) taslakta; 1.1.0 ile birlikte incelemeye eklenir, yoksa canlıya çıkmaz.
Derleme iki yoldan: `store` ortamında `EXPO_TOKEN` varsa `gh workflow run store-build.yml --ref main` (#1380), yoksa 1 Ocak 03:00'ten sonra Expo.
**K1 (gevşetmeyen):** #1275 (yeni ad ve sürüm numarası; ad Levent onaylı).

## ▶ ORTAMLAR VE SUNUCU (25 Ara — ADR-285; Levent: "dev, qa, prod var mı?")
**Artık:** Mac → CI → hazırlık (`https://staging.keel-beta.duckdns.org`, aynı VPS, sentetik veri) → canlı. `main`'e giren backend/data/deploy değişikliği önce
hazırlıkta çalışır, duman testini geçerse **aynı imaj** canlıya terfi eder; canlı yanlış cevap verirse imaj ve dosyalar kendiliğinden geri döner.
**Birleşti:** #1268, #1270, #1272 (hazırlık, terfi, izleme, tarama, SSH, takas) · #1269 npm kritik · #1273 Spring Boot 4.1.4 (14 uyarı, 5 kritik) ·
#1274 dağıtımda istek beklemesi. GitHub: sır taraması + CodeQL açık, `production` ortamı yalnız `main`; `app/1.0.x-NN` etiketleri.
**Haber verme:** içeriden `check.sh` → Mac bildirimi (çalışıyor). **Dışarıdan zayıf:** `watch.yml` 15 dakikaya kurulu ama GitHub ilk 13 saatte yalnız 2 kez
koşturdu; kesinti saatlerce fark edilmeyebilir (ADR-285 Ek 3). Çözüm ücretsiz bir dış izleme hesabı (Levent).
**Yeniden başlatıldı (26 Ara 02:45 UTC, Levent onayı):** çekirdek 6.8.0-155, kesinti 44 sn, bütün siteler ve 7 hesap yerinde, durum raporu boş.
**Levent'i bekler:** (1) dış izleme hesabı (yalnız `/health` adresi verilir) · (2) geri yükleme provası (K-1574: betik düzeldi,
`deploy/restore-drill.sh`, yedek anahtarını Mac'te kullanır) · (3) yedek anahtarının çevrimdışı kopyası var mı · (4) `getlure.xyz` 4 Tem 2027'de biter, otomatik
yenileme kapalı · (5) hazırlıkta elle gezmek istersen Apple'da `dev.leventtcaan.keel.staging` kimliği.
**K1 (gevşetmeyen, toplu onaya):** #1268, #1270, #1274 (`test_deploy.py`, `RateLimitConfigTests`: güvenilen ağ, dağıtım komutları, Caddyfile bloğu).
**Bilinen sınır:** hazırlık aynı makinede (makine düşerse ikisi de); duman testi giriş yapmış yolculuğu yürümez; 15 npm uyarısı Expo SDK yükseltmesini bekler;
`keel-main` klasörü 192 commit geride ve içinde commitlenmemiş değişiklik var (dokunulmadı).

## ▶ 1.0.3 İNCELEMEDE (24 Ara 04:31 — duvar + Salon, derleme 39, yayın ELLE; Levent'in sohbetteki onayıyla agent gönderdi)
**App Store Connect:** 1.0.3 (39) WAITING_FOR_REVIEW (0c903543) · Ocak etkinliği WAITING_FOR_REVIEW (c2873122, 1-31 Oca, görünüm 26 Ara) · editör
başvurusu gönderildi (14 Oca). Yaş anketi: User-Generated Content ve Social Media Evet, 18+ aynen. Release Levent'te.
**Duvar (ADR-282):** #1251, #1252. **Salon (ADR-284):** haftanın en çok selam alan üç satırı, herkesin satırları, antrenman sonu notu, "Bu kişiyi
gösterme": #1261, #1263, #1265, #1266, #1267. Codex önce kişi sıralamasını eledi, sonra 7 bulgu; hepsi kapandı ya da gerekçeyle bırakıldı.
**Gezi:** 1.0.3 baştan sona, 21 + 4 bulgu kapandı (#1256-#1260); Salon ayrıca gezildi.
**Görünürlük:** #1244, #1240, #1246, #1262 birleşti, site canlı (site haritası, paylaşım görseli, uygulama bandı). #1238 geri alındı (#1264, süzülmüş puan,
Apple yasağı).
**1.0.3 mağazaya çıkınca:** #1255 (duvar web sayfası) birleşir · özel ürün sayfaları (yeni anahtar kelimelerle) · panoda deneylerin saati başlar.
**Levent'i bekler:** TestFlight'ta gerçek telefonda bir antrenman, sonra Release · AdMob #1253 (hesap, kimlikler, gizlilik metni) · Google Search Console'a
site haritası · Çin için iki beyan (31 Oca 2027; gerekmiyorsa Çin satıştan çıkar).
**K1 (gevşetmeyen, toplu onaya):** #1251, #1254, #1256-#1258, #1261, #1263, #1265, #1266, #1240, #1244, #1246 gövdelerinde.
**Ölçüm:** depo dışı pano, her sabah zamanlanmış görev; beşten küçük grup gizli. Kaldırma ölçütleri ADR-282 ve ADR-284'te.
**Açık küçük:** "Bu hafta"nın gün ayrıntısı eklenen ağırlığı artısız yazar · Salon'un kaldırma ölçütünün sorgusu yazılmadı · en büyük yazı boyutu ve
VoiceOver gerçek telefonda denenmedi.

## ▶ PAZARLAMA ÖNCESİ GÜVEN CİLASI (16 Ara gece — denetim maddeleri 7, 15, 17, 18; agent, Levent uyurken)
**Birleşti:** #1237 K-1541 seri dili yok: "doesn't end your run", "forgiven week used", "spare week" (TR "sayılmayan", "yedek hafta") yerine
"off week taken in stride" / "aksak hafta sorun olmadı"; EN+TR U7 kapısı (`forbidden-phrases`), ADR-078 Ek 4. Sayaç "{onTrack} of {counted}" aynen.
**Auto-merge'de:** #1239 K-1543 Ayarlar › Abonelik › "Redeem code" (RevenueCat `presentCodeRedemptionSheet`, kurulu 10.11.0'da doğrulandı), ADR-057 Ek 1.
ASC'de teklif kodlarını oluşturmak Levent'te (para).
**Levent'i bekler:** #1238 K-1542 puan isteği "Helped" denen haftalık kararda da (ADR-095 Ek 1 ÖNERİ; 28 Kas'ta B seçilmemişti, gerekçesini
karşılayan dar an). Auto-merge kapalı; "evet" → `gh pr merge 1238 --auto --squash` (backlog çakışırsa iki kartı da tut).
**Paylaşım (ikinci dalga):** #1245 K-1544 birleşti: her çıkartmada "App Store" satırı, paylaşım sayfasında uygulamanın App Store adresi
(ADR-076 Ek 1). **Levent'i bekler:** #1246 K-1545 "Bu haftanın kararı" kartı (ADR-076 Ek 2 ÖNERİ; #1 "karar paylaşılmaz" senin kararın):
yalnız antrenman/uyum kararları, güvenlik/kalori/yön asla, gerekçe yalnız plan/seans sayısı; ShareKind CALL sunucuyla, auto-merge kapalı.
**K1 (gevşetmeyen, toplu onaya):** #1246'da share-screen "yalnız gereken okunur" beklentisine /v1/decisions/current. #1237'de today-screen/çıkartma metin beklentileri yeni metne, EN kural listesi testi U4+U6 → U4+U6+U7.
**Madde 18 kapanmadı, gerek yok:** SCOFF ekranı ve vücut projeksiyonu silinmiş (K-1277, ADR-098; `navigation/tabs.ts` RETIRED), "6 kg (one stone)"
hiçbir kullanıcıya görünmüyor; `projection.scoff`/`projection.support` ölü metin. Projeksiyon geri gelirse: q3 birim tercihine göre (lb), TR yeme
bozukluğu destek kaynağı ancak birincil kaynaktan doğrulanmış resmî bir hatla (bu gece eklenmedi: ekran yok, sağlık metni Levent'te).
**Not:** yerel `npm run check` makine yükünde (load 13-30) 5 sn zaman aşımlarıyla kırmızı; tek tek koşunca ve CI'da yeşil.

## ▶ 1.0.2 YATIRIMCI HAZIRLIĞI (3 Ara 12:56 — TestFlight derleme 33, açıklar kapandı; 1.0.1 App Review'da)
**Birleşenler:** salon düzeltmeleri ADR-240..245 · ürün çekirdeği ADR-250..256 (ilk karar erken, protein öncelikli yemek, karar defteri, hafta ortası okuma, "3 of 4 signals", yürüyüş haritası kırpıldı, mağaza metni, kuzey yıldızı) · ölü kod silindi (#1153 #1156 #1163) · yatırımcı cilası ADR-260 (#1154–#1165) · ücretsiz hak hatası #1142 · **1.0.2 açıkları ADR-270..275 (#1170–#1176):** yemek özeti tek yapı + tek hedef kapısı, "Not counted" adımda Health/Hareket çağrısı, abone sayfasında plan adı + liste fiyatı, güvenin anlamı + grafik tarih ekseni, Codex P2'leri, look kalıntıları silindi + sağlık metni 7 (kapsanan eski metne evet alınır). Sonuç: `…/1.0.2/aciklar/SONUC.md`.
**Demo:** `side-session-notes/local_db405007…/1.0.2/son-cila/SONUC.md` (telefonda adım adım; onboarding'de "Under a year" ya da üstü seç) · yatırımcı paketi `…/yatirimci/` (SUNUM, DEMO, SORULAR, METRIKLER, OZET; repoya girmez).
**Açık:** gizlilik politikası (`docs/yasal/site/privacy.md`) ve App Store beyanları hâlâ "look"u anıyor (Levent, metin hukuku, ADR-275 #5) · #1093 (ADR-221) açık ve çakışmalı; arka plan sayacının izni bu turda kapandı (ADR-271 #4) · Levent: Güray kurallarının yazılı kullanım hakkı (SORULAR #15), istenen yatırım (#20) · K1 ONAYLANDI (Levent, 3 Ara: "testlere toplu onay veriyorum"): ADR-260 ve önceki ADR'lerin test beklentisi değişiklikleri. Açıklar ayrı ajanda. Apple uyarısı ITMS-90725: Nisan 2027'den itibaren iOS 27 SDK / Xcode 27 ile derleme şart (EAS imajı güncellenecek).

## ▶ 1.0.1 İNCELEMEDE (30 Kas 09:08Z, WAITING_FOR_REVIEW — derleme 15, 21 yeni görsel üç yerelde; Levent isteyince agent gönderdi)
**Yapıldı:** derleme 15 1.0.1'e bağlı; `docs/magaza/screenshots/1.0.1/{en-us,en-gb,tr}` (#985 son hâl) ASC'ye yüklendi; reviewSubmission d478a6dc gönderildi.
**Sıradaki:** App Review'u bekle (günlerce sürerse Contact Us); onaylanınca Release Levent'te; sonra K-1294 (iptal tutma mesajı).
**Gece birleşenler (#894–#982, ~60 PR):** Bu hafta yeniden (kahraman karar kartı, tek tartı kapısı, tek satır yedi gün, ilk hafta hâli, tarihli ilk karar) ·
hedef değişince plan döner (#927) · kendi günlük hedefin (#933/#934) · bildirim sistemi (#923/#928/#931/#935) · "Foods you avoid" kalktı (#926) ·
yemek: Türkçe adlar + iyelik eki, porsiyon sözcükleri, tek miktar kontrolü, çevrimdışı ve en büyük metin (#936–#963) · uygulama çapında yazı ölçeği
tavanı 2x (#948) · onboarding yalnız verilen cevabı sayar, profil/cinsiyet Ayarlar'dan düzelir, tartı geçmişi düzelt/sil (#962–#969) · Gelişim
gelişimle açılır (#976, ADR-160) · Ayarlar 8 bölüm EN/TR açık/koyu gezildi (#978/#979) · deneme "Free trial until" (#981) · izin metinlerinden
emekli öğün fotoğrafı çıktı (#971) · mağaza görselleri son düzenden (#973/#974). Kararlar: ADR-110, 140, 150, 160, ADR-100 Ek 4–8, ADR-101 Ek 1–2, ADR-098 Ek 1.
**Bilerek değişmeyen:** rıza düğmesi "Continue" (ADR-083: 1.0 bu ekranda 5.1.1(iv) ile reddedildi, Apple "Continue" istiyor).
**K1 ONAYLANDI (Levent, 30 Kas: "testlere toplu onay veriyorum"):** gecenin ADR'den doğan test beklentisi değişikliklerinin hepsi. **XS** Size seçeneği eklendi (gh GraphQL, mevcut değerler korundu), `sync_backlog --apply` koşuldu.
**Levent'e soru (kalan):** (1) [kapandı] K1 toplu onay: gece ADR'den doğan, hiçbiri gevşetmeyen test beklentisi değişiklikleri (liste: side-session-notes `local_db405007…/gezinti/SONUC.md`,
`son-cila/SONUC.md`, `yemek-gezinti/SONUC.md`, `bu-hafta/KARAR.md`). (2) [kapandı, Levent 30 Kas: "İngilizce kalsın"] Terms/Privacy bağlantı adı TR'de İngilizce (belgeler İngilizce; `tr-intentionally-english.json`).
(3) GitHub Project "Size" alanına XS seçeneği ekle (`sync_backlog.py` bu yüzden issue açamıyor).
**Açık teknik:** tutarsız backend testleri `RevenueCatRefreshTests.anAnswerOlderThan…` (antrenman günleri oturumunda) ve `ConsistencyApiTests.theBlockTheNextCall…`.

## ▶ YEMEK ARAMASI (30 Kas gece — K-1287 ÜRETİMDE: Türkçe "bal" → Bal; tr isabet@1 30 → 50/50, en genel gıda 12 → 45/52)
**Birleşti ve dağıtıldı:** #936 (çok dilli adlar, 152 gıda, V69 `nutrition.food_name`, adların en iyisiyle puan, yanıt adı cihaz dilinde, marka kuralı), #930/#932 (başka ülkenin
ürünü sonda), #918 (yazım hatası), #901 (değerlendirme aracı). #937 (puanlayıcı Türkçe kelime sonu + ilk kimlik dökümü) otomatik birleşmede.
**Simülatör karesi:** `prototip/gorsel-yon/k1287/bal-tr-sonra.png` (Türkçe arayüz, üretimin gerçek sırası). **Sıradaki:** K-1326 (iyelik eki "Çiçek Balı", ~600 ad, İngiliz eş
adları, balın Türk porsiyonu), sonra K-1288 (OFF bütün ülkeler), K-1289 (ODbL dosyaları).

## (önceki) ▶ YEMEK ARAMASI (30 Kas gece — ADR-100 KABUL; sıradaki K-1287 Türkçe adlar; ayrı oturum)
**Neden:** Levent: "bal" bal getirmedi, "Balsamic" getirdi. Üretimde 2.098.991 satır; 13.657 genel gıdanın hepsi İngilizce adlı, Türkçe ad yalnız 2.848 OFF ürünü + 57 yemekte,
İngiltere 0 satır. Değerlendirme seti (50 TR + 52 EN) ve araç `./gradlew foodSearchEval` (üretim tablosu, salt okuma, SSH) **#901 birleşti** (K-1285).
**Taban:** tr isabet@1 28/50, @3 34, Türkçe ad @1 25; en @1 50/52, genel gıda @1 12/52.
**#918 (K-1286, otomatik birleşmede):** genel gıdaların kullandığı kelimeye yazım hatası aranmaz ("pide" artık "Pie" değil); tr @1 29, @3 36, gerileme yok. Marka kuralı
denendi, tek başına USDA'nın zayıf genel sırasını açtı ("milk" → "Milk, sheep, fluid"), K-1287'ye taşındı (ADR-100 Ek 1).
**Levent (30 Kas, ADR-100 Ek 4):** ülke paketi ve reklamla talep testi kalktı; **dil** (en her yer + tr) adları, **ülke** ürünleri belirler; OFF bütün ülkeler (K-1288).
K-1325 birleşti (#930, #932): başka ülkenin ürünü kullanıcının ülkesinin yiyeceklerinden ve genel gıdalardan sonra. **Önceki (Ek 2):** adlar kendi sözlüğümüz; İngiltere → **ülke paketi standardı** (ulusal genel kaynak + OFF ülke alt kümesi + yerel ad sözlüğü +
ülke değerlendirme seti, pazarlama yalnız tamamlanmış ülke için); ODbL dosyaları sun; TürKomp yok. Eski öneri metni: genel gıdalara kendi sözlüğümüzle Türkçe ad + temiz İngilizce ad (Wikidata CC0 denetimi) · İngiltere OFF GB + CoFID 2021 (OGL v3.0) ·
ODbL: OFF dosyaları ücretsiz indirme · TürKomp yok. Kartlar K-1287 #898, K-1288 #899, K-1289 #900. K-1287 göçü V68 (V67 "uzak durduğun yiyecekler" oturumunun).
**Takip:** `ConsistencyApiTests.theBlockTheNextCallReadsIsThereEveryWeekAfterTheFirstCall` Pazar 21:30 UTC'de (İstanbul Pazartesi 00:30) kırıldı (#901 CI'ı); tartı haftası
İstanbul gece yarısından sonra boş dönüyor olabilir, gerçek hata olabilir, kart açılmadı.

## ▶ ABONELİK (30 Kas gece — ADR-101 KABUL, Levent otonom onay; ayrı oturum)
**Uygulandı:** ASC fiyatı 1 Ara 2026'dan iner (iki plan, 175 bölge): ABD $9.99/$39.99, UK £8.99/£34.99, TR ₺129,99/₺699,99, kalanlar eşitleme
(önce $12.99/$59.99, £12.99/£59.99, ₺699,99/₺2.999,99). Geri kazanma teklifleri kurulu (1 Ara 2026 - 31 Ara 2028, %50: yıllık ilk yıl peşin,
aylık ilk 3 ay). #909 birleşti (Ayarlar › Abonelik ücretlinin açtıklarını adıyla söyler, K-1291 #907). #894 paywall örneği kişinin verisi gibi
okunuyordu (K-1290 #893), otomatik birleşmede. Tek katman, reklam yok, lifetime koç kararına bağlı, koç kapalı.
**Açık:** K-1292 #908 ölçülen bakım kalorisi · K-1293 #916 uygulama içi geri kazanma teklifi · K-1294 #917 iptal ekranı tutma mesajı (1.0.1
onayından sonra Add for Review) · ASC abonelik açıklaması "Weekly calls and full tracking" yanıltıcı (kayıt ücretsiz), 1.0.2 ile düzelt.
**Numara çakışması:** başka oturumların K-1291 #903, K-1292 #912 ve bildirim "ADR-101"i birleşmeden önce yeniden numaralanmalı (koordinatöre bildirildi).
Ayrıntı ve ham araştırma: side-session-notes `local_92fcbd04…/abonelik/SONUC.md` (repo public, sayılar orada).

## ▶ DEVAM NOKTASI (30 Kas — ADR-110 günler + kendi hedefin, 1.0.1'e; Levent kararı)
**Birleşti:** #925 K-1312 Antrenman › This week: satırda gün + tarih ("Thu / 3") ve ilk hareketler, dokununca yerinde açılır, "Edit this day" düzenleyiciyi o gün açık açar.
**CI'da (auto-merge):** #933 K-1310 backend: PUT /v1/targets, DELETE /v1/targets/own/{field}, GET /v1/targets/daily; V67 `decision.target_change` + `own_target`; kendi kalori = planın sayısı, `plan_start` bugün; geri alma kişinin sayısını silmez; yön değişikliği (#927) defter satırı yazar.
#934 K-1311 mobil: Bu hafta'da "Targets … Edit", Ayarlar › You › Daily targets, BMR altı uyarısı (#933'e yığılı; o birleşince tabanı main olur, **o zaman auto-merge aç**).
**Levent kararları (30 Kas):** hedefte "senin sayın, motor devam" · BMR altı uyarıyla izin · günlerde A · hedeflerde B · hepsi 1.0.1.
**K1 (Levent onayı bekler, gevşetmeyen):** train-screen eski "Thu · Lower A"/"1 move" beklentileri yeni satıra · ContractTests tek kalori listesine 3 ad · AccountFixture bir kendi hedef doldurur.
**Sonra:** #933 + #934 birleşince üretime dağıtım (göç) + yeni 1.0.1 production derlemesi ([1.0.1 son adımlar] oturumu); sürüm notu cümlesi o oturuma gönderildi. Sim: keel-sim fixture.js'e üç uç eklendi (yedek `fixture.before-hedef-gunler.js`), önce/sonra paylaşılan not klasöründe `hedef-gunler/hedef-gunler-once-sonra.jpg`.

## (önceki) ▶ DEVAM NOKTASI (30 Kas gece — 1.0.1 derleme 14 BEKLİYOR: beş iş 1.0.1'e eklendi; Submit YOK)
**Derleme 13 ile Submit'e basılmaz.** Levent 30 Kas: "eksikler giderilmeden teslim etmeyelim". Derleme 14'ün kapısı (tek liste):
side-session-notes `local_92fcbd04…/DERLEME-14-KAPISI.md`. Bu oturumdan: #895 K-1284 (kendi programında ağırlıklar gün gün), #903 K-1291 ("Mutfak
tartısıyla" + "aralığı daraltır"), #912 K-1292 (koç kapalıyken Ayarlar'da Koç yok) auto-merge'de; #904 (Pazartesi CI testi, Levent K1 onayı) birleşti.
Başka oturumlardan: #894 paywall metni, #911 rutin çipleri (birleşti), bildirim sistemi B (ADR-101), hedef değişince yeni evre + önizleme (sunucu
dağıtımı gerekir), antrenman günleri + günlük hedef düzenleme, "Foods you avoid" kalkar (HEALTH_DATA v6). Hepsi birleşince: sunucu dağıtımı doğrulanır →
EAS production 14 → ASC 1.0.1'e bağla (13 çıkar) → Levent TestFlight 14 sıfır hesap → Submit (Levent).
**Takip:** `tools/sync_backlog.py` GitHub Project "Size" alanında XS seçeneği olmadığı için kart açmadan çıkıyor (Levent proje arayüzünde XS ekler);
K-1291 (#902), K-1292 (#905) elle açıldı. K-1290 numarası iki kartta (#893 paywall; benimki K-1291'e taşındı).

## (önceki) ▶ DEVAM NOKTASI (29 Kas gece — 1.0.1 SUBMIT'E HAZIR, derleme 13)
**ASC (ego lite ile denetlendi):** 1.0.1 Prepare for Submission, derleme **13** bağlı (main bed8e337: K-1283 belgeden program dahil). Üç yerel (en-US, en-GB, tr):
açıklama, anahtar kelime, promosyon, sürüm notu, destek adresi repoyla birebir; 7'şer ekran görüntüsü COMPLETE; ad/alt başlık doğru; gizlilik adresi üç yerelde
(en-GB, tr boştu, dolduruldu); inceleme notu birebir (belgeden program paragrafı dahil); yaş derecelendirmesi yeni iki soru (flört, konum paylaşımı) "yok" (17+ aynen);
yayın MANUAL (onaydan sonra Release Levent'te). **Levent:** TestFlight 13 sıfır hesapla 5 dk → Add for Review → Submit for Review.
**Karar bekleyen (Levent, 31 Oca 2027'ye kadar):** uygulama Çin anakarası dahil 175 bölgede; Çin için güvenlik değerlendirmesi + AIGC beyanı isteniyor (ASC uyarısı).
Seçenek: Çin'i satıştan çıkarmak ya da belgeleri hazırlamak.

## (önceki) ▶ DEVAM NOKTASI (29 Kas gece — K-1283 tek ekran PR'da (#890, otomatik birleşmede); sonra 1.0.1 production derlemesi)
**Birleşti:** #885 okuyucu · #886 Swift modülü (PDFKit + Vision) + seçici · #888 biçimler + Ek 2 · #889 tek ekranın modeli (alan başına okundu/çıkarıldı/eksik, kendi hareket addan).
**#890 (otomatik birleşmede):** Levent'in seçtiği B yönü (ADR-099 Ek 3, gün sekmeleri): şerit, gün çipleri, satırda set/min/maks, ▲▼, "Taşı", kendi hareket soruları,
not satırı "hareket olarak ekle", gün adı/haftanın günü/gün ekle-sil, hareket ekle. Bulunan hata: kendi hareketin clientId'si UUID değildi (düzeldi, test).
Bağımsız inceleme (Sonnet; Codex kotası dolu) 5 bulgu → hepsi düzeldi. #887 kapandı (iki adımlı eski ekran).
Simülatör (kendi simülatörüm keel-884) Levent'in PDF'iyle: 5 gün, 33 hareket, eksik yok; kaydedince 5 kendi hareket (UUID) + program gitti.
**K1 onaylı (Levent, 29 Kas):** `onboarding-flow.test.tsx` "Programını getir" 3 kart simgesi bekliyor (ADR-099 #5'ten, gevşetmeyen).
**Sıradaki:** #890 birleşince 1.0.1 için yeni production derlemesi (üst oturum alır; build 12'nin yerine, yerel modül ve foto izni metni değişti).

## (önceki) ▶ DEVAM NOKTASI (29 Kas gece — K-1283: okuyucu + yerel modül birleşti; tek ekran ADR-099 Ek 2 KABUL, uygulama sürüyor)
**Birleşti:** #885 okuyucu, #886 Swift modülü (PDFKit + Vision) + seçici. **Otomatik birleşmede:** #888 biçim genişletmesi + Ek 2.
**Bekletilen:** #887 iki adımlı ekran (Levent: "neden iki parça?" → tek ekran, alan başına okundu/çıkarıldı/eksik, eşleşmeyen ad kendi hareket).
Levent'in PDF'iyle simülatörde (kendi simülatörüm `keel-884`): 5 gün, 33 hareket okundu ve kaydedildi (eski akışla).
**Sıradaki:** `plan/oturum-promptlari/k1283-tek-ekran-devam.md`. Bitince 1.0.1 için yeni production derlemesi (build 12'nin yerine).

## (önceki) ▶ DEVAM NOKTASI (29 Kas gece — 1.0.1'e K-1283 eklendi; Submit bekler)
**Levent kararı → ADR-099 (KABUL):** programı belgeden içe aktarma 1.0.1'de: metinli PDF + fotoğraf/ekran görüntüsü, telefonda, LLM'siz; giriş onboarding + Antrenman.
Kart K-1283 #884 (ayrı oturum önerildi). Bitince yeni production derlemesi (build 12'nin yerine) ASC'ye bağlanır; ASC metinleri ve görseller hazır.
Levent'in örnek PDF'i repoya girmez (kişi adı, başkasının programı).

## (önceki) ▶ DEVAM NOKTASI (29 Kas akşam — 1.0.1 HAZIR: Levent telefonda bakar, sonra Submit)
**ASC (1.0.1, Prepare for Submission):** en-US + en-GB + tr yerelleri (metin, sürüm notu, 7'şer ekran görüntüsü 6.9"; eski 6.1" kareler taslaktan silindi),
inceleme notu `docs/magaza/1.0.1.md`, derleme **1.0.1 (12)** bağlı (main e56a285b; api.getlure.xyz; TestFlight dahili testte). App Privacy değişmedi (Health, Fitness,
User ID, Purchases, Product Interaction yeni durumu kapsıyor). Alt ajan bir kez yanlışlıkla "Add for Review"a bastı; ASC reddetti, gönderim yok (App Review
sayfasında doğrulandı). **Levent:** TestFlight'tan 12'yi kur, 5 dk (`docs/magaza/1.0.1.md` › Göndermeden önce cihazda gör), sonra Submit for Review.
**Bu turda birleşenler:** #878 #879 mağaza metni · #824 api alan adı · #881 K-1281 libre set kutusu · #883 K-1282 model kapalıyken koç yazı kutuları gizli ·
ekran görüntüleri `docs/magaza/screenshots/1.0.1/` (rakip kıyası + Codex/agy incelemesi + 6 tur).
**Açık/takip:** #770 onaylar (form görsel/döngüleri sunucu açar; 1.0.1 metni bunlara değinmiyor) · Türkçe arayüzde katalog yemek adları İngilizce ·
RevenueCat webhook adresi duckdns (çalışıyor) · ASC yaş derecelendirmesi yeni soruları (15 Oca 2027'ye kadar) · Turkcell'den api.getlure.xyz testi (Levent).

## (önceki) ▶ DEVAM NOKTASI (29 Kas öğleden sonra — K-1279 1.0.1 mağaza + derleme sürüyor)
**Birleşenler:** #878/#879 mağaza metni (tarif/salon iddiası çıktı, EN Türk yemeği vurgusu yok, en-GB + tr yereli, `docs/magaza/1.0.1.md` sürüm + inceleme notu) ·
#824 API `api.getlure.xyz` (Levent onayı; üretime dağıtıldı, iki adres de /health 200) · EAS production `EXPO_PUBLIC_API_URL=https://api.getlure.xyz` ·
#881 K-1281 libre 3 haneli yük set kutusunda kesiliyordu (395 lb → 39; tabular-nums + 0,7 em; 1.0'da da vardı) otomatik birleşmede.
**Ekran görüntüleri:** rakiplerin (10 uygulama) ilk 5 karesi + Codex/agy bağımsız incelemesi → sentez (1. kare "Not more data. / A weekly decision.", telefon %80
alttan taşar, koç girişi kadraj dışı, sıra karar → set → yemek → tek dokunuş/Türk yemekleri → plan kalır → güç → tartı sayacı; TR, en-US lb, en-GB kg).
Ham kareler `../keel-sim/.sim/shots/store-101c/` (fikstür store3-*; yedek fixture.js.before-store3.js). 4. tur (Sonnet yedeği) kusurlu; 5. tur Codex'te
(scratchpad ss-v4/BRIEF5.md). Levent onayından sonra `docs/magaza/screenshots/1.0.1/` repoya.
**Kalan:** set onayı → EAS production build + TestFlight → ASC (Levent girişi: yereller en-GB/tr, metinler, görseller, App Privacy yalnız adım+kilo+hareket,
inceleme notu) → Levent telefonda 5 dk → Submit (Levent). Takip: RevenueCat webhook adresi hâlâ duckdns (çalışıyor); Türkçe arayüzde katalog yemek adları İngilizce.

## (önceki) ▶ DEVAM NOKTASI (29 Kas gece — Evre 10 BİTTİ: K-1271…K-1278 birleşti; sıradaki dev build + gezinti, sonra K-1279)
**Birleşenler:** #872 bel (K-1272) · #870 ölü kod (K-1277) · #869 telefon adım sayacı, ölçüm yokken "Goal 10,000", ana ekran bütçesi 78 (K-1275) ·
#868 Yemek sekmesi (K-1273) · #871 Health yalnız adım+kilo, eski Apple Health onayı (1-draft) 2 için geçerli (`keel.consent.covers`), gizlilik
politikasında telefon sayacı (K-1271) · #873 "+" yok, kapılar Bu hafta'nın altında, kardiyo Plan/Bitti Antrenman'da, tek seans kuralı (K-1274) ·
#874 koç soru satırı (K-1276) · #877 tartı sayacı her hafta, `Decision.evidence` kanıt satırı, öğün hatırlatması öğünü açar (K-1278).
**Levent kararları (29 Kas):** K1 hepsi onaylı · eski Apple Health onayı geçerli · "Hedef" görünür (77 → 78) · plansız ek kardiyo şimdilik yok
(kardiyo karara bağlanınca ayrı kart).
**Gerekli:** yeni dev build (NSMotionUsageDescription, K-1275); sim fixture `evidence` ve `weighInWeek` döndürmüyor (K-1278 karesi yok).
**Takip (kart açılmadı):** `WeighInWeekApiTests`/`FirstWeeksApiTests` UTC gece yarısından sonraki ilk dakikada kırılıyor (gelecek saat → şimdi−66 sn,
önceki gün); `MealItems.tsx:91` eski tarifli öğünde /v1/recipes okuyor; `call.tsx` projeksiyon bloğu ve paywall `required` modu ulaşılamaz.
**Sıradaki:** yeni dev build → simülatörde yeni iskelet gezintisi (Levent) → K-1279 (mağaza görselleri son iskeletle).

## (önceki) ▶ DEVAM NOKTASI (29 Kas gece — Evre 10 uygulandı: 8 kart PR'da, 1'i birleşti; Levent'in toplu K1 onayı ve 3 kararı bekleniyor)
**PR'lar:** #872 K-1272 bel (BİRLEŞTİ) · #871 K-1271 Health yalnız adım+kilo · #868 K-1273 Yemek sekmesi · #869 K-1275 telefon adım sayacı (adımlar
`activity-days` ile motora gider, Health varsa tek kaynak; **yeni dev build gerekir**, NSMotionUsageDescription) · #870 K-1277 ölü kod (−4.008 satır) ·
#873 K-1274 "+" kalkar, kardiyo Plan/Bitti (#868 üstüne) · #874 K-1276 koç soru satırı (#873 üstüne) · #877 K-1278 tartı sayacı her hafta, kanıt satırı
(`Decision.evidence`, sözleşme), öğün hatırlatması öğünü açar (#873 üstüne).
**Bekleyen (Levent):** K1 toplu onayı (liste PR gövdelerinde ve not klasöründe `evre10/LEVENT-SORULAR.md`) · (1) APPLE_HEALTH rıza 1-draft → 2: mevcut
Health kullanıcılarının eşitlemesi yeniden onaya kadar durur; öneri sunucu 1-draft'ı geçerli saysın · (2) adım kutusunda görünür "Hedef" = ana ekran
bütçesi 77 → 78 · (3) plansız ek kardiyo kapısı (öneri: Antrenman'da küçük satır).
**Birleştirme sırası:** #871 → #869 (sonra privacy.md'ye hareket sensörü cümlesi) · #868 → #870 (food.tsx çakışması, rebase) → #873 → #874 / #877 (rebase).
**Sim:** önce/sonra kareleri `../keel-sim/.sim/shots/evre10/`; #877 çekilmedi (fixture `evidence`/`weighInWeek` döndürmüyor). Ortak `node_modules` eski
(expo-video, expo-haptics, react-native-maps, react-native-view-shot yok): yerel tam `npm run check` geçmez, doğrulama CI'da.
**Sıradaki:** Levent onayı → birleştirme sırası → yeni dev build ile simülatör gezintisi → K-1279.

## (önceki) ▶ DEVAM NOKTASI (29 Kas — Evre 10: iskelet ve veri dürüstlüğü, ADR-098 KABUL; 1.0.1 bunu bekliyor)
**Neden:** Levent bitmiş uygulamayı görmeden önce sordu: "+", alt bar ve kartlar aynı akışlara gidiyor, 30 dk kardiyo nereye gitti, Health yoksa adım?
Denetim (envanter + pazar + Codex + agy, Opus kodda doğruladı) → `plan/evre-10-iskelet.md`, ham raporlar not klasöründe `ia-denetim/`.
**Kritik bulgular:** yağ yakan **kadın** kalori düşürme kararı hiç alamıyor (bel/görünüm hiçbir ekrandan gelmiyor, 1.0'da da) · uyku ve aktif enerji
okunuyor ama karara girmiyor, izin metni giriyor diyor (5.1.1) · kardiyo kaydı yalnız tik · koçun hafta arası soruları bağlı değil · `/meal`'a 11+ kapı.
**Levent kararları → ADR-098:** A · Bu hafta · Antrenman · Yemek · Gelişim, "+" kalkar · bel isteğe bağlı · uyku/enerji okunmaz · hepsi 1.0.1.
**Kartlar:** K-1271 #859 (uyku/enerji + metinler) · K-1272 #860 (bel) · K-1273 #861 (Yemek sekmesi) · K-1274 #862 ("+" kalkar, tek seans seçici, kardiyo
tek akış; K-1273'e bağlı) · K-1275 #863 (telefon adım sayacı) · K-1276 #864 (koç soru satırı) · K-1277 #865 (ölü kod) · K-1278 #866 (günlük döngü) ·
K-1279 #867 (1.0.1 mağaza + derleme, hepsine bağlı). Bağımsız başlayanlar: K-1271, K-1272, K-1273, K-1275, K-1277.
**Bu oturumda birleşenler:** #854 paywall koçu yalnız sunucu modeli açıkken (K-1268) · #858 yeni ikon "A · Defter harfi" + açılış ekranı (ADR-097, K-1270).
**Birleşti:** #856 Geri düğmesi uygulamanın dilinde (K-1269, K1 Levent onaylı 29 Kas). **Bekleyen (Levent):** #770 onaylar (çakışma
çözüldü; ADR-091 Ek 8 BEKLİYOR, gerçek bakış) · #824 api.getlure.xyz (birleşince üretime dağıtır; derlemeden önce) · koç 1.0.1'de açılacak mı · ASC'de oturum.
**1.0.1 mağaza hazırlığı (K-1279'a):** araştırma not klasöründe `1.0.1-magaza/` (A ürün sayfası, B X/Reddit taktikleri; Türkiye mağazası en-GB + tr yereli
ister, arama yalnız ad/alt başlık/anahtar/kategori). store.en.json'da iki yanlış iddia: tarif kaydetme, salon ekipmanı. Ekran görüntüsü: 1. tur (Defter/
Petrol bant) ve 2. tur (D kenar notu / E panorama / F sakin) Levent'in içine sinmedi, iskelet değişince yeniden; düzenek `docs/magaza/screenshots/1.0.1/render.py`
(git dışı, ham kareler eski iskelet). Sim düzeneği: `../keel-sim/.sim/run.sh <dal> <senaryo>`.
**Sıradaki:** Evre 10 uygulama (K-1271…K-1278), sonra K-1279.

## (önceki) ▶ DEVAM NOKTASI (28 Kas — 9d iz B bitti: K-1264, K-1259, K-1266, K-1261, K-1260 birleşti; K-1267 PR'da)
**K-1264 (#840 → PR #842):** doğrulayıcı reddinde deneme sorusu geri verilir; **günün koç kullanımı düşer** (güvenlik incelemesi: ikisi geri verilseydi
reddettirilen cevaplar yalnız $2/ay hesap tavanıyla sınırlı kalırdı). ADR-096 Ek 2.
**K-1259 (#835 → PR #844):** `GET /v1/exercises/{id}/history?before=` sayfalı (`workout.json` move_history_page 20), süresiz; rekorlar sunucuda tüm zamandan
(`MoveRecords`, telefonun `recordsOf` kuralları). Not: `(account_id, exercise_id)` dizini yok, yavaşlarsa eklenir.
**K-1266 (#845 → PR #846, yeni kart):** geçmiş ekranı yeni uçtan okur; rekor = sunucu + gönderilmemiş setler (`joinRecords`); `history_days` kalktı.
**K-1261 (#837 → PR #849):** her fotoğraf günü ücretsiz görünür; istediğin iki gün + zaman şeridi abonelikle (kum kilit; okunamazsa kilit yok). Karşılaştırma
ekranı API istemcisini tutmaz, `services.paidAccess()` (V1 bekçisi aynen). **Eski hata düzeldi:** yan yana fotoğraflar hiç çizilmiyordu.
Ortak: `components/SandLock`, `subscription/access.readPaidAccess`.
**K-1260 (#836):** Levent kararı ADR-096 **Ek 1**: kiloda 12 hafta / 6 ay / 1 yıl ücretsiz (tartı ekranının 'Yıl'ı zaten ücretsizdi), Tümü abonelikle; güçte
3 ay ücretsiz, 6 ay / 1 yıl / Tümü abonelikle (hareket geçmişi sayfalarından haftalık en iyi set). Yan yana karşılaştırma ayrıldı: **K-1267 (#850)**.
**K1 (agent kararı, ADR-096'dan, gevşetmeyen):** `train-data.test.ts` history_days okuması → hareket başı sayfalı okuma; `exercise-history-screen.test.tsx`
fikstürleri MoveHistory şekline, "pencereden eski telefon kayıtları sayılmaz" → "sunucudaki set telefondan ikinci kez sayılmaz" (beklenti aynı: Heaviest 85).
**Açık iş:** `tools/sync_backlog.py --apply` başka bir karttaki 'XS' boyu yüzünden duruyor (Project alanında XS seçeneği yok; Levent panelden ekler ya da kart
boyu değişir); K-1266/K-1267 issue'ları elle açıldı (#845, #850).
**K-1267 (#850):** abonelikle kiloda önceki dönem (gösterilen aralık kadar, ilk noktadan önceki günle biter; Tümü'de yok), güçte başka bir hareket alta çizilir; aboneliksiz kum kilit, okunamazsa kilit yok.
**Açık not (Levent'in hesabı):** GitHub Project'in Size alanına 'XS' seçeneği eklenmeli; yoksa `tools/sync_backlog.py --apply` çalışmaz.
**Sıradaki:** ADR-096 kartları bitti; Evre 9'un kalanı ya da 1.0.1 hazırlığı (#770).

## (önceki) ▶ DEVAM NOKTASI (28 Kas — 9d iz A BİTTİ: "Çok ağır mı?" K-1262 #843, K-1263 #847, K-1265 #848 birleşti)
**K-1262 (#838 → PR #843, birleşti):** `NewSet.wentLighter` (V66 `training.workout_set.went_lighter`, envanterde, dışa aktarımda). Kural G1 karar noktası 61
(`training.yaml` too_heavy_marked_sets_min 1, çapa `#KARAR` bölümü): işaretli seans sonraki hedefi en hafif işaretli yükten okur, üstündeki setler okunmaz,
o seans yük eklenmez; sonraki işaretsiz seans normal ilerler; 0 kg işaret sayılmaz. Abonelik okunmaz (ArchUnit).
**K-1263 (#839 → PR #847, birleşti):** "Too heavy?" › Use sonrası set işaretle gider; Keep ve kalibrasyon teklifi işaretlemez; işaret kayıtta ve yeni soruda temizlenir
(silinen setin yerine kaydedilen set işaret taşımaz). Ekranda görünen değişiklik yok.
**K-1265 (#841 → PR #848, birleşti):** abonenin koçu hareket başına zorlanma eğilimini (K-1218 yorgunluğu, `TrainingTrend.efforts`) ve hafiflenen antrenman sayısını
gerçek olarak alır; ücretsiz deneme sorularında yok. Yeni cevap kuralı `unread-cause`: aynı cümlede ağır/zorlanma + uyku/stres/yemek → gösterilmez.
**K1 (agent kararı, ADR-096'dan, gevşetmeyen):** `AdversarialCoachTests` kural sayısı 9 → 10 ve tek başına yakalayan kurallar listesine `unread-cause`.
**Sıradaki:** iz A bitti. İz B: K-1259 → K-1260 → K-1261.

## (önceki) ▶ DEVAM NOKTASI (28 Kas — 9d Para haritası: ADR-096 KABUL, kartlar K-1259…K-1265 açıldı)
**9d (Para haritası):** envanter kodda doğrulandı (kilitli: sonraki kararlar, koç model soruları + hafıza, yazıdan/fotoğraftan öğün, yürüyüş haritası;
kilitsiz: fotoğraf, grafik/geçmiş, paylaş, "Too heavy?"). Üç yön (A Derinlik ücretli, B Yalnız akıl ücretli, C Geniş kilit) claude.ai panosunda
("keel Para Haritası", özel). Dış göz Codex (gpt-6.1-sol max) + agy (Gemini 3.8 Flash): ikisi de C'yi reddetti, fotoğrafta ayrıştı; ham cevaplar
paylaşılan not klasöründe `9d-dis-goz/`. **Levent A'yı ve "fotoğraf çekimi sınırsız"ı seçti → ADR-096 (KABUL).** Bugün ücretsiz olan kilitlenmez;
ücretli derinlik: 6 ay+ grafik ve yan yana karşılaştırma, serbest fotoğraf karşılaştırması + zaman şeridi, koçun "neden ağır geldi" açıklaması.
**Kartlar:** K-1259 #835 (geçmiş sayfalı, rekor düşmez, backend) · K-1260 #836 (uzun aralık grafik, mobil) · K-1261 #837 (fotoğraf serbest karşılaştırma,
mobil) · K-1262 #838 / K-1263 #839 ("Çok ağır mı?" sonraki öneriye) · K-1264 #840 (koç denemesi doğrulayıcı reddinde geri verilir; bugün hak yanıyor)
· K-1265 #841 (koç açıklaması, koçun açılışına bağlı). K-1245 notu: temel video da ücretsiz.
**Sıradaki:** Evre 9 tasarım parçaları bitti; uygulama kartları (önce bağımsızlar: K-1259, K-1261, K-1262, K-1264) ya da 1.0.1 hazırlığı (#770).

## (önceki) ▶ DEVAM NOKTASI (28 Kas — 9c-9 Ayarlar: K-1257 birleşti (#833), K-1258 PR #834 otomatik birleşmede)
**9c-9 (Ayarlar):** bugünkü ekran çekildi (2,8 ekran, 15 kum kart, 10 sorun; `prototip/gorsel-yon/9c9-ayarlar/ayarlar-simdi.jpg`); üç yön (`ayarlar-varyantlar.jpg`):
A Defter sayfası, B Önce kararı değiştirenler, C İçindekiler. **Levent C'yi seçti, bölüm sayfaları B düzeniyle → ADR-094 Ek 9.** Motor kodda doğrulandı: kararı okuyan ayarlar
antrenman günleri, kontrol günü, hedef, boy, aktivite, doğum yılı; **kardiyo, setler arası dinlenme, uzak durulan yiyecekler okumaz** (B taslağındaki kardiyo gruptan çıktı).
**K-1257 (#830 → PR #833, birleşti):** Ayarlar dokuz bölümlük içindekiler (serif ad + bugünkü değerleri), `settings-section` sayfaları, Haftan ve Sen'de adaçayı
"Kararın bunlara bakar", geri düğmesi bölümü adlandırır; inceleme izin okumasının dönüşte eskidiğini yakaladı → düzeltildi. K1 (9) Levent onaylı.
**K-1258 (#831 → PR #834):** `OnPaper` ile Ayarlar sayfalarında kart ve ikon yok, `WordChoice` (seçili petrol alt çizgi; görünüm, dil, birim, dinlenme), kapalı
hatırlatıcıda tek cümle, Hesabı sil ayrı ve kırmızı (evre 7 §A düz satırı kalktı). K1 (7 madde) Levent onaylı (28 Kas); auto-merge açık.
**Açık:** `/settings`'e giden yönlendirmeler (yemek fotoğrafı izni, koç izni, yürüyüş hatırlatması, kaçan antrenman sorusu) içindekilere düşüyor (eski kadar dokunuş);
bölümüne bağlamak ayrı iş. `Segmented` hâlâ tartı ve foto girişinde siyah seçili. Yerel tam jest koşusunda onboarding dosyaları yükte zaman aşımına düşüyor (CI yeşil).
**Sıradaki:** #834 birleşince 9c-9 bitti; Evre 9'un sıradaki parçası (`plan/evre-9-tasarim.md`).

## (önceki) ▶ DEVAM NOKTASI (28 Kas — K-1255: deneme ilk kilitli kararda, #827, PR #828 otomatik birleşmede)
**Levent 28 Kas kararı A → ADR-091 Ek 7 KABUL.** Onboarding sonunda paywall kendiliğinden açılmaz (FirstOffer, takeOffer kalktı); kişinin planı (YourPlanCard)
aynı açılışta paywall nereden açılırsa açılsın kahraman kalır, kilitli karardan açılınca "Kararın hazır". Kilitli kart (Bu hafta + karar ekranı) mağaza deneme veriyorsa
"A free trial opens it now" + "Try 2 weeks free" (süre `plans()[0].trial`, okunamazsa "See plans"); takvimin ilk satırı "Your call opens. No charge."; satın alınca
yalnız sunucu aynı kararı kilitsiz döndürürse "Your call for the week of … is open" + "See your call"; karar ekranı kilitli kararı odakta yeniden okur. K-707 ve 3.1.2 metinleri aynen.
Simülatörde önce/sonra: `prototip/gorsel-yon/9c8-abonelik/deneme-kilitli-karar.jpg` (Levent'e gönderildi). **K1 (1) Levent onaylı:** `navigation.test.tsx` "yumuşak teklif bir kez açılır" → "sekmeler açılır, paywall kendiliğinden yok". İnceleme: plan yalnız o gün tutulur, deneme odakta yeniden sorulur.
**Açık:** abonelik onayı "The coach and meal reading are on" diyor, öğün okuma kapalı (ayrı iş). Simülatör notu: dev launcher `--initialUrl http://localhost:<port>` ile onay penceresiz açılır.
**Sıradaki:** 9c-9 Ayarlar (Levent'in yön seçimi bekleniyor); K-1256 (#829, PR #832): abonelik onayı yalnız açık olanı söyler; K1 (7 beklenti, aynı ekranın anahtarı) Levent onaylı.

## (önceki) ▶ DEVAM NOKTASI (28 Kas — K-1254: uygulama içi puan isteme, #821, PR #823 birleşti; dış göz ve sunucu raporları geldi)
**K-1253 birleşti (#822).** **K-1254 (ADR-095 KABUL):** `expo-store-review` ~57.0.3; antrenman bitişinde sunucu yeni rekor listelediyse 1,5 sn sonra Apple'ın penceresi,
şartlar `data/parameters/review.json` (3 antrenman, 7 gün, 14 gün ara, o gün paywall açılmadıysa); Ayarlar'da "Uygulamayı puanla" (`…?action=write-review`, uygulama
ID'si `eas.json`'dan). Yerel modül tembel ve `requireOptionalNativeModule` ile korumalı: eski dev build çökmez (simülatörde doğrulandı), pencere ve satır **yeni dev build/mağaza
ikilisi ister** (pencere TestFlight'ta hiç çıkmaz). Çıkışta sayaçlar silinir, envanterde. Kart `doing`: pencere yeni derlemede görülünce `done`.
**Raporlar (notes klasörü, repo dışı):** `dis-goz-rapor.md` (Codex gpt-6.1-sol + agy Gemini 3.8 Flash High, ayrı ayrı; reklam: YAPMA) ve `sunucu-denetim.md` (salt okunur).
**Doğrulanan büyük bulgu:** karar penceresi 21/28 gün > deneme 14 gün → deneme ilk tam karardan önce biter, ücretli ilk karar 4-5. haftada (para kararı Levent'te).
**Gece turu (28 Kas):** #823 birleşti · **PR #824** (Caddy: API `api.getlure.xyz`'de de, K-1035) **Levent onayı bekliyor** (birleşince canlıya gider) ·
#825 AGENTS.md + CLAUDE.md notları · kararlar listesi notes klasöründe `levent-kararlar-28kas.md` (deneme zamanlaması, reboot, restore provası, izleme, mağaza tezi).
**Sıradaki:** Levent'in deneme zamanlaması kararı (A önerilen: deneme ilk kilitli kararda başlar); sonra 9c-9 Ayarlar.

## (önceki) ▶ DEVAM NOKTASI (28 Kas — K-1253: abonelik ekranı Sıcak defter, #820, PR #822 otomatik birleşmede; 9c-8 bitti)
**K-1252 birleşti (#819).** **9c-8 (Abonelik):** önce **önizleme modu** (yalnız `__DEV__` + `EXPO_PUBLIC_PAYWALL_PREVIEW=1`; örnek planlar `subscription.json` ›
`paywall_preview_plans`, hiçbir şey satmaz; sim `.env`'i yasal iki adresi de ister). Bugünkü ekran çekildi ve işaretlendi (`prototip/gorsel-yon/9c8-abonelik/abonelik-simdi.jpg`);
A/B/C sonra B+C karışımı D/E/F; kilo vaadi U12 + ADR-050 yüzünden yok, kendi geçmiş kilo çizgisi var. **Levent F + E'yi seçti → ADR-094 Ek 8.** K-1253: bant ve kart yok,
kilitli karar kartı paywall'ı haftasıyla açar (`/paywall?week=`) → "Kararın hazır" + kendi kilo trendi; başka girişte kilo dilinde örnek (kişinin birimiyle); takvim adaçayında,
başlığı ekranın başlığı, fiyattan önce; fiyat kutuları yan yana, tasarruf yazı; iki değer satırı bir. Fiyat, deneme ve yasal metin aynen. K1 (8) Levent onaylı. Sonra fotosu `abonelik-sonra.jpg`.
**Açık:** K-1254 (#821) uygulama içi puan isteme (önce araştırma + ADR, K6); Ayarlar'daki seçili segment hâlâ siyah (9c-9); K-1216/K-1227 backlog'da hâlâ `todo` (kod var).
**Sıradaki:** Evre 9 › 9c-9 Ayarlar, ya da K-1254 / K-1248 — Levent seçer.

## (önceki) ▶ DEVAM NOKTASI (27 Kas — K-1252: yürüyüş haritası düzenleme ekranı rota fişi, #818, PR #819 otomatik birleşmede; 9c-7 bitti)
**K-1251 birleşti (#817).** **9c-7 harita düzenleme:** bugünkü ekran çekildi (`prototip/gorsel-yon/9c7-yuruyus/harita-simdi.jpg`, 6 sorun); ilk tur üç yön
Levent'e "LLM'den çıkan ilk görsel" geldi; ikinci tur (`harita-varyantlar-2.jpg`: sessiz harita, kendi işaretler) → **Levent A · Rota fişi'ni seçti → ADR-094 Ek 7.**
K-1252: mutedStandard harita (işletme/bina/pusula yok), başlangıç halka · varış dolu nokta · gri nokta + kâğıt etiket, kâğıt kenarlı düz petrol rota (Bugünün
yürüyüşü haritası da), arama haritanın üstünde hap, tek yerde sokak ölçeği, rota fişi (serif yer adları, büyük gidiş dönüş adım, bugün okunduysa mercan çubuk +
"kapatır"), Düzenle ile silme. `todaySteps.ts` iki sayfanın ortak okuması. Sonuç `harita-sonra.jpg`. K-1216/K-1227 kartları done (PR'lar birleşmişti, doğrulayıcı kırılıyordu).
K1 Levent onaylı. **Sıradaki:** Evre 9'un sıradaki parçası (`plan/evre-9-tasarim.md`) ya da K-1248 (sunucu: Türkçe porsiyon adı) — Levent seçer.

## ▶ DEVAM NOKTASI (27 Kas — K-1251: Bugünün yürüyüşü sayfası, harita ücretli, #816, PR #817 otomatik birleşmede; 9c-7 bitti)
**K-1250 birleşti (#815).** **9c-7 (Yürüyüş haritası):** bugünkü yol çekildi ve işaretlendi (5 dokunuş, 12 sorun; `prototip/gorsel-yon/9c7-yuruyus/yuruyus-simdi.jpg`);
üç yön gerçek rotayla simülatörde (`yuruyus-varyantlar.jpg`), ücretsiz sınırı için üç kilit (`yuruyus-ucretli.jpg`); **Levent A · Kendi sayfası'nı ve 1 · Harita ücretli'yi seçti → ADR-094 Ek 6.**
K-1251: `/walk` "Bugünün yürüyüşü" (kalan adım + mercan çubuk + dakika, kapatan yürüyüşün rotası, "Hangisi kapatır" listesi); Bu hafta'daki satır petrol ve sayfayı açar,
kardiyo penceresinde satır, Ayarlar › Aktivite'de Yürüyüşlerim yok. Abonelik yokken harita ve harita ekranı kilitli (okunamazsa kilit değil hata satırı; odakta yeniden okunur).
Yan düzeltmeler: kesik yürüyüş adı (varış yeri), yürüyüş iki yerini saklar, harita rotaya sığar. K1 yok. Sonra fotosu `yuruyus-sonra.jpg`.
**Açık:** harita düzenleme ekranı (arama önce, tam boy "sil" düğmeleri) ayrı kart ister; Ayarlar'daki seçili segment hâlâ siyah (9c-9 Ayarlar); K-1216/K-1227 backlog'da hâlâ `todo` (kod var).
**Sıradaki:** Evre 9 › 9c-8 Abonelik ekranı (önizleme modunda), ya da K-1248 — Levent seçer.

## (önceki) ▶ DEVAM NOKTASI (27 Kas — K-1250: günün yemek sayfası hafta şeridi, #814, PR #815 otomatik birleşmede; 9c-6 bitti)
**K-1247 birleşti (#813).** **9c-6 kalanı (günün yemek sayfası):** şu an çekildi, 6 sorun (`prototip/gorsel-yon/9c6/gun-simdi.jpg`); üç yön, **Levent A · Hafta şeridi'ni
seçti → ADR-094 Ek 5.** K-1250: başlık günün kendisi (serif), oklar yok, şerit bir anda 7 gün (`day_strip_visible`, ay kaydırılır), seçim petrol, makrolar mercan,
öğün başlıkları serif, öneriler öğünlerden sonra ("Kalana uyanlar"). K1 (9) onaylı. Makro renk token'ları artık kullanılmıyor (silmek kontrast testini siler → ayrı K1).
**Sıradaki:** Evre 9 › 9c-7 Yürüyüş haritası (Ayarlar'dan çıkar, ücretli), ya da K-1248 (sunucu: Türkçe porsiyon adı, ölçü kuralı) — Levent seçer.

## (önceki) ▶ DEVAM NOKTASI (27 Kas — K-1247: öğün kaydet başlık öğün, #810, PR #813 otomatik birleşmede; 9c-6 öğün kaydı bitti)
**K-1246 birleşti (#809).** **9c-6 (Yemek):** öğün kaydet, arama ve porsiyon simülatörde çekildi, 12 sorun işaretlendi (`prototip/gorsel-yon/9c6/yemek-simdi.jpg`);
fikstüre 12 Türk yemeği + ev ölçüleri + sunucu gibi katlamalı arama eklendi (keel-sim/.sim, git dışı); üç yön çizildi, **Levent B · Başlık öğün'ü seçti → ADR-094 Ek 4.**
K-1247: başlık öğünün kendisi (serif + petrol ok, altında gün · kalori, sistem listesi), öğün başına Türkçe kalıplar (`meal.forSlot.*`), boş öğünde tepsi yok,
Hızlı ekle/Yiyecek oluştur metin düğmesi, makrolar renksiz, porsiyonda serif ad, Türkçede oz yok. Adlar kesilmez (erişilebilirlik testi). K1 (15) Levent onaylı.
**Sunucu bulguları → kartlar:** K-1248 (#811) yemek porsiyon adı İngilizce ("1 bowl"), ölçü kuralı pilav/kuru fasulye/su böreği; K-1249 (#812) temel yiyecek Türkçe adı (yumurta, süt, ekmek aramada yok).
**Sıradaki:** 9c-6'nın kalanı: günün yemek sayfası ("Bugünün beslenmesi": siyah gün seçimi, renkli makro çubukları, kart düzeni) aynı yöntemle; ya da K-1248 — Levent seçer.

## (önceki) ▶ DEVAM NOKTASI (27 Kas — K-1246: Gelişim kısa defter, #808, PR otomatik birleşmede; 9c-5 bitti)
**K-1244 birleşti (#807).** **9c-5 (Gelişim):** bugünkü sayfa simülatörde çekildi ve işaretlendi (3,6 ekran boyu), üç yön gerçek veriyle çizildi;
**Levent A · Kısa defter'i seçti → ADR-094 Ek 3.** K-1246: fotoğraf tek satır kararın (ilk günlerde hedeflerin) altında, grafik petrol çizgi +
mercan son nokta, güç hapları yerine hareket adı + sistem listesi (petrol), kas haritası küçük ve dokunulur (dokunulan kasın seti altta),
"Düzen" ve "Kas başına set" kartları kalktı, son 3 karar + "ve N karar daha" (`calls_folded`). Sayfa 2,2 ekran boyu. Fotoğraf pencere cümleleri
kısaldı (bütçe 50 aynen). Levent simülatör fotosunu onayladı, K1 onaylı. Görseller `prototip/gorsel-yon/9c5/`.
**Sıradaki:** Evre 9 › 9c-6 Yemek (öğün kaydı, arama, ev ölçüleri) aynı yöntemle, ya da K-1245 (video) — Levent seçer.

## (önceki) ▶ DEVAM NOKTASI (26 Kas — K-1244: paylaş kartı ve akışı, #806, PR otomatik birleşmede; 9c-7 bitti)
**K-1243 birleşti (#805).** **K-1244:** paylaş kartı C · kâğıt kart, RN görünümü + `react-native-view-shot` ile PNG (New York serif, SF Rounded
rakam, mercan üst yazı + tarih, rekor fosforlu kendi satırında, sağ altta küçük logo). Levent simülatörde revize etti → kartlar **kaydırılan
dizi**, tek **Fotoğraf ekle**, tek **Paylaş** (Story / Instagram'da düğmeleri kalktı); yalnız foto, ücretsiz (ADR-094 Ek 2 › Uygulama #10
revizesi). K1 (8 madde) Levent onaylı. Yeni dev build EAS `52c820eb` (simülatörde kurulu; yerel derleme yerine: disk + Xcode 16.1).
**Mağaza sürümü Levent'te** (yerel modül → yeni derleme şart; OTA yok). Disk temizliği: 33 birleşmiş çalışma klasörü + önbellekler, 3,6 → 8,2 GB.
**Sıradaki:** K-1245 (kartın arkasında video, ölü Story kodu) ya da Evre 9'un sıradaki parçası (plan/yol-haritasi.md) — Levent seçer.

## (önceki) ▶ DEVAM NOKTASI (26 Kas — K-1243: bitiş ekranı, #804, PR otomatik birleşmede; K-1244 sırada)
**K-1242 birleşti (#803).** **K-1243:** bitiş ekranı Levent'in seçtiği "sakin akış" (ADR-094 Ek 2 › Uygulama #9). **Paylaş kartı** için Levent C · kâğıt
kartı ve tam serif için yeni derlemeyi seçti (Uygulama #10) → **K-1244 (todo):** view-shot + yeni dev build, tam boy taslak `9c7/paylas-c.jpg`.
Levent remote: bu sekansta görseller foto olarak (SendUserFile) gönderildi.

## (önceki) ▶ DEVAM NOKTASI (26 Kas — K-1242: bitirme penceresi, #802, PR #803 birleşti)
**K-1241 birleşti (#801).** **K-1242:** bitirme penceresi Levent'in seçtiği 3. varyant: serif soru, "Yapılmamış N set var", tek petrol "Bitir ve kaydet",
"Antrenmana dön", küçük yazı "Sonra devam et" ve kırmızı "Antrenmanı sil"; bu pencereden bitirince ayrı uyarı yok, not adımı kalır (ADR-094 Ek 2 ›
Uygulama #8). Metinler Levent anlamadığı için açıldı. **Sıradaki (9c-7, son):** bitiş + paylaş kartı (aynı yöntem).

## (önceki) ▶ DEVAM NOKTASI (26 Kas — K-1241: Antrenman sekmesi, #800, PR #801 birleşti)
**K-1240 birleşti (#799).** **K-1241:** Antrenman sekmesinde bugünün antrenmanı ilk 3 hareket + "ve N tane daha" (Levent simülatörde 3 varyanttan
seçti, ADR-094 Ek 2 › Uygulama #7); gün adı serif, karar zaman zemininde, "Son" gri, değiştir oku soluk ve zeminsiz.
**Sıradaki (9c-7, aynı yöntem):** bitirme penceresi ("Bitir" iki kez soruluyor, kutular eşit), bitiş + paylaş kartı.

## (önceki) ▶ DEVAM NOKTASI (26 Kas — K-1240: gerçek dinlenme süresi set satırında, #798, PR #799 birleşti)
**K-1239 birleşti (#797).** **K-1240:** kaydedilen gerçek dinlenme artık biten setin satırında soluk yazıyor ("1:09 dinlenme"); Levent simülatörde
3 varyanttan (set satırı / dinlenmede "Son dinlenmen" / kalksın) set satırını seçti (ADR-094 Ek 2 › Uygulama #6). Hiçbir kural okumuyor.
Yan düzeltme: tek taraflı numara "1 · sağ" (önce "1Sağ"). **Sıradaki (9c-7, aynı yöntem):** antrenman sekmesi, bitirme penceresi, bitiş + paylaş kartı.

## (önceki) ▶ DEVAM NOKTASI (26 Kas — K-1239: form sorusu hareket kartında, #796, PR #797 birleşti)
**K-1238 birleşti (#795).** **K-1239:** form sorusu antrenman sonundan hareketin sonuna taşındı: son setten sonra kartta "Formun nasıldı?
Temiz / Temiz değil", Temiz seçili (Levent simülatörde 3 varyanttan kartı seçti, ADR-094 Ek 2 › Uygulama #5); bitişte yalnız yarım kalan
hareket sorulur. Yan düzeltme: iki kutunun eksi/artı sırası birim küçülünce de aynı hizada. K1 (bir test) Levent onaylı.
**Sıradaki (9c-7, aynı yöntem):** dinlenmenin gerçek süresi nereye bağlanır, antrenman sekmesi, bitirme penceresi, bitiş + paylaş kartı.

## (önceki) ▶ DEVAM NOKTASI (26 Kas — K-1238: set ve dinlenme A · Odak, PR #795 birleşti)
**K-1238 (#794 → PR #795):** set ve dinlenme ekranları ADR-094 Ek 2'deki A · Odak düzeniyle kuruldu (yan yana uzun kutular, "Cepte kalan tekrar" boş gelir,
bu hareketin set satırları, tek mercan yay, az önceki set kartı + "Sıradaki" kum kartı, okunur "Bitir", şerit dinlenmede de). Levent simülatörde
3 varyanttan **"boş gider"i** seçti; K1 listesini ve öğe bütçesini (set ham 22→24, dinlenme 8→10) onayladı (Ek 2 › Uygulama). Görseller
`prototip/gorsel-yon/9c7/rir-bos-kayit.jpg`, `9c7-sonra.jpg`. **Sıradaki (9c-7, aynı yöntem: şu an + 2-3 varyant, simülatörde):** form sorusu hareketin
sonunda mı, dinlenmenin gerçek süresi nereye bağlanır, antrenman sekmesi, bitirme penceresi, bitiş + paylaş kartı (`plan/oturum-promptlari/9c7-devam.md`).

## (önceki) ▶ DEVAM NOKTASI (27 Kas — 9c-7 antrenman akışı: yön seçildi, uygulama yeni oturumda)
**K-1237 birleşti (#793); 9c-6b bitti.** **9c-7 (plan 9c madde 4, antrenman akışı):** bugünkü 7 ekran simülatörde çekildi, sorunlar işaretlendi
(`prototip/gorsel-yon/9c7/9c7-simdi.jpg`). Set + dinlenme için Codex 3 yön çizdi; **Levent A · Odak'ı seçti → ADR-094 Ek 2**; 9b mantığı bu ekranlarla
birlikte (Levent). Kart **K-1238**. **Bağlam %79'da durdu → yeni oturum:** `plan/oturum-promptlari/9c7-devam.md`.

## (önceki) ▶ DEVAM NOKTASI (27 Kas — K-1237: yemek ekranında koç satırı, PR #793 otomatik birleşmede)
**Koçun hazır soruları birleşti (#792).** **K-1237 (#789):** Levent iki ekranı simülatörde gördü (ADR-092 Ek 2 #5): koç satırı yalnız bugünün yemek ekranında,
kalan kalorinin altında; antrenman bitişi sakin; iki ekranda hap yok; koçtaki öğün kartı kalır; ilerleme kuralı sorusu şimdilik yok. K1 yok, yeni metin yok.
**9c-6b bitti** (K-1235, K-1236, K-1237). **Sıradaki:** Evre 9'un sıradaki parçası (plan/yol-haritasi.md) — önce görsel yönle Levent'e gösterilecek.

## (önceki) ▶ DEVAM NOKTASI (27 Kas — koçun hazır soruları, PR #792 otomatik birleşmede)
**9c-6b-2 birleşti (#791).** Levent kartları simülatörde gördü: büyük petrol düğmeli kartlar kalır, alttaki soru hapları "hoş değil" → **ADR-092 Ek 2 #4:** haplar
yalnız yazı kutusu kullanılırken çıkar (en çok 3, tek sıra), yalnız soru ve o güne uyan: model kapalı "Bu karar neden? · Neden her sabah tartılmalı? · Bu nasıl
işliyor?", model açık + ücretli "Bu karar neden? · Bu hafta ne yapmalıyım? · Ya şunu yaparsam…". "Egzersiz değiştir", "Öğünü yazıyla kaydet" ve "Bu kararı
açıkla" hap değil (yazıyla öğün `/coach?chip=coach.meal.chip` bağlantısıyla; yemek ekranı girişi K-1237). Koç başlığı sheet kenarından ayrıldı, kaydırınca ince
çizgi (Levent: "üstten doğru ölçeklendiğinden emin ol"). **K1 Levent onayladı (27 Kas)** (coach-screen, coach-warm-notebook, conversation testleri);
PR #792 otomatik birleşmede. **Sıradaki:** K-1237 görsel varyantlarla.

## (önceki) ▶ DEVAM NOKTASI (26 Kas gece, otonom — 9c-6b-2: koçta eylem kartları, PR #791 otomatik birleşmede)
**9c-6b-1 birleşti (#790).** **9c-6b-2 (K-1236, #788 → PR #791):** koç açılışta, geçmişten sonra motorun iki önerisini kart olarak gösterir (mercan zemin + petrol düğme):
yürüyüş (Today'in okuduğu kalan adım + kişinin rotası, `walkLabel`; kalan ≥ 2.000 adımken) ve öğün (`/v1/days/{day}/suggestions`'ın ilki). "Plana ekle" yalnız bugünün
18:00 yürüyüş hatırlatmasını kurar (`reminders.planWalkToday`, tarihli anahtar); Ayarlar'daki kişinin düğmesi, plan, hedef, karar değişmez. "Kaydet" öğün ekranına
taslak götürür. Kart "kuruldu"yu yalnız hatırlatma gerçekten çalacaksa der (inceleme: sessiz dönem ve yalnız-check-in ayarı); kapalıysa Ayarlar yolu, saat geçtiyse
"bugün yok", sessiz dönemse "duraklatıldı". `walk_nudge_enabled` bayrağı 25 Kas'tan beri zaten açıktı. Koç kartı bütçesi `coachActionMaxWords` 12 (koç ekranı
prototipte yok, konuşma ekranı; kart başına). Yeni metin en+tr (coach.action.*). K1 yok: mevcut testlerde beklenti de fikstür de değişmedi. **Simülatörde görülmedi**
(gece otonom; yürüyüş kartı Health adımı ister, simülatörde yok) → Levent sabah görsün. **Sıradaki:** K-1237 (antrenman bitişi ve yemek ekranında koç hapları;
K-1235'teki "haplar alakasız" görüşü yüzünden önce Levent'e göster).

## (önceki) ▶ DEVAM NOKTASI (26 Kas gece — 9c-6b-1: Bu hafta'da koç satırı, PR #790 otomatik birleşmede)
**9c-6b-1 (K-1235, #787 → PR #790):** ana ekranda kararın altında yalnız "Koça mesaj yaz" satırı (koçun kutusunun metni, yeni metin yok); dokununca koç bu kararla ve
klavyesi açık gelir; satır yalnız karar ya da kilitli karar varken. **Levent (26 Kas):** simülatörde üç varyanttan 1'i seçti (hap yok: "kullanıcı gözüyle alakasız")
→ ADR-092 Ek 2 #1, ana ekran bütçesi 74 → 77. Koçta "Bu kararı açıkla" yalnız sunucu sağlayıcı açık (`GET /v1/consents/ai-offer` 200) ve abonelik aktif
(`GET /v1/subscription`) derken; "Bu karar neden?" her zaman. Cevap gelene kadar starter sırası bekler (inceleme: kayma). K1 yok: yalnız fikstüre "sağlayıcı açık +
ücretli" eklendi (coach-screen, coach-warm-notebook). **Disk 26 Kas'ta doldu:** Chrome'un `code_sign_clone` klasörü 177 GB'tı, Levent sildi.
**Sıradaki:** K-1236 eylem kartları.

## (önceki) ▶ DEVAM NOKTASI (26 Kas — 9c-6a birleşti; 9c-6b kararları ADR-092 Ek 2)
**9c-5 birleşti (#784).** **9c-6a (K-1234, #785):** koç ekranı y5-e3 diliyle: kişinin baloncuğu petrol (sağda), koçun sözü kum baloncuk (solda), cevaptaki karar
kartı adaçayı zeminde serif başlıklı (DecisionBlock yerine), hazır sorular çerçevesiz kum hap (yatay kayan iki sıra, kutunun üstünde), giriş tek satır "Koça mesaj
yaz" + yuvarlak petrol gönder (ekranın tek dolgusu). **Klavye hatası düzeldi:** sheet içinde KeyboardAvoidingView kutuyu klavyenin altında bırakıyordu (ölçüm
sheet'in tepesinden); ofset = pencere yüksekliği − sheet yüksekliği + güvenli alan. **K1 (Levent, 26 Kas):** giriş etiketi ve dikte ipucu yalnız VoiceOver'da
(`coach-screen.test.tsx` dikte testi, 1 beklenti). Yeni metin yok. Simülatörde görüldü.
**9c-6a birleşti (#786).** **9c-6b kararları (Levent, 26 Kas) → ADR-092 Ek 2:** koç Bu hafta'da karar altında tek satır + bağlamlı haplar (sekme yok);
eylem kartları yalnız motorun önerileri (K-1216 yürüyüş → "Plana ekle" = akşam hatırlatması; günün öğün önerileri → Kaydet; U1 korunur); çift soruda günün çipi kalır,
"Bu kararı açıkla" yalnız sağlayıcı açık + ücretli. Kartlar: **K-1235** (Bu hafta satırı + çift soru) → **K-1236** (eylem kartları) → **K-1237** (antrenman bitişi ve
yemek hapları). **Sıradaki:** K-1235.

## (önceki) ▶ DEVAM NOKTASI (25 Kas gece — 9c-5: bugünün antrenman kartı, PR #784 otomatik birleşmede)
**9c-4b birleşti (#782).** **9c-5 (K-1233, #783):** ana ekrandaki antrenman kartının 7 türü kum zeminde; "Bugün" etiketi mercan yazı (bugünün adı rolü),
oturum adı serif, Start tek petrol dolgu, geçen seferin satırı ikincil metin (petrol değil), hedef yuvarlak rakam, hareket simgesi kumda kaybolmasın diye
`raise` zeminde (`MoveThumb onSurface`), kardiyo satırı çizgisiz. Yeni metin yok. Simülatörde (Metro 8082) görüldü.
**Levent (25 Kas): "sütun yap" → K1:** bugünkü hedef her hareketin sağında yuvarlak rakam ("95 kg × 10"), adın altında yalnız "Son 95 kg × 9"
(`lastLine`); `this-week-screen.test.tsx`'te 2 beklenti değişti (satır artık "Son → bugün" değil; pound testi hedefi de ister). **Sıradaki:** 9c-6.
Antrenman sekmesindeki kart (`src/train/TodayCard.tsx`) aynı dile henüz geçmedi (hareket simgesi orada da kumda).

## (önceki) ▶ DEVAM NOKTASI (25 Kas gece — 9c-4b: karar ekranında "8 hafta sonra", PR #782 otomatik birleşmede)
**9c-4a birleşti (#780).** **9c-4b (K-1232, #781 → PR #782):** uyuma en yakın senaryonun aralığı + uyum payı, bütçe 53 (Levent). **Yalnız projeksiyon açıkken
(SCOFF, ADR-050); projeksiyon/SCOFF ADR-069 ile emekli olduğu için bugün kimsede görünmez — Levent: "kod girsin, kapalı kalsın".**
**Eklentiler (Levent, 25 Kas):** pyright-lsp, superpowers, caveman, claude-mem → `keel/.claude/settings.local.json` (local kapsam, repoya girmez). claude-mem Bun ister,
Bun kurulu değil (Levent kurar); eklentiler yeni oturumda etkin. **Sıradaki:** 9c-5 bugünün antrenman satırı (TodayCard).

## (önceki) ▶ DEVAM NOKTASI (25 Kas gece — 9c-4a: karar ekranı, PR #780 otomatik birleşmede)
**9c-3 birleşti (#778).** **9c-4a (K-1231, #779 → PR #780):** karar ekranı basis'ten hafta grafiği (tek VoiceOver öğesi, yükseklik ayrılı), tarih + güven tek satır,
"Ne değişiyor"/"Neden" başlıkları, bütçe 50, Uygulamada kum haplar. **ADR-094 Ek 1 (Levent):** 8 hafta aralığı uyuma en yakın senaryoyla, bütçe 50, Uygulamada kalır.
Mevcut testler değişmedi (K1 yok). Tam jest 312/312 (boş makinede). **Sıradaki:** 9c-4b "8 hafta sonra" aralığı (projeksiyon, uyuma en yakın senaryo) →
9c-5 bugünün antrenman satırı. Neden cümlelerinin kısalması Türkçe metin onaylarıyla (#770).

## (önceki) ▶ DEVAM NOKTASI (25 Kas gece — 9c-3: karar oku + kilo trendi satırı, PR #778 otomatik birleşmede)
**9c-2 birleşti (#776).** **9c-3 (K-1230, #777 → PR #778):** açılan karar bloğunda ok başlığın satırında (paywall etiketi kendi satırında kalır, v2 onaylı),
alt satır çizgisiz, kilo kendi satırında serif + sunucunun trend noktalarından petrol çizgi (`TrendLine`). Simülatörde görüldü. **Not:** yerelde onboarding testleri
makine yükünden (load ~300, takas 8,8 GB, Chrome + yt-dlp) zaman aşımına düştü; CI hakem. **Levent K1 onayladı;** #778 otomatik birleşmede (CI onboarding testlerini de doğrular). **Sıradaki:** 9c-4 bugünün
antrenman satırı (TodayCard) + karar detay ekranı.

## (önceki) ▶ DEVAM NOKTASI (25 Kas gece — 9c-2: hafta yolu + günün sayıları, PR #776 otomatik birleşmede)
**9c-1 birleşti (#774).** **9c-2 (K-1229, #775 → PR #776):** hafta yolu (adaçayı zemin, yürünen kısım mercan, bugün mercan halka, yapılan petrol tik),
günün sayıları kum şeritte mercan çubuklu, PLUS_GUTTER kalktı (PLUS_CLEARANCE test edildi). Simülatörde görüldü; inceleme: yürünmemiş çizgi 1,05:1 → `edge`.
**Levent K1 onayladı** (4 beklenti); #776 otomatik birleşmede. **Sıradaki:** 9c-3 karar kahramanı + kilo trendi + antrenman satırı.

## (önceki) ▶ DEVAM NOKTASI (25 Kas gece — 9c-1: ADR-094 token + font, PR #774 otomatik birleşmede)
**9c-1 (K-1228, #773 → PR #774):** `tokens.ts` ADR-094 rol tablosuyla (kâğıt `#F7F5F0`, petrol karar/eylem/seçim, mercan `progress` yalnız ilerleme,
üç tint, `warn` `#B3261E`, siyah ters blok kalktı: `decision*` = sayfa), başlık `ui-serif` + rakam `ui-rounded` (RN 0.86.3 `RCTFontUtils.mm`'de doğrulandı;
Barlow ve paketi kalktı), `tokens.face` (aile + ağırlık), büyük harf hiçbir yerde yok, seçili çip/gün kutusu petrol çerçeve + yumuşak zemin (tek dolu petrol =
birincil), paylaşım çıkartması sabit koyu palet, ilerleme çubuğu mercan. Yeni `colour-roles.test.ts` (anayasa denetiminde). Levent K1 listesini onayladı.
Jest 310/310; simülatörde Bu hafta + karar ekranı görüldü. **Bilinen sınır:** SVG yazı (grafik etiketi, çıkartma) sistem fontuna düşer (react-native-svg eski RCTFont yolu).
**Sıradaki:** 9c-2 ana ekran (hafta yolu, karar kartı, günün sayıları tek kum şerit; taslak `prototip/gorsel-yon/y5-e1.jpg`), simülatörde Levent'le.
Worktree `keel-1228` (node_modules keel-main'e bağlı) birleşince silinebilir.

## (önceki) ▶ DEVAM NOKTASI (25 Kas gece — 9a-1 BİTTİ: görsel dil ADR-094 "Sıcak defter")
**Karar (Levent):** "kesinlikle B": kırık beyaz kâğıt, petrol = karar ve eylem, mercan = bugün ve ilerleme (uyarı/aralıkta asla), yumuşak renkli gruplar,
serif başlık + SF Pro + Rounded tabular rakam, büyük harf yok, siyah ters blok yok. **Şartı:** her sayfa, pop-up, sheet ve ileride eklenecek her şey aynı rol
tablosuyla (ADR-094 §1). ADR-070 YERİNİ ALDI.
**Yol:** Antigravity (Gemini 3.8 Flash High) araştırma + ayrı doğrulama turu (46 doğrulandı, 15 çelişiyor: çoğu yanlış App Store kimliği) →
`arastirma/ham/gorsel-dil-*.md`; Codex (gpt-6-luna) 1. tur Defter/Ritim/Gece stüdyo, Levent Gece'yi eledi, "Defter + Ritim karışımı" istedi; 2. tur A/B/C → B.
Taslaklar `prototip/gorsel-yon/` (y5 = seçilen), yan yana sayfa https://claude.ai/artifact/Y9TPWgp4J4S6ZMFg7SmVhy (özel).
**Sıradaki:** 9c-1 token + bileşen: `tokens.ts` ADR-094 tablosuyla, Barlow kalkar, serif/rounded erişimi kurulu RN'de doğrulanır (K6, [doğrulanmadı]), yeni mimari
test (mercan uyarı/birincilde yasak, uppercase yok), sonra ana ekran (hafta yolu). 9b mantık temizliği paralel yürüyebilir.
**Not:** mercan Runna'nın `#F07561`ine yakın (ΔE00 8,4), ikincil rol olduğu için kabul edildi.

## (önceki) ▶ DEVAM NOKTASI (25 Kas akşam — 1.0.1 DURDU; Evre 9 tasarım ve mantık başlıyor)
**Karar (Levent, simülatör gezintisi):** 1.0.1 tasarım bitene kadar çıkmaz ("içimize her noktası sinmeden çıkarmayalım"; "körlemesine onaylama yok").
Gezinti notları `plan/tasarim-gezinti-notlari.md` (ana ekran, antrenman, gelişim, yemek, harita, kilitli karar, koç; Levent'in sözleriyle), düğme
denetimi `plan/tasarim-antrenman-dugme-denetimi.md`, plan `plan/evre-9-tasarim.md` (9a görsel yön → 9b mantık → 9c ekran ekran → 9d para haritası).
**Sıradaki:** Part 9a-1 → `plan/oturum-promptlari/evre-9.md` (Antigravity görsel dil araştırması + Codex 3 yön × 3 ekran; kod yok).
**Bekleyen PR:** #770 (onaylar) **otomatik birleşmeden çıkarıldı**, Levent'in gerçek bakışını bekliyor (ayrıca kırmızıydı: WorkoutLogTests beklentisi
Levent onayıyla güncellendi) · #771 (sürüm 1.0.1, app-config testi Levent onayıyla 1.0.1) otomatik birleşmede, zararsız · #765 Live Activity
(Apple Developer kaydı Levent'te).
**Bugün birleşenler:** #763/#764 harita (rota sokakları izler) · #766 Türkçe ondalık virgül · #767 "dk" · #768/#769 form döngüleri (40 klip,
expo-video) · #772 K-1218 kayıt kazanır (agent incelemesi: haftada seans yoksa NOT_TRAINED değil, soru sorulur).
**Levent kararları bekliyor:** fotoğrafa AI (V1 ile çelişir) · para haritası ("dahası ücretli") · koç açılışı
(OpenAI fiyatı + panel tavanı $25) · anahtarları yenile (sohbete yapıştırıldı).

## (önceki) ▶ DEVAM NOKTASI (25 Kas akşam — form döngü klipleri 40/40, onay sayfasında; Levent onayları bekleniyor)
**Birleşenler (main):** 8a: #732-#744 (ücretsiz çekirdek + kilitli karar, arama v2, ana ekran sayıları, odak ekranı, motor K-1203/04/05) · #749 seyrek veride kayıp
tavanı · #745/#750 gerçek dinlenme kaydı + aralık + tercih · #747 adım → yürüyüş önerisi (ilk ekranda, akşam hatırlatması varsayılan kapalı) · #748 çok dil
altyapısı · #753 Türkçe (3.022 anahtar, Türkçe yasak ifade listeleri, mağaza metni) · #756 günlük döngü bağlantıları · #758 57 Türk yemeği + ev ölçüleri
(TürKomp yok; USDA tarifleri; V64/V65 güvenli arama sütunu + arka plan doldurma) · #746/#761/#762 40 Codex form görseli (hepsi `image_review: pending`) ·
#754 yayın sonrası rutin · koç #755/#757/#759/#760 (ADR-092: OpenAI gpt-5-nano, doğrulayıcı + sağlık ön kontrolü + kullanıcı başı/aylık tavan; **üretimde kapalı**).
**25 Kas öğle:** #763 birleşti (yerler + Apple Haritalar araması + yürüme rotası modülü) · #764 harita ekranı main'e hedeflendi, otomatik birleşmede: noktalı
çizgi artık Apple'ın yürüme rotasının noktalarını izliyor (Swift `walkingRoute` metre + nokta döndürür, en çok `walk_route_points_max` 300 nokta; rota yoksa düz çizgi
+ "tahmin" metni). Simülatörde (EAS build 3c7962ee) Hadrian Kapısı → Arkeoloji Müzesi: 2,8 km, 3.771 adım, çizgi sahil yolunu izledi · #766 birleşti: Türkçede
ondalık virgül (82,5 kg; `formatDecimal`, `t()` sayıları dil işaretiyle yazar, alan metni düz kalır) · #767 otomatik birleşmede: "min" → "dk" (10 metin) ve
copy-tr testinde "min" artık nötr sayılmıyor.
**25 Kas öğleden sonra · form videosu (ADR-091 Ek 6):** Codex'te video aracı yok (Codex'e soruldu); Levent "Codex kareleri + döngü"yü seçti. Hareketin
onaylı görseli referans, Codex tek görselde 3×3 = 9 kare çizer, `tools/media_loop.py` kareleri zemin çizgisine (satır + sol uç) hizalayıp 1→9→1 sessiz MP4
yapar. 40/40 klip (4,5 MB); denetim ajanı 4'ünü bozuk buldu (bench iki tekrar, leg press ok, chest-supported row ve pec deck makine değiştiriyor) →
istem sıkılaştırıldı, yeniden üretildi; 14 küçük kusur onay sayfasında not olarak. #768 birleşti (araç + `loop`/`loop_review` kapısı); #769 otomatik
birleşmede (40 klip, `expo-video ~57.0.5`, sessiz + müziği kesmez + durdurulabilir, Hareketi Azalt'ta görsel; ayrıca **37 hareketin eksik `image` kaydı**
eklendi, yoksa onaylı görseller hiç sunulmayacaktı). Simülatörde (EAS a6e3a403) squat ekranında döngü + durdur doğrulandı. Ham ızgaralar
`~/Documents/keel-media/loops/`. Sim fixture'da `SIM_PREVIEW_MEDIA=1` bekleyen görsel/klibi gösterir (yerel).
**Açık PR'lar:** #769 (CI) · #765 Live Activity (K-1215; Apple Developer'da uzantı + App Group kaydı Levent'te, sonra birleşir; yeni EAS derlemesi gerekir).
**Levent'i bekleyen (onay sayfası: https://claude.ai/artifact/7HphxVmjMHbXXF5GPqDqc8, kayıtlar `onaylar` koleksiyonunda):** 40 form görseli · 26 Türkçe madde ·
AI rıza metni (en+tr, 2-draft) · kullanım şartları taslağı · K-1218 (kayıt mı cevap mı kazanır). Ayrıca: OpenAI fiyatlarının doğrulanması (Antigravity, tam ekran
onayı gerekli) → sonra VPS'e `KEEL_OPENAI_API_KEY` + koç ayarları (Levent "sen yap, $20 tavan" dedi; 1.0.1 yayınlanana kadar `provider: off`) · OpenAI panelinde
proje tavanı $25 · DeepSeek ve OpenAI anahtarlarını entegrasyon sonrası yenile (sohbete yapıştırıldı).
**Sıradaki:** onaylar → uygula (görsel review kayıtları, metin düzeltmeleri, terms) → #763/#764/#765 → K-1209 1.0.1 build (EAS production) + App Review notu → Submit (Levent).

## (önceki) DEVAM NOKTASI (24 Kas gece — Part 8a-2 BİTTİ)
**Part 8a-2 ÇIKIŞ (main `4968800d`):** #737 K-1225 ana ekran kutuları (kilo "-4.7 kg", dönem sesli etikette; adım boşken hedef + bağlan simgesi; "+" boşluğu korunur) ·
#738 + #741 K-1207 odak ekranı (set ekranı 32 → 10 öğe, dinlenme 38 → 7; bütün eylemler "More" sayfasında; dinlenme ayrı durum: dev geri sayım, altında −15/+15,
tek Ready, son 3 sn hafif titreşim; vurgu yalnız ana düğme ve sayaç; RIR plan hedefi görünür seçili; ADR-075 Ek 10/11) · #739 + #744 K-1203 gözlem en çok 2 hafta
(G2 K-8), "güvenle sabit" koruması `observation_flat_fraction: 0.25` simetrik · #740 K-1204 esnek veri yeterliliği (gerçek tartı sayısıyla gürültü payı, pencere ≤6 hafta;
kesimde kalori düşüşü yalnız son iki hafta yoğun veriyle — kayıp tavanı seyrek veriyi göremez, K-1226) · #742 K-1205 %0,5/hafta taban, süreklilik şartı
(`cut_pace_slow_weeks: 2`), adım 500 (G7 K-97), yalnız GS-23 değişti.
**Kanıt:** CI hepsinde yeşil; simülatörde set ve dinlenme ekranı, geri sayım, ana ekran kutuları yürüdü. Bağımsız incelemeler: odak ekranında VoiceOver + RIR anlamı,
motorda seyrek veride güvenlik körlüğü ve %24 yanlış "sabit" okuma → düzeltildi.
**K1 Levent onayladı (24 Kas):** PR gövdelerinde listeli: #740 golden GS-20/26/27/39 + DataSufficiency/WeighInWeek test yeniden yazımları ·
#742 WeeklySpineTests 2 vaka · #744 GS-33/34 eski haline · #738/#741 ~190 mekanik test değişikliği (önce More/Ready'ye dokun). Bilgi: K-1205 kuralı K-97'nin 500 kcal adımı +
güvenlik tavanı yüzünden 80 kg'da dar aralıkta, ≤60 kg'da hiç çalışmıyor (ADR-091 Ek 4) · tartı sayacı metni "N of 4" artık fazla söylüyor (izleyen iş).
**Sıradaki: Part 8a-3** → `plan/oturum-promptlari/evre-8.md` › "Part 8a-3 istemi" (K-1226 seyrek tavan, K-1209 1.0.1 yayını, K-1210 yayın sonrası rutin).

## (önceki) DEVAM NOKTASI (24 Kas gece — Part 8a-1 BİTTİ)
**Part 8a-1 ÇIKIŞ (main `c8218d9f`):** #732 K-1206 ana ekranda yemek kalanı + protein + adım + kilo trendi (TodayList ölü kodu silindi) · #733 K-1208 yemek
araması v2 (bütün sözcükler, ADR-085 sırası kesin katman, kişinin son yedikleri havuzda, 14 gün yarı ömür, favori, kendi yemekleri porsiyonuyla, yazım hatası
geçişi daraltıldı, "egg" → Eggs) · #734 K-1201 kayıt bedava + karar ücretli sunucuda (ADR-091 Ek 1: `free_full_calls: 1`, kilitli karar saklanır ama
uygulanmaz, güvenlik/döngü/deload/dinlenme kararları hiç kilitlenmez, kilit yalnız `X-Keel-Features: locked-calls` diyen istemciye + hesap bir kez
işaretlenince kalıcı, eski 1.0 istemcisi kilitli kararda 403 alır, hak sayacı sağlık verisi silinince sıfırlanmaz, V55-V57) · #735 K-1202 zorunlu paywall
kalktı, onboarding sonunda kişisel plan önizlemeli kapatılabilir teklif bir kez, kilitli karar ekranı "Your call is ready / See plans", karar tipleri `oneOf`.
**Kanıt:** CI dördünde yeşil; simülatörde (fikstür + `/__sim/lock`) ana ekran sayıları ve kilitli karar → paywall → Close → sekmeler yürüdü; yumuşak teklif
testi mutasyonla doğrulandı. Güvenlik incelemesi iki açık buldu (sağlık verisi silinince hak sıfırlanıyordu; başlıksız istekle kilit atlanıyordu) → kapatıldı.
**Levent onayları (24 Kas) → ADR-091 Ek 3:** plan donar · deload/dinlenme ücretsizde açık · 1.0 son tarih 2027-01-15 · tek seferlik teklif + bütçe 70. Bekleyen: `terms.md` taslağı ve PR #734/#735 K1 listeleri → K-1209'da.
**Sıradaki: Part 8a-2** → `plan/oturum-promptlari/evre-8.md` › "Part 8a-2 istemi" (K-1207 odak ekranı, K-1203/1204/1205 motor, K-1225 cila).
**Not:** sunucu `main`'den VPS'e dağıtıldı; 1.0 istemcileri başlık göndermediği için davranışları değişmedi. Simülatör düzeneği `keel-sim/.sim` (MAIN=keel-main,
fikstürde `/__sim/lock`/`unlock`).

## (önceki) DEVAM NOKTASI (24 Kas — Evre 8 planlandı; 1.0 yayında)
**1.0 yayında** (Levent, 24 Kas). Levent 1.0'ı kullandı, 12 madde getirdi ("rakiplerin yaptığını yapamıyor, para istiyoruz, acımasız").
Dört kod denetimi + rakip araştırması (Antigravity) + Codex form görseli pilotu → `plan/evre-8-butun-urun.md`. Doğrulanan ana bulgular: premium yalnız
AI'ı açıyor, AI üretimde kapalı; ilk yemek kararı ~5. hafta, haftada 4 tartı şartı, hedef kayıp hızı yok; antrenman ekranında ~53 öğe; ana ekranda
protein/adım/kilo yok; arama yalnız ilk sözcükle sıralıyor; 33 yerde 'en-US'.
**Kararlar → ADR-091 (KABUL, Levent):** kayıt bedava + karar ücretli (zorunlu paywall kalkar, ADR-058 #107 yerine) · düzeltmeler 1.0.1 · motor
düzeltmeleri kaynakla önerilir (eşikler Levent onayına) · AI form görseli ve videosu insan denetimiyle (ADR-017 yasağı yerine).
**Kartlar:** M12 · K-1201..K-1224 (GitHub'a eşitlendi). **Sıradaki: Part 8a-1** → istem `plan/oturum-promptlari/evre-8.md` › "Part 8a-1 istemi".
**Açık:** rakip raporunun doğrulama turu (Antigravity, `arastirma/ham/rakip-dogrulama-2026-11-24.md` gelince depoya) · SANDBOX kabulü (13 Kas notu) ·
K-1035 Turkcell/duckdns engeli. Yerel `keel/` checkout'u dalsız eski commit'te (stash: "local paywall-review jpg"); çalışma kopyası `keel-main`.

## (önceki) DEVAM NOKTASI (13 Kas — 1.0 ONAYLANDI, Release Levent'te)
**13 Kas 09:51 UTC:** App Review tamam, "eligible for distribution" (gönderim 98753acc: 1.0 build 11 + grup + 2 abonelik). Yayın şekli ELLE: mağazaya Levent'in Release'iyle çıkar.
Release öncesi bakılacaklar: (1) SANDBOX kabulü (ADR-080 Ek 1 "onaydan sonra kapat" diyor; ama sonraki sürümlerin incelemesi de sandbox satın alır, kapatılırsa 1.0.1 incelemesi kilitlenir → karar gerekli); (2) K-1035 Turkcell/duckdns engeli (Türkiye'de Turkcell kullanıcısı sunucuya ulaşamayabilir); (3) Small Business Program, RevenueCat e-posta doğrulaması.

## (önceki) DEVAM NOKTASI (7 Kas — 1.0 build 11 + abonelikler App Review'da, yayın ELLE)
**Red (6 Kas, gönderim 0749ab29, build 10):** 2.1(b) App Completeness: abonelikler gönderimde yoktu. Neden: 28 Eki gönderimi build değiştirmek için
geri çekilince grup ve iki abonelik "Developer Rejected"e düştü; 30 Eki gönderimine yalnız sürüm girdi. Kod sorunu değil (Apple'ın iPad görüntüsünde paywall fiyatları doğru).
**Düzeltme (7 Kas, Levent onayıyla agent):** build 11 (kod aynı, `main` `7b6b524b`, EAS `87701d90`) → sürüme bağlandı; inceleme notuna 2.1(b) bölümü; reddedilen gönderim
iptal edildi, sürüm + grup + iki abonelik tek taslakta → **Waiting for Review** (4 öğe). Yayın şekli ELLE; Release Levent'te.
**Ders:** gönderimi geri çekmek ya da build değiştirmek ilk aboneliklerini gönderimden düşürür; yeniden gönderirken sürüm + grup + abonelikler aynı taslakta olmalı.

## (önceki) DEVAM NOKTASI (30 Eki — Evre 7 bitti, build 10 yolda)
Evre 7 (`plan/evre-7-urun-hissi.md`, inceleme + envanter `plan/evre-7-inceleme.md`, rakipler `arastirma/ham/evre7-rakip-kaliplari.md`): #688-#706 birleşti
(dört hata kök nedeni; Log a meal + Today's food yeniden; Add a move seçici, boş gün yok, gün silme onaylı; Edit program sade, Rebuild sonucu söylüyor;
antrenman öncesi/an/sonrası, geriye sayan dinlenme, Imperial plaka yuvarlama, nötr bitiş; tek kcal gerçeği; haptics; son basma turu 186/210).
Build 10 TestFlight'ta; ASC 1.0 build 10 **App Review'a gönderildi** (30 Eki, Levent), yayın ELLE; günlerce Waiting for Review kalırsa Contact Us (hafıza). Levent onayları ADR-090 Ek'te: 3 set, "call" kalır, bitiş formu kalır, K1 onaylı.
Levent'in gerçek hesabında 29 Eki 21:33 antrenmanı hâlâ açık (41 set): build 10'da bitirilebilir.

## (önceki) DEVAM NOKTASI (30 Eki — Evre 7 duraklatıldı, Levent sınavda; devam: `plan/oturum-promptlari/evre-7-devam.md`)
Birleşen: #688-#695 (dört hata + Add a move + boş gün yok); #696 açık (auto-merge). Yarım dallar GitHub'da: `mobile/684-log-a-meal` (Log a meal +
Today's food yeniden, kanıt bekliyor), `mobile/684-workout-flow` (antrenman akışı + Imperial yuvarlama, doğrulanmamış). Sonra genel bütünlük + 210 öğelik
basma turu, build 10. Levent'e sorulacaklar devam dosyasında.

## (önceki) DEVAM NOKTASI (29 Eki ~23:00 UTC — Evre 6 bitti, build 9 TestFlight yolunda)
Evre 6 (`plan/evre-6-ortalamayi-yakala.md`, denetim `plan/evre-6-denetim.md`) parçaları birleşti: #677 antrenman günleri tek kaynak + 7 gün + Train'den
gün ekleme · #679 #682 ABD yemek verisi (sunucuda 1,8 M USDA markalı, 5,4 bin FNDDS ev ölçüsü, 286 bin OFF ABD, pg_trgm arama) · #676 ayarlar (Gyms
yok, düzenlenebilir profil, çipler, rıza düğmesi) · #678 ilk kullanım rehberi, hareket ekranı, Progress animasyonu, klavye · #681 dolu alet · #683 yemek
kaydı (porsiyon, tek sayı + makrolar, düzelt/sil, 30 gün, son/sık/favori, hızlı ekleme, barkod kaçınca, öğün hatırlatması 4. tür) · #685 #686 #687 cila
ve persona turu (G/ 82 ekran). Build 9 (EAS 8ae4d687) otomatik TestFlight. Sırada: Levent TestFlight'ta bakar → ASC 1.0'a build 9 → Submit (Levent).
Levent onayları alındı (ADR-090 Ek 4): 18:00, 7 gün şablonu + ipuçları bu hâliyle, kendi programa gün ekleme (ADR-073 Ek 9
tersine), K1 listesi `.envanter/notes.md`. P2 kalanlar G raporunda.

## (önceki) DEVAM NOKTASI (29 Eki ~14:30 UTC — Evre 6: ortalamayı yakala, `plan/evre-6-ortalamayi-yakala.md`)
Build 8 TestFlight'ta ama **App Review'a gönderilmeyecek**: Levent "MVP olarak dahi hazır değil" dedi (yemek kaydı, ayarlar, bağlantılar, mock). Kararlar
ADR-090 (USDA + OFF ABD, öğün hatırlatması dördüncü tür, 7 gün uyarıyla, prototipsiz arayüz). Sıra: denetim → yemek verisi → yemek kaydı → antrenman/ayarlar/
bağlantılar → rehber/cila → build 9.

## (önceki) DEVAM NOKTASI (29 Eki ~13:55 UTC — Evre 5 son kontrol: düzeltmeler bitti, build 8 yolda)
Persona yürüyüşü bulguları `plan/son-kontrol-2026-10-29.md` (15 madde). Birleşenler: #659 GS-39 (bir kısa tartı haftası ilk kararı hafta 3'ten 5'e atar),
#662 küçük düzeltmeler (fotoğraf silme sistem uyarısı, düzeltmede Save, sabit ilerleme çubuğu, makine simgesi, About you listesi), prototip bölüm 11
(Levent onayı) → #663 sunucu `first-weeks › weighInWeek` (ADR-089), #668 This week tartı sayacı + antrenman hatırlatmasına satır (Ek 2: dördüncü tür yok),
#664 Your plan başta başlangıç kararı + protein, #665 başlangıç ağırlıkları tekerleği, #666 paywall kullanıcının kendi planıyla, #667 yavaş test bölündü.
Build 8 (EAS c7d753e7, otomatik TestFlight gönderimi). Sırada: Levent cihazda dener (kamera, sayaç, paywall) → ASC'de build 7 taslağının yerine build 8 →
Submit (Levent). K1 onayları `.envanter/notes.md` sonunda. Açık küçükler: ağırlık tekerleğinde tek lift "Not set"e dönmüyor; ilk seans adı A'dan başlamıyor;
6 gün seçeneği (ürün kararı); Dependabot 2 uyarı.

## (önceki) DEVAM NOKTASI (29 Eki ~11:30 UTC — Evre 5: pazara çıkmadan son kontrol; plan `plan/son-kontrol-2026-10-29.md`, devam `plan/oturum-promptlari/son-kontrol-devam.md`)
Build 7 TestFlight'ta; ASC 1.0'da build 7 bağlı, **taslak, gönderilmedi** (Levent durdurdu: fotoğraf akışı). #657 fotoğraf akışı baştan (CI'da).
Pazar araştırması `arastirma/ham/pazar-{rakipler,kullanici-sesi,cikis}-2026-10-29.md`. Sıradaki: persona yürüyüşü (ABD'li sporcu, 4 hafta; gün 1 gerçek
sunucu, haftalar 2-4 motor senaryo düzeneği `GoldenScenarioTests` + keel-sim sahte sunucu), bulguları düzelt, build 8.

## (önceki) DEVAM NOKTASI (29 Eki ~09:40 UTC)
**QA skill kuruldu** (`~/.claude/skills/`: mobile-ui-audit, mobile-ui-elevate, mobile-design-lab, mobile-app-studio; araştırma
`arastirma/ham/uygulama-qa-skill-2026-10-29.md`). Build 6'da tur: 7 bulgu. Düzeltmeler: #647 "+" yüzer (birleşti) · #653 arama harf düşürmez (birleşti) ·
#652 sekmeler kayıttan sonra yeniden okur · #654 Train haftası kart · #655 Progress parçaları kart (ADR-070 Ek 4; 2 test beklentisi K1 listesinde).
Sıradaki: PR'lar birleşince build 7 (`cd apps/mobile && npx eas build -p ios --profile production --auto-submit --non-interactive`) → ASC 1.0: geri çek, build 7 bağla, gönder (ELLE).
**ASC: 1.0 hâlâ build 5 ile incelemede; geri çekme yapılmadı.** Disk 29 Eki temizlendi (1.2 → 3.9 GB; Claude vm_bundles 11 GB Levent kararı).

## (önceki) DEVAM NOKTASI (29 Eki ~09:00 UTC)
**Levent build 6'da 1 dakikada 4 zayıflık buldu** ("+" solunda beyaz blok, Train hafta satırları güçsüz, tarama/yemek emin değil, Progress kas haritası altı
statik). Sıradaki: kapsamlı uygulama testi skill'i araştır (ego: YouTube/Reddit/X/web/GitHub) → kur → build 6'da çalıştır → düzelt → build 7 → ASC.
**ASC: 1.0 hâlâ build 5 ile incelemede; geri çekme yapılmadı.**

## (önceki) DEVAM NOKTASI (29 Eki — ÜRÜN DENETİMİ: build 5 kullanılabilir değil)
Levent TestFlight'ta denedi: programsız kalan hesapta antrenman yok, yemek araması eşleşmiyor, onboarding görünmedi. Bulgular ve sıra: `plan/denetim-2026-10-29.md`.
**1.0 (5) incelemede ama yayın şekli ELLE (29 Eki, Levent kararı):** onay gelse de mağazaya çıkmaz. Düzeltilmiş build ile güncellenir.
**Kapsam büyüdü (Levent, 29 Eki):** düğmeler, Log ikonları, "+" sayfası, Ayarlar, Account, paywall Account dahil her sayfa acımasız tur + AI slop analiziyle baştan. Plan: `plan/yeniden-yapim.md` (Evre 0 envanter → 1 kırık mantık → 2 görsel sistem, prototip önce → 3 yemek verisi → 4 son tur, build 6).
**Levent (29 Eki): ara kapı yok, döngü bitene kadar otonom.** Döngü talimatı `plan/oturum-promptlari/yeniden-yapim-dongu.md`; ilerleme `plan/yeniden-yapim.md › İlerleme`.
**Durum (29 Eki 04:10 UTC):** Evre 0 bitti · Evre 1, 2, 3 KODU main'de, simülatör kanıtları sabah (oturum düştü, Levent'in tek girişi gerekir).
- Envanter `plan/envanter-2026-10-29.md` · sayfa https://claude.ai/artifact/7Ew5GE2C1uECT7dYaCofKb · prototip https://claude.ai/artifact/3w4F4AyapNksScmgmgzpD6
- Evre 1: #619 programsız hesap (KANITLI) · #621/#622 yemek arama (sunucu üretim verisinde doğru) · #625 bugünün yemekleri · #626/#627 onay uyarıları, paywall, ilerleme çubuğu.
- Evre 2 (ADR-070 Ek 2): #630 bileşenler · #633 Ayarlar/Account/veri kaynakları/tek geri · #635 "+" + Saved·Undo · #639 This Week/Train/Progress/karar · #640 yemek ekranı · #641 antrenman (CI'da).
- Evre 3 (ADR-088): #632 birleşti, üretimde 2.897 OFF ürünü içe aktarıldı (03:22 UTC).
- K-9 (çift jeton yenileme) kırık değil: yalnız dev (HMR/çift yükleme), üretim kayıtlarında görülmedi.
- Simülatör hesabı: aynı Apple ID ile yeni hesap (Levent'in eski hesabı silindi), programı var (4 gün), RevenueCat promosyon premium 29 Kas'a kadar.
**05:35 UTC:** #643 (Evre 4.1 tutarlılık) birleşti, sahte sunucu görsel turunda doğrulandı; #644 onboarding prototip farkları ajanda. Metro gerçek sunucuda,
keel-main kendi node_modules'u ile (eski kopya bağı yok); uygulama main d1f0dc15 ile karşılama ekranında, Levent'in Apple girişini bekliyor.
**08:55 UTC:** kanıt turu tamam (envanter sayfası sürüm 3), build 6 EAS'te bitti ve ASC'ye yüklendi (TestFlight işleniyor). Kalan: ASC'de 1.0'ı incelemeden
geri çek → build 5 çıkar → build 6 bağla → yeniden gönder (ego lite ASC oturumu düşmüş; Levent girişi bekleniyor). Sonra döngü durur, Levent'e özet.
**Metro dersi:** `git pull` ile gelen `data/parameters/*.json` değişikliklerini çalışan Metro görmez (eski JSON sunar) → main değişince Metro'yu durdur,
`metro-tmp`'yi sil, yeniden başlat, uygulamayı kapat-aç; bunu OTURUM AÇIKKEN yapma (çift yenileme oturumu düşürür). Kanıt turunda main'i çekme.
**Sabah sırası (Evre 4):** (1) `.envanter/metro.sh` arka planda (keel-main artık kendi node_modules'u: eski kopya bağı kalktı), uygulamayı BİR kez
openurl ile aç; sonra kapatıp açma, dal değiştirme (HMR ikinci servis örneği oturumu düşürür). (2) Levent tek Apple girişi (ekran klavyesi ⌘K).
(3) Kanıt turu: envanterin her satırı + Evre 2 ekranları prototiple yan yana; `.envanter/shot.sh after-*` → `inventory.json › after` + `fixed` →
`build_page.py` → aynı dosya yoluyla yayın. Çıkış/silme gerektiren denemeler en sona. (4) Kırık kalmadıysa build 6 (EAS production) → TestFlight →
ASC 1.0: build 5 çıkar, 6 bağla, yeniden gönder (yayın şekli ELLE; Release Levent'te). (5) Levent'e: K1 listesi (test silme dahil) `.envanter/notes.md`.
Simülatör yardımcıları: `.envanter/shot.sh <ad>`, `.envanter/peek.sh`, `.envanter/slog.sh [süre]`. Evre 4 tutarlılık notları `.envanter/notes.md` sonunda.

## (önceki) DEVAM NOKTASI (28 Eki — 1.0 REDDEDİLDİ, düzeltildi, build 5 ile YENİDEN GÖNDERİLDİ: Waiting for Review)
**Red (28 Eki, gönderim 87ef804d, inceleme cihazı iPad Air 11" M3):** (1) **2.3.7** 6. mağaza karesinde "Try it free for 2 weeks" (ücretsiz/deneme atfı da fiyat sayılır);
(2) **5.1.1(iv)** HealthKit izninden önceki özel ekranda "Allow" düğmesi (Apple: "Continue"/"Next"). ADR-083, K-1036 (#616).
**Düzeltildi:** #617 (main `4787277a`): izin ya da sağlık rızası öncesi ekranların ana düğmesi "Continue" (onboarding sağlık verisi, Apple Health, tartı/yemek/durum rızası,
kamera), Ayarlar rıza satırı "Turn on", kilit satırı "Settings"; `permission-buttons.test.ts` korur; CI üçü yeşil. 6. kare "Data in, call out" (fiyatsız, `438add91`),
ASC'de orta boy setin 6'sı değişti, büyük boy set (sırası bozuktu: 06,02,03,04,01,05) 01→06 yeniden yüklendi. App Review notunun başına "RESUBMISSION" bölümü eklendi.
**Build 5** (1.0.0, EAS `77bdba26`) TestFlight'ta "Ready to Submit" ve sürüm 1.0'a BAĞLI (build 4 çıkarıldı, kaydedildi). İki ekran seti 01→06, hepsi işlendi.
**28 Eki: YENİDEN GÖNDERİLDİ** (Levent'in onayıyla agent, aynı gönderim `87ef804d`): 1.0 (5) + abonelik grubu + 2 abonelik "Waiting for Review". Yayın şekli otomatik.
Not: ilk gönderim 16→28 Eki "Waiting for Review"da kaldı; Levent'in Apple Support'a yazması incelemeyi başlattı. Uzun bekleyişte ilk hamle Contact Us.
Bekleyen (1.0.1): K-1034, K-1035 (Turkcell/duckdns). Dependabot #611 (actions) bakılacak.

## (önceki) DEVAM NOKTASI (16 Eki 16:05 — 1.0 (build 4) APP REVIEW'DA: "Waiting for Review")
**Gönderildi:** iOS 1.0 build 4 + abonelik grubu "Next Call" + 2 abonelik tek gönderimde (Levent Submit etti). Yayın şekli otomatik: onayda mağazaya çıkar.
**Beklerken / sonra (sırayla):** (1) Red gelirse Resolution Center mesajı → 3.1.2/5.1.1 kontrol listesi, düzeltme, build 5. (2) **22 Eki: RevenueCat webhook bağlandı** (onaydan ÖNCE: telefon erişimi
yalnız sunucu "aktif" deyince açıyor, `paywall.ts` confirmActive; webhook yokken App Review'un test satın alması "waiting"de kalırdı).
`keel-backend` webhook'u: Production + Sandbox, yalnız Next Call (App Store), HMAC imzalı, Authorization başlığı boş. VPS'te
`KEEL_REVENUECAT_WEBHOOK_SECRET` + `KEEL_REVENUECAT_API_KEY` (Levent girdi). Test olayı: RevenueCat yanıtı 200, logda
`POST /webhooks/revenuecat status=200`. Onaydan sonra kalan: SANDBOX kabulünü kapat (ADR-080 Ek 1);
RevenueCat e-posta doğrulaması; Small Business Program tarihi. (3) 1.0.1: K-1034 (paywall durum çubuğu + örnek kart kontrastı). (4) 4 Dependabot uyarısı (2 high) main'de.
(5) Pazarlama konuşması başladı (17 Eki): persona önce. (8) **21 Eki:** App Review hâlâ "Waiting for Review" (16 Eki'den beri, durum e-postası yok); 23 Eki'de değişmezse ASC › Contact Us ile durum sorusu (metni agent hazırlar, Levent gönderir). Pazarlama çalışması yerelde `.icerik/` (git dışı, DEVAM.md) + hafızada; repo public olduğu için buraya yazılmıyor. (7) **20 Eki: Turkcell duckdns.org'u SNI ile engelliyor** → Levent'in hattından sunucuya ulaşılamıyor; ABD/TR veri merkezleri 200, inceleme etkilenmez; çözüm api.getlure.xyz (K-1035, 1.0.1; getlure.xyz 2027-07-04'te biter, auto-renew kapalı). Contabo 'CVE yaması, host reboot olabilir' maili: tüm konteynerler restart=unless-stopped, docker enabled → kendiliğinden açılır. (6) Apple rehber güncellemesi 16 Eki: 2.5.19 uykuda özellik → AI katmanı yalnız yeni sürümle (K-533); 2.3.14 creative assets (ürün sayfası başlığı) kullanmıyoruz. Marka riski: "NextCall: Call Reminders".

## (önceki) DEVAM NOKTASI (16 Eki akşamüstü — HER ŞEY HAZIR, yalnız Submit Levent'te)
**Bitti bu oturumda:** ikon 6 · "N." (#609) ve paywall v2 (#610: örnek karar kartı, "Save %" mağaza fiyatından AŞAĞI yuvarlanır (61), faturalanan tutar kalın, Account sayfası sağ üstte) main'de.
ASC: 6 kare 1320×2868 olarak **6.9" yuvasına** yüklendi (önceki 1206×2622'ler 6.3"e düşmüştü, zorunlu 6.5" boştu → Submit reddedilirdi; 6.5" artık "Using 6.9""). App Review notu: hesap silme
"subscription screen › Account (top right) › Delete account". Abonelikler "Prepare for Submission", eksik yok; **ilk abonelik grubu sürümle aynı gönderimde** gider (grup sayfası › Add for Review).
**Build 4** TestFlight'ta ve sürüme BAĞLI (yeni ikon görünüyor). Levent telefonda baktı; abonelik inceleme görseli iki üründe yeni paywall (build 4 ekranı, 1242×2688). Görsel kusurlar K-1034 (M11). **Kalan:**
**Levent: abonelik grubu › Add for Review, sürüm › Add for Review, Submit.** Disk: takas dosyaları ~11 GB (tam jest yerelde koşturulmaz); Codex önbelleği silindi.

## (önceki) DEVAM NOKTASI (16 Eki öğleden sonra — mağazaya gönderim eşiğinde)
**Bitti (App Store Connect, Chrome'dan):** ad "Next Call: Lift & Diet Coach", alt başlık, kategori Health & Fitness / Food & Drink, içerik hakları, yaş 18+ (Medical = Infrequent),
tıbbi cihaz değil beyanı, gizlilik etiketi YAYINDA (Health/Fitness: App Functionality + Analytics; User ID, Product Interaction: App Functionality; Purchases: + Analytics; takip yok),
açıklama/tanıtım/anahtar kelime/destek URL/telif, 6 mağaza karesi v3 (1206×2622, `docs/magaza/marketing/out/medium`), fiyat Free + 175 ülke (Mac/Vision Pro kapalı),
abonelik grubu "Next Call": `nextcall.premium.monthly` $12,99 + `nextcall.premium.yearly` $59,99, ikisinde 2 hafta ücretsiz teklif + inceleme görseli (`docs/magaza/review/paywall-review-1242.jpg`),
App Review notları + iletişim, yayın şekli OTOMATİK. Business: Paid Apps yeni sözleşme + vergi formu (Levent), Small Business Program başvurusu (Levent).
**Bitti (RevenueCat):** proje "Next Call" (4ae6de16), App Store uygulaması + .p8 (Key UP255KFAQJ; dosya `~/.secrets/nextcall/`, 600), ürünler, entitlement `premium`, offering `default` (current, $rc_monthly/$rc_annual);
EAS production env `EXPO_PUBLIC_REVENUECAT_APPLE_KEY` girildi. Webhook + gizli REST anahtarı (VPS) yayından sonra.
**Build 3** (1.0.0) TestFlight'ta, sürüme bağlı; Levent telefonda paywall'ı gördü (fiyatlar ve deneme doğru, Restore + Terms/Privacy kaydırınca görünüyor).
**Sürüyor (iki ajan, PR açacaklar):** (1) ikon: Levent seçti **6 · "N." koyu odak** (`docs/magaza/icon/options/opt6.*`) + açılış görseli, Expo şablon görselleri temizlenir;
(2) **paywall v2** (Levent onayladı, `prototip/paywall-v2.*`): hero karar kartı, "SAVE %" mağaza fiyatından, yapışkan CTA, hesap işlemleri "Account" sayfasında.
**Sıradaki (sırayla):** iki PR'a inceleme → birleştir → `cd apps/mobile && npx eas build -p ios --profile production --auto-submit --non-interactive` (build 4) → App Store Connect'te sürüme build 4'ü bağla →
App Review notunda hesap silme yolunu "Account (paywall üstü) / Settings › Delete account" diye güncelle → abonelik inceleme görselini yeni paywall'la değiştir → Levent telefonda 5 dk →
**Add for Review → Submit (Levent)**. Not: App Store'da "NextCall: Call Reminders" adlı başka bir uygulama var (farklı kategori) — marka riski, yayından sonra bakılır.
**Disk dar** (~1,7 GB): jest/Docker koşturma yok; `~/Library/Caches` (Codex 2,3 GB vb.) Levent'in.

## (önceki) DEVAM NOKTASI (16 Eki — YAYIN Oturum 1 BİTTİ: yayın öncesi kod)
**Oturum 1 ÇIKIŞ (main `6b6946d6`, anayasa denetimi passed):** #602 K-908 `/health` 503 → 200 (release.sh bekler) · #603 K-905 öncü göstergeler
(mevcut tablolardan, `ssh keel-vps /opt/keel/deploy/weekly-report.sh`; 5 kişiden küçük grupta oran yok; ADR-081; rıza amacı ve politika güncellendi, sürüm 5) ·
#604 K-817 hız sınırı (hesap/adres ayrı tablo, dolunca en erken dolan atılır; `edge` ağı 172.30.250.0/24 sabit; ADR-082) · #605 K-704 RevenueCat REST tazeleme
(webhook'tan 300 sn sonra iki yönde söz sahibi, `answered_at` V50; TRANSFER alıcısı; hesap silinince müşteri kaydı da silinir, anahtar yokken üretimde bekler) ·
#606 K-816 metin dışı kontrast 3:1 (`edge` belirteci; Levent onayladı). İncelemeler: release testi boş geçiyordu, öncü göstergelerde küçük grup = tek kişi,
hız sınırında dolunca sayımsız geçiş + alt ağ, RevenueCat'te ödeyen kullanıcı kilitlenmesi + iadeden sonra geri açılma + gecikmeli webhook düşmesi → hepsi düzeldi.
**Sıradaki:** YAYIN Oturum 2 (K-984 TestFlight + cihaz turu) — K-983'ten sonra; Oturum 3 (mağazaya çıkış) — K-1001 ad + K-805 vergi/banka.
**Levent'i bekleyen:** K-983 ASC deneme · K-1001 ürün adı · K-805 mali müşavir + ASC vergi/banka · dış TestFlight grubu (K-904) · **RevenueCat gizli API anahtarı
VPS'te `KEEL_REVENUECAT_API_KEY`** (yokken silinen hesapların RevenueCat kaydı bekler, her 5 dk bir hata satırı) · (isteğe bağlı) K-976 App ID.
**Not:** ilk yayında `edge` ağı yeniden yaratılır (kısa kesinti, ADR-082 #7); privacy.md silme paragrafına RevenueCat müşteri kaydı silme cümlesi K-1033'te (anahtar canlı olunca).

## (önceki) DEVAM NOKTASI (15 Eki gece — ADR-080: en hızlı temiz yayın)
**Plan:** `plan/oturum-promptlari/YAYIN.md` — Oturum 1 yayın öncesi kod (şimdi başlayabilir) · Oturum 2 K-984 TestFlight + cihaz turu (K-983'ten sonra) ·
Oturum 3 mağazaya çıkış (K-1001 ad + K-805 vergi/banka hazır olunca). Önce sessiz yayın; pazarlama ve klipler/AI/Live Activity M11 (güncellemeler).
**Levent'i bekleyen:** K-983 ASC deneme · K-1001 ürün adı · K-805 mali müşavir + ASC vergi/banka · dış TestFlight grubu (K-904) · (isteğe bağlı) K-976 App ID.

## (önceki) DEVAM NOKTASI (15 Eki gece — M9a Part 4 BİTTİ: Part 4 ÇIKIŞ = M9a ÇIKIŞ (kod))
**Levent'i bekleyen:** K-983 (App Store Connect 2 haftalık deneme) → sonra K-984 (TestFlight derlemesi + cihaz turu; prompt `YENI-YUZ-part4-devam.md` › "K-984 prompt'u"). K-976 Facebook App ID (`EXPO_PUBLIC_FACEBOOK_APP_ID`, EAS ortam değişkeni) cihaz turundan önce gelirse Story gerçek yoldan denenir.
**Sonra:** M9 Part 3 (beta kohortu, K-904) → `plan/oturum-promptlari/M9-part3.md`. Ayrıntı DURUM › M9a ilerleme › Part 4 ÇIKIŞ.

## (önceki) DEVAM NOKTASI (15 Eki akşam — M9a Part 4 devam-2, Tur 4 bitti)

## (önceki) DEVAM NOKTASI (15 Eki — M9a Part 4 token sınırında durdu)

## (önceki) DEVAM NOKTASI (10 Eki gece — M9a Part 3 BİTTİ)
**Sıradaki session: M9a Part 4 · Kalan + kapanış** → `plan/oturum-promptlari/YENI-YUZ-kod.md` › "Part 4 prompt'u"; ayrıntı DURUM › M9a ilerleme › Part 3 ÇIKIŞ.
İlk iş K-1013 (yürüyüş düzeltmeleri) + K-1014. Levent'i bekleyen: K-983 (ASC deneme), K-976 Facebook App ID, K-977 kapsamı.

## (önceki) DEVAM NOKTASI (9 Eki akşam — M9a Part 3 YENİ SESSION'A DEVREDİLDİ)
**Devam:** `plan/oturum-promptlari/YENI-YUZ-part3-devam-2.md` (yeni session prompt'u başında; açık PR'lar, kalan iş, Levent'e sorular, simülatör düzeneği `../keel-sim/.sim/`, ajan talimatı `ajan-brief.md`).

## (önceki) DEVAM NOKTASI (9 Eki — M9a Part 3 duraklatıldı)
**Devam:** `plan/oturum-promptlari/YENI-YUZ-part3-devam.md` (açık PR'lar, duraklatılan 4 ajan, kalan sıra, Levent'e 5 soru). Tablo: DURUM › M9a ilerleme › Part 3 başı.

## (önceki) DEVAM NOKTASI (8 Eki gece — M9a Part 2 BİTTİ)
**Sıradaki session: M9a Part 3 · Ana ekranlar** → `plan/oturum-promptlari/YENI-YUZ-kod.md` › "Part 3 prompt'u"; ayrıntı DURUM › M9a ilerleme › Part 2 ÇIKIŞ.
Önce `prototip/kullanici-testi.md` (iki kullanıcı yürüyüşü). Levent'i bekleyen: K-983 (ASC 2 hafta deneme), K-976 Facebook App ID (Part 4).

## (önceki) DEVAM NOKTASI (7 Eki gece — M9a Part 1 BİTTİ, 10/10 görev birleşti)
**Sıradaki session: M9a Part 2 · Sunucu + onboarding** → `plan/oturum-promptlari/YENI-YUZ-kod.md` › "Part 2 prompt'u"; ayrıntı DURUM › M9a ilerleme › Part 1 ÇIKIŞ.
Levent'e 4 soru (Part 1 ÇIKIŞ › Yeni sorular) + K-983 (App Store Connect 2 hafta deneme) Part 2 başında.

## (önceki) DEVAM NOKTASI (7 Eki — Faz 5 Part 3 BİTTİ: kararlar ve kartlar hazır)
Faz 5 kapandı. ADR-070..078 **KABUL** (Levent); ADR-016 → 070, ADR-054 → 076 yerini aldı; ADR-058 ve ADR-018'e Ek 1; anayasa U7'ye telafi tanımı.
Kod kilometre taşı **M9a · Yeni yüz**: K-951..K-984 + K-910 (GitHub'da, proje 2). Kurallar `plan/yeni-yuz-kurallar.md`.
**Sıradaki session: M9a Part 1 · Temel + motor** → prompt `plan/oturum-promptlari/YENI-YUZ-kod.md` › "Part 1 prompt'u" (skill `oturum-baslat`).
**ADR-079 (7 Eki, Levent): görev başına aktarım yok** — token ürünü kaliteyle bitirmeye; öğrenme proje sonunda bitmiş kodun analiziyle (biriken
"Aktarım bekliyor" listeleri M8, M9 oraya girer). Skill'ler, CLAUDE.md, prompt'lar ve hafıza (`toplu-mod`) güncellendi.
Levent'i bekleyen: K-983 (App Store Connect 2 haftalık deneme, Part 2 başı) · K-976 Facebook App ID (Part 4) · pazarlama kuralı (Apify raporlarıyla, sonra).

## Şu an
**Faz 5 Part 3 BİTTİ (7 Eki) — ADR-070..078 KABUL, M9a kartları (35) GitHub'da; sıradaki M9a Part 1 (`YENI-YUZ-kod.md`).** Levent cevapları (ADR-071): deneme 2 hafta · Meta App ID Story görevinde · telafi tanımı · rekabet v1'de yok · pazarlama kuralı sonra · logo kalıcı · kardiyo Güray solo (KRD24: yağ kaybında 3-5 × 30 dk ağırlıktan sonra) + kullanıcı özgürlüğü · motor 3 günün altını önermez. Prototipten bilerek ayrılanlar: kardiyo 3 × 30, 1. hafta "2 gün" yok (taşıma), hamstring 4 set işaretlenmez. Kaynaksız: "aralığın altı → hafiflet" (kod session'ında aranır, yoksa çıkar). K-977 (videoya gömme) v1.x'e kayabilir.
**Faz 5 Part 2 BİTTİ (7 Eki) — tur 3 Levent onaylı, akış testi 10/10; sıradaki Part 3 (ADR'ler + görev kartları, `UIUX-part3.md`).** Tur 2 hükmü (`verdicts-r2`, 37): "çok daha iyi, mükemmelden uzak"; eksik **kullanıcının işe karışabilmesi**. Cevaplar: turkuaz · deneme "ilk karar + 3 gün" (Apple sabit süre → **2 hafta**, onay bekliyor) · geç kayıt sayar · kardiyo Güray (YAG25: 2 × 30 dk, ağırlıktan sonra). Tur 3: deneyim sorusu, **kendi programı akışı + program incelemesi** (K-36, K-11), başlangıç ağırlıkları, bugünü/programı değiştir, kardiyo, oturumda duraklat/sonra doldur/düzelt/analiz satırı, kutlamalı antrenman sonu (Apple Watch kalorisi, kas haritası), paylaşımda "the call" yok + video, 1. hafta kararı onayla/değiştir. Prototip aynı adres (sürüm 3): https://claude.ai/artifact/RzN9fM7BLhDrHjUMntmkXK · değerlendirmeler `verdicts-r3` (tur 2 notları dizinde). Strateji: `prototip/tur2-strateji.md` (tur 3 bölümü). Sıradaki: Levent gezer → `ArtifactData list verdicts-r3` → işle → onay → ADR'ler + görev kartları.
**Yön kararı verildi → ADR-069 (7 Eki, Levent):** odak salonda ağırlık çalışan, vaat "haftanın kararı ve nedeni"; onboarding aha = başlangıç kararı; 3 sekme (Bu hafta · Antrenman · İlerleme) + tek "+"; yüzeyden inenler (kesimi Levent bana bıraktı): koç çubuğu, projeksiyon+SCOFF, tarifler, beslenme sekmesi, what-if/geçmiş ayrı ekranı, 4 onboarding ekranı, paragraflar. Rota `plan/faz5-rota.md`; test yalnız Levent.
**Faz 5 Part 1 (araştırma) BİTTİ (7 Eki) → sıradaki Faz 5 Part 2 · yeni yüzün tıklanabilir prototipi** (`plan/oturum-promptlari/UIUX-part2.md`, kod yok; envanter + prototip ADR-069 iskeletiyle). Sentez `arastirma/06-faz5-yuz.md`; ham `arastirma/ham/M0-M4`. Apify 2,39 / 5 $ (döngü 5 Kas). 13 ADR adayı (06 §7): B7 cevaplandı (başlangıç kararı); B4, B11, B13, B8+B10 Part 2 başında Levent'e. TestFlight'a düştü (Levent, 7 Eki); `ascAppId` `6819852276` → #413 birleşti (mağaza derlemeleri artık etkileşimsiz). K-903 kapanışı: TestFlight'tan cihaza kurulum teyidi (Levent). Faz 5 raporu (artifact): https://claude.ai/artifact/EwXQjThT6LGLhFe5hFWokR. Ayrıntı: "Faz 5 ilerleme".
**M9 Part 2 (TestFlight ve cihaz) KAPANDI (7 Eki) → M9 ara · UI/UX revizyonu (ADR-067, Levent: Part 3 ertelendi).** Uygulama gerçek iPhone'da gerçek sunucuyla çalıştı (giriş, HealthKit, kamera, K-618, VoiceOver); deneyim çalışmadı. #408, #409, #410; K-308, K-618 `done`; K-909, K-910 yeni. Sıradaki: **Faz 5 · ürünün yüzü (ADR-068)** — önce araştırma (reklam istihbaratı/Apify, akış kıyası, tutundurma, sosyal döngü), sonra prototip: `plan/oturum-promptlari/UIUX.md`. Apify hazır (7 Eki): `leventcan`, FREE, aylık 5 $ kredi; anahtar `~/.keel-secrets/apify-token` (600, doğrulandı). Mağaza derlemesi 1.0.0 (2) bitti; TestFlight gönderimi EAS ücretsiz sırasında "in queue" (7 Eki ~01:00, Levent expo.dev › submissions). Sonraki oturum: düştü mü bak → `ascAppId` (ASC › App Information › Apple ID) → `eas.json › submit.production.ios`, K-903 kapanır. Takılı kalırsa: `.ipa` indir → Transporter ile Levent yükler.
**M9 Part 1 (Sunucu ayakta) BİTTİ (6 Eki)** — sunucu canlı `https://keel-beta.duckdns.org/health`; K-907 #404, K-901 #405, K-902 #407 (CI → VPS otomatik); ADR-064, ADR-065 (+ Ek 1), ADR-066 (+ Ek 1). Aktarım bekliyor: `docs/aktarim/M9/README.md` 1-3. Sıradaki: M9 Part 2 (`plan/oturum-promptlari/M9-part2.md`).
**M8 KAPANDI (5 Eki, kod)** — Part 2: K-802 #385, K-804 #389, K-810 #391, K-814 #392, K-811 #393, K-813 #394, K-807 #395, K-812 #398 + #400, K-818 #402 (+ #386); ADR-061, ADR-062, ADR-063 (Levent: fatProxy dışa aktarmada, silmede Apple yeniden onayı, kontrast M9'da prototiple). Aktarım bekliyor: `docs/aktarim/M8/README.md` 1-14. Açık: iletişim adresi (Levent). Cihaz işleri (K-308 → K-815, K-618…) ve sırlar (Apple `.p8`, RevenueCat) M9'da. Sıradaki koşu **M9 · Beta** (`plan/oturum-promptlari/M9.md`, `M9-part1.md`).
**M8 Part 1 (Metinler ve envanter) BİTTİ (4 Eki)** — ADR-059 (+ Ek 1), ADR-060; K-801 #375, K-808 #377, K-806 #378, K-809 #379, K-803 #380, #381; yasal sayfalar canlı (`leventtcaan.github.io/keel/`). Disk 20 GB (Docker budandı). Aktarım bekliyor: `docs/aktarim/M8/README.md` 1-5. Açık: iletişim adresi (Levent). Sıradaki: M8 Part 2 (`plan/oturum-promptlari/M8-part2.md`).
**M7 KAPANDI (4 Eki, kod)** — Part 2: K-705 #368, K-702 #369, K-706 #372, K-707 #373 (auto-merge); ADR-056 Ek 1, ADR-057, ADR-058 (105-107 Levent: zorunlu paywall, iOS'ta duraklatma yok, deneme hatırlatması). Cihaz/sandbox ve mağaza kurulumu Levent'te (K-308, RevenueCat, ASC). Aktarım bekliyor: M7 (`docs/aktarim/M7/README.md` 1-6). **Disk 1,5 GB** → Levent. Sıradaki koşu **M8 · Uyum ve yasal** (`plan/oturum-promptlari/M8.md`, `M8-part1.md`).
**M7 Part 1 (Yetki sunucuda) BİTTİ (4 Eki)** — ADR-056; K-701 #364, K-703 #366 birleşti; K-704 (REST tazeleme, RevenueCat hesabı sonrası) ve K-705 (durum ucu, Part 2) açıldı; para/mağaza hazır değil (ADR-012 Ek 1). Aktarım bekliyor: `docs/aktarim/M7/README.md` 1-2. Sıradaki: M7 Part 2 (`plan/oturum-promptlari/M7-part2.md`).
**M6 KAPANDI (4 Eki, kod)** — Part 4: K-615 #354, K-616 #356, K-609 #357, K-612 #358, ADR-055 metinleri #361, K-617 #362; ADR-053/054/055; sorular 87-104 cevaplı (ADR-055). Açık: K-618 (fotoğraf yedekten hariç, K-308 sonrası). Aktarım bekliyor: M6 (`docs/aktarim/M6/README.md` 1-19). **Disk 1,2 GB** (Docker 17 GB + başka uygulamaların önbellekleri — Levent). Sıradaki koşu **M7 · Abonelik** (`plan/oturum-promptlari/M7.md`, `M7-part1.md`).
**M6 Part 3 (Efor ve fotoğraf) BİTTİ (4 Eki)** — K-604 #347, K-614 #349 (K-601'den bölündü), K-601 #350, K-602 #351 birleşti; aktarım bekliyor (`docs/aktarim/M6/README.md` 11-14); sorular 97-101 (97 ve 101 veri kararı). Simülatör turu yok (disk 2,3 GB, sunucu yok). Sıradaki: M6 Part 4 (`plan/oturum-promptlari/M6-part4.md`).
**M6 Part 2 (Projeksiyon, sağlık kapılı) BİTTİ (4 Eki)** — ADR-050 (sağlık kapısı, Levent KABUL), ADR-051, ADR-052; K-605 #342, K-607 #344, K-613 #345 (K-606'dan bölündü), K-606 #346 birleşti; aktarım bekliyor (`docs/aktarim/M6/README.md` 7-10); sorular 94-96. **Repo public** (CI dakikası bitti, Levent'in kararı). Sıradaki: M6 Part 3 (`plan/oturum-promptlari/M6-part3.md`).
**M6 Part 1 (Geçmiş ve sinyaller) BİTTİ (4 Eki)** — K-535, K-534, K-608, K-603, K-611, K-610 birleşti (#333-#341); aktarım bekliyor (`docs/aktarim/M6/README.md` 1-6); sorular 87-93; Part 2 başında sağlık kapısı soruları. Sıradaki: M6 Part 2 (`plan/oturum-promptlari/M6-part2.md`).
**M5 KAPANDI (3 Eki, kod)** — Part 4: K-514 #327, K-408 #328, K-515 #329 (cihazsız kısım), spike ADR-047/048; cihaz adımları (K-308 → K-510, K-515, K-426) Levent'te. Sıradaki koşu **M6** (`plan/oturum-promptlari/M6.md`, `M6-part1.md`). Aktarım bekliyor: M5 (`docs/aktarim/M5/README.md` 1-35). 73, 78-85 → ADR-045 (hepsi önerilen; ADR-044 KABUL); K-308 yok → K-510/K-515 kod + ADR taslağı; disk: Levent Docker'ı temizleyecek (soru 80), o zamana kadar DB testi CI'da, simülatör beklemede.
**M5 Part 3 (Koç yüzü + sağlayıcı) BİTTİ (3 Eki)** — ADR-043 (koç sınıflandırır, cümle yazmaz) + 11 görev birleşti (#314-#325); aktarım bekliyor (`docs/aktarim/M5/README.md` 20-30). Simülatör turu **disk yüzünden ertelendi** (soru 80). Sorular 78-85.
**M5 Part 2 (Koç altyapısı) BİTTİ (3 Eki)** — ADR-041 işleri + K-503, K-505, K-506, K-508, K-504 birleşti; yalnız sahte sağlayıcı; aktarım bekliyor (`docs/aktarim/M5/README.md` 10-19); sorular 74-77, **76 K-509'dan önce**.
**M5 Part 1 (Motor ve check-in) BİTTİ (3 Eki)** — ADR-037 işleri, K-516, K-512, K-513, K-501, K-502 (+ K-518, K-519, K-520) birleşti; aktarım bekliyor; K-430 Levent'te.
**M4 KAPANDI (2 Eki, kod)** — Part 4: K-410 bildirimler, K-411 dinlenme arka planda, K-412 Health'e yazma, K-423 tarifler
telefonda. Cihaz adımları (K-308) ve klipler (K-419) Levent'te. Sıradaki koşu **M5** (`plan/oturum-promptlari/M5.md`).
**M4 Part 1 (Bugün ve ölçüm) BİTTİ (1 Eki)** — K-231, K-230, K-420, K-401, K-409, K-402, K-404 birleşti; K-308 cihaz adımı Levent'te.
**M3 · Mobil kabuk KAPANDI (1 Eki, kod)** — cihaz derlemesi + TestFlight hariç.
Aktarım bekliyor: M1 (akşam kısmı), M2, M3 (`docs/aktarim/M3/README.md` 1-15). Sıradaki koşu **M4 · Günlük akış**, dört
part (`plan/oturum-promptlari/M4.md`, `M4-part1.md`). M0, M1, M2 kapandı.
Çalışma modu değişti → **ADR-019:** teknik işte agent karar verir, uygular, PR'ı `--auto --squash` ile birleştirir
(dal koruması: iki CI kontrolü zorunlu). Levent'i bekleyen: ürün kapsamı, para, sağlık/regülasyon, kullanıcı
verisinin dışarı gitmesi, hesap/sır, mağaza yayını, kişisel iş.

## Şu anki koşu — M1 kalanı + M2 (29 Eyl akşam, toplu mod; bağlam sıkışırsa buradan devam)
Prompt: `plan/oturum-promptlari/M2.md`. Levent paralelde başka işte; bu session M1 kalanını (ADR-020) ve M2'yi uygular,
aktarıma **başlamaz**; bitince M3 prompt'unu yazar (`plan/oturum-promptlari/M3.md`). **Session kapanmaz:** Levent dönünce
M1 (bu session'ın yaptığı kısım) ve M2 aktarımı bu sohbette yapılır.
**Her görev döngüsü:** `gorev-baslat` → test önce (geçerli RED) → kod → `./gradlew build` → pr-review-toolkit ajanları →
bulgular TDD ile + mutasyonla kanıt (betik: yedekten geri yükle, `git checkout` DEĞİL) → `docs/aktarim/<M>/<K-ID>.md` →
PR `--auto --squash` → bu tablo. Paralel iş: `git worktree` (`../keel-<iş>`).

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-101 değişikliği (NO_DECISION_YET gerekçeli, U14 çapa zorunlu) | ✅ birleşti | #143 | `M1/K-101.md` › ADR-020 kısmı |
| build: `tasks.register<Test>` + deprecation = kırmızı build | ✅ birleşti | #144 | (küçük) |
| K-104 kalanı (LEA, hızlı kayıp → daralt; tek hard stop) | ✅ birleşti | #145 | `M1/K-104.md` › ADR-020 kısmı |
| K-110 basamak 3 (L-12 iki sinyal) | ✅ birleşti | #146 | `M1/K-110.md` › ADR-020 kısmı |
| K-106 omurga (+ ADR-021 "sabit" ölçümü) | ✅ birleşti | #147 | `M1/K-106.md` |
| K-107 kalori merdiveni | ✅ birleşti | #148 | `M1/K-107.md` |
| K-114 başlangıç hedefi (+ `arastirma/ham/H6` Mifflin) | ✅ birleşti | #149 | `M1/K-114.md` |
| K-112 montaj (+ ADR-022 sıra; spesifikasyon 24/24 gerçek; mini cut WC-20) | ✅ birleşti | #150 | `M1/K-112.md` |
| K-113 altın senaryolar (37 yolculuk + DataSufficiency söz hatası düzeltildi) | ✅ birleşti | #152 | `M1/K-113.md` |
| K-115 sapma kalibrasyonu (aralık: formül + tartı payı; son iki pencere anlaşmalı) | ✅ birleşti | #153 | `M1/K-115.md` |
| tooling: git guard worktree dalını görür | ✅ birleşti | #151 | (küçük) |
| **M2** K-202 PostgreSQL + Flyway (+ ADR-023) | ✅ birleşti | #154 | `M2/K-202.md` |
| K-201 sözleşme v1 (+ ADR-024) | ✅ birleşti | #155 | `M2/K-201.md` |
| K-215 ortak altyapı (hata, SafeLog, health) | ✅ birleşti (gerçek Tomcat'te V3 sızıntısı bulundu, düzeltildi) | #156 | `M2/K-215.md` |
| K-203 kimlik (+ ADR-025) | ✅ birleşti; güvenlik incelemesi 3 bulgu düzeltildi | #157 | `M2/K-203.md` |
| K-204 rıza | ✅ birleşti; inceleme: AI rızası sağlayıcıya bağlandı, `seq` sırası | #158 | `M2/K-204.md` |
| K-205 profil | ✅ birleşti; inceleme: katı JSON tipleri | #159 | `M2/K-205.md` |
| K-207 besin spike (ADR-008 güncellendi) | ✅ main | — | `M2/K-207.md` |
| K-206 ölçüm (+ ADR-026) | ✅ birleşti; inceleme 5 bulgu düzeltildi | #160 | `M2/K-206.md` |
| K-210 antrenman kaydı | ✅ birleşti; inceleme 6 bulgu düzeltildi | #161 | `M2/K-210.md` |
| K-214 gizlilik (silme, dışa aktarma, egress; V7) | ✅ birleşti; inceleme: silme tekrar denenmiyordu, silinen hesabın token'ı yazıyordu → düzeltildi | #162 | `M2/K-214.md` |
| K-218 set tipi, yük modeli, e1RM (+ H3 B15) | ✅ birleşti; inceleme: int taşması, tekrar/RIR tavanı | #163 | `M2/K-218.md` |
| K-219 hareket kataloğu (40 hareket) | ✅ birleşti; inceleme: takas deseni, T-bar, face pull; K-210 beklentisi veriye göre | #164 | `M2/K-219.md` |
| K-211 program (V8, 6 şablon taslak) | ✅ birleşti; inceleme: iç içe okuma, eşzamanlı değiştirme 500, kol hacmi K-61 | #165 | `M2/K-211.md` |
| K-208 besin aralığı + barkod (V9, + H7) | ✅ birleşti; inceleme: etiket sınırı kaynaksız yön, UPC-E, göç yorumu; CI sıralama testini yakaladı | #166 | `M2/K-208.md` |
| K-209 öğün + günlük bütçe (V10) | ✅ birleşti; inceleme: boş assertion, tekrar gönderim sırası | #167 | `M2/K-209.md` |
| K-212 Snapshot + karar kaydı (V11) | ✅ birleşti; inceleme: döngü sorusu herkesten alınıyordu, yaş 0 → 500, dışa aktarmada yağ alanı | #168 | `M2/K-212.md` |
| K-213 check-in soruları + soru bütçesi | ✅ birleşti; inceleme: sorulan soruya 400 (veri GET→POST arasında değişince), GET/POST hafta kuralı ayrıydı, `needed` sonsuz döngü riski, aynı gün iki ölçüm | #171 | `M2/K-213.md` |
| K-216 kararı hedeflere uygula + geri al (V12) | ✅ birleşti; inceleme: bayat karar, split sığmayınca apply reddi, hedefsiz plan, LEA tabanı (soru 11); CI: text block boşluğu | #172 | `M2/K-216.md` |
| K-220 uyum kayıtlardan (WeekTally) | ✅ birleşti; inceleme: adım hedefi geriye uygulanıyordu, plandan önceki haftalar, K-216 yarışı (satır kilidi) | #174 | `M2/K-220.md` |
| K-217 programa yansıma (V13 tut/deload/dinlenme, V14 sonraki seans) | ✅ birleşti (iki PR); inceleme: aynı gün tutma kapanmıyordu, check-in'de başlayan tutma önceki hedefi kaçırıyordu, tek taraflı çift artış, eksik set, geç biten antrenman hedefi geri alıyordu; CI: List.of().contains(null) | #175, #176 | `M2/K-217.md` |
| K-221 TrainingStatus (set kaydından) | ✅ birleşti; inceleme: kayıt tutmayana iki haftada bir tam mola, dinlenme haftası kendini tetikliyordu, tutma haftaları gün/7, durum her okumada | #177 | `M2/K-221.md` |
| K-225 profil: 18+ ve kısıt alanı rızada (ADR-027 #13, #14) | ✅ birleşti; inceleme: kesin-18 ADR'ye yazıldı, ADR-015 tablosu | #182 | `M2/K-225.md` |
| K-223 motor: ADR-027 #0, #1, #11b, #19 | ✅ birleşti; inceleme: L-4 LEA artışını eziyordu (güvenlik), kadın penceresi, pay sınır testi | #183 | `M2/K-223.md` |
| K-226 FDC Foundation + SR Legacy (V15) | ✅ birleşti; inceleme: negatif karb Foundation'ı düşürüyordu, fl oz, eski sürüm satırları | #184 | `M2/K-226.md` |
| K-224 iç yağ tahmini (RFM + referans görünüş, V16) | ✅ birleşti; inceleme: bel 9 → RFM −336 → +6.720 kcal (olanaksız değer artık yok sayılıyor), "küçüğü" bulk kapılarını susturuyordu (artık kurala göre alt/üst), belge "yalnız kapı" diyordu | #185 | `M2/K-224.md` |
| K-222 faz/hard stop uygulaması, DECIDE_FOR_ME, döngü sorusu (V4), genel etiket | ✅ birleşti; inceleme: hard stop geri alınıyordu (artık 409), pencerede tartı yokken cut hedefi kalıyordu, "saklanmaz" metni; soru 23, 24. Mini cut → K-227 (M3) | #186 | `M2/K-222.md` |

**M1 önceki koşu** (öğleden akşama, hepsi birleşti): K-101 #134 · K-102 #135 · K-103 #136 · K-104 ilk kısım #137 ·
K-105 #138 · K-108 #139 · K-109 #140 · K-110 ilk kısım #141 · K-111 #142. Aktarım dosyaları `docs/aktarim/M1/`.

**Kararlar:** ADR-020 (L-1…L-13, M2/M3 ön kararları). Apple kimlikleri (Team/Bundle/Services ID): Levent "sonra vereceğim"
dedi → kod değer beklemeden yazılır, yapılandırmadan okunur; session sonunda sorulacak.


**ADR-037 işleri (Part 4 sonu, cevaplardan):** K-435 mola haftası susar #268 ✅ · K-433 figür cinsiyete göre #269 ✅ ·
M5 Part 1 başına: K-429 (rıza metni `2-draft`; 26 backend test isteği tek sabite), K-428, K-430, K-431, K-432 (backend),
K-434 (onboarding adımı; akış testi yürüyüşü değişir → K1 notu). Aktarım `docs/aktarim/M4/ADR-037-isleri.md` (README 23).

## ▶ DEVAM NOKTASI (3 Eki — M5 Part 3 BİTTİ; session açık, aktarım bekliyor)
Bu session'da sıradaki iş **Part 3 aktarımı** (`docs/aktarim/M5/README.md` 20-30; Part 1-2'nin 1-19'u da bekliyor). Sonra **M5 Part 4**
(`plan/oturum-promptlari/M5-part4.md`, Part 3 sonunda güncellendi): önce disk (soru 80), sorular 78-85, ertelenen simülatör turu.

## M3 ilerleme (tek doğru kaynak — her part başında okunur, sonunda yazılır)
Ortak talimat `plan/oturum-promptlari/M3.md`. Part prompt'ları `M3-part1.md`, `M3-part2.md`, `M3-part3.md`.

| Part | Görevler | Durum |
|---|---|---|
| 1 · Temel | 0a disk, 0b sorular → ADR-028 · K-301, K-302, K-303, K-307 · Dependabot #2 | ✅ bitti (30 Eyl) |
| 2 · Veri ve kimlik | K-311, K-304, K-305, K-310 (+ ADR-029) | ✅ bitti (30 Eyl) |
| 3 · Akış ve teslim | K-306, K-312, K-309, K-403, K-308, K-227, K-228, K-229 · M3 çıkış kontrolü · M4 part prompt'ları | ✅ bitti (1 Eki) — K-308 cihaz adımı M4 Part 1'e |

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-301 tasarım sistemi (RUBİN tema, ters yüzey, Barlow Condensed, 7 bileşen) | ✅ birleşti; inceleme: blokta soluk metin 3,67:1 ve kaybolan seçili çip düzeltildi, tarayıcılar kendini kanıtlıyor; mutasyon 10/10 | #192 | `M3/K-301.md` |
| K-302 yasaklı ifade taraması (U4/U6) + ham metin bekçisi (AST) | ✅ birleşti; inceleme: "Body fat: 18%" ve `{value}%` kaçıyordu, "Be patient" yanlış pozitif, `options={{ title }}` kaçıyordu → düzeltildi; mutasyon 6/6 | #193 | `M3/K-302.md` |
| K-303 tipli API istemcisi (openapi-fetch + Bearer ara katmanı) | ✅ birleşti; inceleme ≥80 bulgu yok; saf URL ayrıştırma + `redirect: 'error'`; mutasyon 9/9 | #194 | `M3/K-303.md` |
| K-311 tek uçuşlu oturum yenileme (ADR-025) | ✅ birleşti; inceleme: yenileme uçarken çıkış oturumu geri yazıyordu → bellek + nesil sayacı; Keychain yazma hatası r1'i tekrar yollatıyordu → bellek önce; mutasyon 21/21 | #197 | `M3/K-311.md` |
| K-304 SQLite kuyruğu (clientId idempotency, ADR-024) | ✅ birleşti; inceleme: `catch {}` her hatayı çevrimdışı sayıyordu → `NoAnswer`; boşaltma sonu mikro-görev boşluğu; Android çevrimdışı açılış; mutasyon 31/31 + 44/44 | #198 | `M3/K-304.md` |
| K-305 Apple ile giriş (nonce, Keychain, `Stack.Protected`, servislerin tek kökü) | ✅ birleşti; inceleme: reddedilen yenilemede A'nın kayıtları B'nin hesabına gidiyordu → oturum sonu kayıtları siler; ErrorBoundary; splash; çift dokunma; mutasyon 33/34 (1 eşdeğer) | #199 | `M3/K-305.md` |
| K-310 birimler (ADR-029; tek yuvarlama, tercih profil + kv önbellek) | ✅ birleşti; inceleme: yavaş refresh seçimi eziyordu → nesil sayacı; ondalık virgül; girişte hesabın birimi okunmasa testler kör → düzeltildi; parametre sözleşmeye bağlı; mutasyon 28/28 | #200 | `M3/K-310.md` |
| K-306 onboarding: yönlendirme + profil (profil durumu, 7 adım, tek PUT) | ✅ birleşti; simülatör: birim çipi çevrimdışı hiçbir şey yapmıyordu → `keepOnPhone`; inceleme 3+9 bulgu (metinde parametre, sunucu hatası ≠ bağlantı, çıkış yolu, tek uçuş okuma, saklı done + 404); mutasyon 20/20 | #202 | `M3/K-306.md` |
| K-312 onboarding: sağlık rızası, kilo/bel, gıda, Apple Health | ✅ birleşti; inceleme 7+9 bulgu (Allow/Not now yarışı, geri çekme, profil önce, sınırlar, Health yalnız rızayla, önce sayfa); mutasyon 21/21 | #203 | `M3/K-312.md` |
| K-309 Ayarlar (birim, rızalar, dışa aktarma, hesap silme, çıkış; + expo-file-system) | ✅ birleşti; simülatör: onay en dipte, geri düğmesi yok → düzeltildi; inceleme 1+13 bulgu (yeniden okuma hatasında eski durum, pendingCount hatası, 202 sonrası anahtarlık); mutasyon 17/17 | #204 | `M3/K-309.md` |
| K-403 HealthKit kütüphanesi (ADR-031, @kingstinct 16) | ✅ birleşti; inceleme: Expo Go'da Metro yükleme hatasını ölümcül gösteriyordu → `isRunningInExpoGo` kapısı; mutasyon 7/7 | #205 | `M3/K-403.md` |
| K-308 EAS (eas.json, dev client, paket kimliği yapılandırmada, runbook `docs/eas-derleme.md`) | yapılandırma ✅ birleşti; **cihaz/TestFlight adımları M4 Part 1 başında Levent'le** (ADR-030) | #206 | — |
| K-228 hard stop genel türle (CHANGE_PHASE→BULK + `safety`, V17) | ✅ birleşti; inceleme: V17 tırnak → göç kuralı kırmızı olurdu, düzeltildi; mutasyon 6/6; artık risk → ADR-030 #30 kabul | #207 | `M3/K-228.md` |
| K-229 hard stop sonrası döngü sorusu (motor `SafetyHold`, hold geçmişten) | ✅ birleşti; inceleme: hold her hafta bütün anlık görüntüleri okuyordu → `CallStore.outcomes`; döngü sorusu yalnız cevapsız kuru çalıştırmaya bakıyordu → `cycleAwaited`; CI: APPLIED fikstürü plan eksik → düzeltildi; mutasyon 11/11 + 5/5 | #209 | `M3/K-229.md` |
| K-227 mini cut plana (iştah sorusu, hedef, V18 `mini_cut_until`, bitiş, sürerken sabit) | ✅ birleşti; inceleme: faz kapısı mini cut'ı 3. haftada bitiriyordu → kapı mini cut'ta susar; sözleşme açıklamaları; enerji yoksa bakım; ADR-030 #31 onay, #32 `mini_cut_running`; mutasyon 17/17 motor + 8/9 karar (1 eşdeğer) | #211 | `M3/K-227.md` |
| chore: `backend/bin` (IDE çıktısı) izlenmez | ✅ birleşti (K-229 incelemesinde yakalandı) | #208 | — |
| K-307 gezinme (NativeTabs, koç girişi, koç sayfası) | ✅ birleşti; simülatör: koç çubuğu sekme çubuğu altındaydı → alt güvenli alan; inceleme: `keel://coach` soğuk açılış sekmesiz kalıyordu → `anchor`; mutasyon 10/10 | #195 | `M3/K-307.md` |

**Part 3 ÇIKIŞ = M3 ÇIKIŞ (1 Eki):**
- **Birleşen (Part 3):** K-306 #202 · K-312 #203 · K-309 #204 · K-403 #205 · K-308 yapılandırma #206 · K-228 #207 ·
  chore bin #208 · K-229 #209 · K-227 #211. Açık PR yok, açık worktree yok, `main` temiz. ADR-030 (sorular 25-32 + K-308).
  Backlog: K-306, K-312, K-309, K-403, K-228 `done`; K-229, K-227 `done` (bu blokla); K-308 `doing` (cihaz adımı).
- **M3 çıkış kriterleri (`plan/yol-haritasi.md › M3`), kanıtla:**
  | Kriter | Durum | Kanıt |
  |---|---|---|
  | RUBİN token'ları (açık + koyu) + temel bileşenler | ✅ | K-301 #192, `src/theme`, `img/K-301-*` |
  | Metin sistemi | ✅ | K-302 #193, `copy-literals.test.ts`, yasaklı ifade taraması |
  | Üretilen API istemcisi | ✅ | K-303 #194, `src/api/schema.ts` (`contracts` `npm run check` CI'da) |
  | Yerel depo + senkron | ✅ | K-304 #198, K-311 #197 |
  | Giriş | ✅ | K-305 #199 (Sign in with Apple) |
  | Onboarding (Health okuma izni dahil) | ✅ | K-306 #202, K-312 #203, K-403 #205 |
  | ↳ Health **yazma** izni | ↪ M4 | ADR-031: okuma ayrı, yazma K-412 (M4 Part 4) ayrı düğmeyle |
  | ↳ **İçe aktarma** | ↪ M6 | K-609 (Apple Health kilo geçmişi, Strong/Hevy CSV) — yol haritasındaki M3 ifadesi backlog'la çelişiyor; backlog doğru kabul edildi |
  | Sistem sekme çubuğu | ✅ | K-307 #195 (NativeTabs) |
  | **Cihazda development build + dahili TestFlight** | ❌ açık | yapılandırma #206 hazır; hesap adımları Levent'te → M4 Part 1'in 0b adımı (ADR-030) |
  | Ayarlar | ✅ | K-309 #204 |
  | kg/lb | ✅ | K-310 #200 |
  Kontrol çıktısı (1 Eki, `main`): mobil `npm run check` → 38 suite, **665/665**; backend saf testler (motor + karar + mimari)
  yeşil, DB testleri CI'da yeşil (#209, #211).
- **Kalan iş:** K-308 cihaz adımları (M4 Part 1). Ekran kriterleri M4/M5 kartlarına taşındı (K-401, K-405, K-409, K-501;
  `plan/oturum-promptlari/M4.md › devralınan`). K-313 çizim bekliyor (ADR-030 #28).
- **M4'ün bilmesi gerekenler:** mini cut planı `decision.plan.mini_cut_until` (V18) — sözleşmede yok; hedefler ekranı
  göstermek isterse sözleşmeye eklenir. Soru türü APPETITE ve CYCLE_STOPPED sunucudan gelir. `safety: true` karar =
  genel etiket. Yığılmış dal akışı: alttaki birleşince `git rebase --onto origin/main <eski-taban>`. Mutasyon betiği
  yalnız saf test sınıfıyla (DB testi filtreye girerse Docker'sız her mutant "öldü" görünür — bu koşuda bir kez yanıldı).
- **Yeni sorular:** yok (25-32 cevaplandı → ADR-030). Açık: referans çizimlerin çizeri/bütçesi (K-313).


**Part 3 ara not (30 Eyl gece):** K-313 (referans görünüş adımı) M4'e ayrıldı — 7 seviye motorun iç yağ tahminini
besliyor, kaynak yalnız tek eşiği betimliyor → **soru 28** (aşağıda). AI rızası K-511 ile. Beklenti ekranı U8'e göre
(prototipin "4 hafta trend göstermem"i anayasayla çelişiyordu). Sıradaki: K-229 PR → K-227 (V18: `mini_cut_until`; iştah sorusu bütçede; mini cut açığı TÜRETİLMİŞ = K-107 ilk adım → soru 31) → bitiş (M3 çıkış kontrolü, sorular 25-31 + K-308 onayı, M4 prompt'ları).

**Part 3 başı (30 Eyl):** senkron tamam (Part 1/2 ÇIKIŞ git ile tutarlı: #192-#200 birleşik, açık PR/worktree yok).
**Disk:** 4,3 GB → Levent "önbellekler + bulut derleme" → ShipIt/dotslash/JetBrains/npm önbelleği → **5,5 GB**; K-308 EAS
bulutunda derlenir (yerel native derleme yok). **Erken cevaplar (ADR-030'a işlenecek):** Apple Developer üyeliği **var** →
K-308 cihaz + TestFlight bu part'ta (Apple girişi/onayı Levent) · soru 25 → (c) sağlık kaydı girişi rıza ister, yarışta 403
gelirse REJECTED + ekran uyarısı · soru 27 → K-231 ile (M4; K-231 kartına kriter) · soru 26 bitişte.

**Part 3 plan (30 Eyl):** K-306 (L) bölündü → **K-306** yönlendirme + profil (M) · **K-312** rızalar, başlangıç ölçümleri,
Health (M). **K-403** HealthKit spike M4'ten M3'e (K-308 "HealthKit diyaloğu cihazda" ister). Geçmiş içe aktarma zaten
K-609 (M6). Sıra: K-306 → K-312 → K-309 → K-403 → K-308 → K-228 → K-229 → K-227.

**Part 2 başı (30 Eyl):** senkron tamam (Part 1 ÇIKIŞ git ile tutarlı: #192-#195 birleşik, ADR-028 var, açık PR/worktree
yok). **Disk:** 3,7 GB → Levent "simülatör önbelleğini sil" dedi → `CoreSimulator/Caches` + `~/.npm` → **7,0 GB**.
K-304 (L) bölündü: **K-311** tek uçuşlu yenileme (#196) + K-304 kuyruk (M). Sıra: K-311 → K-304 → K-305 → K-310.
SQLite testleri gerçek SQL ile `node:sqlite` üstünde (Node ≥22.13, bağımlılıksız; CI Node 22).

**Part 1 başı (30 Eyl):** senkron tamam (K-222 #186 birleşik, açık PR/worktree yok). **Disk:** 2,0 GB boştu → Levent
"önbellekleri temizle" dedi → npm, Homebrew, pip, node-gyp, dotslash önbellekleri silindi → **4,8 GB**. Docker açılmıyor
(DB testleri yalnız CI'da). Xcode 16.1 = RN 0.86'nın en düşüğü (`min_xcode_version_supported`); simülatörde Expo Go 57.0.2
kurulu (iPhone 16 Pro Max, iOS 18.1) → Part 1 native derleme istemez. **⚠ K-308 (Part 3) native derleme ~3-5 GB ister:**
Docker 15 GB (`docker system prune`) ya da başka yer gerekecek → Levent'e sorulacak.
**0b cevapları → ADR-028:** 21 (a) sil+uyarı → K-231 (M4) · 22 (c) LEA temkinli uç → K-230 (M4) · 23 (b) yeniden sor →
K-229 (Part 3) · 24 (b) genel tür → K-228 (Part 3) · Apple kimlikleri: sonra · görseller: çizim, M3'te yer tutucu.

**Part 2 ÇIKIŞ (30 Eyl):**
- **Birleşen:** K-311 #197 · K-304 #198 · K-305 #199 · K-310 #200 (hepsi auto-merge, üç CI yeşil). `main`'e doğrudan:
  K-304 bölünmesi + K-311 kartı (#196), ADR-029, DURUM. Açık PR yok, açık worktree yok, dallar silindi.
- **Çıkış kriteri kanıtı:** çevrimdışı kayıt kuyruğa girer ve bağlantı gelince **bir kez** gider, tekrar gönderim saklı
  kaydı alır (`sync-queue.test.ts`, gerçek SQL: `node:sqlite`); aynı anda 401 alan istekler **tek** refresh yapar
  (`session-refresh.test.ts`); Apple ile giriş akışı birim testlerde uçtan uca (nonce → Apple → `/v1/auth/apple` →
  Keychain → koruma), simülatörde uygulama açılıyor, servisler kuruluyor, oturum yok → giriş ekranı
  (`docs/aktarim/M3/img/K-305-*.png`); birimler ayarlanabilir: `units.set()` profili günceller, `useUnits()` ekranı
  yeniden çizer (seçim arayüzü K-306/K-309'da). `npm run check` **462/462**.
- **Apple ile giriş — eksik olan (Levent):** Apple düğmesi bu simülatörde/Expo Go'da `isAvailableAsync() = false` →
  "kullanılamaz" yolu görünüyor. Uçtan uca giriş için: (1) Bundle ID → mobilde `ios.bundleIdentifier` (K-308, EAS/
  app.config), backend'de `KEEL_APPLE_CLIENT_ID` (aynı değer; `AppleProperties`); (2) development build (K-308) ve
  Apple Developer'da Sign in with Apple yeteneği açık App ID; (3) çalışan backend (Docker açılmıyor). Team ID/Key ID/.p8
  yalnız sunucu tarafı token iptali için (K-214), girişe gerekmez. `app.json`: `ios.usesAppleSignIn: true` eklendi.
- **Kalan iş:** yok (Part 2 kapsamı tamam). Aktarım yapılmadı (toplu mod): `docs/aktarim/M3/README.md` sırası 5-8.
- **Part 3'ün bilmesi gerekenler:**
  - **Servisler tek kökten:** `src/services/appServices.ts` (`createAppServices`: session → istemci (K-311 yenileme) →
    kayıt deposu + kuyruk (K-304) → `units`); ekranlar `useAppServices()`, `useSignedIn()`, `useUnits()`
    (`src/services/ServicesProvider.tsx`). Servisler süreç başına **bir kez** kurulur; ekrandan yeni istemci/oturum kurma.
  - **Kayıt yazmak:** `services.queue.record({ kind, body })`, `clientId` = `newClientId()` (`src/sync/send.ts`);
    kayıt SQLite'a yazılır, ağ beklenmez. Reddedilenler `queue.rejected()` (gövdesiz), bekleyenler `pendingCount()`.
  - **Çıkış:** `services.signOut()` oturumu + yerel kayıtları + birim tercihini siler, sonra sunucuya haber. **K-309:**
    çıkıştan önce `pendingCount() > 0` ise uyar (gönderilmemiş kayıt gider). Reddedilen yenileme de aynı temizliği yapar.
  - **Kök düzen:** `Stack.Protected` — oturum yoksa yalnız `sign-in`. **K-306:** `signInWithApple()` sonucu
    `newAccount: true` → onboarding'e yönlendirme henüz yok (giriş ekranı sonucu atıyor); onboarding rotası da korumalı
    grupta olmalı ve profil yokken sekmeler yerine onu göstermeli.
  - **Birimler:** `src/units/units.ts` — `parseWeightKg/parseLoadKg/parseWaistCm` (sunucu hassasiyetine bir kez yuvarlar,
    virgül kabul), `format*`, `heightCmFromImperial`. **K-306:** boy girişinde en az 3 ft 4 in (100 cm; 3 ft 3 in = 99 cm
    reddedilir), profil yokken seçilen birim `units.current()`'tan profil PUT'una girer. **K-309:** birim seçimi
    `units.set()` (çevrimdışında hata verir, yarım uygulanmaz).
  - **Metin/parametre:** yeni metin `data/copy/en.json`; telefonun okuduğu parametre `data/parameters/*.json` (ADR-029,
    köken testi `parameters.test.ts`).
  - **Test kalıpları:** kök düzeni çizen testler `@/services/ServicesProvider`'ı taklit eder (`navigation.test.tsx`);
    gerçek sağlayıcı testi `services-provider.test.tsx` (expo-sqlite → node:sqlite, SecureStore → Map). Mobil mutasyon
    betiği önce temel koşuyu doğrular (kırmızıysa durur) — kopya dizinde `data/`, `contracts/`, `arastirma/` göreli yolda
    olmalı.
  - **Disk:** 3,3 GB (simülatör cihaz verisi `CoreSimulator/Devices` 3,7 GB, açılışta yeniden oluştu). K-308 native
    derleme ~3-5 GB → Docker (15 GB) budama ya da başka yer: Part 3 başında Levent'e.
- **Yeni sorular:** 25 (CONSENT_REQUIRED kayıtları), 26 (K1 onayı), 27 (profil PUT'u ile rızası geri çekilmiş
  kullanıcının gıda listesi) — aşağıda.

**Part 1 ÇIKIŞ (30 Eyl):**
- **Birleşen:** K-301 #192 · K-302 #193 · K-303 #194 · K-307 #195 (hepsi auto-merge, iki CI yeşil). ADR-028 + K-228…K-231
  (`main`, issue'lar açık). Açık PR yok, açık worktree yok (`keel-k302`, `keel-k303` silindi).
- **Çıkış kriteri kanıtı:** uygulama simülatörde açılıyor (Expo Go 57.0.2, iPhone 16 Pro Max, iOS 18.1) — 4 native sekme,
  RUBİN açık/koyu, metinler en.json'dan, koç sayfası; `docs/aktarim/M3/img/K-301-*.png`, `K-307-*.png`. Tipli istemci
  `apps/mobile/src/api/client.ts`. `npm run check` 287/287.
- **Dependabot #2 (decode-uri-component ≤0.4.2) — kapatılamadı, gerekçe:** tek yamalı sürüm 0.5.0 yalnız ESM;
  `query-string@7` onu `require` ile yüklüyor (CJS) → override derin bağlantı ayrıştırmasını (`getStateFromPath`) kırar.
  En yeni expo-router 57.0.24 de `query-string ^7.1.3` istiyor (30 Eyl kontrol). Etki: bozuk bir derin bağlantı kullanıcının
  kendi uygulamasını dondurabilir (DoS, yerel). Uyarı açık bırakıldı; her Expo yükseltmesinde `npm ls decode-uri-component`.
- **Kalan iş:** yok (Part 1 kapsamı tamam). Aktarım yapılmadı (toplu mod): `docs/aktarim/M3/README.md` sırası.
- **Part 2'nin bilmesi gerekenler:**
  - Tema: bileşen rengi `useTheme()`'den (`src/theme/theme.tsx`); blok içi `InverseSurface`. Renk/font/büyük harf
    kuralları `src/__tests__/support/sourceScan.ts` + `scanners.test.ts`.
  - Metin: yeni metin `data/copy/en.json`; `forbidden-phrases.json` (U4/U6) ve AST ham metin bekçisi
    (`copy-literals.test.ts`) her metni tarar — bileşene düz metin yazılamaz, text prop'u (`label`, `title`…) dahil.
  - İstemci: `createApiClient({ baseUrl: apiBaseUrl(), accessToken })` (`src/api/`). **K-304:** 401 → tek uçuşlu yenileme
    + yeniden deneme `fetch`'i saran katmanda, ilk gönderimden önce `request.clone()` (onResponse'ta değil; Jest'te Node
    fetch gövdeyi tüketir) — `docs/aktarim/M3/K-303.md`. **K-305:** oturum deposu `AccessTokenSource`'u sağlar.
  - Gezinme: kök Stack (`anchor: '(tabs)'`) + `(tabs)` NativeTabs + `coach` modal. Yeni ekran/akış (onboarding K-306)
    kök Stack'e eklenir; sekme ekranları `Placeholder` gibi alt güvenli alanı almalı (native çubuk içeriğin üstünde).
  - Test: RNTL 14 (`await render`), `expo-router/testing-library` `renderRouter` sahte zamanlayıcı → `act` + `runAllTimers`;
    `testRouter.back()` yerine `router.back()` aynı `act` içinde.
  - **Worktree dersi:** worktree'de `node_modules` sembolik bağ ise orada `npm install` ÇALIŞTIRMA — paylaşılan klasörü o
    dalın package.json'ına göre budar (K-301 paketleri silindi, geri yüklendi). Bağımlılık ekleyen iş ana checkout'ta.
  - Disk ~3,9 GB. **K-308 (Part 3) native derleme ~3-5 GB** ister → Docker imajları (15 GB) budanmalı; Levent'e sorulacak.
  - Expo Go "önerilen sürüm 57.0.9" indirmesini CI modunda kendiliğinden onaylıyor → `expo start --ios` KULLANMA;
    `expo start` + `xcrun simctl openurl booted exp://127.0.0.1:8081` (kurulu 57.0.2 yeterli).
- **Yeni sorular:** yok. Açık: Apple kimlikleri (K-305 öncesi), çizim bütçesi (M4 öncesi), K-308 için disk.

**Part 0 (hazırlık) ÇIKIŞ — 30 Eyl:** M2 bitti (K-222 #186 son), açık PR/worktree yok, `main` temiz. Açık sorular 21-24 +
Apple kimlikleri + referans görsel lisansı Part 1'in 0b adımında toplu sorulacak. K-227 issue #187 (backend, Part 3).

## M4 ilerleme (tek doğru kaynak — her part başında okunur, sonunda yazılır)
Ortak talimat `plan/oturum-promptlari/M4.md`. Part prompt'ları `M4-part1.md` … `M4-part4.md`.

| Part | Görevler | Durum |
|---|---|---|
| 1 · Bugün ve ölçüm | K-308 kalanı (cihaz), K-231, K-230, K-420, K-401, K-409, K-402, K-404 | ✅ bitti (1 Eki) — K-308 cihaz adımı Levent'te |
| 2 · Antrenman | K-414, K-405, K-406, K-417, K-415 (+ K-421, K-422 bölündü) | ✅ bitti (2 Eki) — aktarım bekliyor |
| 3 · Öğün ve hareket | K-407, K-413, K-424, K-416, K-418 (+ K-419 Levent) | ✅ bitti (2 Eki) — aktarım bekliyor; klipler Levent'te |
| 4 · Native ve teslim | K-410, K-411, K-412 (+ K-423) · M4 çıkışı · M5 prompt'ları | ✅ bitti (2 Eki) — aktarım bekliyor; K-426 Live Activity cihazla |

**Part 1 başı (1 Eki):** senkron tamam (M3 ÇIKIŞ git ile tutarlı: #211 birleşik, açık PR/worktree yok, `main` temiz).
Disk 7,9 GB. Docker hâlâ açılmıyor → DB testleri CI'da. K-308 komutları Levent'e verildi (EAS'te `leventcan` hesabıyla
giriş var; `eas init` ve Apple adımları Levent'in terminalinde) — cevap bekleniyor.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-231 rıza geri çekilince silme (backend: aynı transaction, onaylı API, ikinci geçiş, profil PUT #27) | ✅ birleşti; inceleme 4 bulgu (2 test onaysız geri çekiyordu, sayım, **zamanlanmış ikinci geçiş transaction'sız — K-214'ten beri hesap silmede de**, mobil uyum); CI'da RED önce | #212 | `M4/K-231.md` |
| K-231 mobil (uyarı + önce dışa aktar + telefondaki sağlık kayıtlarını unutma) | ✅ birleşti; mutasyon 9/9; simülatörde görülemedi (sunucu yok) | #214 | `M4/K-231.md` |
| K-230 LEA ağı RFM'in temkinli ucu (`rfm_energy_margin_pct` 5/6, `Snapshot.fatProxyEnergyPct`) | ✅ birleşti; inceleme ≥80 bulgu yok; mutasyon 10/10 | #213 | `M4/K-230.md` |
| **K-420** (K-401'den bölündü) `GET /v1/consistency` — bu hafta + dört bileşen + sayaç | ✅ birleşti; inceleme: `min()`+`single()` kararsız planda 500 → düzeltildi; mutasyon 7/7 | #216 | `M4/K-420.md` |
| K-401 Bugün ekranı (tutarlılık, karar kartı + "Why this call", liste, çipler) | ✅ birleşti; simülatör: tekrar eden başlık bulundu; inceleme: yalnız açılışta okuyordu → odak + öne gelme; mutasyon 13/13 + 2/2 | #217 | `M4/K-401.md` |
| K-409 kalan bütçe + Hedefler (Yemek sekmesi + Bugün satırı) | ✅ birleşti; inceleme: hiç yemek yokken "2300–2300" → tek sayı; mutasyon 10/10 + 1/1 | #218 | `M4/K-409.md` |
| K-402 tartı girişi + Health'ten kilo (girişte rıza, çevrimdışı rıza bilgisi, U8 grafiği) | ✅ birleşti; inceleme 3 bulgu (rıza önbelleği her yolda, giriş çevrimdışı açılır, Bugün kuyruğu bekler); mutasyon 16/16 + 5/5 | #219 | `M4/K-402.md` |
| K-404 adım/uyku/aktif enerji (iki rıza, değişen gün) | ✅ birleşti; inceleme: pencerenin en eski günü uykusuz gidip sunucudaki uykuyu siliyordu → düzeltildi; mutasyon 12/12 + 2/2 | #220 | `M4/K-404.md` |

**Part 1 ÇIKIŞ (1 Eki):**
- **Birleşen:** K-231 #212 (backend) + #214 (mobil) · K-230 #213 · K-420 #216 (K-401'den bölündü: `GET /v1/consistency`) ·
  K-401 #217 · K-409 #218 · K-402 #219 · K-404 #220. Açık PR yok, açık worktree yok, `main` temiz. Aktarım dosyaları
  `docs/aktarim/M4/` (README sırası 1-7), simülatör görüntüleri `docs/aktarim/M4/img/`.
- **Çıkış kriterleri (`M4.md › Part'lar`), kanıtla:**
  | Kriter | Durum | Kanıt |
  |---|---|---|
  | Cihazda development build + TestFlight (M3'ten açık) | ❌ açık | komutlar Levent'e verildi (bu oturumun başı); Levent'in terminalinde, cevap yok |
  | Bugün ekranı gerçek veriyle | ✅ (fikstür sunucusuyla simülatörde) | K-401 #217, K-420 #216, `img/K-401-today.png`, `K-401-safety-why.png` |
  | Tartı + adım/uyku Health'ten | ✅ kod + test; ❌ gerçek HealthKit okuması görülmedi (Expo Go'da yok) | K-402 #219, K-404 #220; cihazda K-308 sonrası |
  | Geri çekilen rıza veriyi siler | ✅ | K-231 #212/#214 (CI'da DB testleri, `ConsentWithdrawalDeletionTests`) |
  Kontrol çıktısı (`main`): mobil `npm run check` → 46 suite, **753/753**; backend saf testler (motor + karar +
  mimari + sözleşme + göç) **757/757**; DB testleri CI'da yeşil (#220'ye kadar her PR).
- **Kalan iş:** K-308 cihaz adımları (Levent). K-313 çizim bekliyor (ADR-030 #28). Dış antrenmanlar (soru 37).
- **Part 2'nin bilmesi gerekenler:**
  - **Okuma kalıbı:** sekmeler bağlı kalır → ekran verisi `useReadOnFocus(read)` ile (odak + öne gelme; `read` yalnız `api`'ye
    bağlı olmalı, değişen servis fonksiyonları ref'ten okunur — `useToday`). Parça başına `Loaded<T>` (`src/today/today.ts`:
    ready / none 404 / consent 403 / failed). Seans ekranı (K-405) aynı kalıpla.
  - **Rıza:** sağlık kaydı girişi önce `services.consents.granted('HEALTH_DATA')` (çevrimdışında telefondaki bilgi; bilinmeyen =
    verilmedi); izin verme/geri çekme her yolda `consents.remember`. Antrenman/set rızaya bağlı değil. K-407 (öğün) girişte
    rıza ister (ADR-030 #25) — K-402'deki adımı örnek al (`src/app/weigh-in.tsx`).
  - **Bugün okuması:** önce Health eşitlemesi, sonra `queue.drain()`, sonra sunucu → yeni kayıt "yapıldı" görünür.
  - **Test kalıpları:** servis taklitleri **sabit nesne** olmalı (her çağrıda yeni nesne → sonsuz okuma/OOM); ekran
    `useFocusEffect` kullanıyorsa test `expo-router`'ı taklit eder ya da `renderRouter` içinde çizer; tarih için yalnız
    `Date` taklit edilir (`doNotFake` listesi, `today-screen.test.tsx`); `expo-crypto` jest'te boş → Node `randomUUID`.
  - **Tipli rotalar:** yeni ekran dosyası eklenince `.expo/types/router.d.ts` yerelde eskir → kısa bir `expo start` yeniler
    (gitignore'da; CI etkilenmez).
  - **Simülatör:** giriş Expo Go'da yok → kök korumada **geçici, commit'lenmeyen** yama + `scratchpad`'te fikstür sunucusu
    (`EXPO_PUBLIC_API_URL=http://127.0.0.1:8099`), sonra yedekten geri yükle; dokunuş `mcp__Claude_Code_iOS_Simulator__control`.
  - **Mobil biçim:** prettier ayarı yok; `--single-quote --print-width 150 --bracket-same-line` çevredeki kodla aynı.
  - **Backend:** `privacy.consent_withdrawal` (V19) ikinci geçiş; zamanlanmış süpürmeler `scheduled()` üstünde `@Transactional`.
- **Yeni sorular:** 33-37 (DURUM listesi) + 35'e eklenen K1 notları.

**Part 2 başı (1 Eki):** senkron tamam — Part 1 ÇIKIŞ git ile tutarlı (#212-#220 birleşik, açık PR/worktree yok,
`main` temiz, `M4-part1-devam.md` yok). Sorular 33-37 cevapsız (ADR yok). K-308 yapılmadı (`app.json`'da `projectId` yok) →
komutlar Part 2 sonunda yeniden verilir. Disk 3,9 GB → npm/pip/uv önbelleği + Levent'in onayıyla iPhone SE simülatörü
silindi → 4,5 GB (eşik 5 GB; Part 2'de native derleme yok, Levent "devam" dedi). Dependabot: yalnız bilinen #2.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-414 (1/2) salon profili API + katalogda `equipment` (ADR-032) | ✅ birleşti; inceleme: iki hesabın aynı id yarışı sahiplik kontrolünü atlıyordu → upsert'te koşul + atılan hata (rollback); sözleşme `barKg > 0`, 400/409 yazıldı; eşzamanlılık testleri; mutasyon 2/2 | #221 | `M4/K-414.md` |
| K-414 (2/2) yuvarlama (`LoadSteps`, ortak vakalar `contracts/fixtures/load-steps.json`) + plaka hesabı | ✅ birleşti; inceleme 2 tur + test analizi: lb'de ceza/pencere yetmedi → lb salonu lb'de sayılır; deload tutarken fazla tekrar da tutulur; CI'da tam hata çıktısı (build.gradle.kts); mutasyon 29/29 | #222 | `M4/K-414.md` |
| K-405 (1/3) veri katmanı: kuyrukta `finish`, program/katalog çevrimdışı kopyası, saf seans mantığı | ✅ birleşti; mutasyon 18/18 | #223 | `M4/K-405.md` |
| K-405 (2-3/3) Antrenman sekmesi + seans ekranı (simülatörde uçtan uca, çevrimdışı) | ✅ birleşti; inceleme + test analizi + simülatör 13 bulgu; mutasyon 13/14 | #224 | `M4/K-405.md` |
| K-406 özet (efor bazlı) + motor e1RM tek yuvarlama | ✅ #226 + #225 (motor tek yuvarlama) birleşti; inceleme: ağırlıklı vücut ağırlığında e1RM, telefon/motor 0,1 kg (motorda çift yuvarlama → #225), günü kalkan antrenmanın hedefi; mutasyon 13/13 + 2/2 + 4/4 | #226, #225 | `M4/K-406.md` |
| (yol üstü, K-414) lb hedefi ızgaraya yapıştırılıyordu (#225'in CI'ını kıran özellik testi karşı örneği: 48,77 lb → orta nokta → 47,5) | ✅ birleşti; ortak vaka + Java RED/GREEN, TS eşi K-417'de | #227 | `M4/K-417.md` § motor kusuru |
| K-417 ısınma hesaplayıcı (telefonda salon, seansta ısınma + taraf başına plaka) | ✅ birleşti; simülatör 3 kusur (kg salonda lb plaka, "+0 lb", ısınmanın antrenmanı başlatması → seans sayılır) + inceleme + test analizi düzeltildi; mutasyon 6/6 + 16/16 + 9/9 (1 eşdeğer) | #228 | `M4/K-417.md` |
| **K-422** (K-415'ten bölündü) set ve seans notu: sözleşme + V21 + sınır yapılandırmadan | ✅ birleşti; inceleme: ikinci bitiş notu siliyordu (coalesce), NUL 500 → 400; saf mutasyon 5/5; DB testleri CI'da yeşil | #231 | (K-415 aktarımında) |
| K-415 (1/2) hareket geçmişi + rekorlar (ADR-033) | ✅ birleşti; simülatör: 62,5/62,51 kg iki satır → görünen ağırlıkla kıyas; inceleme: pencere dışı yerel kayıt, K-33 gerilimi (soru 44); mutasyon 16/16 + 3/3 + 3/3 | #232 | `M4/K-415.md` |
| K-415 (2/2) set + seans notu girişi, geçmişte notlar | ✅ birleşti; inceleme: gönderilmemiş bitiş notu sunucu kopyası yüzünden atılıyordu → düzeltildi; mutasyon 8/8 + 1/1 + 2/2 | #233 | `M4/K-415.md` |
| K-421 (K-414'ten bölündü) salon profili ekranı | ✅ #234 birleşti; inceleme düzeltmeleri #234'ün auto-merge'ünden sonra geldi → #235 birleşti; simülatör: lb kullanıcı kg salonu kaydedince bar 19,96 kg olurdu → salon kendi biriminde, kayıpsız gidiş-dönüş testi; mutasyon 14/14 + 5/5 | #234, #235 | `M4/K-421.md` |

**Part 2 ÇIKIŞ (2 Eki):**
- **Birleşen:** K-414 #221 + #222 (+ #227 lb hedefi ızgaraya yapıştırılmıyor) · K-405 #223 + #224 · K-406 #226 + #225 (motor
  e1RM tek yuvarlama) · K-417 #228 · K-422 #231 (K-415'ten bölündü: not sözleşme + V21) · K-415 #232 (geçmiş + rekorlar) +
  #233 (not girişi) · K-421 #234 (K-414'ten bölündü: salon ekranı) + #235 (inceleme düzeltmeleri). Açık PR yok, açık worktree yok.
  Aktarım dosyaları `docs/aktarim/M4/` (README 8-13), görseller `img/`.
- **Çıkış kriterleri (`M4.md › Part'lar`):**
  | Kriter | Durum | Kanıt |
  |---|---|---|
  | Seans baştan sona çevrimdışı kaydedilir | ✅ | K-405 #224 (kayıt kuyruğu, `finish` kaydı), simülatör uçtan uca (`img/K-405-*`), ısınma bekletme #228 |
  | Özet efor bazlı | ✅ | K-406 #226 (`img/K-406-summary.png`), telefon = motor Epley (#225) |
  | PR listesi | ✅ (soru 44 açık) | K-415 #232 (`img/K-415-history.png`) |
  Kontrol çıktısı (`main`, 2 Eki): mobil `npm run check` **990/990** (61 suite); backend saf testler **937/937**,
  DB testleri CI'da yeşil (#234'e kadar her PR).
- **Kalan iş:** K-308 cihaz adımları (Levent). Sorular 38-44 (Levent).
- **Part 3'ün bilmesi gerekenler:**
  - **Yuvarlama iki dilde:** `backend/.../training/LoadSteps.java` ↔ `apps/mobile/src/train/loadSteps.ts`, ortak vakalar
    `contracts/fixtures/load-steps.json` (yeni vaka → iki dilde RED). lb salonu lb'de sayılır; motorun **hedefi** ızgaraya
    yapıştırılmaz (#227). `unitsOf`/`plateUnits`: bir ağırlık listesinin girildiği birim.
  - **Fiziksel nesne kendi biriminde:** plaka/bar/dambıl metni salonun biriminde (K-417 plaka satırı, K-421 düzenleyici);
    yük kullanıcının biriminde. Kayıpsız gidiş-dönüş testi (`gym-form.test.ts`) kalıbı.
  - **Seans kayıt modeli:** antrenman ilk **çalışma setinde** tutulur; ısınmalar o zamana kadar ekranda bekler (`held`,
    `workout.tsx`) — yalnız ısınmalı antrenman seans sayılmasın diye (sunucu her antrenmanı sayıyor, soru 39). Set/finish
    kayıtları `clientId` ile, store `INSERT OR IGNORE` (aynı kimlikle yeniden yazmak zararsız).
  - **Telefondaki kopyalar** (`train/trainData.ts`): program, katalog, kullanılan salon, son `history_days` günün antrenmanları;
    oturum kapanınca kuşak sayacıyla silinir. Geçmiş = sunucu listesi + gönderilmemiş yerel kayıtlar (pencereyle süzülür);
    gönderilmemiş bitiş notu sunucu kopyasından üstün.
  - **Notlar:** sunucu kuralı (`TrainingLimits.note/fits`: trim, boş = yok, 500 kod noktası, NUL → 400, sonraki notsuz bitiş
    notu korur) = telefon `noteOf`. Not loglanmaz (V3), AI'a rızasız gitmez (V2).
  - **Özet ekranı** bitişten `router.replace` ile açılır (geri tuşu seansa dönmez).
  - **Süreç dersi:** auto-merge'ü inceleme bulguları işlenmeden açma — #234 düzeltmelerden önce birleşti (#235 ayrı PR).
    PR'ı inceleme bitince aç ya da auto-merge'ü sonra aç.
  - **Test tuzakları:** `copy-literals.test` JSX içindeki koşullu dizgileri ve TS generic'lerini (`<T>`) metin sanar → koşullu
    parçaları sabite çıkar, generic'siz yaz. Parametre `source` bir başlığa çapa ister (`dosya#Başlık …`, tek kelime başlık
    eşleşmez). `jest.mock` fabrikası dış değişken kullanamaz (`jest.requireActual`).
  - **Simülatör:** derin bağlantı `exp://127.0.0.1:8081/--/<rota>?…` dişli simgesiyle uğraşmadan ekran açar; `CI=1` Metro
    dosya izlemez → değişiklikten sonra Metro'yu yeniden başlat. Fikstür sunucusu scratchpad'te (gyms PUT/DELETE, workouts GET).
- **Yeni sorular:** 38-44 (DURUM listesi).

**Part 3 başı (2 Eki):** senkron tamam — Part 2 ÇIKIŞ git ile tutarlı (#221-#235 birleşik, açık PR/worktree yok, `main`
temiz). Bağımlılıklar `done` (K-209, K-304, K-208, K-405, K-219). Disk 5,7 GB. Dependabot: yalnız bilinen #2. Simülatör:
iPhone 16 Pro Max, Expo Go + geçici kök yaması + `scratchpad/fixture.js` (öğün uç noktaları: meals GET/POST/DELETE, foods
search, barcode-lookup, food-estimates). Ders: `data/` JSON'u değişince Metro'yu `--clear` ile, Expo Go'yu `simctl terminate`
ile yeniden başlat (eski paket kalıyor). K-418 kartındaki "bağımlılık Levent onayıyla" notu ADR-019'dan eski — K5'e göre
agent karar verir, PR'da gerekçe.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-407 (1/4) Yemek sekmesinde günün öğünleri + "dünkü gibi" tek dokunuş (`repeatOf`, kuyruk, girişte rıza) | ✅ birleşti; simülatör: FDC adları virgüllü ("Oats, rolled") → her kalem ayrı satır; inceleme: ikinci dokunuş aynı öğünü iki kez kaydediyordu (ref + okuma başına gizleme), rızasızken sessizdi, okunamayan liste "boş" deniyordu; mutasyon 24/24 + 10/10 | #236 | `M4/K-407.md` |
| K-407 (2/4) öğün ekranı: arama, miktar (boş başlar), birim/tartıldı, aralık kartı + adlı tek soru, kayıt | ✅ birleşti; simülatör: Türkçe klavye "Chıcken" → arama alanı ham metin; inceleme: 50+ kalem kuyrukta kayboluyordu, arama cevapları sırasız, rıza okunamayınca bekliyordu; mutasyon 24/24 | #237 | `M4/K-407.md` |
| (yol üstü) `GymApiTests` eşzamanlılık testi #237'de düştü: test yardımcısı `on conflict (id)` → hedefsiz | ✅ birleşti | #238 | `M4/K-407.md` |
| K-407 (3/4) düzeltme: kayıtlı öğün açılır, önce sunucuda sil sonra aynı saatle kaydet, sil (onaylı) | ✅ birleşti; simülatör: birim değişince miktar kalıyordu (1 cup → 15 g); inceleme: porsiyon gramı bilinmeyince denetim kaçıyor → iki öğün kaybı → silme ancak tahmin alındıktan sonra; kayıp DELETE cevabı; telefondaki kopya unutulur; mutasyon 17/17 | #240 | `M4/K-407.md` |
| K-407 (4/4) barkod (`expo-camera`, yalnız barkod, mikrofonsuz; yazma yedeği) | ✅ birleşti; simülatör: alan esneyip/çöküyordu → ScrollView + kare kamera; inceleme: 400 "bağlantı" diyordu, Android ilk ret açıklamasız; mutasyon 12/12 | #241 | `M4/K-407.md` |
| K-413 tarif hafızası (ADR-034, V22, `/v1/recipes`, öğünde `recipe:<id>` porsiyonla) | ✅ birleşti; CI'da RED önce (iki tur); inceleme: düşen tek malzeme bütün listeyi 400 yapıyordu, porsiyon taşması, sınırsız tarif; saf `RecipeShareTests` | #239 | `M4/K-413.md` |
| K-416 bölündü → **K-424** (training: `supersetId`, kullanıcının hareketi) + K-416 (mobil); K-413'ün telefon kısmı → **K-423** | backlog'a yazıldı | — | — |
| K-424 süperset (`supersetId`) + kullanıcının hareketi (`/v1/custom-exercises`, `custom:<id>`, sınıflama kullanıcıya sorulur; ADR-035, V23) | ✅ birleşti; CI'da RED önce; inceleme: sözleşme metni düzenlenince tipler eski kaldı (mobil CI kırmızı), kendi hareketi "temiz değil" denince bitiş tümüyle reddediliyordu → kabul, etkisiz | #244 | `M4/K-424.md` |
| K-416 (1/3) geçmiş seansı düzenle: sil (onaylı) + unutulan seti ekle (çevrimiçi), silinen setin telefondaki kopyası unutulur, geçmiş odakta yeniden okunur | ✅ birleşti; simülatör: boş alanlar görünmüyordu → son setten öneri; RIR eksikti; inceleme: süren seansta da düzenleme vardı, yeniden denemede yeni clientId (çift set), çift dokunuş onaylı silmeyi geçiyordu; hedefler değişmez → soru 48; mutasyon 11/11 + 2/2 + 7/7 | #245 | `M4/K-416.md` |
| K-416 (2/3) seansa plan dışı hareket ekle (katalogda ad/takma ad, `extraPlan`, boş sayı alanında soluk "–", Kapat) | ✅ birleşti; inceleme: eklenen harekette her setten sonra kart atlıyordu, liste sırası değişince seçim kayıyordu (seçim artık kimlikle), "4 of 3" → plan sayılır; sağ taraf boşsa bu turdaki sol set önerilir; mutasyon 17/17 | #246 | `M4/K-416.md` |
| K-416 (2b) kendi hareketi telefonda: çevrimdışı kopya (`training.own`, `saved`), adı her ekranda, seanstan oluşturma (önce eşleşmeler — katalog + kendi; motorun soruları, hiçbiri varsayılmaz) | ✅ birleşti; simülatör: form + eklenen hareket; inceleme: kaydedilen hareket kopyaya yazılmıyordu → `saved()`; aynı clientId korunur (sunucunun cevabı gösterilir); mutasyon 33/33 | #247 | `M4/K-416.md` |
| K-416 (3/3) süperset: setin kimliği, eş sırada, dinlenme tur sonunda; geçmişte "Superset with"; K-416 aktarım dosyası | ✅ birleşti; simülatör: bench → row; inceleme: çözülen grup yeniden açılınca dönüyordu → grup hareketin son setinden; tur sırası; eşler birleşir; mutasyon 25/26 (1 eşdeğer) | #248 | `M4/K-416.md` |
| K-418 hareket ekranı: kurulum (telefonda, önce), klip yer tutucusu, Güray ipuçları harekete göre (sırtta son-tekrar yok), kas haritası (`react-native-body-highlighter`, temadan renk) | ✅ birleşti; simülatör: kart içindeki boş alan görünmüyordu → kart dışı; inceleme: sırtta çelişen ipuçları, kendi hareketine klip vaadi, `defaultFill` etkisizdi (çizimin gömülü grisi), `as Slug` yazım hatası gizliyordu; mutasyon 14/14 + 9/9 + 6/6 | #250, #251 | `M4/K-418.md` |
| K-419 (teknik kısım) klip kesim betiği `tools/clip.py` (3-5 sn, sessiz, dikey 960, faststart, bütçe) + `missing` listesi; CI'da | ✅ birleşti; 40/40 hareket eksik (80 klip) — çekim + denetim Levent'in | #249 | `M4/K-418.md` |

**Part 3 ÇIKIŞ (2 Eki):**
- **Birleşen:** K-407 #236 + #237 + #240 + #241 (+ #238 test yardımcısı) · K-413 #239 · K-424 #244 · K-416 #245 + #246 + #247 +
  #248 · K-418 #250 + #251 · K-419'un teknik kısmı (kesim betiği) #249. Açık PR yok, açık worktree yok (`../keel-main` kalıcı).
  Aktarım dosyaları `docs/aktarim/M4/` (README 14-18), görseller `img/`.
- **Çıkış kriterleri (`M4.md › Part'lar`):**
  | Kriter | Durum | Kanıt |
  |---|---|---|
  | Öğün metin/barkod/"dünkü gibi" ile ~10 sn | ✅ (süre ölçümü cihazda yapılmadı) | K-407 dört PR; "dünkü gibi" tek dokunuş, barkod `expo-camera`, aralık kartı + adlı tek soru (`img/K-407-*`) |
  | Hareket kartı kendi klipten | ⏸ klip yok | K-418 ekranı hazır (kurulum, ipuçları, kas haritası; `img/K-418-*`); 80 klibin 80'i eksik (`python3 tools/clip.py missing`), oynatma K-425 |
  Kontrol çıktısı (`main`, 2 Eki): mobil jest **1225/1225** (`--maxWorkers=3`; varsayılan işçiyle iki ağır öğün testi ilgisiz bir
  CPU yükünde 5 sn'yi aştı → ayrı görev önerildi), typecheck + lint temiz; backend saf testler 942/942, DB testleri CI'da yeşil.
- **Kalan iş:** K-419 çekim + denetim (Levent; betik hazır). K-423 tarifler telefonda (Part 4'te zaman kalırsa). K-425 klip
  oynatma (klip gelince). K-308 cihaz adımları (Levent). Sorular 38-49.
- **Part 4'ün bilmesi gerekenler:**
  - **Kendi hareketi** (`custom:<uuid>`): telefonda `training.own`/`saved` (çevrimdışı kopya), `Move` = katalog hareketi + `name`;
    adı her yerde `exerciseName(id, moves)` — yeni bir ekran hareket adı gösterecekse `movesOf(data, own)` haritasını geçir.
  - **Süperset**: yalnız setin `supersetId`'si; grup = hareketin son iş setindeki kimlik (`supersetsInForce`), tur sırası turu
    başlatan; dinlenme turun sonunda (K-411 dinlenme sayacı bunu bilmeli: süpersette sayaç yalnız tur bitince başlar).
  - **Seçili hareket kimlikle** (`picked: string`), konumla değil.
  - **Kurulum** (`training.setup`, `train.setup`) telefonda, çıkışta silinir.
  - **Bağımlılıklar:** `react-native-svg` 15.15.4 + `react-native-body-highlighter` 3.2.0 (Expo Go'da çalışıyor).
  - **Test/araç tuzakları:** yerel `.expo/types/router.d.ts` yeni rota eklenince eskir → silinir (CI'da yok); simülatörün yazma
    aracı karakter kaçırabiliyor, klavye Türkçe ("i" → "ı"); kartın içindeki boş alan görünmüyor (alan rengi = kart rengi) →
    form kart dışında; `screen.unmount()` RNTL v14'te `await` ister.
  - **Dependabot:** #3 `node-forge` ≤1.4.0 (yüksek) — `@expo/cli`'nin geliştirme bağımlılığı, yaması yok (`fix: null`),
    uygulama paketine girmiyor; #2 bilinen. Expo yükseltmesinde ikisine de bak.
- **Yeni sorular:** 45-49.

**Part 4 başı (2 Eki):** senkron tamam — Part 3 ÇIKIŞ git ile tutarlı (#236-#251 birleşik, açık PR yok, `../keel-main`
kalıcı worktree temiz, `M4-part4-devam.md` yok). Bağımlılıklar `done` (K-307, K-405, K-404). Disk 7,9 GB. Dependabot: #2, #3
bilinen. K-308 hâlâ `doing` (cihaz derlemesi yok) → K-411'in Live Activity kısmı ve K-412'nin gerçek yazması cihazda
görülemez; kod + test + Expo Go'da yetenek "kullanılamaz" yolu. Ana checkout birleşmiş `mobile/115-muscle-map` dalındaydı →
`origin/main`'den yeni dal. Not: DEVAM NOKTASI "önce Part 2 + 3 aktarımı" diyordu; Levent Part 4'ü başlattı (aktarımlar bekliyor).

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-410 (1/2) üç slot: saf plan, servis (sıralı yeniden kurma, kapalı başlar, çıkışta silinir), `expo-notifications` yalnız yerel, `reminder:` öneki (ADR-036) | ✅ birleşti; inceleme: iOS sayfası açıkken çıkış "açık"ı sonraki hesaba geçiriyordu (kuşak), "done" yazılırken çıkış eski programı + `onboarded`'ı bırakıyordu (K-306'dan beri) → düzeltildi; `trackOpens` testli; mutasyon 38/38 (+1 eşdeğer) | #253 | `M4/K-410.md` |
| K-410 (2/2) Ayarlar › Reminders (önce açıklama, iOS izni, Ayarlar yolu, kendi cümlesi); simülatörde izin + gerçek bildirim görüldü | ✅ birleşti; inceleme: izin yalnız açılışta okunuyordu (iOS Ayarları'ndan dönüş), kapat/kaydet hatası yutuluyordu → düzeltildi; mutasyon 12/12 | #254 | `M4/K-410.md` |
| K-411 dinlenme arka planda (yerel "Rest's up" bandın alt ucunda; `AlertAccess` sorusuz port; süperset turu) — **Live Activity → K-426** (cihaz derlemesi + App Group) | ✅ birleşti; simülatörde arka planda bildirim geldi; inceleme: süperset 2. turunda önceki turun uyarısı çalıyordu → düzeltildi; mutasyon 11/11 + 4/4 | #256 | `M4/K-411.md` |
| K-412 Apple Health'e yazma (ayrı port, iki anahtar, tür başına izin, `keel:` işareti + sync kimliği, 240 dk sınırı, "On" yalnız iOS izinliyken) | ✅ birleşti; Expo Go'da "cihaz derlemesinde" yolu görüldü, gerçek yazma K-308 sonrası; inceleme 5 bulgu düzeltildi; mutasyon 21/21 | #257 | `M4/K-412.md` |
| K-423 (1/2) tarif öğün aramasında, porsiyonla tek kalem, tembel okuma, Türkçe katlama, düzeltmede `recipeGone` | ✅ birleşti; simülatör: "Nothing found" kusuru bulundu → düzeltildi; inceleme 3 bulgu + test boşluğu düzeltildi; mutasyon 15/15 | #258 | `M4/K-423.md` |
| K-423 (2/2) tarif listesi + giriş (öğünün kalem akışı `FoodPicker`/`ItemRows`'a çıkarıldı), onaylı silme, geri dönüş | ✅ birleşti; simülatör: geri dönüşü yoktu → eklendi; inceleme 3 bulgu (sınır/5xx metni, kaybolan cevaptan sonra değişiklik, silme sorusu ekran dışında) + 3 test boşluğu; mutasyon 19/20 (+1 eşdeğer) | #259 | `M4/K-423.md` |

**Part 4 ÇIKIŞ = M4 ÇIKIŞ (2 Eki):**
- **Birleşen:** K-410 #253 + #254 · K-411 #256 (Live Activity → **K-426**, cihaz derlemesi + App Group) · K-412 #257 · K-423 #258 +
  #259 (zaman kaldı, eklendi). Açık PR yok; worktree yalnız kalıcı `../keel-main`. Ana checkout `origin/main`'de (ayrık HEAD).
  Aktarım `docs/aktarim/M4/` README 19-22 (K-410, K-411, K-412, K-423), görseller `img/K-41*`, `img/K-423-*`.
- **M4 çıkış kriterleri** (`yol-haritasi › M4`), kanıtla:
  | Kriter | Durum | Kanıt |
  |---|---|---|
  | Bugün ekranı · tutarlılık sayısı · kalan bütçe | ✅ | K-401 #217, K-420 #216, K-409 #218 |
  | Tartı · HealthKit (adım, uyku, kilo) | ✅ kod + test; ❌ cihazda görülmedi | K-402 #219, K-404 #220; K-308 bekliyor |
  | Antrenman seansı ve özeti · PR/geçmiş/süperset · salon profili | ✅ | K-405, K-406, K-415, K-416, K-424, K-414, K-421, K-417 (Part 2-3) |
  | Öğün kaydı: metin, barkod | ✅ | K-407 (4 PR) |
  | Öğün fotoğrafı → aralık + gram sorusu | ↪ M5 | K-408 planda M5 (AI rızası K-511, backend K-514) |
  | Hareket gösterimi (kendi çekimler, ilk/son tekrar) | ⏸ ekran hazır, **klip yok** | K-418 #250/#251; `tools/clip.py missing` → "40 of 40 moves left"; K-419 Levent, K-425 oynatma |
  | Bildirimler | ✅ (simülatörde izin + gerçek bildirim) | K-410 #253/#254, `img/K-410-quiet-banner.png` |
  | Dinlenme sayacı | ✅ (arka planda bildirim simülatörde) · Live Activity ❌ → K-426 | K-411 #256, `img/K-411-rest-banner.png` |
  | Health'e yazma | ✅ kod + test; ❌ cihazda görülmedi | K-412 #257 |
  | Tarif hafızası | ✅ (sunucu + telefon) | K-413 #239, K-423 #258/#259 |
  | (M3'ten) cihazda development build + TestFlight | ❌ açık | K-308 Levent'in terminalinde |
  | Hedef: günün ~40 saniyesi | ❌ ölçülmedi | cihazda ölçülecek (K-308 sonrası) |
  Kontrol çıktısı (`main` 2c4c81c, 2 Eki): mobil `npm run check` → **85 suite, 1361/1361**, typecheck temiz, lint 0 hata
  (1 uyarı: `exercise-screen.test.tsx` `ReadonlyArray`, Part 3'ten); backend bu part'ta değişmedi, CI'da yeşil (#259'a kadar
  her PR üç kontrolle).
- **Kalan iş (M4'ten devreden):** K-308 cihaz adımları (Levent) → onunla görülecekler: HealthKit okuma/yazma, Live Activity
  (K-426), ~40 sn ölçümü. K-419 klip çekimi (Levent) → K-425. K-313 çizimler gelince. Backend küçük iş: tarif sınırı (100)
  ayrı hata kodu taşısın (şimdi düz 400; telefon metni ikisini birlikte anıyor) — kart açılacak.
- **M5'in bilmesi gerekenler:**
  - **Bildirimler** (`apps/mobile/src/notifications/`): yalnız yerel; `reminder:` önekli hatırlatmalar tek zincirde "hepsini
    yeniden kur"; `muted` kancası K-516 için hazır (`createReminders({ muted })`). Dinlenme uyarısı ayrı kimlik (`rest`),
    `AlertAccess` sorusuz port. Yeni bildirim türü eklenmez (ADR-036); K-512 tetikleyicileri uygulama içi soru.
  - **Health yazma** (`health/healthWrite.ts`): iki anahtar, tür başına izin, `keel:` işareti + sync kimliği, `shown()`.
  - **Öğün akışı** ortak: `food/FoodPicker.tsx` (arama + barkod + isteğe bağlı tarifler), `food/ItemRows.tsx`; K-408 (fotoğraf)
    aynı kalem akışına bağlanır.
  - **Simülatör:** yazma aracı karakter düşürüyor (pano `simctl pbcopy` da güvenilmez) → ekleme akışlarını testle kanıtla;
    çalışan simülatör diski ~4 GB tüketiyor → iş bitince `xcrun simctl shutdown all`. Geçici kök koruma yaması yalnız
    korumaları değiştirir — geri alırken eski yedeği kopyalama (yeni rotaları siler), tersine çevir.
  - **Görseller** `sips -Z 1000` ile küçültülür (bir ekran görüntüsü 4 MB'tı).
- **Yeni sorular:** 50-54 (aşağıda). Hepsi (33-54) bu oturumun sonunda AskUserQuestion ile soruluyor.

## M5 ilerleme (tek doğru kaynak — her part başında okunur, sonunda yazılır)
Ortak talimat `plan/oturum-promptlari/M5.md`. Part prompt'ları `M5-part1.md` … `M5-part4.md`.

| Part | Görevler | Durum |
|---|---|---|
| 1 · Motor ve check-in | ADR-037 işleri (K-429, K-428, K-431, K-430, K-432, K-434) · K-516, K-512, K-513, K-501, K-502 | ✅ bitti (3 Eki) — aktarım bekliyor; K-430 Levent'te (soru 55) |
| 2 · Koç altyapısı | ADR-041 işleri (K-430, K-523, K-525, K-526, K-527, K-524) · K-503, K-505, K-506, K-504, K-508 | ✅ bitti (3 Eki) — aktarım bekliyor; sorular 74-77 |
| 3 · Koç yüzü + sağlayıcı | ADR-043 işleri (K-529, K-530, K-531, K-532) · K-522, K-509, K-507, K-517, K-511, K-528, K-521 | ✅ bitti (3 Eki) — aktarım bekliyor; sorular 78-85 |
| 4 · Fotoğraf, cihaz, teslim | K-514, K-408, K-510, K-515 · M5 çıkışı · M6 prompt'ları | ✅ bitti (3 Eki) — aktarım bekliyor; cihaz adımları Levent'te |

**Part 1 başı (2 Eki):** senkron tamam — M4 ÇIKIŞ git ile tutarlı (K-410 #253/#254, K-411 #256, K-412 #257, K-423 #258/#259,
K-435 #268, K-433 #269 birleşik; açık PR yok; worktree yalnız kalıcı `../keel-main`; `M5-part*-devam.md` yok). 33-54 → ADR-037
işlenmiş. Bağımlılıklar `done` (K-502 ← K-501, K-513 ← K-512 bu part içinde). Disk 5,6 GB. Dependabot: #2, #3 bilinen.
`../keel-main`'de commitlenmemiş `plan/github-ids.yaml` (K-433 hash'i, önceki oturumun `sync_backlog --apply` artığı) →
DURUM ile birlikte commitlendi.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-429 rıza metni `2-draft` (geri çekince antrenman hariç silinir; telefon eski rızayı `OUTDATED` okur, geri çekilebilir; çevrimdışı kopya sürümlü; 26 test isteği tek sabite) | ✅ birleşti; CI'da RED önce; inceleme: metin antrenmanın silineceğini vaat ediyordu, eski rızalı kullanıcı Withdraw'ı kaybediyordu, çevrimdışı eski "evet" geçiyordu → düzeltildi; mutasyon 9/9 | #270 | `M5/ADR-037-isleri.md` |
| K-428 geri çekmede açık "yükü tut" biter (`TrainingCalls.endHold`, decision'ın geri çekme dinleyicisinden, aynı transaction) | ✅ birleşti; CI'da RED önce; code-reviewer ≥80 yok; test analizi birleşmeden sonra geldi (süreç kayması: auto-merge incelemeden önce açıldı) → boşluklar #275'te | #271 | `M5/ADR-037-isleri.md` |
| K-431 yalnız ısınma dışı setli antrenman seans sayılır (`TrainingLog.workoutStarts`; tutarlılık, uyum, kaçan plan haftası) | ✅ birleşti (#272: WORKING); #275: sözlüğe göre FAILURE/DROP da çalışma seti → `<> 'WARM_UP'` + `weeksPlanMissed` testleri | #272, #275 | `M5/ADR-037-isleri.md` |
| K-434 hatırlatma teklifi onboarding'de — **ayrı ekran değil**, "What to expect"te (≤12 ekran, I1 F1; K-306 kabulü) | ✅ auto-merge; inceleme: iOS kesin ret → ölü düğme, kaybolan cümle, yeniden açılınca tekrar teklif → düzeltildi; mutasyon 7/7 + 7/7 | #274 | `M5/ADR-037-isleri.md` |
| K-430 sıçrama sınırı (`load_jump_max_steps` 2, `urun`; Java + TS + ortak vakalar; `SessionProgress` bağlı) | → Part 2'de bitti (ADR-041 #55, aşağıda) | #273 | `M5/ADR-037-isleri.md` |
| K-431 takip: FAILURE/DROP da çalışma seti (sözlük) + K-428/K-431 kenar testleri | ✅ birleşti; CI'da RED önce | #275 | `M5/ADR-037-isleri.md` |
| K-501 pazartesi check-in (sunucu güdümlü sorular, tek clientId, V4: cevaplar yalnız ekranda; Bugün'de kart) | ✅ birleşti; inceleme: rota korumasızdı, ekrandan çıkınca `back()` başka ekranı kapatabiliyordu, geri düğmesi yoktu → düzeltildi; mutasyon 13/13 + 5/5; simülatör K-502 ile birlikte | #276 | `M5/K-501.md` |
| K-432 hedefin geldiği seans düzenlenince hedef yeniden (hareket başına; V24 `unclean_exercise_ids`, `clearNext`, `Workout.setsNextTargets` + telefon notu) | ✅ birleşti; CI'da RED önce (5); inceleme: bayrak `setNext`'ten dardı, telefon notu yanlış kalacaktı, kural hareket başına → ADR notu + testler; mutasyon 3/3 + 1/1 | #277 | `M5/ADR-037-isleri.md` |
| K-516 (1/3) durum modu: `/v1/state`, V25 `decision.declared_state`, rıza + silme + dışa aktarma, hesap kilidi (ADR-038) | ✅ birleşti; CI'da RED önce (25); inceleme: göç sırası (#277 bekledi), eşzamanlı beyan, enum sözleşme testi, dışa aktarma iddiası → düzeltildi | #279 | (K-516 sonunda) |
| K-516 (2-3/3) motor: `declared_context` (güvenlik önce), duraklayan hafta (tutarlılık + uyum + kaçan plan haftası), 3. haftada `STATE_STILL` | ✅ auto-merge; inceleme: `StateStore.days` pencereden önce biten durumu ters okuyordu (ilk durum bitince her check-in 500) → CI'da RED önce, düzeltildi; döngü sorusu beyanlı haftada sabitlendi; mutasyon 6/6 + 4/4 + 3/3 | #282 | `M5/K-516.md` |
| K-518 durum modu telefonda (servis + kv, `muted`, Bugün kartı, beyan ekranı, `state.json`) | ✅ birleşti; inceleme: tarihli durum bitince hatırlatmalar uygulama açılmadan dönmüyordu → `mutedUntil` ile tarihle plan; Bugün notu başka duruma yapışıyordu → kimlik (tür+başlangıç); geri çekmede yeniden plan testli (fikstür yarışı bulundu: girişteki profil okuması); mutasyon 15/15 + 7/7 | #284 | `M5/K-518.md` |
| K-516 PR'ları | ✅ #279 + #282 birleşti | | |
| K-512 (1/2) motor `Prompts` (T-13, T-4, T-5, T-2; ADR-039) | ✅ birleşti; yeniden tasarım: takvim haftaları, duraklayan günler (beyan + mola), T-5 yalnız CUT, kararlı anahtar, açığın ilk günü; 2. inceleme: adım hedefi gün gün (K-220 dersi) → RED önce; mutasyon 19/19 + 6/6 | #283 | `M5/K-512.md` |
| K-512 (2/2) `/v1/prompts` + V26 cevaplar + V27 `training_days_since` + `DeficitStart` + modül API'leri | ✅ birleşti; inceleme: birim değişimi seans sayacını sıfırlıyordu → V27; bozuk kural 500 → 400; metin "this week"/"Two" → "last week"/"A few"; bağlantılar testsizdi → mola haftası, açlık, yük (geçen pazar) testleri; CI'da RED önce | #285 | `M5/K-512.md` |
| K-519 kararın dayanağı (`GET /v1/decisions/{id}/basis`, `DecisionBasis`, `WeeklySpine.windowMeans`, `DecisionPipeline.windowRead`) | ✅ birleşti; inceleme: pencereyi okumamış karara hafta/hız gösteriyordu → `windowRead`; hedef kalori sözleşme testine takıldı (U5) → alan çıkarıldı; uyum yalnız oran → soru 63; mutasyon 8/8 + 6/6 | #286 | `M5/K-519.md` |
| K-520 tetikleyici soruları Bugün'de (tek soru, bir kez cevap, yanıt ya da yön) | ✅ birleşti; inceleme: ret "bağlantı" diyordu, eski "gönderilemedi" notu kalıyordu, sunucu dizgisinden anahtarlar testsizdi → düzeltildi (RED 2); mutasyon 10/10 + 2/2 | #287 | `M5/K-520.md` |
| K-513 (1/2) motor `FirstWeeks` (kişinin haftası, H1 sessiz, H2-H8 içerik + antrenmansız sürüm, risk biten kullanıcı haftası 5-8 iken: herhangi bir sinyal; af `Consistency.lastWeekForgiven`; ADR-040) | ✅ birleşti; 1. inceleme 5 bulgu (pencere bir hafta kaymış, af sunucuda, 5. hafta metni herkese "eşiği geçtin", antrenmansıza kas vaadi, ADR adı) + 2. inceleme 2 (yalnız Çarşamba başlangıcı test ediliyordu, kısa liste sinyali sessizce kapatıyordu); CI'da RED önce (2 kez); mutasyon 10/10 + 12/12 + 4/4 | #289 | `M5/K-513.md` |
| K-513 (2/2) sunucu `/v1/first-weeks` (`AccountDates`, decision → identity; mola haftası da duraklatır; akış dışında/1-5. haftada kayıt okunmaz) + riskte soru bütçesi 5 (bugün gözlenemez: motor anomali dışında ≤2 soru bekler) | ✅ birleşti; CI'da RED önce (12); inceleme: akış bitince de bütün hafta okunuyordu, 1-5. haftada kullanılmayan kayıtlar → `readsRisk`; yalnız UTC test ediliyordu → İstanbul testi; mutasyon 4/4 (saf) | #290 | `M5/K-513.md` |
| K-502 (1/2) karar kartı yüzleri (hold/advice/change/wait, sunucudan okunur) + telefondan "Apply from today" (önceden hiç yoktu) | ✅ birleşti; CI'da RED önce (2 kez); inceleme 4+3 (FIX_* "değişiklik yok" diyordu, her ret "geçmiş", not yeni okumada kalıyordu, merdivende "hedeflerin değişti"); mutasyon 12/12 | #291 | `M5/K-502.md` |
| K-502 (2/2) gerekçe sayfası `/why` (veri satırları `basisRows`, kurallar + kaynak türü, güven, sonraki değerlendirme, sınır cümlesi) | ✅ birleşti; CI'da RED önce; inceleme: uyum yüzdesi kayan noktada bir puan düşük (0,58→57), değişken anahtarlar her enum için denenmiyordu; mutasyon 15/15 (**mobil mutasyon betiği deseni tek argüman veriyordu → sahte "öldü"; düzeltildi, kontrol mutantı**); simülatör: kural cümleleri yok → K-522 | #292 | `M5/K-502.md` |

**Part 1 ÇIKIŞ (3 Eki):**
- **Birleşen (Part 1):** K-429 #270 · K-428 #271 · K-431 #272/#275 · K-434 #274 · K-501 #276 · K-432 #277 · K-516 #279/#282 · K-518 #281 ·
  K-512 #283/#285 · K-519 #286 · K-520 #287 · K-513 #289/#290 · K-502 #291/#292. Açık PR: yalnız **#273 K-430** (Levent, soru 55; worktree
  `../keel-k430`, auto-merge kapalı). Kalıcı worktree `../keel-main`. Ana checkout ayrık HEAD (`origin/main`, temiz).
- **Kontrol çıktısı (3 Eki, `main` f5a7355):** mobil `npm run check` 91 suite **1500/1500**; backend saf testler **1024/1024** (336 DB testi
  yerelde Docker yok → CI'da; `main` CI yeşil).
- **Simülatör turu (Expo Go + fikstür sunucusu + geçici koruma yaması, ikisi de geri alındı):** K-501 check-in (sorular nedenleriyle, tek
  gönderim, kart kalkar), K-518 beyan + Bugün'de duraklatılan hafta, K-520 soru kartı, K-502 beş yüz + uygulama + gerekçe sayfası
  (`docs/aktarim/M5/img/`). **Bulunan:** gerekçede kural cümleleri yok → K-522 (soru 72). **Görülemeyen:** K-434 (onboarding adımı — Metro
  yamayı almadı; testleri + mutasyonu PR'ında).
- **Backlog:** K-513, K-502 `done`; K-430 `doing` (Levent); K-521 (ilk 8 hafta telefonda) ve **K-522 (kural cümleleri, yeni)** `todo`; sync ✅.
- **Part 2'nin bilmesi gerekenler:**
  - Kararın gerekçe satırları sunucuda `DecisionBasis` (K-519), telefonda `src/today/basis.ts`; karar yüzü `src/today/call.ts` `variantOf`
    (sunucunun "uygulanacak" durumundan) — koç anlatımı (K-505) bu yüzlerle ve `basisRows` sayılarıyla birebir olmalı (sadakat testi).
  - Uygulama telefonda `applyCall` (409 = geçmiş, başka ret = bizim sorunumuz); geri alma (undo) telefonda yok.
  - İlk 8 hafta `GET /v1/first-weeks` (risk sinyalleri kural kimliğiyle) — koçun "insan tonu" risk mesajı K-521'de; risk haftasında soru
    bütçesi 5 ama motor anomali dışında ≤2 soru bekler (ADR-040 #4).
  - Mobil mutasyon: jest desenini böl, "test koşmadı"yı ayır, kontrol mutantı (`plan/oturum-promptlari/M5-part1-devam.md › Dersler`).
  - Disk temizlik sonrası **4,9 GB**; çalışan simülatör ~3 GB tutar (kapatınca döner).
- **Yeni sorular:** 72 (kural cümleleri). Part 2 başında sorulacak sağlayıcı kapısı: **67-71** (hazır).

**Part 2 başı (3 Eki):** senkron tamam — Part 1 ÇIKIŞ git ile tutarlı (#270-#292 birleşik; açık PR yalnız #273; worktree `../keel-k430` +
kalıcı `../keel-main`; devam dosyası yok). Sağlayıcı kapısı ADR-041 ile cevaplı (yalnız sahte sağlayıcı). Disk 5,3 GB. Dependabot uyarıları
#2, #3 (bilinen). Ana checkout ayrık HEAD `origin/main`.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-430 bitişi (ADR-041 #55): `TooFar(kg)`; her set ağır yükte Epley'le tükenişe kadar aralık altı + planlı RIR'a eşdeğer olunca sıçra (`E1rm.repsToFailureAt`); sınır yalnız `LoadSteps.wholeLoad` (bar/dambıl/makine/kablo) | ✅ birleşti; CI'da RED önce (2 kez); inceleme: vücut ağırlıklı hareket eklenen yükle kıyaslanıyordu, setin kendi RIR'ı ters etki → düzeltildi; ulaşılamayan çıkış → **soru 73**; test analizi: plakalı, 5 kg adım, kesirli, lb vakaları; mutasyon 10/10 + 8/8 + TS 1/1 | #273 | `M5/ADR-037-isleri.md` › K-430 |
| K-523 üründe kişi adı yok: API kaynağı yalnız `{tag}` (`SourceView`; yol karar kaydında), sözleşme + tipler; `GURAY_*` → `*_SOURCE`, yorumlar nötr; `personNames` listesi (kopya, sözleşme, telefon kodu + paketlenen veri, backend kodu); mimari bekçi `ResearchPathStaysOnServerTests` | ✅ birleşti; CI'da RED önce (4); inceleme: **worktree `contracts/node_modules` sembolik bağı commit'e girmişti** (`.gitignore` sondaki `/` bağı yakalamıyor → düzeltildi, `.git/info/exclude`'a da eklendi), desen camelCase'i kaçırıyordu, mimari bekçi eksikti, `workout.json` notlarında adlar; mutasyon 3/3 | #299 | `M5/K-523.md` |
| K-525 "hâlâ öyle mi" 3 haftada bir: V28 `still_so_on`, son "evet" hesap düzeyinde (`max`), dışa aktarmada `stillSoOn` | ✅ birleşti; CI'da RED önce (4); inceleme: yeniden beyan cevabı düşürüyordu → hesap düzeyi; yalnız açık "evet" yazar, doğru satır, tekrar gönderim, durumsuz "evet", dışa aktarma biçimi testli; mutasyon 4/4 | #300 | `M5/K-525.md` |
| K-527 kaçan seans programın günlerinde (`TrainingStatusReader.programDays`; `since` günlerin kaynağından) | ⏳ auto-merge; CI'da RED önce (2); inceleme: profil değişimi programın sayacını sıfırlıyordu, test haftanın gününe bağlıydı → düzeltildi; tutarlılık/ilk haftalar profilin günlerini sayıyor → **soru 74** | #301 | `M5/K-527.md` |
| K-526 uyum sayıları: `Consistency.windowCount` (oran ondan), `StoredSnapshot.Answered.adherenceDone/Planned` (oranla çelişen sayı reddedilir), `/basis` `adherenceCount`, telefon "16 of 19 planned actions" | ✅ birleşti; CI'da RED önce (DB + mobil); inceleme hata yok, eski karar testi eklendi; mutasyon 6/6 + 1/1 | #302 | `M5/K-526.md` |
| K-524 literatür (`arastirma/ham/H9-donus-minimum-doz.md`): dönüş yükü **uygulanmaz** (test edilmiş oran yok; G7 K-72 kural ama sayısız → **soru 75**); yoğun hafta minimum dozu `BusyWeekDose` (1 seans, egzersiz başına 1 set, yük aynı; 60+ 2×2 düşük güven), bağlanması **K-528** | ✅ birleşti; inceleme: atıflar Europe PMC'de doğrulandı; Graves 1988 ikincil → işaretlendi; ADR-038 K-72 çelişkisini açık yazıyor; mutasyon 4/4 | #304 | `M5/K-524.md` |
| K-503 LLM portu: `coach.LanguageModel` (paket içi), tek yol `CoachModel` → `EgressGate.sendToAi` + `ConsentGate.requireAi` (rıza = çağrılan sağlayıcı), `keel.coach` yapılandırması, yalnız `fake` (+ ADR-042) | ✅ birleşti; CI'da RED önce; inceleme: sınır kuralı 4 yolla atlatılabiliyordu → genişletildi; rıza–sağlayıcı bağı yoktu → eklendi; mutasyon 5/5 | #303 | `M5/K-503.md` |
| K-505 karar anlatımı + itiraz: `POST /v1/coach/messages`, `decision.CallReader` (`tellable`), `ReplyCheck` (şema, normalleştirme, sayılar, tarih, taviz, çelişki, sayı sözcüğü, yasaklı ifade), her cevapta karar; amaç → rızanın veri türü (`sendToAi(…, dataType)`) | ✅ birleşti; inceleme **5 bulgu**: döngü sorusu bekleyen karar modele gidiyordu (**V4**) → `tellable`; ters yön / "no change" geçiyordu → çelişki kalıpları; ’ kesme, tam genişlik rakam, "eighteen percent", NBSP → normalleştirme; mutasyon 9+1+8 | #305 | `M5/K-505.md` |
| K-506 hayır diyen koç: 32 senaryo (dalkavuk düşer, sadık geçer) + API'de karar değişmez; `heldOut` 14 senaryo sınırı ölçer | ✅ birleşti; test analizi: ince dalkavukluk 14/14 geçiyor, sadık 14/14 düşüyor → **soru 76** | #306 | `M5/K-506.md` |
| K-508 günlük kota: V29 `subscription.daily_use`, `Quota.take/giveBack` (kullanıcının günü), aşınca koç motorun sözüyle; `subscription → profile` (ADR-015 notu) | ✅ birleşti; CI'da RED önce (9); inceleme: SQL gerçek PostgreSQL'de doğrulandı; metin yargılıyordu, geri verme yanlış güne düşebilirdi, rızasız kullanıcı kota mesajı alıyordu → düzeltildi; `quotaWords`; 10 test boşluğu | #307 | `M5/K-508.md` |
| K-504 serbest metinden öğün taslağı: `POST /v1/meals/parse`, `{"food","quantity","unit"}` (kalori alanı → atılır; ölçü grama çevrilmez), `nutrition.FoodFinder`, tam sözcük kesinliği, sırayla yedek, HEALTH_DATA + AI rızası | ✅ birleşti; inceleme **6 bulgu** (paylaşılan DB'de fikstür çakışması, 2+ ondalık, model porsiyonu grama çeviriyordu — ADR-004, yedekleri tek sözcük dolduruyordu, "egg"→"Eggnog", sağlık rızası) → düzeltildi; mutasyon 7/7 | #308 | `M5/K-504.md` |


**Part 2 ÇIKIŞ (3 Eki):**
- **Birleşen:** K-430 #273 · K-523 #299 · K-525 #300 · K-527 #301 · K-526 #302 · K-503 #303 · K-524 #304 · K-505 #305 · K-506 #306 · K-508 #307 ·
  K-504 #308. Açık PR yok. Worktree yalnız kalıcı `../keel-main`. Ana checkout ayrık HEAD `origin/main` (6ddb324), temiz.
- **Kontrol çıktısı (3 Eki, `main` 6ddb324):** backend saf testler **1160/1160** (DB testleri CI'da; `main` CI yeşil); mobil `npm run check`
  91 suite **1540/1540**. Disk 6,2 GB.
- **Kararlar:** ADR-042 (LLM portu, tek kapı, sahte sağlayıcı); ADR-038 #7 güncellendi (dönüş yükü uygulanmaz — K-72 çelişkisi açık, soru 75;
  minimum doz `BusyWeekDose`); ADR-015 notu (`subscription → profile`).
- **Backlog:** K-430, K-523..K-527, K-503..K-506, K-508 `done`; **K-528** (yoğun hafta dozu programda) yeni `todo`; sync ✅.
- **Part 3'ün bilmesi gerekenler:**
  - Koç: `POST /v1/coach/messages` → `CoachAnswer {mode, text?, copyKey?, call?}`; `POST /v1/meals/parse` → `MealDraft {mode, items[{food,
    amount, confident, candidates}]}`. Her LLM çağrısı `CoachModel.ask(account, Purpose, …)` → `EgressGate.sendToAi(account, provider,
    dataType, …)`; amaç → rızanın veri türü `keel.coach.data-types` (V2). Önce rıza (`CoachModel.mayAsk`), sonra kota (`Quota.take` gün
    döner, hata olursa `giveBack(…, gün)`), sonra model.
  - Model cevabı yalnız denetimden geçerse: `ReplyCheck` (anlatım) / `MealReplyCheck` (öğün); sınırı `pushback-scenarios.json › heldOut`
    (14/14 ince dalkavukluk geçiyor, 14/14 sadık düşüyor) → **soru 76** K-509'dan önce.
  - Anlatılamayan karar: `decision.CallFacts.tellable` (güvenlik etiketi, döngü sorusu — V4 —, güvenlik ağı) → modele hiç gitmez.
  - Sahte model: `FakeLanguageModel.answer/fail/forget/requests` (testler, K-506 seti). Gerçek sağlayıcı yok (ADR-041); K-511 belgesel.
  - Paylaşılan test veritabanı: besin fikstürleri benzersiz adlarla + temizlik (`MealParseApiTests` dersi); 32 senaryoluk API testi günü
    her senaryoda sıfırlar (kota).
  - Worktree dersi: `contracts/node_modules` sembolik bağı `.gitignore`'un sondaki `/`'ı yüzünden commit'e girmişti → düzeltildi,
    `.git/info/exclude`'a da eklendi. Squash birleşmeden sonra yığılmış dallar `git rebase --onto origin/main <eski taban>` ile taşınır.
- **Yeni sorular:** 74 (tutarlılık programın günleri mi), 75 (dönüş yükü / K-72), 76 (koçun sesi), 77 (kota geçmişi, öğün metni kotası).

**Part 3 başı (3 Eki):** senkron tamam — Part 2 ÇIKIŞ git ile tutarlı (#273, #299-#308 birleşik; açık PR yok; worktree yalnız
`../keel-main`; devam dosyası yok). Disk 5,6 GB. Dependabot uyarıları #2, #3 (bilinen). Ana checkout ayrık HEAD (6ddb324).
**74-77 → ADR-043** (dördü önerilen): 74 programın günleri (K-530), 75 ≥3 hafta molada bir adım geri (K-531), **76 (a) koç
sınıflandırır** — model yalnız `{topic, rule}`, söz `en.json`'dan (K-529, K-509'dan önce; K-522'nin kural cümlelerini kullanır),
**K1 onayı:** `ReplyCheck`/`ReplyGuards`/`guards.json` ve testleri silinir, 32 senaryo beklenen konu setine döner; 77 eski sayaçlar
gece silinir + öğün ortak kotada (K-532). K-517 artık her zaman şablon (model yok).

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-522 kural cümleleri: `decision.rule.<kural>` (60), `reasonLines` → `sentenceKey` (baştaki de; güvenlik kararında yok), `RuleSentencesTests` (yansıma, iki yön) | ✅ birleşti; RED 2+4; inceleme **5 bulgu** (cümle–kural uyuşmazlığı: `cut_step` tek yön, `toward_goal` antrenman demiyor, `bulk_ceiling` ters, `plan_missed` "çoğu", `stall_window` "düz") → düzeltildi; test analizi 3 öneri işlendi; mutasyon mobil 5/5 (+kontrol), sunucu 1/1 | #314 | `M5/K-522.md` |
| K-529 koç sınıflandırır: `Topic` (11), `TopicReply` (tam şema, kural kararın kendi), modele yalnız tür + kurallar, `CoachAnswer` `topic`+`rule`, 54 itiraz beklenen konuyla; ReplyCheck/ReplyGuards/CallNumbers/guards.json silindi (K1 onaylı) | ⏳ auto-merge; RED 6; inceleme: tırnaklı `"null"` cevabı düşürürdü, HEALTH'te "karar duruyor" denmemeli (sözleşme + ADR), eski aktarım notları; test analizi: sözleşme konu listesi testi, `facts` tüm türlerde; mutasyon 6/6 (+1 eşdeğer) + 3/3 | #316 | `M5/K-529.md` |
| K-532 eski kota sayaçları gece silinir (arka plan ajanı) | ✅ birleşti | #315 | `M5/K-532.md` |
| K-509 (1/2) koç sohbeti: günün çipleri telefonda cevaplanır (model yok), mesaj → konu + kural + "karar duruyor", karar kartı → gerekçe (uygulama yok), DETERMINISTIC işaretli | ✅ birleşti; RED 23; inceleme: okunamayan karar "henüz yok" deniyordu, HEALTH'ten sonra kart görünüyordu (U6), swap çipi olmayan özelliği anlatıyordu + günsüz açıyordu, klavye kutuyu örtüyordu → düzeltildi; mutasyon 10/10 | #317 | (K-509 sonunda) |
| K-509 (2/2) sohbette öğün: üç çip (öğün çipi hep), `/v1/meals/parse` taslağı, tek dokunuş, devir **bellek içi** (`food/handoff.ts`, V3) → öğün ekranı | ✅ birleşti; RED 11; inceleme: **koçun ölçüsü ("bowl") porsiyon değilse kayıt kuyruğa girip sunucuda reddediliyordu** → tahmin geçmeden kaydetme yok; mesaj kimliği; eşleşmeyen besin öğünü kilitlemesin; mutasyon 9/9 + 3/4 (1 eşdeğer) | #319 | (K-509 sonunda) |
| K-530 planlanan seans programdan (arka plan ajanı) | ✅ birleşti; inceleme notları ajanın; **sorular 78-79** | #318 | `M5/K-530.md` |
| K-517 haftalık koç notu (telefonda şablon: karar + baştaki kural + tek odak; sohbetin ilk mesajı) | ✅ birleşti; RED 18; inceleme: **güvenlik kararı telde CHANGE_PHASE→BULK, not "building" diyordu** (U6) → duraklamanın odağı; "hedefinden 250 eksik" uygulanmış kararda çift açık (U1) → değişimin kendisi; mutasyon 6/6 + 2/2 | #320 | `M5/K-517.md` |
| K-511 sağlayıcı: ADR-044 (ÖNERİ) + `arastirma/ham/H10` + ölçüm betiği `tools/llm_eval.py` (CI testli) + K-533 (M10, gerçek ölçüm) | ✅ birleşti; inceleme: betik sunucunun düşürdüğü öğün cevaplarını kabul ediyordu, tek ret koşuyu düşürüyordu, çıktı sınırı → düzeltildi; mutasyon 8/8 + 7/7 | #321 | `M5/K-511.md` |
| K-531 uzun moladan dönüş: `engine/ReturnLoad`, `LoadSteps.lighter`, okuma anında; mola **hesabın** bugünden önceki son seansından (`TrainingLog.lastSessionBefore`), bugün yazılan hedef geri alınmaz; `Program.backAfterBreak` + not | ✅ birleşti; inceleme: **molayı program günü başına ölçüyordum** (yoğun haftada 2/4 gün yapana "dönüş" derdi, aynı hareket iki kez geri) → ADR-043'teki gibi hesabın kaydı; `knows` dalı testsizdi; CI: kendi beklentim yanlıştı (5'lik çiftle 55 yapılamaz → 50); mutasyon 4/4 + 3/3 | #322 | `M5/K-531.md` |
| K-528 yoğun hafta minimum dozu: `/v1/state` → `busyDose` (yalnız BUSY; dışa aktarmada yok), Antrenman sekmesinde öneri notu | ✅ birleşti; inceleme: doz notu "dinlenme haftası"nın üstünde onunla çelişebiliyordu → en sona, dinlenme haftasında yok; "her durum" mutantı → telefondaki gereksiz denetim kalktı | #323 | `M5/K-528.md` |
| K-507 gün içi öneriler: kendi öğünlerinden, besin başına en sık miktar, veritabanından aralık, "sığar" = üst uç ≤ kalanın ortası, kaçınılan **alt dizgi** (alerji geniş), Beslenme sekmesi + öğün devri | ✅ birleşti; mutasyon "tam sözcük" yaşadı → alt dizgi (güvenlik); inceleme: **tarif kaçınılanı atlatıyordu** (malzemeler okunur), tarif devrinde gram, dolu günde boşuna tahmin → düzeltildi | #324 | `M5/K-507.md` |
| K-521 ilk 8 hafta telefonda: `readsRisk`/`training` (sunucu), açılış günleri **yalnız telefonda**, "7 gün açılmadı" (`urun`), Bugün kartı, tek risk mesajı | ✅ birleşti; inceleme: **duraklatılmış haftada telefon yine risk diyordu** (ADR-040 #3) → `readsRisk` false; antrenmansıza "seans" → kendi metni; çıkışta silme testi | #325 | `M5/K-521.md` |


**Part 3 ÇIKIŞ (3 Eki):**
- **Birleşen:** K-522 #314 · K-529 #316 · K-532 #315 · K-509 #317/#319 · K-530 #318 · K-517 #320 · K-511 #321 (+ ADR-044 `main`'de) · K-528 #323 ·
  K-531 #322 · K-507 #324 · K-521 #325. Açık PR yok. Worktree yalnız kalıcı `../keel-main`. Ana checkout ayrık HEAD `origin/main` (b95119f).
- **Kontrol çıktısı (3 Eki, `main` b95119f):** mobil `npm run check` 96 suite **1636/1636**; sunucu saf testler **1359/1359** (408 DB testi yerelde
  Docker yok → CI; `main` CI yeşil); `tools/test_llm_eval.py` **19/19**.
- **Kararlar:** ADR-043 (74-77 + K1: koç sınıflandırır; ReplyCheck/ReplyGuards/CallNumbers/guards.json silindi), ADR-044 (ÖNERİ: sağlayıcı
  belgesel karşılaştırma, rıza metni taslağı), ADR-038 #7 notu (dönüş yükü K-531'le uygulandı).
- **Backlog:** 11 görev `done`; **K-533** (M10, sağlayıcı gerçek ölçümü) yeni `todo`; sync ✅.
- **Ertelenen:** **simülatör turu** (K-522, K-509, K-517, K-507, K-521, K-528, K-531 ekranları) — disk (~3,6 GB) simülatörü kaldırmıyor; Part 4 başında.
- **Part 4'ün bilmesi gerekenler:**
  - Koç: model yalnız `{topic, rule}` (`coach/TopicReply`, `Topic`); söz telefonda (`src/coach/conversation.ts › linesOf`); HEALTH/OFF_TOPIC kartsız.
    Öğün fotoğrafı (K-514) da yapılandırılmış çıktıyla gelmeli (K-504'ün `MealReplyCheck` deseni) ve taslağı **bellek içi devirle** (`src/food/handoff.ts`)
    öğün ekranına vermeli; koçtan gelen öğün sunucunun tahmini geçmeden kaydedilmez (`meal.tsx › mustCheck`).
  - Modele giden en az veri: kararın türü + kuralları (sayı/tarih yok) — fotoğrafta da "gereken en az".
  - Sağlayıcı: `tools/llm_eval.py` (yayında, K-533); ZDR hiçbir sağlayıcıda varsayılan değil (ADR-044).
  - Disk: Docker sanal diski 17 GB; yerelde DB testi yok, `./gradlew test` saf testleri koşar (DB testleri düşer — sayımı ayır). **Native
    derleme (K-510, K-515) 3-5 GB ister.**
  - Arka plan ajanları Docker açabiliyor → ajan talimatına "Docker/Gradle DB testi yerelde koşma" yaz.
- **Yeni sorular:** 81-85 (aşağıda).

**Part 4 başı (3 Eki):** senkron tamam — Part 3 ÇIKIŞ git ile tutarlı (#314-#325 birleşik; açık PR yok; worktree yalnız `../keel-main`;
devam dosyası yok). Ana checkout ayrık HEAD 195dd98'e çekildi (bir commit gerideydi). Disk **5,9 GB**; Docker çalışıyor (sanal disk ~17 GB).
Dependabot uyarıları 3 (braces, node-forge, decode-uri-component — bilinen geçişli). **73, 78-85 → ADR-045** (hepsi önerilen): yeni görevler
**K-534** (seyrek rafta tekrar tavanı, M6) ve **K-535** (geçmiş haftalar o haftanın program sayısıyla, M6); ADR-044 KABUL; K-509 kabulü "en çok 3
çip". **K-308 yok** → K-510 karşılaştırma + ADR taslağı, K-515 kod + test, cihaz adımları DURUM'a. **Disk:** Levent Docker'ı temizleyecek;
o zamana kadar DB testleri CI'da, simülatör turu (Part 3'ten ertelenen) yer açılınca.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-514 öğün fotoğrafı backend'i: `POST /v1/meals/photo` (base64), boyut başlıktan (>1024 → 400), sunucu yalnız piksellerden JPEG yazar (metadata gitmez), `PHOTO_MEAL` → "meal photo" rızası, `PHOTO_ANALYSIS` kotası, model yalnız göz kararı gram → `ESTIMATED` (ADR-046) | ✅ birleşti; RED 11; inceleme: **ham fotoğraf ImageIO'nun dosya önbelleğiyle diske iniyordu** (V1/V3) → bellek; rızasız fotoğraf çözülüyordu → sıra rıza → çözme → kota; başlık-önce denetimini ısıran test yoktu → PNG bombası + ayrılan bayt ölçümü; CI'da tek kırmızı: kısmi AI rızası API'den verilemiyor → test DB'ye yazar; mutasyon 16/16 | #327 | `M5/K-514.md` |
| K-408 öğün fotoğrafı telefonda: Food › "Log from a photo" → AI rızası önce (yoksa kamera açılmaz) → kamera/galeri (`expo-image-picker`) → çizilmiş boyuttan ≤1024 + JPEG'e yeniden yazma (`expo-image-manipulator`) → telefonda boyut denetimi → taslak (`DraftPicks`, koçtan çıkarıldı) → bellek içi devir `'photo'` → öğün ekranında gram sorusunun **nedeni** | ✅ birleşti; RED 8 + 10 + 9; inceleme: **`app.json`'daki plugin kamera izin metnini eziyordu** (config mod sırası) → `app.config.ts` + `en.json`; `photoTools` testsizdi (V1'in yeri) → 8 test; seçici boyutu 0 → çıkmaz → çizilmiş boyuttan; `fitWithin` %12 1023 → tam 1024; mutasyon 19/19 + kontrol | #328 | `M5/K-408.md` |
| K-510 Apple FM spike → **ADR-047** (kendi ince Expo modülü: Vision OCR + FM erişilebilirliği Apple'ın 3 nedeniyle + koç sınıflandırması cihazda; iOS 27 görüntü kapsam dışı; `expo-ai` tetikleyici) + `arastirma/ham/H11` | ◐ karar + araştırma; **cihaz denemesi bekliyor** (K-308) — kod yazılmadı | (main) | `M5/K-510.md` |
| K-515 kilit ekranı → **ADR-048** (`expo-widgets` 57; sayısız varsayılan kodda; App Intents SDK 58 stabil olunca) + `widgets/lockScreen.ts` (etiket + sonraki değerlendirme, sayı/başlık yok; güvenlik genel; sözcüklenemeyen → "ready") | ✅ birleşti; RED 6; inceleme ≥80 yok (savunma: güvenlik etiketi telefonda sabit); mutasyon 6/6 + kontrol; **widget kurulumu cihaz adımı**; soru 86 → ADR-048 #5, K-536 | #329 | `M5/K-515.md` |


**Part 4 ÇIKIŞ = M5 ÇIKIŞ (3 Eki):**
- **Birleşen (Part 4):** K-514 #327 · K-408 #328 · K-515 (cihazsız kısmı) #329. `main`'e doğrudan: ADR-045 (73, 78-85), ADR-046 (öğün
  fotoğrafı yolu), ADR-047 (cihaz üstü katman), ADR-048 (kilit ekranı), `arastirma/ham/H11`, M6 prompt'ları (`plan/oturum-promptlari/M6*.md`).
  Açık PR yok. Worktree yalnız kalıcı `../keel-main`. Ana checkout ayrık HEAD `origin/main`, temiz. K-536 (kilitten kilo intent'i, M9) yeni.
- **Kontrol çıktısı (3 Eki):** mobil `npm run check` 100 suite **1680/1680**; sunucu saf testler **1390/1390** (419 DB testi yerelde Docker yok →
  CI; #327 CI'da DB dahil yeşil).
- **M5 çıkış kriterleri (`plan/yol-haritasi.md › M5`), kanıtla:**
  | Kriter | Durum | Kanıt |
  |---|---|---|
  | Pazartesi check-in | ✅ | K-501 #276 |
  | Karar kartı varyantları + gerekçe | ✅ | K-502 #291/#292, K-519 #286, K-522 #314 |
  | LLM portu ve yapılandırılmış çıktı | ✅ | K-503 #303, K-529 #316 (model yalnız `{topic, rule}`), K-504 #308, K-514 #327 |
  | Karar anlatımı | ✅ | K-505 #305 → K-529 #316 (söz `en.json`'dan), K-509 #317/#319 |
  | Soru bütçesi | ✅ | K-512 #283/#285 (2/hafta), K-513 #290 (riskte 5) |
  | Gün içi öneriler | ✅ | K-507 #324 |
  | Kota | ✅ | K-508 #307, K-532 #315; fotoğraf kotası K-514 |
  | "Hayır diyen koç" seti CI'da | ✅ | K-506 #306 → K-529 (54 itiraz, beklenen konu) |
  | Apple FM spike | ◐ | ADR-047 + H11; **cihaz denemesi** K-308 sonrası |
  | Dil modeli sağlayıcısı seçimi (ölçümle) | ◐ | ADR-044 KABUL (belgesel, ADR-045 #81), `tools/llm_eval.py` #321; **gerçek ölçüm K-533 (yayında, ADR-041)** |
  | Proaktif tetikleyiciler | ✅ | K-512 #283/#285, K-520 #287 |
  | İlk 8 hafta + 5. hafta risk | ✅ | K-513 #289/#290, K-521 #325 |
  | Kilit ekranı karar widget'ı | ◐ | ADR-048 + `lockScreenCall` #329; **widget kurulumu + görme cihazda** |
  | Durum modu | ✅ | K-516 #279/#282, K-518 #284 |
  | Haftalık koç notu | ✅ | K-517 #320 |
  | (ek) Öğün fotoğrafı | ✅ | K-514 #327, K-408 #328 |
- **Eksikler (DURUM'da, kod değil):** K-308 cihaz derlemesi (Levent) → K-510 deneme, K-515 widget, K-426 Live Activity, HealthKit görme; K-533
  gerçek sağlayıcı ölçümü (yayında); AI rıza ekranı yok (sağlayıcı seçilince); simülatör turu (Part 3'ten ertelenen + K-408 ekranı) disk yüzünden
  yapılmadı (soru 80: Docker hâlâ 18,2 GB, boş 3,5 GB).
- **Backlog:** K-514, K-408 `done`; K-510, K-515 `doing` (cihaz adımı); K-534, K-535 (M6) yeni; sync ✅.
- **M6'nın bilmesi gerekenler:**
  - Öğün fotoğrafı: `POST /v1/meals/photo` → `MealDraft` (K-504'ün şekli, miktar `ESTIMATED` gram); sunucu fotoğrafı **bellekte** okur, yalnız
    piksellerden JPEG yazar (`coach/MealPhoto`); telefon `food/photo.ts` + `photoTools.ts`. **İlerleme fotoğrafının (K-601) bu yolla hiçbir ilgisi yok:**
    o hiç ağa gitmez (V1).
  - `food/DraftPicks.tsx` paylaşılan taslak seçicisi (koç + fotoğraf); devir `handOffMeal(items, from)`.
  - İzin metinleri yalnız `app.config.ts` + `en.json` (`app.json`'a plugin koyma: sonra çalışır, metni ezer).
  - Widget içeriği `widgets/lockScreen.ts`; `expo-widgets` kurulumu cihaz adımında (App Group).
  - Koç sınıflandırmasını cihazda yapma yönü ADR-047 #3 (cihaz adımı).
  - Disk: yerelde `DOCKER_HOST=tcp://127.0.0.1:1 ./gradlew test` saf testleri hızlı koşar, DB testleri Docker'sız düşer (sayımı ayır).
- **Sorular:** 86 → ADR-048 #5 (önce buton, sonra intent). Açık: 57 (rıza metni hukuki bakış, yayından önce).

## Faz 5 · ürünün yüzü ilerleme (ADR-067, ADR-068 — tek doğru kaynak)
Prompt'lar: `plan/oturum-promptlari/UIUX.md` (Part 1, araştırma) · `UIUX-part2.md` (Part 2, envanter + prototip).

**Part 1 başı (7 Eki):** senkron — yerel checkout `3507e91`'de kalmıştı, `origin/main` `b1e099c`'ye alındı (ayrık HEAD); açık PR yok; worktree yalnız
`../keel-main`; Dependabot aynı 3 geçişli uyarı; disk 14 GB. M9 Part 2 ÇIKIŞ git ile tutarlı.

| Hat | Dosya | Durum | Öne çıkan |
|---|---|---|---|
| 0 Rakip listesi | `ham/M0-rakip-listesi.md` | ✅ Levent onayladı (olduğu gibi) | Apple top grossing H&F (US/GB/AU/CA, 6 Eki) → 14 çekirdek + komşular; GLP-1 kapsam dışı |
| R1 Reklam (Meta, ABD) | `ham/M1-reklam-istihbarati.md` | ✅ | Aktör `apify/facebook-ads-scraper` (resmî, 0,0058 $/reklam); 13 sayfa toplam + ~420 reklam + 60 videonun ilk saniyeleri (Levent izni; videolar silindi). En çok para harcanan acı "tahmin etmek"; gerekçe gösteren yok. Fitbod 810 / Cal AI 639 aktif reklam; Hevy, Lose It!, Bevel 0. MacroFactor'a hukuk bürosu soruşturması (deneme → yıllık ücret) |
| R2 Akış | `ham/M2-akis-kiyasi.md` | ✅ (alt ajan) | 9/12: sorular → "plan hazırlanıyor" → somut sayı → paywall; bizde "Wait". Today ~105 kelime vs rakip 25-50. Karar ekranı şablonu Runna. Beslenme/koç açık tema |
| R3 Tutundurma | `ham/M3-tutundurma.md` | ✅ (alt ajan) | Haftalık + onarılabilir seri (U7 lehine); geri döneni ödüllendirmek +%27; ~%20 okunur. K5 yıllık kayıp kıyası geçersiz (06 §8) |
| R4 Sosyal | `ham/M4-sosyal-dongu.md` | ✅ (alt ajan) | Hevy Stories +%12 kurulum; kartta kilo/yağ/foto yok; karar kartının rakipte karşılığı yok. TikTok Creative Center girişsiz yalnız ilk 3 |
| Sentez | `06-faz5-yuz.md` | ✅ | Alışkanlıklara uy (akış, yoğunluk, kayıt hızı); fark tek yerde: haftanın kararı + gerekçesi. Hedef: Today ≤40, onboarding ekranı ≤25 kelime |

**Part 1 ÇIKIŞ (7 Eki):**
- **main'e (doküman):** `e35698a` (M0, M1, M3), `1d2e9ee` (M4), `a3101f9` (M2), sentez + bu kayıt (`docs(durum)`). Kod yok, PR yok.
- **Ham veri (depoda değil):** `~/.keel-research/apify/` (reklam JSON'ları, dökümler) ve `~/.keel-research/tg-*.json` (top grossing). Apify'da 7 gün sonra silinir.
- **Araçlar:** Apify anahtarı `~/.keel-secrets/apify-token` (yazdırılmadı); Ad Library girişsiz yerleşik tarayıcıda; `ffmpeg` + `whisper-cli`
  (`~/whisper.cpp/models/ggml-base.en.bin`). **Ders:** paralel ajanlar aynı tarayıcı panelini paylaşıyor → her ajana kendi sekmesi + her çağrıda `tabId`.
  Aktör `view_all_page_id` URL'sinde kimliği düşürebiliyor (Ladder) → sayfa URL'si (`facebook.com/<ad>`) ile yeniden koş; hata kaydı da ücretli.
- **Levent'e (Part 2 başında, AskUserQuestion):** 06 §7 — B4 (1. hafta anı), B7 (onboarding sonu aha), B11 (kabul/ret), B13 (deneme/paywall teklifi),
  B8+B10 (paylaşım kartı içeriği); kalanlar (B1, B3, B9, B12) session sonunda. Telefon kurulumu isteğe bağlı: MacroFactor check-in ekranı (7 gün deneme,
  ödeme yöntemi → Levent kararı), Cal AI paywall, Bevel ilk gün (ödemesiz).
- **Part 2'nin bilmesi gerekenler:** 43 ekran (`apps/mobile/src/app/`: 29 tekil + 4 sekme + 10 onboarding); prototip artifact (skill `artifact-design`), açık varsayılan + koyu;
  karar kartı 9:16'da 3 sn'de okunmalı (06 §5); "üründe kişi adı yok" ve U10 (isimsiz ses) geçerli.

-----
**Part 2 (7 Eki) — envanter + prototip:**
| Adım | Durum | Not |
|---|---|---|
| 0 Çatallar (AskUserQuestion) | ✅ | B4, B11, B13, B8+B10 → hepsi önerilen; `faz5-rota.md` §8. B1, B3, B9, B12 session sonunda |
| 1 Envanter | ✅ | `prototip/envanter.md`; örnek kişinin sayıları motorun kendi formülünden (`InitialTarget`: 2.916 kcal bakım, 2.479-3.353, 14 gün gözlem) |
| 2 Prototip | ✅ yayında | `prototip/yeni-yuz.html` → artifact (db `verdicts`). Kelime sayımı ilk görünümde, canlı; hepsi hedefte (Bu hafta 34/40 · 39/40 ilk gün, onboarding 20-24/25, başlangıç kararı 40/40, karar 57/60, 1. hafta kararı 59/60, kart 25/25) |
| 3 Levent telefonda | ⏳ | Her ekranda "Değerlendir" → kalsın/değiştir/gitsin + not |
| 4 ADR'ler + görev kartları | ✅ 7 Eki | ADR-070..078 KABUL; `plan/yeni-yuz-kurallar.md`; M9a K-951..K-984 + K-910; prompt `YENI-YUZ-kod.md` |

**Part 2 · tur 2 (7 Eki gece, Levent uyurken; "Apify verisinden yola çıkarak çok değişse bile güncelle, şovla"):**
| Adım | Durum | Not |
|---|---|---|
| Tur 1 değerlendirmesi | ✅ okundu | 35 not: 21 kalsın (çoğu notlu), 14 değiştir; genel: renk Apify'dan, çok yazı, font güçsüz, mantık + pazarlama kaygısı |
| Soru turu | ✅ | Renk için indirme izni (ikisi de); cinsiyet iki seçenek; paylaşım Strava kalıbı |
| Araştırma | ✅ | M1 tam (ben); M2/05, M3/M4 brifleri + Strava/Hevy/IG Stories web taraması (3 alt ajan); 18 rakibin App Store ekranları |
| Renk ölçümü | ✅ | `arastirma/ham/M5-renk-olcumu.md`: 426 reklam karesi + 134 mağaza görseli; turkuaz-camgöbeği %0, macenta %0,2; uzun yaşayan reklamlar daha az renkli. Görseller silindi |
| Prototip v2 | ✅ yayında | Bütün ekranlar hedefte (ör. Bu hafta 39/40, plan 49/55, paywall 69/70, karar ≤45, kart 25/25); açık + koyu + telefon genişliği bakıldı; db probe `verdicts-r2` (yaz/oku/sil) |
| Strateji | ✅ | `prototip/tur2-strateji.md` (teşhis, teklif, üç an, not → değişiklik tablosu, görsel dil, kod işleri, sorular) |

Tur 2'de yakalanan hata: karar ekranı "Bench 75 → 72.5 kg" diyordu; çift ilerlemede 72,5 × 8'deki kişiye kilo eklenmez, tekrar eklenir → "hedef 72.5 × 9 yerine 72.5 × 8".

Prototipte verilen tasarım kararları (Levent görür, beğenmezse değişir): "+" sekme çubuğunun yanında ayrı daire (iOS 26 ayrık sekme düğmesi; NativeTabs'te uygulanabilirliği [doğrulanmadı]); "Life got in the way" "+" içinde ikincil satır; karar bloğu zeminin tersi (koyu temada açık blok); vurgu yalnız birincil eylem + kararın sayısı; tema seçici Ayarlar'da (Light/Dark/System, varsayılan Light). Not: Pazartesi kaydolan kişide 7 günlük deneme ilk kararın olduğu gün biter (karar sabah, ücret kayıt saatinde) — fiyat/deneme ADR'sinde yazılacak.

## M9a ilerleme (tek doğru kaynak — her part başında okunur, sonunda yazılır)
Ortak talimat ve part'lar: `plan/oturum-promptlari/YENI-YUZ-kod.md`. Part 1: K-951, K-952, K-953, K-954, K-955, K-958,
K-960, K-961, K-962, K-963.

**Part 1 başı (7 Eki):** senkron — ana checkout ayrık HEAD = `origin/main` `dd37f78`, temiz; açık PR yok; worktree `../keel-main` (eski `main`);
Dependabot 3 açık uyarı (önceki gibi); disk 13 GB; Part 1 görevlerinin bağımlılıkları Part içinde (K-953 → K-951, K-962 → K-954).
Çalışma şekli: motor görevleri (K-955, K-958) ayrı worktree'de arka plan ajanlarıyla, mobil (K-951 → K-952 → K-953) ana checkout'ta; her PR
inceleme ajanlarından geçmeden auto-merge yok.

| Görev | Durum | PR | Not |
|---|---|---|---|
| K-951 token'lar + tema seçici | ✅ | #449 | ADR-070 Ek 1: açık vurgu `#007684` (AA için) **Levent onayı bekliyor**; iOS'a `Appearance.setColorScheme` |
| K-952 metin kuralları | ✅ | #451 | `data/copy/word-budgets.json` prototip `t:` ile sabit; görevi `done` olan ekran anahtarlarını listelemek zorunda |
| K-953 iskelet 3 sekme + "+" | ✅ | #455 | inen 10 rota `guard={false}`; K-909 kapandı; Cardio satırı K-980'de; simülatör turu K-969'a ertelendi |
| K-954 profil: deneyim, başlangıç ağırlıkları | ✅ | #454 | V35, V36; `starting_weight_reps` 8; gizlilik metnine "training experience" (Levent görsün) |
| K-955 ProgramReview | ✅ | #450 | kollar `data/muscles.yaml › arm_muscles`; gün birleştirme kuralı (R1 "Açık" notundan sapma, PR'da) |
| K-958 CardioPrescription | ✅ | #448 | kazanımda off güne seans yok (ADR-074 metni) |
| K-960 seans içi öneri tablosu | ✅ | #456 | ADR-075 Ek 1: `calibrationStepKg`, hafif seçenek her zaman; aralık altı: **kaynak yok, alan yok** |
| K-961 sonra doldur, otomatik kapanış | ✅ | #452 | endedAt = startedAt; 15 dk'da bir; FOR SHARE kilidi; V38 dizin |
| K-962 FirstWeekAdjustment | ✅ | #459 | ADR-077 Ek 1 (Levent görsün); kayıt günü P'ye girmez; `week1Feel` |
| K-963 DECLINED | ✅ | #453 | V37; `Decision.declinable` sunucudan |

**Part 1 ÇIKIŞ (7 Eki):**
- **Birleşenler (10/10):** #448 K-958 · #449 K-951 · #450 K-955 · #451 K-952 · #452 K-961 · #453 K-963 · #454 K-954 · #455 K-953 (+K-909) · #456 K-960 ·
  #459 K-962. Ayrıca #458 (K-911, ayrı oturum: `SessionProgressApiTests` tarihleri saate göre). Backlog `done`, GitHub eşitlendi.
- **Açık PR / worktree:** açık PR yok. Ajan worktree'leri kaldırıldı; `../keel-952` (doküman işleri için ayrık HEAD) ve başka oturumun
  `happy-khayyam` worktree'si duruyor. Yerel dallar `branch -D` kapısı yüzünden silinmedi (zararsız).
- **Göçler:** V35 profile_experience · V36 training_starting_target · V37 decision_decline · V38 training_open_sessions. Sıradaki V39.
- **Part 2'nin bilmesi gereken teknik kararlar:**
  - Tema: `src/theme/appearance.ts` (kv `appearance`, oturum kapanınca silinir), `ThemeProvider appearance=`, `FocusMode` (oturum ve kutlama
    ekranları sarmalanmalı, K-971/K-974; o ekranlara `StatusBar style="light"` gerekecek). Token'lar: `accentSoft`, `cta`/`onCta`, `focusPalette`,
    `radius.option`, `size.touch`/`primaryButton`, gövde 17.
  - Kelime bütçesi: ekranı kuran görev `data/copy/word-budgets.json`'da `file` + `keys` (+ `notFirstView`) doldurur; görev `done` olunca boşsa
    test düşer. Sayım prototip gibi: harf içeren kelime; sayı ve `{yer tutucu}` sayılmaz.
  - İskelet: `navigation/tabs.ts › TABS, RETIRED`; "+" `components/PlusEntry` her sekmenin altında; `app/plus.tsx` formSheet.
  - Profil: `Profile.experience` isteğe bağlı; `PUT /v1/program/starting-weights` (yalnız bileşik, yalnız `repMin ≤ starting_weight_reps`
    satırlarına); program yeniden üretilirse başlangıç ağırlıkları silinir → **K-966/K-967 ağırlıkları programdan sonra göndermeli**.
    `default_day_sets` + telefonda `defaultTrainingDays(count)` (K-966 kullanacak). Telefon `sessionsLastMonth`/`usualTrainingTime`'ı hâlâ
    gönderiyor → K-966 kaldırır.
  - Motor: `ProgramReview.review(program, Catalog(isolationByMuscle, armMuscles), params)` + `apply` (K-956 uçları bunu kullanır);
    `CardioPrescription.forWeek` (K-959 sözleşmesi); `FirstWeekAdjustment` kararları `NOT_NEEDED` (gün kullanıcıda, K-978).
  - Seans: `PlannedExercise.lighterLoadKg/heavierLoadKg/lastBestSet/nextLoadAtTopKg/calibrationStepKg`; telefonda `train/calibration.ts`,
    `loadSteps.within`; `rir_choices` 0/1/2+.
  - Karar: `Decision.declinable`, `POST /v1/decisions/{id}/decline`, `DECLINED` CallCard'da PENDING gibi.
- **Yeni sorular (Levent):** (1) ADR-070 Ek 1 vurgu tonu `#007684` mı, `#007C8C` + ayrı metin token'ı mı · (2) gizlilik politikasına eklenen
  "training experience" satırı · (3) ADR-077 Ek 1: 1. hafta kararları kendiliğinden uygulanmaz, kullanıcı günü seçer · (4) bilgi: "Too heavy?"
  hafif seçeneği salonun bir alt basamağı da olabilir (ADR-075 Ek 1).
- **Kalite notu:** paralel ajan derlemeleri makineyi load 400'e çıkardı; o sırada 3 mobil test dosyası 5 sn zaman aşımına düştü, yük düşünce
  104/104 geçti. Part 2'de aynı anda en çok 3 arka uç ajanı.

-----
**Part 2 başı (8 Eki):** senkron — ana checkout ayrık HEAD = `origin/main` `667b958d`, temiz; açık PR yok; Part 1 ÇIKIŞ git ile tutarlı (10/10);
worktree `../keel-952`, `../keel-main`, `happy-khayyam` (başka oturum); Dependabot aynı 3 geçişli uyarı; disk 11 GB; simülatör iPhone 16 Pro Max açık.
Bağımlılıklar `done` (K-955, K-958, K-951, K-952, K-954). **Levent cevapları:** vurgu `#007684` kalır (ADR-070 Ek 1 KABUL) · gizlilik "training
experience" satırı uygun · ADR-077 Ek 1 KABUL · "Too heavy?" bilgisi verildi, itiraz yok (ADR-075 Ek 1) · **K-983 sonra** (Levent yapınca sandbox
kontrolü; K-967 paywall süreyi `introPrice`'tan okur, test 1 ve 2 haftayla).
Çalışma şekli: ben düzenleyici + inceleme; uygulayıcılar ayrı worktree'de, aynı anda en çok 3. **Göç sırası:** Flyway `outOfOrder` kapalı ve
`MigrationConventionTests` boşluk istemiyor → göçlü PR'lar birleşme anında sıradaki numaraya alınır, aynı anda tek göçlü PR auto-merge'de.
Geçici numaralar: K-956 V39 · K-959 V40 · K-964 V41 · K-957 V42 · K-965 V43 (gerekirse).

| Görev | Durum | PR | Not |
|---|---|---|---|
| K-956 program incelemesi uçları | ✅ | #462 | V39; `alsoUndone`; boş gün silinir; seans bitişi program kilidi; kendi hareketi atlanır (`notReviewedMoves`); ADR-073 Ek 1 |
| K-957 içe aktarmadan taslak | ✅ | #460 | taslak telefonda (`src/import/draft.ts`); rutin haftada kaç kez yapıldıysa o kadar gün; ADR-073 Ek 2; **ADR-035 Ek 1: OWN programda kendi hareketi (Levent)** |
| K-959 kardiyo sözleşmesi | ✅ | #464 | V40; `CurrentPhase`; `DELETE /v1/program/cardio` (koçun varsayılanı, Levent); HIIT/ip/karışık sayılır (Levent); `afterLiftOverLine`; ADR-074 Ek 1 |
| K-964 bugünü/hareketi değiştir | 🔍 son test | #472 | V41 `training.session_change`; bilinmeyen ekipman süzülmez (karar); başlanmış seans 409; `PlannedDays` (taşınan seans asıl gününde kaçmış sayılmaz); ADR-073 Ek 3 |
| K-965 ilerleme özetleri | ✅ | #469 | rekor = hiçbir eski set baskın değil (Levent); STUCK kararın penceresi; tek taraflı bir kez; % aynı `programDayId`; ADR-075 Ek 2 |
| K-966 onboarding A | ✅ | #461 · #463 | `src/onboarding/flow.ts`; ADR-027 Ek |
| K-967 onboarding B + paywall | 🔍 | #474 · #475 | kalori satırı K-989 bekliyor; yapılacak: "Monday" anahtarı yalnız pazartesi, öldür-devam hatası |
| K-968 kendi programı dalı | 🛠 | | K-967'nin `preparePlan`'ı kendi programında generate yerine PUT |
| K-985 şablonlar incelemeye uyar | ✅ | #470 | 1 gün = 6 bileşik × 4 set (Levent); `AccountFixture` 6 gün + TOO_MANY_DAYS |
| K-986 rıza ikinci yürüyüş | ⏳ | | |
| K-987 gece yarısı testi | ✅ | 651dd851 | PR'sız `main`'e düştü (kaza; incelenmişti) |
| K-988 kilo değişimi | 🔍 | #522 | Consistency.weightChange; telefon cümlesi K-979'da |
| K-989 başlangıç kalorisi ucu | 🛠 | | K-967 plan ekranı için |
| K-983 ASC 2 hafta (Levent) | ⏳ sonra | | sandbox kontrolü Levent bitirince |

**Part 2 ÇIKIŞ (8 Eki):**
- **Birleşenler:** K-956 #462 (V39) · K-957 #460 · K-959 #464 (V40) · K-964 #472 (V41) · K-965 #469 · K-966 #461 #463 · K-967 #474 #475 · K-968 #473 #477 #479 ·
  K-985 #470 · K-986 #483 · K-987 651dd851 · K-989 #478 · K-990 #485 (V42) #487 · K-991 #484 (V43) · #481 (ob-type bütçe satırı). **Sıradaki göç V44.**
- **Açık PR / worktree:** açık PR yok. Ajan worktree'leri `.claude/worktrees/agent-*` (silinebilir). Yerel önizleme `.claude/launch.json` "prototype" (8791, commitlenmedi).
- **Kalan (kart var):** K-983 (Levent ASC) · K-988 kilo değişimi (Part 3) · K-992 ilk hatırlatma sunucunun gününe · K-993 ilk hafta planın görüldüğü günden (Levent 8 Eki) ·
  K-994 kırılgan dışa aktarım testi.
- **Part 3'ün bilmesi gereken teknik kararlar:**
  - Onboarding: `src/onboarding/flow.ts` (dallar, adımlar; ≤12 ekran testi), `prepare.ts` (profil → program (OWN ise okunur, BUILD ise üretilir; dal kaydedilmiş profilden) →
    başlangıç ağırlıkları → `/v1/targets/starting` → `/v1/first-weeks.firstCallOn` → katalog), `profileStatus` (`onboarding.open` işareti, resume).
  - Program: `GET/POST /v1/program/review[/apply|/undo]` (`alsoUndone`, `notReviewedMoves`), `PUT /v1/program` (OWN; kendi hareketi ADR-035 Ek 1),
    `DELETE /v1/program/cardio` (koçun varsayılanı), `Program.cardio.afterLiftOverLine`, bugünü değiştir/swap (ADR-073 Ek 3, `training.session_change`, `PlannedDays`),
    sabit tekrar (min = max, ADR-073 Ek 4; `train/reps.ts` gösterim yardımcısı).
  - Düzenleyici: `src/train/ProgramEditor.tsx` + `programEdit.ts` (K-970 "Edit" bunu kullanır; geri alma, VoiceOver duyurusu).
  - İlerleme: `GET /v1/training-progress`, `GET /v1/workouts/{id}/summary` (rekor = baskın olmayan set, ADR-075 Ek 2).
  - İlk hafta: `onboarded_at` (V42) profilin ilk kaydı; check-in `firstCallOn`'dan önce yok (ADR-077 Ek 2).
- **Dersler:** `strict: false` → birleştirmeden önce `gh pr update-branch`; prototip `copy-budget.test.ts`'in girdisi (ekran eklerken bütçe satırı);
  inceleme ajanı ortak checkout'ta checkout yapmaz; kullanıcı gözüyle persona yürüyüşü mekanik akış testinin kaçırdığını yakalar (UI işinde her turdan sonra).
- **Levent kararları (8 Eki):** vurgu #007684 · ADR-077 Ek 1 · kendi hareketi OWN programda · şablonlar incelemeye uyar, 1 gün 6 bileşik × 4 · HIIT sayılır ·
  koçun varsayılanına dön · rekor tanımı · "Type it in" önce prototip, sonra onay · yeni hareket 3 set · 5×5 · geç dönüşte görülmemiş günler sayılmaz (K-993).

-----
**Part 3 başı (9 Eki):** senkron — ana checkout ayrık HEAD = `origin/main` `1e8372b8`, temiz (yalnız `.claude/launch.json`); açık PR yok; Part 2 ÇIKIŞ git ile
tutarlı; bağımlılıklar `done`. 13 ajan worktree'si (hepsi temiz, PR'ları birleşmiş) kaldırıldı → disk 3,6 → 10 GB. Dependabot aynı 3 geçişli uyarı. Simülatör
iPhone 16 Pro Max açık, EAS geliştirme derlemesi `40e9cfce` kurulu; Docker kapalı → ekran doğrulaması fikstür sunucusu + geçici oturum yamasıyla (repoya girmez).
`prototip/kullanici-testi.md` "Part 3-4 notları" K-969..K-978 kabul kriterlerine eklendi ("Kullanıcı testi:" satırları).
Çalışma şekli: ben düzenleyici + inceleme + simülatör; uygulayıcılar ayrı worktree'de, aynı anda en çok 3; göç sırası V44'ten.
Simülatör düzeneği (repoya girmez): `../keel-sim` worktree + scratchpad `sim/` (fixture.js 8790, Metro 8081, `run.sh <dal> [senaryo]`, `scenario.sh`, `shot.sh`, `theme.sh`); senaryolar beginner-w1, regular-w12-mon, regular-midweek, open-session, no-consent, own-program, returning.

| Görev | Durum | PR | Not |
|---|---|---|---|
| K-969 Bu hafta | ✅ (ek PR sırada) | #494 · #501 · #512 | kart `sessionState`'e geçecek küçük PR; ajan K-978 #519 düzeltmesinde, sonra K-1000 |
| K-970 Antrenman + Edit | ✅ | #493 · #495 · #506 · #508 · #515 | `sessionState`/`todayFor` ortak; Days/Moves düzenleme ekranı PATCH'e bağlanacak (K-995 B birleşince) |
| K-971 Oturum A | ✅ | #497 · #499 · #500 | ADR-075 Ek 3; SE sığması cihaz turunda |
| K-972 Oturum B | 🛠 | #511 ✅ · #517 ✅ · #520 | #520 set düzelt/sil: kuyruk yarışı (PENDING uçuşta) düzeltmede; P2 End/Discard, P4 swap |
| K-973 Oturum C | ⏳ | | K-972 sonrası (aynı ekran) |
| K-974 Antrenman sonu | 🔍 | #521 | kutlama + MuscleMap; haptik port (ADR-075 Ek 5); 'What moved' K-1008 bekler |
| K-978 Pazartesi | ⏳ | | |
| K-988 kilo değişimi | ⏳ | | decision |
| K-992 ilk hatırlatma | ✅ | #492 | `reminders.firstCall` kv; rıza yoksa Monday anahtarı yok, Settings 'noCalls' |
| K-993 ilk hafta planın görüldüğü günden | ⏳ | | decision, göç olabilir |
| K-994 kırılgan test | ✅ | #490 | `JsonNumbers.asValue` |
| K-995 program düzenleme ucu | 🔍 | #505 ✅ · #510 ✅ · #518 (V46) | #518 auto-merge; split Levent'te |
| K-997 ilk hafta bütçesi (yeni) | ⏳ | | #504, nutrition |
| K-998 seansı at + duraklama (yeni) | ✅ sunucu | #509 (V45) | FOR UPDATE, retarget, başlangıç ağırlığı `start_*` (rewrite korur), otomatik kapanışta dakika yok; telefon tarafı K-972 P2 |
| K-996 gün adı nameKey (yeni) | ✅ | #498 | M4'ten beri her üretilmiş gün '[missing…]'; simülatör düzeneği yakaladı |

**Part 3 ÇIKIŞ (10 Eki):** devam-2 session'ı (Opus düzenleyici + Sonnet uygulayıcı/inceleme ajanları; en çok 3 uygulayıcı). Açık PR yok; main `a44c3eae`+.
- **Birleşen (10 Eki, 18):** #519 K-978 `/call` · #523 K-1008 · #524 K-969 kart `sessionState` · #525 K-997 sunucu · #526 K-993 (V47) · #527 K-972 P2
  End/Fill later/Discard · #529 K-1000 karar alanları · #530 K-970 Days/Moves · #531 K-997 telefon · #532 K-993 telefon · #533 K-972 P4 swap ·
  #535 K-1011 swap tabloları · #536/#537 K-978 PR2 (değişenler, kısa neden + kaynak simgesi, 1. hafta gün seçici) · #539/#542 K-973
  (kalibrasyon, Too heavy?, analiz satırı, kardiyo adımı) · #540 K-1012 gün ekle · #541 K-974 What moved.
- **Kart durumu:** done 18 (K-969..K-974, K-988 sunucu, K-992..K-998, K-1000, K-1008, K-1011, K-1012); K-978 doing (hareket hedefi satırı K-1009,
  "3 days is enough" nedeni sunucuda yok); K-995 done, split K-1015'e ayrıldı. Yeni: K-1011, K-1012, K-1013 (yürüyüş düzeltmeleri), K-1014
  (yarım seans yüzdesi), K-1015 (split, Levent).
- **Levent kararları (10 Eki):** 1. hafta gün öneri kuralı ürün kararı KABUL (ADR-077 Ek 4) · gün ekle yalnız 2→3 (ADR-073 Ek 9).
- **Teknik kararlar (agent):** ADR-075 Ek 6-9 (bayat seans, swap telefonda, kalibrasyon yalnız geçmişsiz harekette, kardiyo Done kuyrukta +
  gönderilmemişken Undo) · ADR-073 Ek 8 (swapTables), Ek 9 · ADR-077 Ek 4 (varsayılan uygulanır, ruleShort, güvenlik kararı undo da 409) ·
  kaynak türü karar ekranında simge + VoiceOver etiketi (`call` 45 korunur) · kısa nedenlerde birim tercihi (ADR-029).
- **Levent cevapları (10 Eki, part sonu):** K-1015 split v1.x'e (M11; Split satırı salt okunur) · K-520/K-521 yüzeyden iner (ADR-077 Ek 5) ·
  K1 listesi hepsi onaylı (#524 "bugün bitmiş herhangi bir seans → done" + "moved" fikstürü, #527 fikstür tarihleri, #530 edit-program, #531, #529).
- **Yürüyüş (Tur 3, `prototip/kullanici-testi.md`):** 6 persona, 13 senaryo; çökme ve U ihlali yok; 15 orta/küçük bulgu → K-1013, K-1014, K-999,
  K-981. SE ölçüsü, onboarding planı, canlı Pause, bayat/çevrimdışı seans → K-984 cihaz turu.
- **Part 4'e takip:** Bu hafta bütçe/tartı okumaları telefonun günü (`program.today ?? day`) · #532 PUT bitmeden Continue → eski firstCall ·
  `observationDays` güncel parametreyi okur · dinlenme gününde satırdan ikinci seans · K-1011 eşitlik testi kısmen totoloji · "Later today" kardiyo
  → K-980 · rekor haptiği `expo-haptics` (native derleme) · kardiyo silme ucu yok (gönderildiyse Undo yok) · yanlış "G1 K-70" atıfları
  (ProgramGenerator, ProgramGeneratorTests, openapi generate, onboarding.json max_training_days) · Dependabot 3 geçişli uyarı (braces, node-forge
  yamasız; decode-uri-component 0.5.0) mobil araç zincirinde.
- **Ders:** ekran işine başlamadan prototip ↔ sözleşme boşluk taraması (bu part'ta 9 arka uç kartı ortada çıktı); her PR'a inceleme + doğrulama
  turu gerçek hatalar yakaladı (U13 arka kapı, kayıp STEPS, sıra-bağımlı seçim, kendi hareketi adı, süperset).


-----
**Levent (14 Eki, boşluk taraması):** İlerleme bölüm bölüm açılır · Life: rıza yalnız Sick/In pain · Cardio kutusu kardiyo kaydına · dönüş metni dürüst ('Nothing lost' yok) → ADR-078 Ek 2, ADR-077 Ek 6.
**K1 listesi — Levent hepsini onayladı (15 Eki; + #595 hero 'Today', #596 Recent onay/Undo):** #548 iki API beklentisi (+16→0, +127→13) · #549 Food today→Food left (3 beklenti), bodyweight ısınma yok · #550 callFace PENDING foot, Keep/Got it testleri, yer tutuculu metinler, kept'te DONE gösterilir · #559 call-changes yardımcı · #562 GET 403→404, DELETE 403→204, consent-versions '3'→'4' · #563 tam harita + loggedDays · #566 today-workout workoutId · #569 settings/navigation donanımı, healthWrite kilit beklentisi · #570 router.back kalktı, trendReady kurulumu, earlyNote metni · #571 progress-screen yeniden yazıldı (e1RM grafiği ADR-078) · #573 share-card testleri silindi (ADR-076) · #574 ReturnGap/ReturnApi nextCallOn, fikstür tarihleri.
**Levent cevapları (15 Eki, part sonu):** B14 → 'Haven't trained' (K-1031) · kaçan hafta adlandırılmaz, böyle kalır · rıza metni maddeler, sürüm 5 (K-1032) · 'Streak' → 'Weeks on track' (K-1032) · koç nextCallOn'a (K-1032) · Calls 12 yeter · privacy.md'ye Story satırı (eklendi) · TestFlight K-983'ten sonra. **Önceki sorular:** İlerleme hero 'Day 1.' yerine 'Today's targets.' (ADR-078 #1; telefon gün sayamaz) · koç 'The call stands until its next look' nextReview'u söylüyor (Hero nextCallOn) · privacy.md'ye eklenen iki satır (K-1021, K-1020) yayında.
**Ders (Part 4):** paralel mobil ajan sayısı 3'ü aşınca yük 400'e çıktı ve jest zaman aşımları arttı; sınır gerçekten 3.
**Part 4 başı (14 Eki):** senkron — ana checkout ayrık HEAD = `origin/main` `26df54a0`, temiz (yalnız `.claude/launch.json`); açık PR yalnız Dependabot
(#546 shell-quote güvenlik düzeltmesi, kilit dosyası, CI yeşil → auto-merge; #547 actions/setup-node 7.0 → 7.1 ara sürüm, yama değil → beklemede, ADR-019 #6);
Part 3 ÇIKIŞ git ile tutarlı; disk 7 GB; Dependabot 4 açık uyarı (shell-quote #546 ile kapanır; braces, node-forge, decode-uri-component aynı).
**Levent cevapları:** K-976 App ID henüz yok (kod yazılır, düğme sistem sayfasına düşer) · **K-977 v1.x'e (M11)** · K-983 henüz kurulmadı (K-984 bekler).
Çalışma şekli: Opus düzenleyici; Sonnet uygulayıcı + inceleme ajanları, aynı anda en çok 3 uygulayıcı. İlk dalga: boşluk taraması (K-979..K-982, salt okuma) ·
K-1014 · K-1013 iki PR'a bölündü (A karar/Bu hafta, B oturum/Edit).

| Görev | Durum | PR | Not |
|---|---|---|---|
| K-1013 A karar/Bu hafta | ✅ | #550 · #557 | `Program.canAddDay`; DECLINED'da 'Use this call' ikincil (U2) |
| K-1013 B oturum/Edit | ✅ | #549 | ısınma kuralı `warmup.ts`; 'Food left' |
| K-1014 karşılaştırılabilir seans | ✅ | #548 | ADR-075 Ek 10 |
| K-1009 hareket hedefi satırı | ✅ | #559 (V48) | `held_move` karar anında saklanır; ADR-077 Ek 7 → K-978 done |
| K-999 başka cihazda açık seans | ✅ | #566 | tek ifadeyle atomik benimseme; Discard önce GET; ADR-075 Ek 11 |
| K-1016 tutarlılık hafta hafta | ✅ | #564 | `Consistency.weeks[]`, `progress_grid_weeks` 12 |
| K-1017 ilk gün protein + adım | ✅ | #561 | `StartingTarget.proteinG/stepsPerDay`, `DayBudget.targetProteinG` |
| K-1018 kilo özeti | ✅ | #558 | `GET /v1/weigh-ins/summary`; trendReady yalnız kapı |
| K-1019 kardiyo kayıtlı günler | ✅ | #563 | `loggedDays`, `loggedToday`, DELETE yalnız MANUAL; ADR-074 Ek 2 |
| K-1020 dönüş özeti | ✅ | #567 (V49) | GET/POST /v1/return; PICK_UP süreli; ADR-077 Ek 8 |
| K-1021 durum bildirimi | ✅ | #562 | rıza yalnız Sick/Pain; **onay metni sürüm 4** (Levent 15 Eki); privacy.md yayımlandı |
| K-1022 mola haftası PAUSED | ✅ | #565 | ADR-040 Ek 1 |
| K-1023 uyum penceresi molayı saymaz | ✅ | #568 | |
| K-1024 sonraki çağrı günü tek kaynak | ✅ | #574 | `Decision.nextCallOn`; nextReview değişmedi; ADR-077 Ek 9; koç metni 'stands until' ayrı not |
| K-1025 son yenenler | ✅ | #576 · #580 | 'Recent', `quick_recent_max` |
| K-982 Ayarlar | ✅ | #569 | Health yazma rızadan bağımsız; Units Appearance içinde |
| K-980 Kayıt ekranları | ✅ | #570 · #572 | takeBack; çevrimdışı Undo yok (ADR-018 Ek 2); IMPORT ön dolum yok |
| K-979 İlerleme | ✅ | #571 · #577 · #583 | ADR-078 Ek 2/3; `progress.json`; Cardio kutusu → `/cardio` |
| K-981 Dönüş + Life | ✅ | #578 | her durumda 'Not now'; ADR-077 Ek 10; K-1026 #579 (Ek 11) |
| K-975 Paylaşım A | ✅ | #573 · #575 | ADR-054 kartı kalktı; panel cihazda bakılacak |
| K-976 Paylaşım B | ✅ kod | #582 | lazy require + koruma testi (`virtual` mock); App ID Levent'te (yokken sistem sayfası) |
| K-977 Paylaşım C | ↪ M11 | | Levent 14 Eki |
| K-910 Kalın Metin | 🛠 cihaz | #581 ✅ (Refs) | `useBoldText` + gizli kopya; cihazda doğrulama Tur 4/K-984 |
| Tur 4 yürüyüşü | ✅ | | 23 senaryo; engelleyici yok; 3 önemli + 26 küçük → K-1027..K-1030 |
| K-1027 küçük düğme 44 pt + Share geri/busy | ✅ | #593 | ölçülen hitSlop; MoveRow aralığı space.sm |
| K-1028 İlerleme Strength tek satır, bodyweight, rızasız hero | ✅ | #594 | B2 (kaçan hafta açıklaması) geri alındı → Levent |
| K-1029 öğün Undo, porsiyon yazımı, kardiyo satırı | ✅ | #596 | kayıttan sonra sayfa gizlenir; çift dokunuş testi mutasyonla kanıtlı |
| K-1030 hero 'Today', nokta satırları | ✅ | #595 | B14 sunucu değişikliği geri alındı → K-1031 (Levent); B28, Pull-up ısınma ertelendi |
| K-1031 'Haven't trained' seçeneği | ✅ | #600 | ADR-077 Ek 12; `Question.onlyAfter` (RECOVERY yalnız IMPROVING/STABLE sonrası); kesimde kalori kıpırdamaz (G7 K-98) |
| K-1032 rıza metni v5 · 'Weeks on track' · koç nextCallOn | ✅ | #599 | 4 madde `ConsentText`; sürüm 5 en.json + application.yml; `CoachCall.nextCallOn` |
| privacy.md Story paylaşım satırı | ✅ | main | Levent 15 Eki; last_updated 15 October |
| K-984 TestFlight + cihaz turu | ⏳ | | otomatik satır ✅ (anayasa denetimi passed; budget + copy-budget + contrast 199 test yeşil, main `6136e36f`); derleme + cihaz turu Levent |

**Part 4 ÇIKIŞ = M9a ÇIKIŞ (kod) · 15 Eki akşam.** Main `7f1d006d`; anayasa denetimi passed; budget + copy-budget + contrast yeşil.
- Birleşen (bu partın tamamı, 46 PR): #546-#583 (34'ü ilk yarıda) · #582 Story · #593 #594 #595 #596 (Tur 4 düzeltmeleri) · #599 #600 (Levent kararları). Açık PR yalnız Dependabot #547 (ara sürüm, ADR-019 #6 bekler).
- Tur 4 (`prototip/kullanici-testi.md`): 23 senaryo, engelleyici yok; bulgular K-1027..K-1032'de kapandı; bilinçli bırakılanlar: kaçan hafta adlandırılmaz (Levent), held move 'load held' tasarım gereği, Calls 12, B28 bandı ve ağırlıklı Pull-up ısınması (K-1013 kararı).
- **M9a'nın tam çıkışı K-984'ü bekler** (yol-haritası: "TestFlight'ta cihazda gezildi"): Levent K-983 (ASC 2 hafta deneme) → TestFlight derlemesi → Levent cihaz turu (akış testi A-D + SE, Pause, bayat/çevrimdışı, Story, Kalın Metin, kamera). Düşük güvenli Tur 4 bulguları cihazda yeniden bakılır (DURUM devam dosyası › Sonra). K-976 App ID ve K-910 son bakış da orada.
- Ders: kart kabul kriterini yazmadan önce aynı alandaki son incelemenin bilinçli kararını ara (B2: "kaçan hafta adlandırılmaz" 8e373f36); sunucunun asla üretmeyeceği fikstürle yazılan test yeşil kalır ama bir şey kanıtlamaz (B15); inceleme ajanı korumayı silip testi koşturunca zayıf testler çıktı (#596). Backlog sync `fix` türü yüzünden K-1022'den beri sessizce duruyordu: `github-ids.yaml` değişmediyse senkron olmamıştır.

## M9 ilerleme (tek doğru kaynak — her part başında okunur, sonunda yazılır)
Ortak talimat `plan/oturum-promptlari/M9.md`. Part prompt'ları `M9-part1.md`, `M9-part2.md`, `M9-part3.md`.

| Part | Görevler | Durum |
|---|---|---|
| 1 · Sunucu ayakta | K-907, K-901, K-902 | ✅ bitti (6 Eki) — aktarım bekliyor (README 1-3) |
| 2 · TestFlight ve cihaz | K-903, K-308 kapanış, K-815, K-618 | ✅ bitti (7 Eki) — K-903/K-815 kısmen; UI/UX revizyonu araya girdi (ADR-067) |
| 3 · Kohort ve göstergeler | K-904, K-905, K-906, K-816 | ertelendi (ADR-067) — UI/UX revizyonundan sonra |

**Part 1 başı (5 Eki):** senkron tamam — M8 ÇIKIŞ git ile tutarlı (#385-#402 birleşik; açık PR yok; worktree yalnız `../keel-main`; `*-devam.md` yok).
Ana checkout ayrık HEAD → `origin/main`. Bağımlılıklar `done` (K-202, K-010). Dependabot: aynı 3 geçişli uyarı. **Disk 16 GB.**
**Dış kapılar → ADR-064 (Levent):** Contabo VPS (Almanya; IP yalnız `~/.ssh/config`te, repoda değil) — Mac'te SSH anahtarı yoktu → `~/.ssh/config › keel-vps` yazıldı,
Levent anahtarı üretip VPS'e tanıtacak (temiz kurulum önerildi); alan adı **ücretsiz alt alan** (DuckDNS, Levent açar); yedek **Levent'in Mac'ine
çekilir** (`age` şifreli, üçüncü taraf yok); Apple Developer **aktif** (`.p8` Levent'te); koç AI **kapalı** başlar; Dokploy/Appwrite **yok**.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-907 üretim profili — sunucu varsayılan **üretim** (profil unutulursa açılmaz: taban dosyadaki sahte koç + üretim); `prod`: koç `off` (`OffLanguageModel`, alanı yok), AI rızası tanımsız, SANDBOX kalır; Apple anahtarı yoksa açılmaz. İnceleme: profil unutulunca sessizce geliştirme modu (82) → fail closed; `@Value` anahtarı kaybolunca 14 test yeşil kalıyordu (8) → gerçek yükleme testleri (`ConfigDataApplicationContextInitializer`); mutantlar 4+1+3 | ✅ birleşti | #404 | `M9/K-907.md` |
| K-901 VPS — **CANLI** `https://keel-beta.duckdns.org/health` → HTTP/2 200 (Let's Encrypt, 3 Oca 2027'ye kadar, HSTS; HTTP → 308). Contabo yeniden kuruldu (Ubuntu 24.04.5, 4 vCPU, 7,8 GB, 72 GB), SSH yalnız anahtar + root kapalı (doğrulandı). İlk sürüm: 0 yeniden başlama, FDC 8.169 besin; ilk yedek → Mac → **geri yükleme provası 38 tablo / 22.817 satır eşit**. Canlı koşu 3 hata buldu (iç içe `$$`, `psql` hatada 0, openrsync + pipefail/SIGPIPE) + bellek 918/1024 MB → 1,5 GB; CI'da gerçek PostgreSQL testi. Güvenlik incelemesi 2 kritik + 9 önemli → kapandı | ✅ birleşti | #405 | `M9/K-901.md` |
| K-902 CI'dan dağıtım — CI yalnız imaj + commit gönderir; sunucu `main`'i kendisi çeker, `deploy/`'u o commit'ten alır; zorunlu komut root'a ait (ADR-066 + Ek 1: ilk tasarımda CI anahtarı = root, koşturularak kanıtlandı → yeniden tasarım). **Canlı:** CI anahtarıyla kabuk/`files`/`main` dışı commit reddedildi; #407 birleşmesi → Deploy koşusu `805150a`'yı yayına aldı (0 yeniden başlama); doküman commit'i atlandı | ✅ birleşti | #407 | `M9/K-902.md` |

**Part 2 ÇIKIŞ (7 Eki):**
- **Birleşen:** #408 (K-903 yapılandırma: EAS projesi `@leventcan/keel`, `EXPO_PUBLIC_API_URL` EAS `production`, `usesNonExemptEncryption: false`), #409 (K-618),
  #410 (K-815 kod yarısı). Açık PR yok; worktree yalnız `../keel-main`. Backlog: K-308, K-618 `done`; K-903, K-815 `doing`; yeni K-909, K-910 (sync uygulandı).
- **Apple/EAS (Levent'le, 7 Eki):** ASC kaydı **"keel (42901f)"** (ad alınmıştı; M10'da değişir), TestFlight dahili grubu "Team (Expo)" (Levent), dağıtım
  sertifikası yeniden kullanıldı (lure/kirpici ile ortak, Haz 2027), App Store profili + ad hoc profil, EAS gönderim anahtarı `D6H29K9QVT` yeniden kullanıldı;
  cihaz "Levent iPhone 11" (UDID EAS'te). Mağaza derlemesi `c2e831d5` 1.0.0 (2) FINISHED; `--auto-submit` gönderimi ~1 saat "waiting for an available
  submitter"daydı — **TestFlight'a düştüğünü teyit et**; düşünce `ascAppId` → `eas.json › submit.production.ios` (runbook). Development build `c9e4678f`
  iPhone'a `devicectl` ile kuruldu.
- **Cihaz turu:** `docs/aktarim/M9/cihaz-kontrol-listesi.md › Cihaz sonuçları` — giriş, HealthKit okuma/yazma, kamera/barkod, K-618, VoiceOver ✅; AX5 başlık kırma +
  taşma ❌, Kalın Metin kesmesi ❌ (K-910), AI kapalıyken rıza çıkmaz sokağı ⚠️ (K-909), FDC'de Türk ürünleri yok; 10/16/19 yeni tasarımdan sonra.
- **Araçlar (Mac):** `~/.venvs/pmd3` (pymobiledevice3 11.23.0) — iPhone ekranını kablodan çeker; önce Levent `sudo ~/.venvs/pmd3/bin/pymobiledevice3 remote tunneld`.
  Development build Metro'ya kendiliğinden bağlanmaz: `xcrun devicectl device process launch --payload-url "exp+keel://expo-development-client/?url=http%3A%2F%2F<Mac IP>%3A8081"`;
  gezinme `--payload-url keel:///<rota>` (**`--terminate-existing` kullanma**, bağlantı kopar).
- **Açık sorular (Levent):** K-618 Android yarısı; iletişim adresi (dış TestFlight); Part 1'in iki sorusu (geri yüklemede silinen hesap, yedek Türkiye'de).

**Part 1 ÇIKIŞ (6 Eki):**
- **Birleşen:** K-907 #404 · K-901 #405 · K-902 #407. `main`'e doğrudan: ADR-064, ADR-065 (+ Ek 1), ADR-066 (+ Ek 1), K-907/K-908 kartları,
  aktarım `docs/aktarim/M9/` README 1-3 + `K-907.md`, `K-901.md`, `K-902.md`. Worktree: yalnız `../keel-main`. Açık PR: yok.
- **Çıkış kriterleri — kanıt:** (1) `https://keel-beta.duckdns.org/health` → HTTP/2 200 `{"status":"UP"}`, Let's Encrypt `CN=keel-beta.duckdns.org`
  (3 Oca 2027'ye kadar, Caddy yeniler), HSTS, HTTP → 308. (2) Yedekten geri yüklenmiş kopya: `restore-drill.sh` → 38 tablo / 22.817 satır yedeğin
  sayımıyla eşit. (3) `main`'e birleşme → dağıtım: #407 → Deploy koşusu 37384587795 `805150a`'yı yayına aldı; 37384692867 doküman commit'ini atladı.
- **Sunucu (Levent'le, 6 Eki gece):** Contabo yeniden kuruldu (Ubuntu 24.04.5, 4 vCPU, 7,8 GB, 72 GB, IP aynı); SSH yalnız anahtar, root kapalı
  (`~/.ssh/config`: `keel-vps` → keel, `keel-backup` → yalnız yedek okuma); DuckDNS `keel-beta`; Apple App ID `dev.leventtcaan.keel` (Sign in with
  Apple, primary) + anahtar (Key ID dosya adında, `.p8` `~/.keel-secrets/`, 600); `.env` `init-env.sh` ile (değerler sohbete girmedi); yedek anahtarı
  `~/.keel-backup/age-key.txt` (Levent parola yöneticisine kopyalayacak); Mac'te saatlik çekme (launchd, `../keel-main/deploy/mac`). GitHub
  Environment `production`: sır `KEEL_DEPLOY_SSH_KEY` (Levent), değişkenler `KEEL_DEPLOY_HOST`, `KEEL_DEPLOY_KNOWN_HOSTS`.
- **Kaynak/maliyet:** boşta bellek ~1,8 / 7,8 GB (backend 1,1 / 1,5 GB sınır — 1 GB'ta 918 MB'ta duruyordu), disk 5,7 / 72 GB; imaj 511 MB
  (sunucuda yalnız `current` + `previous`), yedek ~374 KB (Mac'te en çok 14 → ~5 MB). Ek aylık maliyet **0** (DuckDNS, Let's Encrypt, Actions public,
  yedek Mac'te); Contabo VPS mevcut abonelik. İleride yedek Contabo Object Storage'a (~2,49 €/ay) taşınabilir (tek betik) — 100 MB'a yaklaşınca.
- **Kalan iş:** K-908 (`/health` hazırlık, 503 açılış bitene kadar). RevenueCat webhook sırrı **geçici rastgele** (K-704'te gerçeğiyle değişir:
  `/opt/keel/.env` + `kc up -d`). İletişim adresi (Part 2, dış TestFlight'tan önce). Levent: eski App ID'leri (kirpici, lure, selfcutspike) isterse
  kendisi siler (XC Wildcard'a dokunulmaz).
- **Part 2'nin bilmesi gerekenler:**
  - Uygulamanın API adresi `https://keel-beta.duckdns.org` (EAS profillerine girecek). Bundle ID `dev.leventtcaan.keel` Apple'da kayıtlı; Sign in
    with Apple sunucuda **canlı** (`KEEL_APPLE_CLIENT_ID` = bundle ID) — giriş akışı cihazda gerçek sunucuyla denenebilir.
  - Sunucu `prod` profilinde: koç AI **kapalı** (`off`), SANDBOX satın almaları sayılır. Kod birleşince CI kendisi dağıtır (Actions › Deploy);
    `deploy/` değişikliği de CI ile gider (sunucu `main`'den alır). Elle: `deploy/deploy.sh`, geri alma `release.sh --rollback`.
  - Sunucuya erişim: `ssh keel-vps` (Levent'in anahtarı ajanda; ajan boşsa `ssh-add --apple-use-keychain ~/.ssh/keel_vps`). Günlük:
    `ssh keel-vps 'sudo journalctl CONTAINER_NAME=keel-backend-1 --since today'`.
  - Mac'te `rsync` 3 (Homebrew) ve `age` kurulu; macOS'un `/usr/bin/rsync`'i openrsync'tir, rrsync reddeder.
- **Yeni sorular (Levent):** (a) Geri yüklemede, yedekten sonra silinen hesap geri gelir (politika söylüyor) — kabul mü, yoksa silme kayıtlarını
  yedekten ayrı tutan küçük bir iş mi? (b) Şifreli yedekler Türkiye'de, senin Mac'inde (politika söylüyor; sunucu AB'de) — kabul mü?

**Part 2 başı (6 Eki):** senkron tamam — Part 1 ÇIKIŞ git ile tutarlı (#404, #405, #407 birleşik; açık PR yok; worktree yalnız `../keel-main`;
`M9-part*-devam.md` yok); sunucu `/health` → `UP`. Disk 12 GB. Dependabot: aynı 3 geçişli uyarı. Bağımlılıklar: K-801, K-807, K-614 `done`; K-308 `doing`
(bu part kapatır). Xcode 16.1 yerelde (EAS bulutta derler). **Levent (AskUserQuestion):** `eas init` agent yapar → `@leventcan/keel`
(`542a7ab1-…`); ilk mağaza derlemesi Levent'in terminalinde (Apple girişi); iletişim adresi **yeni açılacak** (o zamana kadar dış TestFlight yok);
iPhone bu session'da yanında. Widget (K-515 `doing`) ve Live Activity (K-426 `todo`) native hedefleri **henüz yok** → cihaz listesinde "kapsam dışı".
RevenueCat hesabı yok → mağaza "kullanılamaz", kapı açık (ADR-058 #107); sandbox satın alma maddesi K-704 ile.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-903 (1/2) EAS projesi + `EXPO_PUBLIC_API_URL` EAS `production` ortamında + `usesNonExemptEncryption: false` | ✅ birleşti (inceleme: etkileşimsiz gönderim `ascAppId` ister → runbook) | #408 | — |
| K-618 fotoğraflar yedekten hariç — yerel modül `apps/mobile/modules/backup-exclusion` (Swift `isExcludedFromBackup`); klasör + her dosya; metin/politika/envanter tam söz. İnceleme: Android'de modül yok + Auto Backup açık → rapor yalnız iOS (**Android yarısı açık soru**); süpürme reddedilen dosyada durmaz; JS↔Swift ad testi. Mutantlar 8/8. **Kanıt:** EAS simülatör derlemesi `40e9cfce` FINISHED; simülatörde `xattr` → `com_apple_backup_excludeItem` (klasör + dosya). Kalan: cihazda modül kaydı (liste madde 8) | ✅ birleşti (cihaz teyidi bekliyor) | #409 | `M9/K-618.md` |
| K-815 (1/2) VoiceOver duyuruları — `ProblemText`/`announce`/`useProblem` (31 hata satırı + `TextField` + koç). İnceleme: aynı hata ikinci kez duyurulmuyordu (React aynı metni çizmez; temizle+hata birleşir) → **oluş kimliği**; tarama 9 satırı kaçırıyordu → genişledi; yazarken doğrulanan alanlar her tuşta duyuruyordu → `announceProblem={false}`. Mutantlar 12/12. Simülatör: giriş ekranı AX5 açık/koyu+kontrast ✅. Cihaz turu (2/2) TestFlight'ta | ✅ birleşti (cihaz turu bekliyor) | #410 | `M9/K-815.md` |

-----
## M8 ilerleme (tek doğru kaynak — her part başında okunur, sonunda yazılır)
Ortak talimat `plan/oturum-promptlari/M8.md`. Part prompt'ları `M8-part1.md`, `M8-part2.md`.

| Part | Görevler | Durum |
|---|---|---|
| 1 · Metinler ve envanter | K-801, K-806, K-803 · yasal URL (+ K-808, K-809) | ✅ bitti (4 Eki) — aktarım bekliyor (README 1-5) |
| 2 · Denetimler ve teslim | K-802, K-804, K-807 (+ K-810, K-811, K-812, K-813, K-814, K-818) · M8 çıkışı · M9 prompt'ları | ✅ bitti (5 Eki) — aktarım bekliyor (README 6-14) |

**Part 1 başı (4 Eki):** senkron tamam — M7 ÇIKIŞ git ile tutarlı (#368, #369, #372, #373 birleşik; açık PR yok; worktree yalnız `../keel-main`;
`*-devam.md` yok). Ana checkout ayrık HEAD = `origin/main` (6028e6b). Bağımlılıklar `done` (K-214, K-503; K-803 ← K-801 bu part'ta).
Dependabot: aynı 3 geçişli uyarı (braces, node-forge, decode-uri-component). **Disk 1,5 GB** (bizim önbellekler ~270 MB; temizlenecek
büyük önbellek yok) → Levent'in onayıyla Docker budandı → **20 GB** (adlandırılmış volume'lar yerinde). K-308 hâlâ `doing`.
**Yasal/mağaza kapısı (Levent, 4 Eki) → ADR-059:** hukuki inceleme **yok** (agent kaynaklı yazar, metinler yayımlanır, "uyumlu" denmez;
risk › Riskler); soru 57 → rıza metni koda uyar (antrenman kaydı kapsam dışı, sürüm artar); yayın yeri **bu repodan GitHub Pages**
(`leventtcaan.github.io/keel/...`, agent açar); ASC beyanları **M10** (taslak şimdi, K-803); vergi K-805 → **M11** (satıştan sonra; madde açılmaz).

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-801 metinler + envanter — ADR-060; envanter 37 tablo, sütun düzeyinde göçlere bağlı, katı SQL okuyucu; politika/şartlar/feragatname `docs/yasal/site/`; sayfalar U4/U6 + kişi adı taramasında (`legalNegations`); Pages (önce iki kontrol, PR'da derleme). İnceleme: olgu denetimi 15 (14 metin düzeltmesi, 1 yanlış: döngü cevabı saklanmıyor), test analizi 11 boşluk kapatıldı; mutasyon 6/6 + 9/9; envanter 22/22, `npm run check` 2520/2520. **Pages açıldı** (`leventtcaan.github.io/keel/`) | ✅ birleşti (64ba326, dört kontrol yeşil; Pages `main`'den dağıtıldı, üç adres 200) | #375 | `M8/K-801.md` |
| K-809 yasal adresler yalnız mağaza derlemesinde (`eas.json › production.env`); test adresi sayfanın permalink'ine bağlar. İnceleme: dev-client `eas.json` env'ini okumaz → çıkarıldı | ✅ birleşti | #379 | `M8/K-809.md` |
| K-806 AI sağlayıcı şartları — üç aday resmî metinden (4 Eki); politika: yalnız eğitim yok + sıfır saklama, istisnalar adıyla yazılacak. İnceleme: alıntılar canlı sayfayla doğru; OpenAI cümlesi tam, ZDR istisnası (işaretlenen görsel) | ✅ birleşti | #378 | `M8/K-806.md` |
| K-803 App Privacy etiketi + yaş anketi (9+ hesaplanır, **18+ override zorunlu** — Apple, şartlar 18+). İnceleme: Usage Data eklendi, "Medical" cevabı açık (M10) | ✅ birleşti | #380 | `M8/K-803.md` |
| K-808 sağlık rızası metni (soru 57), sürüm 3 — RED CI'da (sunucu 2018/1, mobil 1); inceleme: metin geri çekmede silinen her şeyi ve içe aktarmayı söyler | ✅ birleşti | #377 | `M8/K-808.md` |
| ADR-059 Ek 1 — sorumlu adı + sunucu bölgesi sayfalarda; kişi adı istisnası hiç çalışmıyordu (`plain()` alt çizgiyi siliyordu) → düzeltildi | ✅ birleşti | #381 | — |

**Part 1 ÇIKIŞ (4 Eki):**
- **Birleşen:** K-801 #375 · K-808 #377 · K-806 #378 · K-809 #379 · K-803 #380 · ADR-059 Ek 1 #381. `main`'e doğrudan: ADR-059 (+ Ek 1),
  ADR-060, K-808/K-809 kartları, K-805 → M11, M8-part2 güncellemesi, aktarım README 1-5. **Pages canlı:** `https://leventtcaan.github.io/keel/`
  (`privacy/`, `terms/`, `health/` → 200). Worktree'ler: kalıcı `../keel-main` + bu part'ın `../keel-k806`, `../keel-k808`, `../keel-k809`
  (dalları birleşti; `worktree remove` Part 2 başında, `branch -D` yasak — zararsız).
- **Kontrol çıktısı:** envanter testi 27/27 (`python3 tools/test_veri_envanteri.py`); mobil `npm run check` 145 takım 2520+ yeşil; CI dört kontrol
  yeşil (#375-#380; sunucu 2018 test). Mutasyon: K-801 6/6 + 9/9.
- **Kalan iş:** iletişim adresi (Levent açacak → `docs/yasal/site/_config.yml › contact_email`; dış TestFlight ve lansmandan önce şart).
  Envanterin yedi açığı + telefon anahtarları → Part 2 (K-802, K-804; `M8-part2.md`'de). ASC beyanları M10 (`docs/yasal/app-store-beyanlari.md`).
- **Part 2'nin bilmesi gerekenler:**
  - Envanter tek kaynak: `docs/yasal/veri-envanteri.json`; yeni tablo/sütun/izin/eklenti/Health türü/bağımlılık envantere ve politikaya girmeden
    CI kırmızı. K-802'nin "her tabloya yaz, sil, hiçbiri kalmasın" testi `erased_by` içinde `account_deletion` olan tabloları okuyabilir.
  - `event_publication` düzelince: politika `#data-technical` "we are changing this" cümlesi ve envanterde `erased_by` güncellenir (test bağlar).
  - Yasal sayfalar `main`'e PR'sız girebilir ama Pages iş akışı yayından önce envanter + yasaklı ifade taramasını koşar.
  - AI bölümü `keel.coach.provider`'a kilitli: sağlayıcı `fake` değilse politika onu adıyla anmalı (test).
  - Kararsız mobil test (bir kez, adı yakalanmadı) — görülürse `--verbose`.
- **Yeni sorular / cevaplar:** başta 6 (ADR-059), sonda 5 (ADR-059 Ek 1) — hepsi cevaplı. Açık: GDPR Md. 27 temsilci (M10), "Medical or Treatment
  Information" cevabı (M10, ASC'de), iletişim adresi.

**Envanterin bulduğu açıklar → K-802 (Part 2) kabul kriterine eklenecek:**
1. `event_publication` tamamlanan olayları silmiyor (completion-mode update) → silinen hesabın UUID'si süresiz kalıyor (V1). Politika bunu dürüstçe
   söylüyor ("we are changing this"); düzeltme: `spring.modulith.events.completion-mode: delete` ya da süreli temizlik + test.
2. Sign in with Apple jetonu silmede **iptal edilmiyor** (yetki kodu alınıyor ama değiş tokuş edilmiyor, `AuthController`). Apple: "Apps that support
   Sign in with Apple should use the Sign in with Apple REST API to revoke user tokens" (developer.apple.com/support/offering-account-deletion-in-your-app,
   4 Eki). Apple istemci sırrı (anahtar) Levent'te → tasarım + sır.
3. Silme onayı aboneliğin Apple'da süreceğini söylemiyor (`settings.delete.confirmBody`); Apple aynı sayfada bunu istiyor.
4. RevenueCat'teki müşteri kaydı silmede silinmiyor (REST gizli anahtarı, K-704 ile).
5. Yenileme jetonları (iptal/süresi geçmiş) ve `webhook_event` hesap yaşarken hiç temizlenmiyor (veri en aza indirme).
6. Telefonda öğün fotoğrafı dosyaları sistem önbelleğinde bırakılıyor (`food/photo.ts`, `photoTools.ts`).
7. `FakeLanguageModel` son 100 isteği (soru, öğün notu, fotoğraf) bellekte tutuyor; üretimde `provider: fake` kalmamalı (M9 kontrol listesi).
8. **CEVAPLANDI (ADR-063 #1, K-818 #402):** her kararın `snapshot`'ında motorun iç yağ tahmini (`fatProxy*`) saklanıyor, dışa aktarmadan U4 gereği çıkarılıyor. GDPR Md. 15 (erişim) ↔ U4:
   dışa aktarmaya girsin mi (sayı olarak, açıklamalı) yoksa saklanmasın mı? Politika şu an "saklanır, hiçbir yerde sayı olarak gösterilmez, dışa aktarmada da" diyor.
9. **Kararsız test gözlemi:** K-808 dalında ilk `npm run check` 1 kırmızı verdi, 3 tekrarda yeniden üretilemedi (adı yakalanmadı; M6'daki soğuk render
   zaman aşımı olabilir). Tekrar görülürse `--verbose` çıktısıyla adı alınacak.
10. Telefon anahtarlarının (kv-store, `const KEY`) envantere bağlanması → K-804 (test analizi, puan 6).
**M9'a (K-901) politikanın verdiği sözler:** HTTPS; sunucu bölgesi politikada yazılı olmalı; yedek ve ters vekil günlüğü saklama süresi politikaya eklenmeden

**Part 2 ÇIKIŞ = M8 ÇIKIŞ (5 Eki):**
- **Birleşen:** K-802 #385 · #386 (AdherenceApiTests gece yarısı) · K-804 #389 · K-810 #391 · K-814 #392 · K-811 #393 · K-813 #394 · K-807 #395 ·
  K-812 #398 (sunucu) + #400 (mobil) · K-818 #402. `main`'e doğrudan: ADR-061 (+ Ek 1), ADR-062 (+ Ek 1), ADR-063, ADR-056 Ek 2, ADR-015 tablo satırı,
  K-810…K-818 kartları, M9 prompt'ları (`plan/oturum-promptlari/M9.md`, `M9-part1..3.md`), aktarım README 6-14. Worktree: yalnız `../keel-main`.
  Açık PR: yok. Ana checkout ayrık HEAD = `origin/main` (43fe480).
- **M8 çıkış kriterleri (yol-haritasi) — kanıt:** (1) politika/şartlar/feragatname canlı: `privacy/`, `terms/`, `health/` → 200, "Last updated: 5 October 2026"
  (hukuki inceleme yok — ADR-059). (2) silme + dışa aktarma uçtan uca: `EndToEndDeletionTests` (envantere bağlı; kimlik ve Apple kimliği hiçbir sütunda
  kalmaz; jetonlar 401; her `exported` tablo `export_key` yolunda) + Apple iptali (K-812) + telefon (K-811, K-813 çıkış testi). (3) gizlilik etiketi + yaş
  derecelendirmesi: taslak `docs/yasal/app-store-beyanlari.md` (K-803; ASC girişi M10) + Erişilebilirlik Besin Etiketi taslağı (§3). (4) yasaklı ifade
  taraması testte: `tools/anayasa-denetimi.sh` → "constitution audit: passed" (envanter 30, mobil 10 takım/316 test, sunucu mimari + 4 koç testi; 5 Eki).
  (5) vergi/W-8BEN → **M11** (ADR-059 #5), M8 dışı.
- **Kalan iş (M9'a):** K-815 erişilebilirlik cihaz turu, K-816 metin dışı kontrast (prototip → Levent), K-817 hız sınırı, K-704 (RevenueCat hesabı; müşteri
  kaydı silme), K-618, cihaz adımları (K-308), iletişim adresi (Levent, dış TestFlight'tan önce), üretim profili (Apple `.p8` anahtarı zorunlu, `fake` sağlayıcı
  yok). **SANDBOX beta boyunca kalır** (TestFlight satın almaları SANDBOX; ADR-056'ya göre App Store yayınında çıkar) — M8-part2 prompt'u M9 kapısı sayıyordu.
- **M9'un bilmesi gerekenler:**
  - Anayasa denetimi: `tools/anayasa-denetimi.sh`; yeni bir tarama ilk satırına `// constitution-audit` yazar ve listeye girer (yoksa CI kırmızı).
  - Envanter: `export_key` (dışa aktarma yolu), `kv_keys` (telefon anahtarları, AST okuyucu `kv-keys.test.ts`), `survives_sign_out`, `handled`/`time` + `kept_for`
    (yapılandırmaya bağlı Python testleri). Yeni tablo/anahtar/akış envantere ve politikaya girmeden CI kırmızı.
  - Ağa yalnız `privacy` çıkar; `EgressGate.postForm` paket içi. Apple iptali `privacy.AppleRevocation`; kimlik bilgisi `identity.AppleAccounts`.
  - Gece temizlikleri: `RefreshTokenCleanup` (03:45 UTC, aile kuralı), `WebhookEventCleanup` (04:30 UTC, 30 gün), `QuotaCleanup` (18:15 UTC). Ayar adlarında
    `token/secret/private/key` geçerse `SecretsFromEnvironmentTests` sır sayar.
  - Erişilebilirlik kuralları `accessibility.test.ts`; hareket `useReduceMotion`; kontrast `contrast.test.ts`.
  - PR `main` ile çakışırsa (DIRTY) GitHub CI başlatmaz — önce `main`'i birleştir.
- **Kontrol çıktısı:** mobil `npm run check` 152 takım 2623 test (#400 dalı); sunucu CI 2048+ test yeşil; anayasa denetimi yeşil.
- **Yeni sorular / cevaplar:** Bitiş'te 4 (ADR-063, hepsi önerilen). Açık: iletişim adresi; Apple ekranını kapatan kullanıcının silmeyi durdurması istenirse
  ürün kararı (şimdi: durdurmaz, metin söyler). Kararsız mobil test bir kez daha görüldü (K-813 dalı, 2 takım), üç tekrarda yok — adı yakalanamadı.
yedek açılmaz (politika şu an yedekten söz etmiyor).

**Part 2 başı (5 Eki):** senkron tamam — Part 1 ÇIKIŞ git ile tutarlı (#375, #377-#381 birleşik; açık PR yok; `*-devam.md` yok). Ana checkout
ayrık HEAD = `origin/main` (87fc154). Part 1 worktree'leri (`keel-k806/808/809`) kaldırıldı; kalan yalnız `../keel-main`. Bağımlılıklar `done`
(K-214, K-302, K-301). Dependabot: aynı 3 geçişli uyarı. **Disk 17 GB.** İletişim adresi hâlâ açık (Levent).
**Envanter açıklarının görevlere bölünmesi (agent, ADR-019 — bir görev = bir modül):** 1 → K-802 kabulü (#78) · 2 → **K-812** #384 (SIWA iptali; kod
şimdi, `.p8` anahtarı Levent'te) · 3 + 6 → **K-811** #383 (mobil) · 4 → K-704 kabulü (#363, RevenueCat gizli anahtarıyla) · 5 → **K-810** #382 ·
7 → M9 kontrol listesi · 8 (fatProxy dışa aktarma) → Bitiş'te Levent'e soru · 10 → K-804.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-802 envantere bağlı uçtan uca silme + dışa aktarma (`EndToEndDeletionTests`): kimlik + Apple kimliği **hiçbir sütunda** kalmaz, jetonlar 401, her `exported` tablo `export_key` yolunda dolu. **Hata bulundu:** Modulith işlenen olayı saklıyordu (silinen UUID 14 satırda) → `completion-mode: delete` + V34. Test analizi 7/6/5/4 kapatıldı (yeniden deneme yolu, `export_key`, V34 gerçek satırla, her sütun); kod incelemesi: politika tarihi. Mutasyon CI'da (#388) 3 mutant → 5 kırmızı. Yan: #386 (`AdherenceApiTests` Pazartesi 00-01 İstanbul) | ✅ birleşti (4042e22) | #385 | `M8/K-802.md` |
| K-804 anayasa denetimi tek komut (`tools/anayasa-denetimi.sh`: envanter + 9 mobil takım `// constitution-audit` + sunucu mimari + 4 koç metin testi) + mağaza metni taslağı `data/copy/store.en.json` (U4/U6, kişi adı, kota, Apple sınırları sabit) + her rota **doğru** korumada (doğrudan ebeveyn, gruplar sabit, `_layout`'suz klasör yok, `_sitemap` kapalı). İnceleme: mağaza metninde 2 yanlış iddia düzeltildi; liste 9'un 5'ini koruyordu → iki yönlü işaret. Mutasyon 11/11 | ✅ birleşti | #389 | `M8/K-804.md` |
| K-810 yenileme jetonu **ailesi** son jetonu da süresini doldurunca gece silinir (`RefreshTokenCleanup`, 03:45 UTC). İnceleme (82): tek tek silmek çalınan kopyanın yakalanmasını bozuyordu — RED `expected 401 but was 200` → aile kuralı. `kept_for` + politika `refresh-ttl`/saate bağlı (Python). Ayar adı `expired-cleanup` (sır testi "token"ı sır sayar) | ✅ birleşti | #391 | `M8/K-810.md` |
| K-814 işlenmiş RevenueCat olayları 30 gün sonra gece silinir (`WebhookEventCleanup`, 04:30 UTC). İnceleme: 80+ yok; gerekçe "kesinlikle daha eski olay" + panelin elle Retry'ı → ADR-056 Ek 2; olay gerçekten yeniden tartıldı assertion'ı | ✅ birleşti | #392 | `M8/K-814.md` |
| K-811 silme onayı: Apple yine ücret alacaksa (TRIAL/ACTIVE/BILLING_ISSUE/PAUSED) ya da bilinmiyorsa söyler + "Cancel or change plan"; CANCELLED'a söylemez. Öğün fotoğrafı: seçici kopyası + küçültülen dosya `finally`'de silinir (yalnız önbellekteki), oturum sonu `Caches/ImagePicker`+`ImageManipulator`. İnceleme: Android `content://` sigortası, klasör hatası, PAUSED/500 testleri | ✅ birleşti | #393 | `M8/K-811.md` |
| K-813 telefon kv anahtarları ↔ envanter (AST, sözcüksel kapsam, 26 anahtar; `kv` kaçışları/anahtarsız metotlar/başka yerde içe aktarma kırmızı) + çıkışta yalnız `projection.access` (önce doldur → başlat → 500). İnceleme: 6 kaçış yolu + boşa geçen çıkış testi + politikada Health içeriği → kapatıldı | auto-merge | #394 | `M8/K-813.md` |
| K-807 erişilebilirlik: kaynakta kurallar (`accessibility.test.ts`), kontrast eklemeleri, karşılaştırma fotoğrafları adlandı; Besin Etiketi taslağı (`app-store-beyanlari.md › 3`: 4 Evet, 3 cihaz bekliyor, Captions uygulanamaz, Audio Descriptions hayır). **Simülatör/cihaz turu yok** (oturumlu ekranlar Apple girişi ister — K-308); kontrol listesi beyan dosyasında | inceleme: Sufficient Contrast metin dışı 1.1–1.3 (alan, çip kenarı, seçili satır) → "Evet" değil; set satırı yalnız renkle (DWCA); Reduce Motion gerekçesi yanlış (coach `scrollToEnd animated`, barkod `Modal slide`); kural delikleri (erişilebilir ata düğmeyi gizler, `Text onPress`, ham `TextInput/Switch`, warn değişkende); 2 kabul kriteri cihaz → K-815'e bölünecek. Düzeltiliyor | #395 | `M8/K-807.md` |
| K-812 Apple jetonu iptali — sunucu #398 (ADR-062 + Ek 1, privacy'de, `invalid_grant`/`invalid_client`, `postForm` paket içi; hız sınırı → K-817) + mobil #400 (silmeden önce taze kod; ağ hatası/vazgeçme silmeyi durdurmaz, adıyla rapor; metin "Apple ekranını kapatmak silmeyi durdurmaz"). Levent: silmede yeniden onay (ADR-063 #2) | ✅ birleşti | #398, #400 | `M8/K-812.md` |
| K-818 iç yağ tahmini kullanıcının dışa aktarmasında (ADR-063 #1); test beklentisi kararla değişti; politika + envanter + anayasa U4 kapsam notu. RED CI → yeşil. İnceleme: sözleşme başlığı ve ADR-059 eski kuralı söylüyordu → düzeltildi; test değer ister | ✅ birleşti | #402 | `M8/K-818.md` |

## M7 ilerleme (tek doğru kaynak — her part başında okunur, sonunda yazılır)
Ortak talimat `plan/oturum-promptlari/M7.md`. Part prompt'ları `M7-part1.md`, `M7-part2.md`.

| Part | Görevler | Durum |
|---|---|---|
| 1 · Yetki sunucuda | K-701, K-703 (+ K-704, K-705 açıldı) | ✅ bitti (4 Eki) — aktarım bekliyor (README 1-2) |
| 2 · Paywall ve teslim | K-705, K-702 (+ K-706, K-707 — ADR-058) · M7 çıkışı · M8 prompt'ları | ✅ bitti (4 Eki) — aktarım bekliyor (README 3-6) |

**Part 1 başı (4 Eki):** senkron tamam — M6 ÇIKIŞ git ile tutarlı (#354, #356, #357, #358, #361, #362 birleşik; açık PR yok; worktree yalnız
kalıcı `../keel-main`; `*-devam.md` yok). Ana checkout ayrık HEAD = `origin/main` (cf83dc5). Bağımlılıklar `done` (K-203, K-508, K-306).
Dependabot: aynı 3 geçişli uyarı (braces, node-forge, decode-uri-component). **Disk 1,1 GB → 4,5 GB** (Levent onayıyla simülatör dyld
önbelleği 3,4 GB + npm önbelleği silindi; simülatör ilk açılışta yeniden üretir). K-308 hâlâ `doing` (cihaz derlemesi Levent'te).
**Para/mağaza kapısı (Levent, 4 Eki):** hiçbiri hazır değil (RevenueCat hesabı, ASC abonelik grubu/ürünler, Paid Applications, sandbox
hesabı) → değerler yapılandırmadan okunur, kod beklemez; entitlement/ürün kimlikleri **öneri** olarak config'de. Veri dışarı: RevenueCat'e
opak hesap kimliği + SDK'nın zorunlu verisi **onaylı** → ADR-012 Ek 1.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-701 RevenueCat webhook ve yetki — ADR-056; RED v1 geçersiz (bean adı çakışması) → RED v2 12 assertion; uygulama CI'da 2 kırmızı (dışa aktarma boş bölüm, asenkron silme dinleyicisi) → 8ca3d7a; kontrol mutantı #365 üçü öldü, kapatıldı; inceleme + test analizi işlendi; birleşti (2d29812, üç CI yeşil) | ✅ birleşti | #364 | `M7/K-701.md` |
| K-703 premium uçlarda yetki — sözleşme önce, 403 ENTITLEMENT_REQUIRED; kapı rızadan, fotoğraftan, kotadan önce; motorun sözleri ve geri kalan uçlar serbest. #364'e yığılı başladı, birleşince `main`'e taşındı. RED CI'da 4 assertion; inceleme: iade testi zamanı; test analizi 6 mutant → testler | ✅ birleşti | #366 | `M7/K-703.md` |

**Part 1 ÇIKIŞ (4 Eki):**
- **Birleşen:** K-701 #364 (2d29812) · K-703 #366 (6db9b54) — ikisi de üç CI yeşil (DB testleri dahil; #366'da 2003+ test). Kontrol mutantı #365 kapatıldı
  (üç mutant öldü). `main`'e doğrudan: ADR-056, ADR-012 Ek 1, K-704 + K-705 (backlog + issue), M7-part2 prompt güncellemesi, aktarım `docs/aktarim/M7/`
  (README 1-2). Açık PR yok. Worktree yalnız kalıcı `../keel-main`. Yerel artık dallar (squash birleşti): `subscription/74-revenuecat-webhook`,
  `subscription/76-premium-guard`, `mut/74-webhook` (`branch -D` git_guard'da yasak — zararsız).
- **Kontrol çıktısı:** birleşmiş ağaçta saf + mimari testler 135/135 (Docker'sız); tam takım CI'da yeşil. Mobil yalnız üretilen `schema.ts` yorumları
  değişti (CI Mobile yeşil).
- **Kalan iş:** yok (Part 1 kapsamı tamam). K-704 Levent'in RevenueCat hesabını bekliyor.
- **Part 2'nin bilmesi gerekenler:**
  - Telefon sunucunun **403 `ENTITLEMENT_REQUIRED`**'ını bugün "failed" gösteriyor (`apps/mobile/src/coach/conversation.ts`, `food/photo.ts` yalnız
    CONSENT_REQUIRED'ı ayırıyor) → K-702 paywall'u açmalı. Sıra sunucuda: yetki → rıza → kota → model (`coach/Explanation.java`, `MealDraft.draft`).
  - RevenueCat `appUserID` = hesabın UUID'si (kanonik, küçük harf); değilse sunucu olayı yok sayar (`identity/KnownAccounts`). `logIn` girişten sonra,
    `logOut` çıkışta.
  - Webhook 5-60 sn gecikir → satın alma sonrası durum K-705 ucundan kısa süre yeniden sorulur. Erişim yalnız `accessUntil`'den (`SubscriptionState`).
  - Yerelde ve CI'da sunucu `KEEL_REVENUECAT_WEBHOOK_SECRET` ister (yoksa açılmaz); test değeri `src/test/resources/config/application.yml`.
    Telefonda RevenueCat'in **public** SDK anahtarı da yapılandırmadan (Expo config / env), kodda değil.
  - Test yardımcısı `app.keel.subscription.TestWebhooks` (`subscribe`, `event`, `send`) — koçla ilgili her yeni sunucu testinde hesap abone edilmeli.
  - Dersler: (1) mutasyon betiği temel koşuyu doğrulamalı — test deseni DB'li sınıfı seçerse her mutant "öldü" görünür; (2) `@Bean` metot adı bir
    bileşen sınıfının bean adıyla çakışabilir (bağlam açılmaz — RED değil istisna); (3) `@ApplicationModuleListener` asenkron — testte beklenir;
    (4) yığılı dal: squash birleşmeden sonra `git rebase --onto origin/main <eski taban ucu>`; (5) push sandbox'ta osxkeychain'e erişemiyor →
    `git -c credential.helper= -c credential.helper='!gh auth git-credential' push`.
  - Disk 4,6 GB (simülatör dyld önbelleği silindi, ilk açılışta ~3 GB yeniden üretir → simülatör turu öncesi Levent'e). K-308 hâlâ `doing`.
- **Yeni sorular:** yok (para/mağaza kapısı Part 1 başında cevaplandı → ADR-012 Ek 1). Açık: 80 (Docker/disk), 57 (rıza metni hukuki bakış);
  RevenueCat hesabı + ASC ürünleri + Paid Applications + sandbox hesabı Levent'te (Part 2'nin cihaz adımları için).

**Part 2 başı (4 Eki):** senkron tamam — Part 1 ÇIKIŞ git ile tutarlı (#364, #366 birleşik; açık PR yok; worktree yalnız `../keel-main`;
`*-devam.md` yok). Ana checkout `origin/main`'e (1b52227) çekildi. Disk 4,6 GB. K-308 hâlâ `doing`. Para/mağaza: değişiklik yok (hazır olan yok).
Dependabot: aynı 3 geçişli uyarı.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-705 `GET /v1/subscription` — sözleşme önce (d96d11e), `appUserId` eklendi (telefon hesabın UUID'sini başka yoldan bilmiyor); ADR-056 Ek 1. RED CI'da 6 assertion (2013 test); inceleme temiz; test analizi 3 boşluk → sabit saatli saf test (`Instant.now()` mutantı öldü), ek süre, okuma yazmaz; birleşti (cd718c3, üç CI yeşil) | ✅ birleşti | #368 | `M7/K-705.md` |
| K-702 paywall — `react-native-purchases` 10.11.0 (`npx expo install`; Expo listesinde yok → npm en yenisi); ADR-057 (port, tembel configure + UUID, teyit 12×5 sn, deneme dili yalnız ELIGIBLE, iptal Apple sayfasında, ENTITLEMENT_REQUIRED → "See plans", iki yasal bağlantı yoksa satış yok, hatalar `StoreError_<kod>`). Yerel RED'ler 70 (assertion). İnceleme 3 ajan: 3 + 6 bulgu + 8 yaşayan mutant → düzeltildi; mutasyon 6/6 öldü. `npm run check` 139 takım 2447/2447. Üretim kodu ~720 satır (bölmek ölü rota/erişilemez paywall bırakırdı; gerekçe PR'da). **Bulgu:** App Store'da duraklatma yok → soru 106. Simülatör yok (disk) | ✅ birleşti | #369 | `M7/K-702.md` |
| K-706 onboarding sonunda zorunlu paywall (ADR-058 #1) — `subscription/gate.ts` (son cevap telefonda; "cevapsızsa açık" yalnız soğuk başlangıçta), `app/subscribe.tsx` (paywall `required` + hesap bölümü, 5.1.1(v)), "Continue" (kendiliğinden geçiş yok), `ledger`/`what-if` korumalı gruba (main'de korumasızdı); `PaywallView.tsx` (macOS harf çakışması). İnceleme 2 bulgu + 7 yaşayan mutant + yeniden render hatası → düzeltildi; mutasyon 7/7. `npm run check` 142 takım 2480/2480 | ✅ birleşti | #372 | `M7/K-706.md` |
| K-707 deneme hatırlatması (ADR-058 › 105) — `subscription/trialReminder.ts` (kimlik `trial`, `AlertAccess` — hatırlatma planının önekli temizliği dokunmaz; izin dokunuşta; ACTIVE/iptal → kalkar; bitiş kayarsa kayar; çıkışta yalnız kuruluysa iptal), `TrialReminderOffer.tsx` (paywall "abonesin" adımı + Ayarlar), paywall deneme satırı "if you'd like one" (parametre `trial_reminder_days_before` = 2); ADR-058 kararları başlıklara bölündü (parametre çapası). `npm run check` 144 takım 2503/2503. İnceleme: 3 bulgu + saat → düzeltildi; 4 yaşayan mutant → testler; mutasyon 7/7. `npm run check` 145 takım 2514/2514 | ⏳ auto-merge | #373 | `M7/K-707.md` |

**Part 2 soruları → ADR-058 (Levent, üçünde önerilen):** 107 onboarding sonunda **zorunlu** paywall, aboneliği biten deterministik modda → **K-706**
(#370); 106 iOS'ta duraklat düğmesi yok (K-702 kabul kriteri + prototip düzeltildi); 105 deneme bitmeden isteğe bağlı yerel hatırlatma — fatura
bildirimi, ADR-036'nın üç türünden sayılmaz → **K-707** (#371). Sıra: K-706 → K-707 → M7 çıkışı.

**Part 2 ÇIKIŞ = M7 ÇIKIŞ (4 Eki):**
- **Birleşen:** K-705 #368 · K-702 #369 · K-706 #372 · K-707 #373 (auto-merge açık; CI'da). `main`'e doğrudan: ADR-056 Ek 1, ADR-057, ADR-058, ADR-012 sürüm
  düzeltmesi, K-706/K-707 kartları (#370, #371), prototip 1.11/5.2 "Pause" düzeltmesi, M8 prompt'ları (`M8.md`, `M8-part1.md`, `M8-part2.md`). Açık PR: yalnız
  #373 (auto-merge). Worktree yalnız kalıcı `../keel-main`. Yerel artık dallar (squash birleşti, `branch -D` yasak — zararsız).
- **M7 çıkış kriterleri (yol-haritasi, `main`'de çıktıyla kontrol edildi):** RevenueCat ✅ (webhook `RevenueCatWebhook`/`WebhookSignature`; telefon
  `react-native-purchases` 10.11.0, `subscription/revenueCat.ts`) · paywall ✅ (`app/paywall.tsx`, `app/subscribe.tsx`, `PaywallView.tsx`) · sunucu tarafı yetki ✅
  (`Entitlements.active`, 403 ENTITLEMENT_REQUIRED, `GET /v1/subscription`) · kota bağlantısı ✅ (`Explanation`: yetki → rıza → kota → model) · iptal görünür ✅
  ("Cancel or change plan" → Apple'ın sayfası; paywall iptal notu). Duraklatma: iOS'ta yok → düğme yok (ADR-058 › 106, Levent). Kodda fiyat yok (yalnız
  `store.ts`'te bir yorumda örnek dize — değer değil).
- **Eksik / dışa bağlı:** sandbox satın alma, geri yükleme, iptal **cihazda görülmedi** — K-308 (Levent) + RevenueCat hesabı/projesi, ASC abonelik grubu +
  ürünler + 7 gün deneme, Paid Applications, sandbox hesabı (hepsi Levent; ADR-012 Ek 1). K-704 (REST tazeleme) RevenueCat gizli anahtarı bekliyor. Yasal
  bağlantılar (`EXPO_PUBLIC_TERMS_URL`, `EXPO_PUBLIC_PRIVACY_URL`) M8'de — o zamana kadar paywall "kurulmadı" der ve kapı açık kalır (bilerek).
  `showManageSubscriptions`'ın ne zaman çözüldüğü `[doğrulanmadı]`, deneme bildiriminin çaldığı → cihaz. Simülatör turu yok (disk).
- **Kontrol çıktısı:** mobil `npm run check` (Node 22) **145 takım, 2514/2514** (K-707 dalında); sunucu K-705 CI'da yeşil (2013+ test), saf + mimari yerelde yeşil.
- **M8'in bilmesi gerekenler:**
  - Yasal URL'ler iki yerde şart: paywall satışı (`subscription/links.ts` `legalComplete`) ve kapı (`gate.ts` — iki bağlantı yoksa kapı hep açık). Mağaza
    derlemesinde ikisi de ayarlanmalı (M9 kontrol listesi), yoksa zorunlu paywall devre dışı kalır.
  - Gizlilik politikası: RevenueCat (opak UUID + SDK verisi, ADR-012 Ek 1; SDK yalnız paywall/abonelik ayarı açılınca yapılandırılır — ADR-057 D1); deneme
    hatırlatması telefonda (veri gitmez); hesap silme kapı ekranından da (5.1.1(v)).
  - Kapı ekranı (`app/subscribe.tsx`) hesap bölümünü taşır — K-802 uçtan uca silme bu yolu da kapsamalı.
  - `ledger`/`what-if` korumasızdı (main'de), K-706'da korumalı gruba alındı — K-804 denetimine "her rota bir korumalı grupta" kuralı eklenebilir.
  - Hata adları: `StoreError_<kod>`, `PurchaseFailed_<kod>`, `NoPlans`, `TrialEligibilityUnread`, `StoreModuleMissing`, `SubscriptionUnread` (V3, yalnız ad).
  - macOS dosya sistemi harf duyarsız: aynı klasörde `X.tsx` + `x.ts` aynı modül sayılır (`PaywallView.tsx` dersi).
  - Disk **1,5 GB** (oturumda 4,6 → 1,4; bizim önbellekler ~400 MB, temizlendi; `~/Library/Caches` 4,5 GB başka uygulamaların) — **M8 başında Levent'e**.
- **Sorular:** 105-107 cevaplandı → ADR-058. Yeni soru yok. Açık: 80 (Docker/disk), 57 (rıza metni hukuki — M8 Part 1 0a).

## M6 ilerleme (tek doğru kaynak — her part başında okunur, sonunda yazılır)
Ortak talimat `plan/oturum-promptlari/M6.md`. Part prompt'ları `M6-part1.md` … `M6-part4.md`.

| Part | Görevler | Durum |
|---|---|---|
| 1 · Geçmiş ve sinyaller | K-535, K-534, K-608, K-603, K-611, K-610 | ✅ bitti (4 Eki) — aktarım bekliyor; sorular 87-93 |
| 2 · Projeksiyon (sağlık kapılı) | K-605, K-607, K-613 (K-606'dan bölündü), K-606 | ✅ bitti (4 Eki) — aktarım bekliyor; sorular 94-96 |
| 3 · Efor ve fotoğraf | K-604, K-614 (K-601'den bölündü), K-601, K-602 | ✅ bitti (4 Eki) — aktarım bekliyor; sorular 97-101 |
| 4 · İçe aktarma, paylaşım, teslim | K-615, K-616, K-609 (bölündü), K-612, K-617 · M6 çıkışı · M7 prompt'ları | ✅ bitti (4 Eki) — aktarım bekliyor (README 15-19) |

**Part 1 başı (3 Eki):** senkron tamam — M5 ÇIKIŞ git ile tutarlı (K-514 #327, K-408 #328, K-515 #329 birleşik; açık PR yok; worktree
yalnız kalıcı `../keel-main`; `M5-part4-devam`/`M6-*-devam` yok). Ana checkout ayrık HEAD bir commit gerideydi → `origin/main`. Bağımlılıklar
`done` (K-530, K-430, K-111, K-401, K-103, K-212, K-502, K-112). Dependabot: aynı 3 geçişli uyarı (braces, node-forge, decode-uri-component).
**Disk 3,6 GB** (npm/brew önbelleği temizlendi → 3,8 GB; gradle önbelleği 247 MB, gerekli). Docker sanal diski hâlâ **17 GB** (soru 80 açık)
→ **simülatör turu bu part'ta da yok** (M5 Part 3 + K-408 ekranı ertelenen liste aynen bekliyor); DB testleri CI'da. Soru 86 → ADR-048 #5 işlenmiş.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-535 geçmiş haftalar o haftanın program sayısıyla → **ADR-049**: `training.program_history` (V30, yalnız eklenir, tohumlu, zaman kesin artar) + `PlannedSessions.inWeek` (hafta başındaki program; hafta içinde değiştiyse **en azı**) → tutarlılık/uyum/Bugün/ilk 8 haftanın takvimi; kaçan plan haftası `judgedFrom`; ilk 8 haftanın riski `askedSince`; hedefler bugünkü programla | ✅ #333 birleşti, #336 auto-merge; RED CI 2 + yerel 6+1+1+1; inceleme: **backfill hiç koşmuyordu** (uygulama DB'si boş başlar) → ayrı DB'de göç testi; eşzamanlı değişimde geçmiş sırası (`greatest` + 1 µs); **kaçan plan haftası pazartesi değişiminde yeni sayıyla**; ilk 8 haftanın riski bugünkü programla; 5 test düzenlemesi program_history'yi de geri taşır; mutantlar CI'da (#334, #337) öldü | #333, #336 | `M6/K-535.md` |
| K-534 seyrek rafta tekrar tavanı: hedef aralığın üstü + `rep_ceiling_above_range` (5, `urun`, kaynaksız) aşmaz; **sunucu söyler** `PlannedExercise.rackEnds` (V31) — tavanda ve sonraki yük orada da ulaşılamazsa; Train sekmesinde `train.rackEnds` | ✅ #335 birleşti; RED 5+2+2, jest 6+2; inceleme: **ilk sürüm notu tekrardan çıkarıyordu** (teknik kapısı da tekrarı tavanın üstüne taşır → yanlış not, 82) → sunucu bayrağı; ulaşılabilir TOO_FAR'da not yok (mevcut test K1 yakaladı); notun ekranı testsizdi; mutasyon 11/11 + 5/5 | #335 | `M6/K-534.md` |
| K-608 tutarlılık geçmişi: "11 of 12 weeks on track · 1 forgiven week used" — `ConsistencyRecord.forgivenWeeks` (motorun aynı yürüyüşü; tek kaçış affedildiği an sayılır, **geri alınmaz**, sıfırlanmaz) → sözleşme → Bugün kartı | ✅ #338 birleşti; RED 3 + 2 + 3; inceleme: **ilk sürümde sayı ikinci kaçışta geri düşüyordu** ("kullanıldı" denmişken, 82) → affedildiği an; duraklayan hafta araya girince vakaları; K1 notu: `ConsistencyApiTests` tam eşitliği `forgivenWeeks: 0` ile genişledi (soru 87); mutasyon 4/4 + 3/3 | #338 | `M6/K-608.md` |
| K-603 kompozisyon sinyali "kilo sabit, bel düştü" (H1 §1.6, Ross 2000): `CompositionSignal` — sabitlik **spine'ın kendi hükmü** (`WeeklySpine.steady`), bel `WaistTrend` DOWN + ölçümler en az `waist_signal_min_span_days` (14, H1 §1.5) arayla; **karardan bağımsız**: "Why this call" › "Also in your data" (`DecisionBasis.signals`), güvenlik kararında yok | ⏳ #339 auto-merge; RED 2+1+1, 3; inceleme: cut'ta spine "hareket" derken "sabit" yazabiliyordu (85) → spine'ın hükmü; **bel iki gün arayla ölçülse de söylüyordu** (82) → aralık parametresi + `Answered.waistSpanDays`; mutasyon 4/4 + 4/4; soru 88 (bel düşerken cut'ta kalori kararı) | #339 | `M6/K-603.md` |
| K-611 karar defteri: `GET /v1/decisions` + `readTrendKg` (kararın okuduğu son hafta) → telefon `today/ledger.ts` + `app/ledger.tsx` "After this call: trend X → Y by <tarih>" (nedensellik yok, test), sayfalar tek liste; "Why this call"dan | ⏳ #340 auto-merge; RED 1 + 5+3+1; inceleme: **eski bekleyen karar sonsuza "Not applied yet"** (telafi borcu gibi, U7, 85) → yalnız son karar; eski sayfa hatası sessizdi (80); sunucunun pozitif yolu DB testinde; mutasyon (bekleyen durum testsizdi → vaka) | #340 | `M6/K-611.md` |
| K-610 "kararı ne değiştirir?": `WhatIf` — bugünün **canlı** anlık görüntüsü + yürürlükteki plandan bir hafta sonrası, 2×2×2 örnek (trend hedefe doğru/düz · plan tutuldu/hiç · antrenman tutuyor/düşüyor) motordan; `GET /v1/decisions/{id}/what-if` (yalnız son karar, güvenlik kararında 404), "example: true"; telefon `app/what-if.tsx` "This runs the same rules on example data, not yours. No AI involved." | ⏳ #341 auto-merge; RED 3 + 2+2+1 (+2+1 inceleme); inceleme: **örnek kararın bayat planından kuruluyordu** (uygulanmış kalori kararından sonra "−500 daha", 92) → canlı plan; **sabit adım ~73 kg altında kayıp tavanını aşıyordu** ("hedefe gidersen çok hızlı", 88) → tavanın payı (`what_if_cut_step_of_loss_cap`); "plan kaçtı" eşikte kısmi kurala düşüyordu (85); mutasyon 5/5 + 3/3 | #341 | `M6/K-610.md` |


**Part 1 ÇIKIŞ (4 Eki):**
- **Birleşen:** K-535 #333 + #336 · K-534 #335 · K-608 #338 · K-603 #339 · K-611 #340 · K-610 #341 (auto-merge). Kontrol mutantı PR'ları #334, #337
  kapatıldı. `main`'e doğrudan: ADR-049 (+ inceleme sonrası güncelleme), aktarım dosyaları `docs/aktarim/M6/` (README 1-6). Açık PR yok (#341
  birleşince). Worktree yalnız kalıcı `../keel-main`. Yerel artık dallar (birleşti, squash): `training/331-program-history`, `mut/331-history`.
- **Kontrol çıktısı:** mobil `npm run check` 104 suite **1702/1702**; sunucu saf testler **1439/1439** (431 DB testi Docker'sız düşer → CI; her PR CI'da
  DB dahil yeşil). Disk **3,0 GB** (Gradle derlemeleri yedi; daemon günlükleri + derleme çıktısı silindi); Docker sanal diski 17 GB (soru 80 açık) → simülatör turu yine yok; 2 GB altına inerse dur.
- **Backlog:** K-535, K-534, K-608, K-603, K-611, K-610 `done`; sync ✅.
- **Part 2'nin bilmesi gerekenler:**
  - Hafta okuması (ADR-049): `PlannedSessions.byWeek/inWeek` — hafta başındaki program, hafta içinde değiştiyse **en azı**; hedefler bugünkü programla.
    Program geçmişi `training.program_history` (yalnız eklenir); program `created_at`'ini geri taşıyan test düzenlemesi geçmişi de taşımalı (CTE kalıbı).
  - Kompozisyon sinyali K-603 kararın **yanında** (`DecisionBasis.signals`, "Why this call" › "Also in your data"), kararı değiştirmez; bel aralığı
    kararla saklanır (`Answered.waistSpanDays`, eski kararlarda yok). K-606 projeksiyonu sinyalle **karıştırılmamalı**.
  - "What would change the call" (K-610) **kural** simülasyonu; K-606 şekil projeksiyonu **zaman/vücut** — ayrı (L3 Y3 notu). Örnekler canlı plandan.
  - Defter K-611: `readTrendKg` defter satırında; "after" dili testli.
  - Yeni parametreler: `rep_ceiling_above_range` (5, urun), `waist_signal_min_span_days` (14, H1 §1.5), `what_if_trend_step_margins` (1,25, urun),
    `what_if_cut_step_of_loss_cap` (0,5, urun); yeni birim `margins`.
  - Telefon tuzakları: yeni ekranda `.expo/types/router.d.ts` sil; metin bekçisi JSX içindeki dizgileri metin sayar → koşullu düğmeleri küçük
    bileşene al; test sahtesi `useAppServices` sabit nesne dönmeli (yoksa efekt döngüsü).
- **Yeni sorular:** 87-93 (aşağıda). **Part 2 başında sorulacak sağlık kapısı** (M6.md): aşağıda "Part 2 sağlık kapısı".

**Part 2 başı (4 Eki):** senkron tamam — Part 1 ÇIKIŞ git ile tutarlı (#333-#341 birleşik, açık PR yok, worktree yalnız `../keel-main`, `main` temiz;
ana checkout ayrık HEAD → `origin/main`). Bağımlılıklar `done` (K-103, K-306). Disk **9,3 GB**. Dependabot: aynı 3 geçişli uyarı.
**Sağlık kapısı cevaplandı → ADR-050 KABUL** (dördünde önerilen): SCOFF (Morgan 1999 BMJ 319:1467, **doğrulandı**; doğrulama örneklemi 18-40 kadın)
orijinal + "6 kg (one stone)"; pozitifte nötr cümle + bölge linki (US ANAD, GB Beat; D1'de doğrulanmış URL); cevap saklanmaz, sonuç yalnız cihazda,
pozitifte yeniden deneme yok; H2 §4.3 tam eşik seti.
**Ortam notları:** (1) `git push/pull` osxkeychain'de takılıyor → `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push`.
(2) Kabuktaki Node 20 → telefon testleri `node:sqlite` bulamıyor; **Node 22** ile koş (CI 22): `PATH=~/.nvm/versions/node/v22.14.0/bin:$PATH npm run check`.
(3) Paralel iş için worktree `../keel-k607` (node_modules ana checkout'a sembolik bağ; orada `npm install` yok).

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-605 spike: Hall 2011 enerji dengesi modeli → **ADR-051** + `arastirma/ham/H12` (denklem 1-9 birincil kaynaktan; "±1,7-2,5 kg" yanlış okunmuştu: gözetimli çalışmaların kısa vadeli MAE'si — gerçek hayatta hata zamanla büyür → aralık modelin belirsizliğinden + taban). `engine/EnergyBalanceModel` saf (RK4, StrictMath), `projection.yaml` 20 parametre (yeni alan PROJECTION) | ✅ #342 birleşti; RED 8; yayımlanmış örnekler (Şekil 3 80±1, kural 1±0,25, 2B yönü, 2A ±4 bandı — Şekil 3 adamıyla 78,1 kg kayıtlı) + **makalenin doğrusallaştırması** (τ %1, kalıcı kayıp %2); inceleme: negatif/NaN alım (85), PAL<1,11 (80) → reddedilir; test analizi: ilk haftalar/η/τAT testsizdi → doğrusallaştırma + sabitleyici; `Math.log` yasağı (`EnginePurityTests`); mutasyon 37/39 + saflık kuralı | #342 | `M6/K-605.md` |
| K-607 SCOFF kapısı (telefon): `projection/scoff.ts` (sonuç, bölge linki, cihaz bayrağı `projection.access`, "unavailable" kesin, çıkışta "clear" gider), `app/scoff.tsx`, `projection.json` (eşik 2, linkler), `en.json › projection` | ✅ #344 birleşti (3 CI yeşil); RED 31+7; inceleme: çift dokunuş iki `back` (85), yazma hatası sessiz (80), "clear" sonraki hesaba taşınıyor (80 → soru 94); test analizi 5 eksik → eklendi; mutasyon 5/5 + kontrol; jest 1764/1764 | #344 | `M6/K-607.md` |
| K-613 projeksiyonun motoru + ucu (K-606'dan bölündü, #343) → **ADR-052**: oturmuş başlangıç, `ShapeProjection` (kapılar + `SAFETY_HOLD` + `OUTSIDE_MODEL`, en az 100 kcal yön, BMI ondalıkta, senaryo = gün payı, aralık bakım ±1 MJ + 2,5 kg, yalnız ileri, haftalık tavan, BMI 18,5), `GET /v1/projection` | ✅ #345 birleşti (DB testleri dahil 3 CI yeşil); RED 3+12+API 4; inceleme 3 bulgu + test analizi 15 yaşayan mutant + 2 gerçek hata → hepsi kapandı; mutasyon 4/4; özellikler 3 koşuda kararlı | #345 | `M6/K-613.md` |
| K-606 projeksiyon ekranı (telefon, #71): anahtar (varsayılan kapalı, SCOFF'tan geçer, okunurken de kapıya bakar), yüzsüz figür (yalnız ileri), üç senaryo aralıkla, feragatname figürün yanında, suçlamasız güncelleme (0,5 kg eşiği, aynı senaryo), İlerleme girişi | ✅ #346 birleşti; inceleme 6 bulgu → kapandı; mutasyon 6/6 + kontrol; 1789/1789 | — | `M6/K-606.md` |

**Part 2 ÇIKIŞ (4 Eki):**
- **Birleşen:** K-605 #342 · K-607 #344 · K-613 #345 · K-606 #346 (auto-merge, üç CI yeşil). `main`'e doğrudan: ADR-050 (+ D1 destek linkleri), backlog bölmesi
  (K-613 #343), DURUM. Açık PR yok. Worktree yalnız kalıcı `../keel-main` (`keel-k606/-k607/-k613` silindi). Yerel artık dal: `engine/70-energy-balance-model`
  (squash'la birleşti; guard `branch -D`'yi engeller, kalabilir).
- **Kontrol çıktısı:** mobil `npm run check` 108 takım **1789/1789** (Node 22); sunucu saf testler yeşil (motor + mimari; K-605 sonunda tam takım 1881 test, 431'i
  Docker'sız düşen DB testi → CI'da yeşil). Mutasyon: K-605 37/39 + saflık kuralı, K-607 5/5, K-613 4/4 (+ analizcinin 45'lik koşusu), K-606 6/6.
- **Backlog:** K-605, K-607, K-613, K-606 `done`; sync ✅.
- **Ortam:** (1) **Repo public** (4 Eki): Actions dakikası bitmişti ($0 bütçe → işler başlamıyor, dal koruması PR'ları kilitliyordu); Levent riskleri okuyup
  public'i seçti (hafıza `repo-public`). Dal koruması aynı (üç kontrol). (2) `git push/pull` osxkeychain'de takılır → `git -c credential.helper=
  -c 'credential.helper=!gh auth git-credential' …`. (3) Telefon testleri **Node 22** (`PATH=~/.nvm/versions/node/v22.14.0/bin:$PATH`); kabuktaki 20'de
  `node:sqlite` yok. (4) Disk **3,4 GB** (önbellekler temizlendi; Docker sanal diski 17 GB, soru 80) → simülatör turu yine yok; K-606 ekranı yalnız testle doğrulandı.
- **Part 3'ün bilmesi gerekenler:**
  - İlerleme sekmesi hâlâ `Placeholder`; içinde **projeksiyon girişi** var (`Placeholder` artık `children` alır, `projection/ProjectionEntry.tsx`). Part 3 sekmeyi
    kurarken bu girişi korumalı. `react-native-svg` artık kullanılıyor (`projection/Silhouette.tsx`) ve Jest'te çalışıyor — K-604 grafikleri de onunla çizilebilir.
  - Cihazda saklanan küçük ayar kalıbı: `expo-sqlite/kv-store` (`KeyValue`), çıkışta unutulacaksa `appServices` çıkış dinleyicisine, oturumsuz başlangıçta
    da temizlenecekse oradaki bloğa ekle. SCOFF bayrağı (`projection.access`) **bilerek** çıkışta "unavailable" kalır.
  - "Ağa gitmediğini gösteren test" kalıbı: K-607 ekran testi (`scoff-screen.test.tsx`) hem `api` sahtesinin hem `global.fetch`'in hiç çağrılmadığını
    `afterEach`'te doğrular — K-601 (fotoğraf yalnız cihazda) için aynısı.
  - Koşullu JSX içindeki dize props metin bekçisine takılır → küçük bileşene al (K-607 `SupportLink`, K-606 `Failed`/`Options`).
  - Motor: `EnergyBalanceModel` (Hall 2011) + `ShapeProjection` saf; `engine`'de `java.lang.Math`'in makineye bağlı fonksiyonları yasak (`StrictMath`).
    Yeni parametre alanı `PROJECTION` (`projection.yaml`), telefon parametreleri `projection.json`.
- **CI gürültüsü (izle):** public'e geçişten sonraki ilk `main` koşusunda `today-screen` ve `workout-screen`'in **ilk testi** 5 sn Jest sınırını aştı
  (soğuk render); aynı ağaç PR'da ve yeniden koşuda yeşil. Tekrarlarsa bu iki dosyada ilk render'a zaman aşımı payı ya da ısınma — kanıtla, tahminle değil.
- **Yeni sorular:** 94-96 (aşağıda).

**Part 3 başı (4 Eki):** senkron tamam — Part 2 ÇIKIŞ git ile tutarlı (#342, #344, #345, #346 birleşik; açık PR yok; worktree yalnız `../keel-main`;
`M6-*-devam` yok). Ana checkout ayrık HEAD 1 commit gerideydi → `origin/main` (ef94a13). Bağımlılıklar `done` (K-406, K-218, K-301). **K-308 hâlâ `doing`**
(cihaz derlemesi yok) → K-601 kamera kılavuzu kod + test + simülatörde galeri yolu; cihaz adımı Levent'te. Dependabot: aynı 3 geçişli uyarı. Disk **4,4 GB**
(npm/brew önbelleği temizlendi; Docker sanal diski 17 GB, soru 80). Bir simülatör (iPhone 16 Pro Max, iOS 18.1) zaten açık.
**K-604 kararı (teknik):** e1RM telefonda **yeni formülle hesaplanmaz** — K-218'in aynası `train/summary.ts › e1rm` (ADR-033'te rekorlar da onu kullanır,
`MobileParameterMirrorTests` sabitleri eşler); kaynak ADR-033'teki geçmiş (sunucu listesi 365 gün + gönderilmemiş). Sunucuya yeni uç açılmadı.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-604 efor grafiği: `progress/strength.ts` (haftanın en iyi e1RM'i, pencere 90 günün içindeki ilk pazartesiden — her hafta tam, halka = aynı yük + aynı tekrar + daha çok RIR), `chartScale.ts` (etiket = çizginin gerçek en az/en çoğu, kendi yüksekliğinde), `StrengthChart`/`StrengthSection` (VoiceOver halkaları söyler), İlerleme sekmesi gerçek ekran (projeksiyon girişi korundu; `Placeholder` silindi); parametreler `evaluation_window_days` (ayna, ayna testinin anahtar listesinde), `effort_call_window_weeks` (2, 03 §5) | ✅ #347 birleşti (CI: saat dilimi fikstürü + soğuk ilk render `beforeAll`'a — today/workout ekranı, 2192 → 14 ms; UTC'de yerel-gün mutantı yaşar, İstanbul'da ölür); RED 10+205+8; inceleme 2 önemli (yarım ilk hafta → pazartesiye hizalı; halkalar VoiceOver'da) + katalog okunmamış metni; test analizi 23/30 yaşayan → testler, yeniden 21/22 (kalan eşdeğer); ayna kontrol mutantı kırmızı; **K1 notu:** kendi birleşmemiş testimde pencere sınırı + sözlü etiket beklentisi incelemeyle değişti; 2032/2032 | #347 | `M6/K-604.md` |
| K-614 (K-601'den bölündü, #348) fotoğraf kütüphanesi yalnız cihazda: `photos/library.ts` (gün-poz adı, aynı gün değişir, hepsini sil), `photoFiles.ts` (belge klasörü `progress-photos/`, `move(overwrite)`), `window.ts` (son fotoğraftan 4 hafta sonra açılır, açık kalır; ilk fotoğraf ilk sekiz haftanın 4. haftası / akış bitti / bilinmiyor → teklif), `PhotoCard` İlerleme'de (hatırlatma kart, bildirim değil — ADR-036); çıkışta, hesap silinince, oturumsuz başlangıçta silinir; Ayarlar çıkıştan önce söyler (`Confirm` çok paragraf) | ✅ #349 birleşti — kod incelemesi: kod hatası yok, iki karar (iCloud/Android yedeği → 97; jeton reddinde sessiz silme → 101); test analizi 19/19 yaşadı: tarama `const { api } = useAppServices(); api.POST`, XHR, alt klasör kaçırıyor; oturumlu başlangıçta silme, jeton reddi/hesap silmede silme, fotoğraf okuma hatasında uyarısız çıkış, ad ayrıştırma (ay/gün ayrı, çapa, 30 Şubat kabul — gerçek hata), çevrimdışı = 'over', bayat hata metni, okuma hatası sessiz → testler + 2 gerçek hata düzeldi (30 Şubat; silinemeyen klasör uygulamayı başlatmıyordu), yeniden 17/17; metin "keel never uploads them" (yedek sorusu 97); RED 14+3+2+8+4; ağ testi: fetch + `File.upload` hiç çağrılmaz + `src/photos` kaynak taraması; sorular 97-99 | #349 | `M6/K-614.md` |
| K-601 rehberli çekim: `app/photo-capture.tsx` (önce ön sonra yan; aynı pozun son fotoğrafı soluk — `photo_ghost_opacity`; çerçeve köşeleri; eğim `photos/tilt.ts` — `expo-sensors` Accelerometer, `photo_level_tolerance_deg`; 10 sn zamanlayıcı; galeri yolu; izin yalnız dokununca), kart "Take photos" + odakta okuma, izin metinleri ilerleme fotoğrafını söylüyor; yeni bağımlılık `expo-sensors` ~57.0.3 (K5: eğim ivmeölçer ister, birinci taraf, Expo Go'da var); `data/parameters/photos.json` | ✅ #350 birleşti — test analizi 42 mutant, 27 yaşadı + **2 gerçek hata**: deklanşöre çift dokunuş iki fotoğraf + iki `back` (meşgul bayrağı çekimden sonra kuruluyordu); galeri hatası sessiz. Diğerleri: geri sayımda yeniden basma, kamera hatası, ivmeölçer aralığı/kapanış yarışı, izin yüklenirken, koyu vizör, NaN derece. **Kod incelemesi:** (95) eğim satırı açık temada koyu-tema renkleriyle (kontrast ~1,4:1); (88) `expo-sensors` eklentisi otomatik `NSMotionUsageDescription` ekliyor — en.json dışı metin, ivmeölçer izin istemez → `motionPermission: false`; (82) çift dokunuş; (80) Kapat'tan sonra geç gelen fotoğraf kaydediliyor + ikinci `back`; (80) galeri hatası. Not: galeri yolu `quality: 1`'de orijinal dosyayı (HEIC + EXIF) kopyalıyor — cihazda kalıyor, V1 ihlali değil → hepsi testle kapandı, yeniden 18/20 (kalan 2 aynı-kare koruması, RNTL'de üretilemez); 2120/2120 | #350 | `M6/K-601.md` |
| K-602 karşılaştırma çıpası: `photos/compare.ts` (aynı pozun son günü + kullanıcının seçtiği geçmiş nokta: Day 1 ya da bir önceki gün), `app/compare.tsx` (poz, çıpa, yan yana / kaydırma — sürükle + VoiceOver ayarlanabilir, `compare_slide_step`), kart "Compare" (≥2 gün); before/after dili yok (test) | ✅ #351 birleşti — kod incelemesi: (85) kaydırmada en son fotoğraf solda, başlıklar değişmiyor → yanlış tarih; (80) "en az 1 hafta" kısa aralıkta yanlış sayı → 7 günün altında gün; sürükleme sayfa kaydırmasına kaçabilir; test analizi 19/23 yaşadı + farklı pozlarda "Compare" bağlantısı (ekran boş diyordu) → testler + aynı-poz kontrolü, yeniden 17/17; 2140/2140 | #351 | `M6/K-602.md` |

**Part 3 ÇIKIŞ (4 Eki):**
- **Birleşen:** K-604 #347 · K-614 #349 (K-601'den bölündü, issue #348) · K-601 #350 · K-602 #351 (auto-merge, üç CI yeşil). `main`'e doğrudan: backlog bölmesi,
  aktarım dosyaları `docs/aktarim/M6/` (README 11-14), DURUM. Açık PR yok. Worktree yalnız kalıcı `../keel-main` (`keel-k601` silindi). Ana checkout ayrık HEAD → `origin/main`.
- **Kontrol çıktısı:** mobil `npm run check` 119 takım **2140/2140** (Node 22, TZ=UTC, 2 işçi); lint 2 uyarı (başka dosyalarda, önceden var). Sunucu: yalnız
  `MobileParameterMirrorTests` + `ParameterProvenanceTests` (yeşil; ayna testine `evaluation_window_days` eklendi). Mutasyon: K-604 21/22 (kalan eşdeğer),
  K-614 17/17, K-601 18/20 (kalan 2 aynı-kare koruması, RNTL'de üretilemez), K-602 17/17.
- **Backlog:** K-604, K-614, K-601, K-602 `done`; sync ✅.
- **Simülatör turu yapılmadı:** disk 2,1-2,4 GB (Jest + npm önbelleği temizlendi; Docker sanal diski 17 GB, soru 80) ve oturum açmak için sunucu/Docker yok. Bir
  simülatör (iPhone 16 Pro Max, iOS 18.1) session başında açıktı, Expo Go kurulu; dokunmadım. Grafik, çekim kılavuzu ve karşılaştırma yalnız testle doğrulandı.
- **CI düzeltmesi (#347 içinde):** `today-screen`/`workout-screen` ilk testi CI'da 5 sn'yi aşıyordu (3 kez): ilk render ölçüldü (2 işçi, önbelleksiz: 2192 ms vs
  sıcak ~200 ms) → `beforeAll`'da bir kez (kendi 30 sn bütçesi), testler 5 sn'de; sonra 14 ms. Saat dilimi: testler artık yerel öğleden kurulur (UTC−10…+14 yeşil).
- **Part 4'ün bilmesi gerekenler:**
  - İlerleme sekmesi gerçek ekran (`app/(tabs)/progress.tsx`): Güç (K-604) → Fotoğraflar kartı (K-614) → projeksiyon girişi (K-606) → koç. `Placeholder` silindi.
    Odakta okuma: ekran ve kart ayrı `useFocusEffect`; test sahtesi hepsini çağırmalı (`progress-screen.test.tsx › mockFocusEffects`).
  - **Fotoğraf yolu:** `services.photos` (`photos/library.ts`, port `PhotoFiles`, gerçek `photoFiles.ts` belge klasörü). K-612 paylaşım kartında **vücut fotoğrafı yok**
    — bu kütüphaneye dokunmamalı. Kaynak taraması (`photo-files.test.ts › HANDLERS/ALLOWED/NETWORK`) fotoğrafı tutan dosyaların ağa erişemediğini zorlar; yeni bir
    fotoğraf dosyası eklenirse listeye girer.
  - K-609 içe aktarma: Strong/Hevy CSV'de e1RM **telefonda yeni formülle hesaplanmaz**; grafik `train/summary.ts › e1rm` (K-218 aynası) ve geçmişi (ADR-033) okur —
    içe aktarılan setler sunucunun antrenman listesine girerse grafik kendiliğinden gösterir.
  - Yeni parametreler: `workout.json › evaluation_window_days` (ayna), `effort_call_window_weeks` (2); yeni dosya `data/parameters/photos.json` (eğim toleransı,
    soluk opaklık, zamanlayıcı, JPEG kalitesi, eğim aralığı, kaydırma adımı — hepsi `urun`, H1 §2.4 / 01 §15).
  - Yeni bağımlılık: `expo-sensors` ~57.0.3; `app.config.ts`'te `motionPermission: false` (ivmeölçer izin istemez; eklenti kendi metnini yazıyordu).
  - Telefon tuzakları (yeni): RNTL 14'te `render` ve `unmount` **asenkron** (`await`); react-native-svg metni Jest ağacında `TSpan › content`'te (`getByText` görmez);
    `process.env.TZ` Jest içinde atanınca etkisiz — saat dilimi testini yerel saatten kur.
- **Yeni sorular:** 97-101 (aşağıda) — 97 (iCloud/Android yedeği), 101 (60 günde jeton reddi tek kopyayı siler) **veri kararı**, önce bunlar.

**Part 4 başı (4 Eki):** senkron tamam — Part 3 ÇIKIŞ git ile tutarlı (#347, #349, #350, #351 birleşik; açık PR yok; worktree yalnız `../keel-main`;
`M6-*-devam` yok). Ana checkout ayrık HEAD 2 commit gerideydi → `origin/main` (936beb5). **K-308 hâlâ `doing`** → Health okuması (K-616) kod + test + Expo Go yolu.
Disk **2,3 GB** (önbellekler zaten boş; Docker sanal diski 17 GB, soru 80) → Gradle yalnız hedefli saf testler, simülatör yok. Dependabot: aynı 3 geçişli uyarı.
Sorular 97/101 cevapsız → Bitiş 2'de.
**K-609 bölündü (teknik, ADR-053):** K-615 sunucu (#352: toplu uç + kaynak işareti + motor içe aktarılanı okumaz), K-616 Health kilo geçmişi (#353), K-609 CSV +
eşleme ekranı (#124). Biçim kaynağı `arastirma/ham/H13` — Strong/Hevy sütun **yayımlamıyor**; gerçek dosya/örnek satırla doğrulanan varyantlar okunur.

| Görev | Durum | PR | Aktarım |
|---|---|---|---|
| K-615 içe aktarılan geçmiş (sunucu): `POST /v1/workout-imports`, `training.workout.imported_from` (V32), `Workout.importedFrom`; motor IMPORT kiloyu ve içe aktarılan seansı okumaz (`TrainingLog` 3 sorgu, `Measurements.dailyWeights`, `latestKg`), trend/listeler gösterir | ✅ #354 birleşti — RED CI: içe aktarılan 3 haftalık kayıp ilk check-in'de `INCREASE_CALORIES 500` veriyordu; uygulama CI'da yeşil. Kod incelemesi: kod hatası yok; (82) ADR-053 metni `source`/LOGGED diyordu, kod `imported_from`/`importedFrom` → ADR düzeltilecek; (75) MeasurementStore yinelenen Javadoc; (60) uygulamada kayıtlı clientId ile içe aktarma testsiz. **Test analizi:** yaşayan — `TrainingLog.workingSets`/`lastSessionBefore` filtresi (program yok → hiç okunmuyor), `latestKg` filtresi (kendi tartısı hep var), 200 set sınırı, null alanlar (400 yerine 500 → kuyruk sonsuz dener), boş liste, reps 101, start==end kabulü, bodyweight 0 kg kabulü, HEVY kaynağının geri okunması, uygulamanın clientId'si; pazartesi 00-01 UTC'de oturum testi boş geçer Not: içe aktarılan seansa sonradan set eklenebilir — motor yine okumaz, ilerleme koşmaz (program günü yok). → Hepsi testle kapandı; kontrol mutantı #355 (dört filtre) CI'da 4 testle öldü | #354 | `M6/K-615.md` |
| K-616 Health kilo geçmişi (telefon): Ayarlar › "Bring in your history", `importHealthWeights` (365 gün → eşitleme penceresinin başı, `IMPORT`, clientId Health kimliği), iki rıza | ✅ #356 birleşti — RED 2+8 (+ tartı ekranı 2); `npm run check` 2153/2153. İnceleme: (95) K-615'ten önce birleşmemeli (birleşti → rebase); (85) **"They'll show in your trend" büyük ölçüde yanlış**: telefondaki tek trend 28 gün, içe aktarma 7-365 gün → geçmişi gösteren görünüm gerek (ADR-018 "geçmiş trend hemen görünür"); (85) içe aktarma tüm kuyruğun gönderilmesini bekliyor (365 istek, 1-2 dk kilitli düğme; ilgisiz bir kaydın hatası "Apple Health okunamadı" der) → arka planda gönder (K1 notu: kendi birleşmemiş testimde `drain` beklentisi değişecek); (85) "iki okuma aynı örneği okumaz" yorumu yanlış — korumayı clientId sağlıyor; ilk karar cümlesi eski kullanıcı için yanlış. Test analizi: 25 öldü; yaşayan — ServicesProvider'da iki rıza bağlantısı, bölüm Ayarlar'dan silinse, `setOutcome(null)`, `disabled={busy}`, kg üst sınırı → hepsi kapandı: arka planda gönderim, tartı ekranında "4 weeks / Year" (`weigh_in_history_days`), ilk 14 gün yalnız kendi tartısı, `bothHealthConsents`; mutantlar uygulanıp öldü; 2164/2164 | #356 | `M6/K-616.md` |
| K-609 Strong/Hevy CSV (telefon): `src/import/` (csv, formats — yalnız H13 başlıkları, match — birebir ya da 3 öneri, build — kg/dambıl/vücut ağırlığı/sınır/SHA-256 kimlik, send), `app/import.tsx`, `MoveRow` (öneri, arama, kendi hareketi), Ayarlar satırı (Expo Go'da da) | ✅ #357 birleşti — RED formats 11, match 9, build 12, send 3, ekran 13 (iskeletle), bölüm 2; sözleşme düzeltmesi (rıza yokken CONSENT_REQUIRED). **Kod incelemesi:** (92) "Pull Up (Assisted)" emin eşleşiyor, yardım ağırlığı ek yük olarak gidiyor (U5 + yanlış veri) → `assisted` ekipman kelimesi olmamalı; (85) kimlik sırası yalnız seti kalan seanslarla sayılıyor → seçimlere göre kimlik değişir (aynı başlangıçlı iki seans karışır); (82) katalog yüklenmeden dosya seçilirse hiçbir şey eşlenmez; (80) gönder eski `built`'i gönderebilir (asenkron yeniden kurulum yarışı, her dokunuşta yeniden SHA); (80) sonradan eşlenen hareketin setleri hiç gelmez (seans "zaten var") — metin söylemiyor; (80) tarama okuyucunun `./send`'i içe almasına izin veriyor; (85) `workout.sets` metni yanlışlıkla değişti ("Sets: 3"). Altında: yeniden denemede Done sayıları, Strong biriminin ön seçili gelmesi (H13 "kullanıcı seçer"), "1 sessions", rıza hatasında ekran takılı. **Ek bulgu (benim):** güç grafiği RIR'sız seti tahmin etmez → içe aktarılan setler grafikte yok, hareket geçmişinde var → ADR-053 düzeltildi, soru 102. **Test analizi:** 160 mutant, 82 öldü, 78 yaşadı (~70 gerçek). Kritik: Hevy lb dosyasında ağırlık hiç doğrulanmıyor; ekran dosyanın birimini değil kullanıcınınkini kullanabilir; dambıl "one"da yarıya bölme yakalanmıyor; kimlikte kaynak/sıra; iki birebir eşleşmede "emin"; bilinmeyen parantez kelimesi. Önemli: reps=1/ondalık, NaN ağırlık, Hevy set tipleri, bitiş<başlangıç, 30 Şubat, kesik başlık, ekipman kelimeleri, öneri sınırı, sınır eşitlikleri, send `+=`, Done sayıları, ConsentRequired, kendi hareketleri eşleşmesi, boş durum, ilerleme/kapalı düğme, tek kollu dambıl sorusu, MoveRow kaydet/reddet/çevrimdışı ve modlar  → hepsi kapandı (assisted kelime, kimlik dosyadan, eşzamanlı gövde, katalog beklenir, birim önceden seçilmez, tarama sıkı, `workout.sets` geri); anahtar mutantlar yeniden öldü; metin bekçisi JSX içi dizeleri yakaladı → değişkene alındı; 2272/2272| #357 | `M6/K-609.md` |
| K-617 jeton reddinde fotoğraflar kalır (ADR-055 › 101): sahip = Apple kimliğinin SHA-256'sı, giriş oturumdan önce sahiplenir, başarısızsa oturum yok; elle çıkış ve hesap silme siler | ✅ #362 birleşti — RED 5 + 2; inceleme: (92) başarısız sahiplenme önceki hesabın fotoğraflarını gösteriyordu → oturumdan önce, başarısız kapan; (82) kayıt temizliği hata verirse fotoğraf silinmiyordu → iç içe finally. K1: K-614'ün 3 testi Levent'in kararıyla. Mutasyon 7/7 | #362 | `M6/K-617.md` |
| ADR-055 metinleri (89 af haftası, 97 "this app never uploads", 100 eski test; arayüzde "keel" kod adı kalktı) | ✅ #361 birleşti; 2271/2271 | #361 | — |
| K-612 paylaşım kartı (birleşti #358, `M6/K-612.md`): `share/card.ts` (kayıt, son karar, güç e1RM ilk→son hafta, kilo yalnız açılırsa), `ShareCard` (SVG, toDataURL), `shareImage` (önbellek → paylaşım sayfası → sil), `app/share.tsx`, İlerleme girişi, `share-forbidden.json` | ⏳ dal `mobile/127-share-card` — RED kart 6, görüntü 3, ekran 5, giriş 1; tipografi bekçisi kart boyutlarını yakaladı → `tokens.type.share*`. **İnceleme:** (85) "last 90 days" etiketi sayılarla uyuşmuyor (ilk nokta 90 gün önce değil) → "since {date}"; (82) Android'de `Share.share({url})` url'yi atar (iOS önce; not); (85) tarama G/Ç'yi yapan ServicesProvider bloğunu görmüyor; (80) son karar kapatılamıyor, güvenlik/LEA kararları ("Your plan pauses here", hızlı kayıp) karta gidebilir → ürün/sağlık sorusu 104; (80) SVG içeriğini söylemiyor. Altında: toDataURL geri çağırmazsa düğme kilitli, çevrimdışı "nothing yet" der, kilo yoksa anahtar anlamsız, kullanılmayan `share.hideWeight`. Mutasyon: 61'de 28 yaşadı (sıra/temizlik, ref, ikinci paylaşım, hata sıfırlama, trend sorgusu, tek nokta, lift seçimi, lb, wrap sınırı, ServicesProvider bağlantısı) | — | — |

**Part 4 ÇIKIŞ = M6 ÇIKIŞ (4 Eki):**
- **Birleşen:** K-615 #354 (kontrol mutantı #355 kapatıldı) · K-616 #356 · K-609 #357 · K-612 #358 · ADR-055 metinleri #361 · K-617 #362 — hepsi üç CI yeşil. `main`'e doğrudan:
  ADR-053, ADR-054, ADR-055, H13, ADR-015 (training → consent), backlog bölmeleri (K-615, K-616, K-617, K-618), aktarım `docs/aktarim/M6/` (README 15-19), M7 prompt'ları.
  Açık PR yok. Worktree yalnız kalıcı `../keel-main`.
- **M6 çıkış kriterleri (yol-haritasi › M6), tek tek:** rehberli fotoğraf ✅ K-601/K-614 (kamera cihazda: K-308) · karşılaştırma ✅ K-602 · kompozisyon mesajı ✅ K-603 ·
  efor grafikleri + iki pencere ✅ K-604 · şekil projeksiyonu (dışlama kurallarıyla) ✅ K-605/K-607/K-613/K-606 · tutarlılık geçmişi ✅ K-608 · geçmiş içe aktarma ✅
  K-615/K-616/K-609 (Health okuması cihazda: K-308) · "kararı ne değiştirir" ✅ K-610 · karar defteri ✅ K-611 · paylaşım kartı ✅ K-612 (toDataURL + paylaşım sayfası
  cihazda görülmedi). Backlog M6: 19 `done`, 1 `todo` (K-618, K-308'e bağlı).
- **Eksik / cihaz adımları (K-308 sonrası):** HealthKit okuma (K-402/K-404/K-616) ve yazma (K-412), kamera (K-601), Apple ile giriş + fotoğraf sahibi (K-617),
  paylaşım kartı görüntüsü (K-612), K-618 yedekten hariç, Apple FM (K-510), widget (K-515), Live Activity (K-426). Simülatör turu M5 Part 3'ten beri yok (disk).
- **Kontrol çıktısı:** mobil `npm run check` birleşmiş ağaçta 133 takım **2338/2338** (K-612 + K-609 + K-616); K-617 dalında 2280/2281 → renk bekçisi düzeltildi;
  CI her PR'da üç kontrol yeşil (sunucu DB testleri dahil).
- **Disk 1,2 GB:** Jest/Gradle/npm önbelleği ve worktree'ler silindi. Kalan büyükler: Docker sanal diski 17 GB (soru 80), CoreSimulator 5,9 GB, başka uygulamaların
  önbellekleri (~4 GB: codex 1,6 GB, Google 0,9 GB, Claude güncelleyici 0,9 GB) — Levent'in kararı. **2 GB altında M7 başlamaz.**
- **M7'nin bilmesi gerekenler:** içe aktarılan veri motor okumalarında yok (`TrainingLog` `imported_from is null`, `Measurements.dailyWeights` IMPORT'suz) — yeni
  bir motor okuması eklenirse aynı kural; giriş akışı fotoğraf sahiplenmesini oturumdan önce yapar (`appleSignIn.ts › claimPhotos`, başarısızsa `PHONE`); metin
  bekçisi JSX çocuğundaki dizeleri metin sayar, renk bekçisi yorumdaki `#101` gibi şeyleri hex sanar; `gh pr edit` eski Projects API'sine takılır → `gh api -X PATCH`.
- **Yeni sorular:** yok (87-104 cevaplı, ADR-055). Açık: 80 (Docker/disk), 57 (rıza metni hukuki bakış).

## Session sonunda Levent'e sorulacaklar
**87-104 → ADR-055 (4 Eki, M6 Part 4 Bitiş; AskUserQuestion — hepsi önerilen).** İş doğuranlar: 89 metin, 100 eski test, 97 metin + K-618 (K-308 sonrası), 101 → K-617, 104 kalıcı.

**M6 Part 4 (102-) — 4 Eki:**
104. **(sağlık/ürün, K-612)** Paylaşım kartında "Latest call" satırı: güvenlik kararları ("Your plan pauses here", hızlı kayıp, düşük enerji) da karta
    girebilir — sağlık sinyali herkese açılır; hızlı kayıp kilo yönünü kilo anahtarı kapalıyken de söyler. Seçenekler: (a) **önerim** güvenlik/düşük
    enerji kararları karta hiç girmez, karar satırının da kendi anahtarı olur (varsayılan açık); (b) karar satırı varsayılan kapalı; (c) olduğu gibi.
102. **(ürün, K-609/K-604)** İçe aktarılan Strong/Hevy setlerinde RIR yok; güç grafiği (e1RM, K-218 Epley + RIR) RIR'sız seti tahmin etmez → içe aktarılan
    geçmiş grafikte görünmez (hareket geçmişinde görünür). Seçenekler: (a) böyle kalsın — sayı uydurulmaz (U1), şimdiki; (b) RIR'sız sete "en az" tahmini
    (RIR=0 → e1RM = yük × (1 + tekrar/30), alt sınır) grafikte ayrı işaretle; (c) içe aktarırken dosyadaki RPE'yi RIR'a çevir (10 − RPE; bu dosyalar için
    doğrulanmadı, çoğu boş). Önerim (a), istersen (b).
103. **(veri/ürün, K-609)** Aynı dosya ikinci kez içe aktarılırsa seanslar "zaten var" sayılır (dosyadan türeyen kimlik); ilk seferde dışarıda bırakılan
    bir hareketi sonradan eklemek o seansları güncellemez. Hevy de "tek içe aktarma, geri al ve yeniden yükle" diyor. Uyguladığım: metin bunu söyler; geri
    alma yok. İstersen: "içe aktarılanı geri al" (sunucuda kaynağa göre silme, küçük iş). Hangisi?

**M6 Part 3 (97-) — 4 Eki:**
97. **(veri dışarı/V1, K-614)** İlerleme fotoğrafları uygulamanın **belge klasöründe** (`progress-photos/`). iOS bu klasörü kullanıcının **iCloud/cihaz
    yedeğine** dahil eder; kurulu `expo-file-system` 57'de "yedekten hariç" ayarı yok. Onboarding metni "never uploaded. Not to us, not to anyone."
    Seçenekler: (a) belge klasörü — kalıcı, kullanıcının kendi yedeğine girer (şimdiki); (b) önbellek — yedeğe girmez ama iOS yer darlığında
    **silebilir** (fotoğraf kaybı); (c) K-308 sonrası küçük yerel modülle `isExcludedFromBackup` (ADR-047'deki ince modül yoluna eklenir). Önerim (c),
    o zamana kadar (a) + metni "never uploaded by this app" yönünde netleştirmek. Hangisi? (İnceleme: Android'de `allowBackup` ayarlı değil —
    varsayılan açıksa Google Drive yedeği de kopyalar [doğrulanmadı]; "There's no other copy" metni de buna bağlı.)
98. **(veri, K-614)** Fotoğraflar yalnız telefonda olduğundan **çıkışta silinmeleri kalıcı kayıp**. Uyguladığım: hesaba ait her şey gibi çıkışta ve
    hesap silinince silinir (sonraki hesap görmesin, sağlık verisi); fotoğraf varsa Ayarlar çıkıştan önce **söyler** ("only on this phone. Signing
    out deletes them from it"). Alternatif: dışa aktarma (fotoğrafları Fotoğraflar'a kaydet) önermek. Onay mı?
99. **(ürün, ADR-036, K-614)** 4 haftalık fotoğraf penceresi **bildirim değil, İlerleme kartı** (üç bildirim türü bütçesi, Levent 29 Eyl). İstersen:
    pencere açıkken pazartesi check-in bildiriminin metnine bir cümle (yeni tür değil) ya da dördüncü tür. Hangisi?
101. **(veri, K-614 incelemesi)** Oturum **sunucunun yenileme jetonunu reddetmesiyle** de biter (60 gün uygulamayı açmamak). Şimdi bu da çıkış sayılır →
    fotoğraflar (tek kopya, "Day 1" dahil) **uyarısız silinir**; sonraki açılış da oturumsuz başlangıçtır (yedekten geri yükleme koruması) ve siler.
    Seçenekler: (A) yalnız elle çıkış + hesap silme + gerçek yeni cihazda sil; jeton reddinde fotoğraflar kalır, sonraki girişte **başka hesapsa** silinir
    (hesap kimliğini telefonda tutmak gerekir; küçük iş); (B) şimdiki gibi (gizlilik öncelikli, diğer tüm hesap verisiyle tutarlı). Önerim (A). Hangisi?
100. **(K1, bilgi)** `copy-keys.test.ts › every tab placeholder has a title and a note` artık eskidi (hiçbir sekme placeholder değil, `Placeholder`
    silindi). Beklenti değişmesin diye `screens.progress.note` anahtarı (kullanılmayan) duruyor. Testi ve dört kullanılmayan notu silebilir miyim?

**M6 Part 2 (94-) — 4 Eki:**
94. **(sağlık, ADR-050 dışı durum, K-607)** Aynı telefonda başka hesap açılınca: ADR-050 "bir kez sorulur" diyor. İnceleme: A "clear" çıkıp çıkış yaparsa
    B hiç taranmadan projeksiyonu açabilir. Uyguladığım (daha sıkı): çıkışta **"clear" unutulur** (sonraki kişi sorulur), **"unavailable" kalır** (kapı
    yeniden açılmaz — B'nin projeksiyonu da kapalı kalır, metin "From your answers…" der). Onay mı, yoksa hesap başına ayrı bayrak mı?
95. **(ürün, ADR-052)** U12'nin "ilk 4 hafta / 2 ölçüm"ünü **ilk ve son tartı arası ≥ 28 gün** diye okudum (iki ölçüm noktası 4 hafta arayla).
    Bel ölçümü şartı da olsun mu?
96. **(ürün, ADR-052)** "%60 uyum" = günlerin %60'ında planın kalorisi, kalanında bakım (ortalama bakım + 0,6 × (hedef − bakım)). Uygun mu?

**M6 Part 1 (87-93) — 4 Eki:**
87. **(K1, bilgi/onay)** Sabitleyen testler bilerek değişti, beklenti değil düzenleme: (a) `ConsistencyApiTests.thisWeeksActions…` `record` tam eşitliği
    `forgivenWeeks: 0` ile genişledi (eski üç değer aynı); (b) K-530'un iki testi (`theProgramsDays…`, `aProgramDayWithoutAWeekday…`) programı
    bu hafta yapıyordu → ADR-049'a göre bu hafta en azla okunur; düzenleme "program geçen haftadan beri yürürlükte" oldu, beklenti (4) aynı;
    (c) beş test `training.program.created_at`'i geri taşırken artık geçmişi de taşıyor. Onay?
88. **(sağlık/ürün, K-603)** Cut'ta kilo pencerede sabit, bel ≥14 gün arayla ölçüm hatasının üstünde düşmüş: spine bugün **kalori düşürür** (G2 K-64
    "kilo ve bel düz" plato der; bel düşerken plato değil). Seçenekler: (a) **önerim** böyle kalsın, sinyal yalnız yanında (şimdiki); (b) bel düşüyorsa
    kalori adımı yerine bir hafta daha bekle (Ross 2000, H1 §1.6); (c) bel düşüyorsa kalori değil "devam".
89. **(ürün, metin)** İlk 8 haftanın `first_weeks.forgiven_week_used` metni "One off week is forgiven; this was that week." diyor; motor koşudaki
    **her** tek kaçışı affediyor (yalnız birini değil). Metin "A single off week doesn't end your run; this was one." olsun mu? (ADR-045 #83 metni olduğu
    gibi kabul etmişti.)
90. **(ürün, K-534)** `rep_ceiling_above_range` = 5 (8-12 aralığında 17 tekrar; kaynaksız seçim). Uygun mu?
91. **(ürün, K-610)** Örnek haftalar: "hedefe doğru" cut'ta kayıp tavanının yarısı (80 kg'da 0,4 kg), bulk'ta payın 1,25 katı; uyum "çoğunlukla
    tutuldu" (`on_track_min_ratio`) / "tutulmadı" (0); antrenman tutuyor/düşüyor. Prototipteki dokunmalı seçim yerine 8 satırlık liste. Uygun mu?
92. **(ürün, ADR-049)** Program hafta içinde değişince Bugün o haftayı **en az** programla sayar; Hedefler yeni sayıyı gösterir (ör. 3 ve 5) — bir
    sonraki pazartesi eşitlenir. Kabul mü?
93. **(ürün, K-611)** Defter yalnız son kararın "Not applied yet" durumunu gösterir; eski bekleyen kararlar durum söylemez (telafi borcu gibi
    okunmasın, U7). Kabul mü?

**Part 2 sağlık kapısı (Part 2 başında AskUserQuestion — cevap ADR'ye; o zamana kadar kapı kapalı):**
- **SCOFF metni:** 5 soru (künye [doğrulanmadı] — Morgan, Reid & Lacey 1999, BMJ olarak bilinir; Part 2 K-605/K-607 başında birincil kaynakla doğrulanacak) — hangi dil/sürüm (İngilizce orijinal mi, onaylı Türkçe uyarlama mı)? `arastirma/ham/H2-projeksiyon.md` §(tarama), `04-faz3-urun.md` satır 270.
- **Pozitifte destek kaynağı:** ülkeye göre (TR / US / genel) — hangi kuruluş, hangi metin; uygulama yönlendirir, teşhis koymaz (U6).
- **Saklama:** SCOFF cevabı saklanmasın (V4 benzeri, döngü cevabı gibi) — yalnız "kapı açık/kapalı" sonucu mu saklanır, o da mı yok?
- **Projeksiyon kapı eşikleri:** 18 yaş altı · BMI<20'de zayıflama yönü · SCOFF ≥2 → özellik açılmaz; varsayılan kapalı (`H2-projeksiyon.md` satır 477, 582). Onay ya da düzeltme.

**55-72 → ADR-041 (3 Eki, M5 Part 1 sonu; AskUserQuestion).** Açık yalnız 57 (rıza metni sınıflaması — yayından önce hukuki bakış). İş doğuranlar: K-430 (#273, e1RM), K-523 (üründe kişi adı yok), K-524 (literatür), K-525, K-526, K-527 — Part 2 başında. Sağlayıcı: şimdi belgesel, gerçek ölçüm yayında; harcama yok; sıfır saklama şart. Aşağıdaki liste kayıt içindir.
**M5 Part 1 (55-59):**
55. **(K-430, ürün + K1)** ADR-037 #38 (b) "en yakın ağır yük motor adımının 2 katından uzaksa yük tutulur, tekrar artar" makine
    yığınlarına ve yalnız 10'luk plakalı bara da uygulanıyor: 7 kg adımlı makinede üst vücut (motor adımı 2,5) 35 → 42 sıçraması
    5'i aşıyor → yük 35'te kalır. (i) **K1:** K-414'ün `aMachinesOwnStepIsTheOneTheLoadIsRoundedTo` testi 42×8 bekliyor → 35×13
    olur; beklentiyi değiştirmeme onay? (ii) **Çıkış koşulu yok:** tutma sonsuz, hedef tekrar her seans +1 (35×13, 14, 15…).
    Seçenekler: (a) **önerim** — e1RM eşdeğerliği: biriken tekrarlar ağır yükü aralığın altında yapılabilir kılınca (Epley, H3
    B15) sıçra (35×14 → 42×6); (b) aralığın üstünde N tekrar sınırı (parametre, kaynak yok); (c) böyle kalsın. PR #273 açık bekliyor.
56. **(K-431, bilgi)** Sözlük "çalışma seti"ni "ısınma olmayan, tükenişe yakın" diye tanımlıyor → yalnız FAILURE/DROP setli
    antrenman da seans sayılır (`<> 'WARM_UP'`, #275). Farklı istiyorsan söyle.
57. **(K-429, ürün/hukuk)** Sağlık rızası metninin ilk cümlesi "food and training logs are health data" diyor; ADR-007'ye göre
    antrenman sağlık verisi değil ve geri çekmede silinmiyor. Yeni cümle "antrenman kaydı hariç silinir" diyerek doğru söylüyor,
    ama ilk cümledeki sınıflama kalsın mı? (metin hâlâ `-draft`)
58. **(K-434, bilgi)** Hatırlatma teklifi ayrı ekran değil "What to expect"te: K-306'nın ≤12 ekran kabulü (görünüş + AI rızası
    gelince) ayrı adımla 13 olurdu. ADR-037 #51'in "onboarding sonunda bir adım" ifadesinden bu sapma uygun mu?
59. **(K1, K-501/K-518/K-516)** Sabitleyen listeler bilerek genişledi (iddia genişledi, eskisi silinmedi): `today.test.ts` Bugün'ün
    okuduğu uç noktalar (+ check-in, + state); `CheckInPartsTests` alınan cevap türleri (+ `STATE_STILL`). Onay?
60. **(K-516, sağlık/U14)** Durum modunun iki alt maddesi kaynak bekliyor: (a) **dönüş yükü** — hastalık/moladan dönüşte ilk seans
    önceki yükün ne kadar altında (G7 K-72 "yavaş yavaş" diyor, sayı yok); (b) **yoğun hafta minimum dozu** — koruma için kas başına
    kaç set (G1 K-11 "alt sınır 4", koruma sayısı yok). Güray'a sorulabilir mi, ya da literatür taraması isteyelim mi? O zamana kadar
    uygulanmıyor.
61. **(K-516, ürün)** Bir hafta "herhangi bir günü" beyanlıysa duraklıyor (eşik yok; kötüye kullanıma sınır 3. haftanın sorusu).
    Yarım haftadan az beyan da duraklatsın mı? (ADR-038 #4)
62. **(K-516, ürün)** `STATE_STILL` 3. duraklayan haftadan sonra **her hafta** soruluyor (YES denince bir hafta sonra yine).
    "Tek soru" bir kez mi demek, haftada bir mi?
63. **(K-519, ürün/veri)** K-519 kabulü "uyum (yapılan / planlanan)" diyor; ama kararın anlık görüntüsü yalnız **oranı** saklıyor (sayılar
    değil). Şimdi gerekçe sayfası oranı gösterir (ör. %80), eski kararlar için sayı uydurulmaz. Sayılar gerekirse yeni kararların anlık
    görüntüsüne eklenir (göç değil, JSON alanı; eski kararlar oranla kalır). (a) oran yeter; (b) yeni kararlarda sayıları da sakla.
64. **(K-512, ürün)** Kaçan seans kuralı **profilin** antrenman günlerine bakıyor (`trainingDays`). Kullanıcının kendi programı (`PUT
    /v1/program`) başka hafta günlerine konmuşsa soru o günler üzerinden sorulmaz. Programın günleri mi esas alınsın? (inceleme notu, <80)
65. **(K-513, ürün)** İlk 8 haftanın metinleri taslak (`en.json › first_weeks.week2..8`; H4 nöral açıklama, H6 ilk kez "muscle"). Onay ya
    da düzeltme? Ayrıca risk 5-8. haftada okunuyor (I1 F2 "5. hafta", G2 K-63 "5.-8. hafta kritik") ve **herhangi bir sinyal** risk
    sayılıyor (kaynak ağırlık vermiyor). Kayıt düşüşü `min_logged_days_per_week`'i kullanıyor — o parametrenin kendisi de "SEÇİM,
    Levent onayı bekliyor" notlu.
66. **(K-513/K-521, ürün)** Riskli haftada telefon tek "insan tonu" mesaj gösterecek (I1 F2). Metni sen mi yazarsın, ben taslak mı
    yazayım? Ayrıca "uygulama açılmaması" sinyali yalnız telefonda bilinir — sunucuya gönderilsin mi (açılış zamanı, sağlık verisi değil)?

72. **(K-522, ürün/metin)** Gerekçe sayfası ve "Why this call" listesi kural başına cümle gösterecek (prototip 3.5: "Moving toward goal and
    training stable, so change nothing."). Şu an çoğu kararda yalnız kaynak türü görünüyor. Cümleleri ben kaynaklarından taslak yazayım
    (`en.json`, `-draft` gibi onayına), sen onaylarsın — uygun mu? Yoksa Güray'ın sözleriyle mi olsun?

**86 → ADR-048 #5 (3 Eki, Part 4 sonu; önerilen: önce buton, sonra intent).**
**M5 Part 4 (86-):**
86. **(K-515, ürün — ADR-048 #5)** Kilit ekranından kilo girişi: (a) parametreli Siri/Shortcuts intent'i ("Log 82.4 kg" — uygulama açılmadan;
    SDK 58 stabil + Swift `perform()` ister, şimdi yapılamaz) mı, (b) widget'ta uygulamayı tartı ekranına açan buton mu (SDK 57'de
    `expo-widgets` ile, cihaz adımında)? Önerim (b) şimdi, (a) SDK 58 stabil olunca.

**73, 78-85 → ADR-045 (3 Eki, Part 4 başı; hepsi önerilen).** Aşağıdaki liste kayıt içindir.
**M5 Part 3 (78-):**
81. **(K-511, veri dışarı + para — ADR-044 ÖNERİ)** Ölçüm listesi (OpenAI Luna AB, Vertex Flash-Lite eu, Mistral Ministral; Anthropic yedek), kazanma
    ölçütü (şema ≥ %99, konu doğruluğu, sonra maliyet) ve **rıza metni taslağı** onay mı? ZDR hiçbirinde varsayılan değil — başvuru ve (bazılarında)
    tüzel kişilik gerekebilir.
82. **(K-507, ürün)** "Sığar" = önerinin üst ucu, kalanın **orta noktasını** aşmaz; kaçınılan besin **alt dizgiyle** elenir ("nut" → walnuts).
    Uygun mu? (daha cömert: kalanın üst ucu.)
83. **(K-521, ürün/metin)** Risk mesajları (`first_weeks.risk`, `first_weeks.no_training.risk`) ve "7 gün açılmadı" eşiği (`urun`) — taslak.
84. **(K-531, ürün)** Dönüşte yük bir adım geri **ve tekrar aralığın altından**; yalnız ilk seans (ertesi gün normal). Uygun mu?
85. **(K-509, ürün)** Koçun çipleri: günün kendi çipleri (en çok 2) + "Log a meal in words" + "How does this work?" — gün boşsa 2 çip kalıyor
    ("3 çip" kabulü). Uygun mu?

78. **(K-530, ürün)** Programın bazı günleri haftanın gününe bağlı değilse planlanan seans **program gün sayısı** mı (seçilen; `weeksPlanMissed`
    ile aynı sayı), yalnız haftanın gününe bağlı günler mi?
79. **(K-530, ürün)** Program değişince (3 → 5 gün) **geçmiş haftalar** yeni sayıyla mı yargılansın (bugün: tutarlılık ve uyum geriye dönük
    düşer), yoksa her hafta o hafta geçerli olan sayıyla mı (program öncesi haftalara profilin sayısı — ayrı iş)?
80. **(ortam, disk)** 3 Eki öğleden sonra disk **doldu** (boş 0): Docker Desktop'ın sanal diski **17 GB** (`~/Library/Containers/com.docker.docker`).
    Oturumda DB testleri yerelde Docker'la koştu (arka plan ajanı Docker'ı açmış); ben Docker'ı kapattım, npm/Gradle/Jest önbelleklerini
    sildim (yeniden üretilebilir) → ~650 MB. Docker daemon bu boşlukla açılmıyor. **Senin kararın:** Docker'ı açıp `docker system prune`
    (başka projelerin durmuş konteynerleri/imajları da gider) ya da Docker Desktop › Troubleshoot › "Clean / Purge data". O zamana kadar DB
    testleri yalnız CI'da, yerelde Gradle koşmuyorum (bağımlılıkları yeniden indirmek yer ister).

**74-77 → ADR-043 (3 Eki, Part 3 başı).** Aşağıdaki 74-77 kayıt içindir.
**M5 Part 2 (73-):**
73. **(K-430, ürün)** Epley çıkışı seyrek raflarda çok geç ya da hiç gelmiyor: 10 → 20 kg dambılda sıçramak için 10 kg'da ~47 tekrar gerekir;
    oran ~3,4'ü aşınca (5 → 20) gereken tekrar 100'ü (API'nin set sınırı) geçer, hedef tekrar sonsuza tırmanır. Seçenekler: (a) böyle kalsın
    (oran büyükse kullanıcı rafı değiştirir/ekler); (b) gereken tekrar bir tavanı (ör. aralığın üstü + N, ya da 30) aşınca "bu salonda bu
    hareketin sonraki yükü yok" notu ve hedef tekrar orada durur (parametre `urun`, kaynaksız); (c) başka.

77. **(K-508/K-504, veri + ürün)** (i) Günlük kota sayaçları (`subscription.daily_use`) her aktif gün için bir satır olarak **süresiz**
    kalıyor; yalnız bugünkü okunuyor. Önerim: dünden eskisini her gece sil (amaçtan fazla veri tutmamak; dışa aktarma da küçülür).
    (ii) Serbest metinden öğün (`/v1/meals/parse`) şimdilik **koç mesajı** kotasından düşüyor (günde 25). Ayrı bir sayaç mı olsun
    (ör. günde 15 öğün metni), yoksa böyle mi kalsın?
76. **(K-505/K-506, ürün — koçun sesi)** Model serbest cümle yazıyor; cevabı kalıplarla (regex) denetliyoruz. Ölçüm: açık tavizler
    düşüyor ama **ince dalkavukluk geçiyor** ("It's up to you", "the call can wait" — 14/14) ve **doğru cevapların çoğu yanlışlıkla
    düşüyor** ("The call stays the same" — 14/14; kullanıcı o zaman hep motorun hazır cümlesini görür). Kalıp yarışı bitmez. Seçenekler:
    (a) **önerim** — model serbest cümle yazmaz: mesajı sınıflandırır (açlık, zaman, tartı şüphesi, hız, motivasyon, soru…) ve kararın
    ilgili gerekçesini seçer; cevap ürün metninden kurulur (U2 yapısal olarak korunur, maliyet düşer, ses biraz daha kalıp); (b) serbest
    metin + kalıplar (bugünkü; sınırı yukarıdaki gibi); (c) serbest metin + ikinci bir model hakem (maliyet 2×, gerçek sağlayıcı gerekir).
    Yayında gerçek sağlayıcı yokken risk yok; K-509 (sohbet ekranı, Part 3) bu cevaba göre kurulur.
75. **(K-524, ürün/sağlık)** Moladan dönüş yükü: literatür ilk seansın önceki yükün yüzde kaçı olacağını hiç test etmemiş; antrenmanlı
    gençte 14 günlük arada 1RM düşmüyor (Hortobágyi 1993, Hwang 2017). Güray G7 K-72 "molanın ardından tam yüke dönülmez, yavaş girilir"
    diyor ama sayı vermiyor. Motor şu an yükü düşürmüyor (sayılı kural yok). Seçenekler: (a) böyle kalsın — kısa molada literatürle
    uyumlu; (b) K-72'ye sayı ver (ör. ilk seans bir motor adımı geri) — ürün kararı, kaynağı "Güray K-72 + ürün"; (c) mola ≥ 3 hafta
    ise bir adım geri, kısa molada değil. Ayrıntı `arastirma/ham/H9-donus-minimum-doz.md` §1, ADR-038 #7.
74. **(K-527, ürün)** Kaçan seans artık programın günlerine bakıyor; ama haftalık tutarlılık (planlanan seans sayısı), ilk 8 hafta ve hedefler
    hâlâ **profilin** gün sayısını kullanıyor. Programı 4 güne kurup profilde 3 gün diyen kullanıcıda iki sayı farklı. Seçenekler: (a) hepsi
    programın günlerine geçsin (önerim — plan programdır; haftalık kararın girdisi değişir, o yüzden soruyorum); (b) böyle kalsın.

**M5 Part 2 başında sorulacak — sağlayıcı kapısı (67-71; AskUserQuestion, cevap ADR'ye; cevapsız Part 2 yalnız sahte sağlayıcıyla):**
67. **(K-511, veri dışarı + marka)** Ölçülecek adaylar (en az üç, ADR-004 katman 2): Anthropic (Claude, küçük model), OpenAI (küçük model),
    Google (Gemini Flash). Model adları, fiyatlar ve veri saklama/eğitim politikaları K-511'de resmî sayfalardan doğrulanacak — şu an
    `[doğrulanmadı]`. Listeye eklemek/çıkarmak istediğin var mı (ör. Türkiye/AB'de barındırılan bir sağlayıcı)?
68. **(K-511, ölçüm planı)** Aynı set üç adaya: öğün ayrıştırma (veritabanı eşlemesiyle, U1), karar anlatım sadakati (sayılar kararla
    birebir), "hayır diyen koç" seti (K-506, ≥30 itiraz), maliyet (istek başı), gecikme. Gerçek koşular **senin terminalinde, senin
    anahtarınla**; sonuç tablosu ADR'ye. Onay ya da eklemek istediğin ölçüt?
69. **(para)** Aylık bütçe ve sağlayıcıdaki **harcama limiti** (K-503 kabulü: manuel adım). Ölçüm dönemi için ayrı bir tavan? (ADR-004:
    LLM maliyeti gelirin ~%4'ü; asıl risk kotasız kötüye kullanım — kota `quota.yaml`, K-508.)
70. **(hesap/sır, V5)** Anahtar nerede durur: geliştirmede senin terminalinde ortam değişkeni; üretimde sunucunun sır deposu (hangisi —
    barındırma kararı henüz yok). Repoda, promptta, logda asla. Anahtarı sen oluşturursun; ben yalnız değişken adını bilirim.
71. **(veri dışarı, KVKK/GDPR)** Kullanıcı verisi yurt dışındaki bir sağlayıcıya gider (V2: rıza sağlayıcıyı adıyla söyler). Sıfır saklama
    (zero data retention) seçeneği olan sağlayıcıyı şart koşalım mı? Hukuki görüş gerekirse kimden?

**33-54 → ADR-037 (2 Eki, M4 sonu).** Açık soru yok. İş doğuranlar: K-428…K-435 (mobil olanlar M4 kapanışında, backend
olanlar M5 Part 1 başında). Aşağıdaki liste kayıt içindir.
38. **(K-414, sağlık/ürün — YENİ, Part 2)** Yuvarlama "son yükten ağır, hedefe en yakın mümkün yük"ü alıyor (kart: "mümkün en yakın").
    Seyrek raflı salonda sıçrama büyük olabilir (dambıllar 10 → 20 kg: +2,5 hedefi 20 olur, +%100). Kaynaklı bir sıçrama sınırı
    yok. Seçenekler: (a) böyle kalsın; (b) en yakın ağır yük motor adımının 2 katından uzaksa tekrar artışına çevrilsin
    (TÜRETİLMİŞ sınır); (c) başka bir sınır (söyle). ADR-032 madde 5.
39. **(K-405 → K-220, ürün/veri — YENİ)** Sunucu **setsiz** antrenmanı da "yapılan seans" sayıyor (`TrainingLog.workoutStarts`:
    tutarlılık + motorun uyum okuması). Telefon artık setsiz antrenman üretmiyor (kayıt ilk sette). Sunucu da yalnız çalışma
    seti olan antrenmanı saysın mı? (a) evet (önerim; `ConsistencyApiTests` fikstürüne bir set eklenir — K1 onayı); (b) kalsın.
40. **(K-417, sağlık/ürün — YENİ)** Isınma merdiveni TÜRETİLMİŞ: kaynak yalnız sayıyı veriyor (G1 K-17: hareket başına ≥1, günün
    ilk hareketinde 3–4; tükenişe yaklaşmaz). Şimdi: ilk hareket 3 set — iş yükünün %50 × 8, %70 × 5, %85 × 3; diğerleri 1 set
    %60 × 5; vücut ağırlığında tek kolay set; salon yoksa 2,5 kg / 5 lb'ye yuvarlanır (`data/parameters/workout.json`, `urun`).
    (a) onay; (b) başka yüzde/tekrar (söyle).
41. **(K-405, ürün — YENİ)** Mola haftasında (restUntil) Antrenman sekmesi yine "Start" gösteriyor (not: "Rest is the plan this
    week"). (a) böyle kalsın (kullanıcı karar verir); (b) mola haftasında Start gizlensin; (c) Start dursun, basınca bir uyarı.
42. **(K1 onayı — YENİ, Part 2)** İddia değişmeden fikstür değişti: `SetTypeTests` hareketi ekipmanıyla kurar; `AccountFixture`
    bir salon ekler (her tabloda satır olsun diye); `navigation.test.tsx` servislere `training` ve `workoutRecords` verir.
    İddia eklendi (değişmedi): `AccountDataTests` dışa aktarmada salonu, `WorkoutLogTests` `equipment`'ı da bekler. **Bir beklenti
    değişti:** `workout-screen.test.tsx` "setli bitişte ekran kapanır" → "özet açılır" (K-406 davranışı bilerek değiştirdi;
    setsiz bitişte ekran hâlâ kapanır). (a) onay; (b) geri al.
43. **(K-417, sağlık/ürün — YENİ)** G1 K-17 "her harekete en az bir ısınma" diyor. Ama iş yükünden hafif bir yük salonda yoksa
    (ör. 4 kg curl, en hafif dambıl 4 kg) şimdi **ısınma gösterilmiyor**. (a) böyle kalsın (önerim: daha hafif yük yok); (b) iş
    yüküyle az tekrarlı bir ısınma seti önerilsin.
44. **(K-415 + K-406, ürün/kaynak — YENİ)** G6 K-33'ün metni: izole hareketlerde "kilo/tekrar takibi ve progresif overload
    aranmaz" (bir tekrar fazlası için form bozulur). Görev kartı ise "izolasyonda yük PR'ı yok, **tekrar/efor PR'ı var**"
    diyor; K-406 özeti de izolasyonda "Same weight, 2 more reps" yazıyor. Şimdi kart uygulanıyor (ADR-033). (a) böyle kalsın
    (kart); (b) izolasyonda ne rekor ne kıyas (K-33 metni) — rekor listesi ve özet satırı izolasyonda boş kalır.
45. **(K-413, veri — YENİ, Part 3)** Tarif **sağlık verisi** sayıldı (ADR-034 #5): HEALTH_DATA rızası ister, rıza geri
    çekilince silinir. Gerekçe: tarif ne yediğini anlatır; tutucu olan seçildi. (a) böyle kalsın; (b) tarif sağlık verisi
    değil (yalnız öğün kaydı öyle): rızasız da girilebilir, geri çekmede kalır.
46. **(K-407, ürün — YENİ)** Yeni öğünün varsayılan öğün türü saatten (`data/parameters/food.json` `meal_slot_starts`:
    kahvaltı 04, öğle 11, akşam 16, ara 22'den; tek dokunuşla değişir). Saatler tahminim. (a) böyle; (b) başka saatler;
    (c) varsayılan yok, her seferinde seçilsin (bir dokunuş fazla).
47. **(K-413, ürün/U5 — YENİ)** Tarifin porsiyonu kesin pay sayılıyor (4 porsiyonun 1'i = tam ¼; aralık yalnız malzemeden).
    Gerçekte tabaklar eşit değil. (a) böyle kalsın; (b) porsiyon payına da belirsizlik eklensin (ör. ±%15 — kaynak gerekir);
    (c) ileride pişmiş toplam ağırlık + tartılan porsiyon (ADR-034 alternatifi).
48. **(K-416, ürün — YENİ)** Geçmiş seans düzenlenince rekorlar ve tahmini max yeniden hesaplanır (setlerden türetiliyor),
    ama **sonraki seansın hedefi** (K-217, bitişte hesaplanır) **değişmez**. Örnek: "12 tekrar yazdım, 10'du" → yük artışı
    yürürlükte kalır. Şimdi: ekranda "buradaki değişiklik sonraki hedefleri değiştirmez" yazıyor. (a) böyle kalsın;
    (b) programın son bitmiş seansı düzenlenince hedefler yeniden hesaplansın (training görevi, backend).
49. **(K-418, ürün — YENİ)** Kas haritası çizimi kütüphanenin varsayılanı olan **erkek figürü** (`react-native-body-highlighter`
    `gender` male/female). (a) böyle kalsın (tek figür, anatomi aynı); (b) profildeki cinsiyete göre figür (profil okuması
    ekrana eklenir). Ayrıca K-418 kartındaki "bağımlılık Levent onayıyla" notu ADR-019'dan eski; K5'e göre eklendi
    (aşağıda "Eklenen bağımlılıklar"), itirazın varsa söyle.
50. **(K-410, ürün — YENİ, Part 4)** Check-in hatırlatması check-in gününün **09:00**'unda (`notifications.json`
    `check_in_reminder_time`, `urun`): kaynak (I1 F4) yalnız "Pazartesi sabah" diyor, saat yok. (a) 09:00; (b) başka saat.
51. **(K-410, ürün — YENİ)** Hatırlatmalar yalnız Ayarlar'dan açılıyor (kapalı başlar; iOS izni orada sorulur). Çoğu kullanıcı
    hiç açmayabilir. (a) böyle kalsın; (b) onboarding sonunda bir adım ("Hatırlatmalar? Aç / Şimdi değil"); (c) Bugün'de bir
    kez gösterilen kart. Ayrıca mola haftasında (`restUntil`) antrenman hatırlatması susturulsun mu? (evet/hayır)
52. **(K-411, ürün — YENİ)** Dinlenme bildirimi ("Rest's up", 2:00'de) üç hatırlatma türünden sayılmadı (kullanıcının başlattığı
    sayaç; ADR-036 Sonuçlar) ve yalnız bildirim izni varsa çalışıyor (izin Ayarlar'dan). Günün son setinden sonra da geliyor
    (ekrandaki sayaç gibi). (a) böyle; (b) son setten sonra uyarı yok; (c) dinlenme uyarısı Ayarlar'da ayrı anahtar.
53. **(K1 onayı — YENİ, Part 4)** Bir beklenti değişti: `app-config.test.ts` yazma izni metnini "K-412'ye kadar" `false`
    bekliyordu → artık `en.json › permissions.healthWrite` (K-412'nin amacı). Fikstür eklemeleri (iddia aynı):
    `settings-screen`, `navigation` (`reminders`, `healthWriting`), `workout-screen` (`restAlert`, `healthWriting`),
    `weigh-in-screen` (`healthWriting`). (a) onay; (b) geri al.
54. **(K-412, ürün/U1 — YENİ)** Health'e yazılan antrenman **enerji (kcal) içermiyor**: uygulama ölçmüyor, tahmini sayı U1'e
    aykırı. Fitness halkalarına katkısı (Move/Exercise) cihazda görülecek [doğrulanmadı]. (a) böyle kalsın; (b) kaynaklı bir
    MET formülüyle tahmini enerji yazılsın (tek sayı ister — U5 ile gerilim, senin kararın).
**25-32 → ADR-030 (1 Eki, M3 sonu).** Açık soru yok. Açık kalan: referans çizimlerin çizeri/bütçesi (K-313).
33. **(K-231, veri — YENİ, M4 Part 1)** Apple Health rızası geri çekilince ne silinsin? Şimdi: Health'ten **okuma durur**,
    sunucuda zaten tutulan tartı (`source=APPLE_HEALTH`) ve adım/uyku günleri **kalır** — bunlar sağlık verisi rızasıyla
    (HEALTH_DATA) işleniyor; o rıza geri çekilince hepsi silinir. Seçenekler: (a) böyle kalsın (önerim: Apple Health rızası
    "okuma izni", saklama dayanağı HEALTH_DATA); (b) Apple Health kaynaklı kayıtlar da silinsin (uyarıyla, onaylı).
34. **(K-231, ürün/sağlık — YENİ)** Sağlık rızası geri çekilince kararlar silinir, ama antrenmanda açık bir "yükü tut"
    (deload merdiveninin ilk basamağı, K-217) kalır; onu bitirecek karar artık gelmez (check-in rıza ister) → yük artışı
    rıza yeniden verilene kadar donabilir. Seçenekler: (a) geri çekmede açık "tut" biter, antrenman normal ilerler
    (önerim); (b) böyle kalsın (rıza dönünce merdiven kaldığı yerden sürer). Bilgi: hard stop geçmişi de kararlarla
    silinir (hesap silmedeki gibi); rıza dönünce motor gözlemle başlar, düşük enerji görürse döngü sorusu yeniden gelir.
35. **(K1 onayı — YENİ)** K-231 test **isteklerini** değiştirdi, iddiaları değil: `ConsentTests`, `ProfileApiTests`,
    `ApplyDecisionApiTests`, `DecisionServiceTests` HEALTH_DATA'yı artık `?confirmDataDeletion=true` ile geri çekiyor;
    mobilde `settings-screen` ve `onboarding-flow` düz DELETE yerine tek servisi (`withdrawHealthData`) bekliyor; K-309'un
    "metin silme demiyor (silme K-231'de)" testi, beklediği K-231 testiyle değişti. (a) onay; (b) geri al.
    K-401/K-409/K-402 de test **fikstürlerini** değiştirdi (iddialar aynı): `navigation.test.tsx` sahte sunucusu yola göre
    cevaplar, "her sekmede koç girişi" testi tek ekranlık gezgin içinde çizer; servis taklitleri `syncHealth`,
    `queue.drain`, `consents` alır; K-409 `loadToday` testi bütçe ucunu da bekler. Aynı soru: (a) onay; (b) geri al.
36. **(K-231, veri/hukuk — YENİ)** Sağlık verisi rıza metni (`consent.health_data.body`, sürüm `1-draft`) geri çekmeyi
    "calls stop until you allow it again" diye anlatıyor; K-231'den beri geri çekme bağlı veriyi **siler** (Ayarlar uyarısı
    bunu söylüyor). Rıza metni senin/hukukun (M8): (a) metne "geri çekince bu veriler silinir" eklensin (sürüm artar,
    kullanıcılar yeniden onaylar — henüz kullanıcı yok, maliyet sıfır); (b) M8'deki hukuk gözden geçirmesine kalsın.
37. **(K-404, ürün — YENİ)** Başka uygulamada kaydedilen antrenmanlar (koşu, bisiklet) Apple Health'te. Şimdi:
    yaktıkları enerji **aktif enerji** olarak sunucuya gidiyor (enerji uygunluğu U13 bunu okur); ayrı seans olarak
    gitmiyor (sözleşmede alan yok). Seçenekler: (a) böyle kalsın; (b) tutarlılıkta **antrenman** sayılsınlar (planlı
    salon günlerine karşı) — sözleşme + backend işi, ayrı görev; (c) yalnız Antrenman geçmişinde görünsünler, sayılmasınlar.
30. **(K-228 incelemesi, veri/hukuk — YENİ, Part 3)** Hard stop artık "CHANGE_PHASE → BULK + safety: true" olarak saklanıyor;
    ama `safety` işareti **yalnız** hard stop'ta çıkıyor → kaydı okuyan cevabı yine çıkarabilir (ADR-028 (b)'nin doğası).
    Seçenekler: (a) kabul (artık risk, ADR'ye yaz); (b) güvenlik ağının **tüm** kararları (hızlı kayıp, LEA daraltma) da
    `safety` taşısın → işaret tek başına cevabı söylemez, ama "CHANGE_PHASE→BULK + safety" birleşimi yine yalnız hard stop;
    (c) hard stop kararı belirli süre sonra silinsin (ADR-028'de (c) seçilmemişti).
31. **(K-227, sağlık — YENİ, Part 3)** Mini cut'ın açığı kaynakta yok (G7 K-102: "4–6 hafta defisit", sayı yok). Önerim
    (TÜRETİLMİŞ): bakım tahmini − kalori merdiveninin ilk kesim adımı (K-107), gözlem beklemeden; süre en fazla
    `mini_cut_weeks_max`, sonra bulk'a dönüş. Seçenekler: (a) onay; (b) başka bir büyüklük (söyle); (c) mini cut şimdilik
    uygulanmasın (motor önerir, plan değişmez).
28. **(K-312, sağlık — YENİ, Part 3)** Referans görünüş (7 seviye) motorun iç yağ tahminini, dolayısıyla LEA tabanını ve
    faz kapısını besliyor. ADR-028 "M3'te metin açıklamalı yer tutucu" dedi; ama kaynak yalnız bir eşiği betimliyor
    (G6 K-9: göbek görünüyorsa erkekte %20 üstü). Seçenekler: (a) çizimler gelene kadar adım **gizli**, motor bel/RFM ile
    çalışır (önerilen; kaynaksız girdi yok); (b) 7 seviyeyi metinle betimle (kaynaksız, U14 dışı — senin onayınla);
    (c) yalnız iki seçenek: "göbek görünüyor / görünmüyor" (kaynaklı tek eşik, kaba). → K-313.
29. **(K-306, ürün — YENİ, Part 3)** Takvim ekranı "gerçekçi gün" çıkarımı: şimdi plan = seçilen günler; geçen ay daha
    azsa "geçen aydan fazla, bildiğine yakın başlamak planı yürütür" der, sınır koymaz (kaynaklı sayı yok). Seçenekler:
    (a) böyle kalsın; (b) plan gün sayısını geçen aya göre sınırla (ör. geçen ay +1 — kaynaksız eşik, senin kararın).
26. **(K-310, K1 onayı — YENİ, Part 2)** `app-services.test.ts`'teki bir beklentiyi değiştirdim (#199'da yazılmıştı):
    "yavaş ağda çıkış isteği sunucu cevaplamadan gitti" testi fetch çağrısını **bir** diye sayıyordu; girişte artık profil
    de okunuyor (birim tercihi) → iki çağrı. Yeni hâli: her istek kendi adresiyle beklenir ve `/v1/auth/sign-out`'a **tam
    bir** çağrı gitmiş olmalı — aynı iddia, daha sıkı. K1 "beklenti sorulmadan değişmez" dediği için onayına: (a) onay;
    (b) geri al, başka yol (girişte profil okumayı ertelemek).
27. **(K-310 incelemesi, sağlık verisi — YENİ, Part 2)** Birim değiştirmek (ve K-309'daki her ayar) **bütün profili**
    PUT eder. Sağlık rızası geri çekilmiş kullanıcıda GET "yiyemediğim gıdalar"ı gizler → PUT onu boş yazar → rıza yeniden
    verilince liste yok. ADR-028 #21 (geri çekince silinir) ile sonuç aynı ama uyarısız, yan etkiyle. Öneri (teknik,
    K-231'e): sunucu, rıza yokken PUT'ta gelmeyen `avoid`'i korusun (ya da K-231 geri çekmede zaten silsin → tutarlı).
    Karar: K-231 ile birlikte mi, şimdi mi?
25. **(K-304 incelemesi, sağlık/rıza verisi — YENİ, Part 2)** Telefonda çevrimdışı girilen bir sağlık kaydı (tartı, bel,
    öğün…) gönderilirken sunucu **403 CONSENT_REQUIRED** derse (rıza hiç verilmemiş, geri çekilmiş ya da rıza metninin
    sürümü değişmiş ve yeniden onaylanmamış) ne olsun? Şimdi (en temkinli, geçici): kayıt REJECTED, telefonda kalır, bir
    daha gönderilmez. Seçenekler: (a) böyle kalsın, ekran "rıza olmadan kaydedilemedi" desin; (b) "rıza bekliyor" durumu:
    rıza verilince kuyruğa geri girip gönderilsin (rıza öncesi girilen veri rızadan sonra işlenir); (c) rıza yoksa kayıt
    telefonda hiç tutulmasın (giriş ekranı rıza ister). Antrenman/set rızaya bağlı değil, etkilenmez.
**0-20 → ADR-027; 21-24 → ADR-028 (30 Eyl, M3 Part 1 başı).** Açık kalan: Apple kimlikleri (K-305/K-308 öncesi), referans çizimlerin çizeri/bütçesi (M4 öncesi), K-308 için disk.
21. **(K-225 incelemesi, veri/hukuk — YENİ)** Rıza geri alınınca sağlık verisi **silinmiyor, yalnız gizleniyor**
    (`ConsentWithdrawn` olayını dinleyen modül yok; tüm sağlık verisi için aynı). GDPR Md. 7(3)/17: geri çekme silmeyi
    zorunlu kılmaz ama beklenir. Seçenekler: (a) geri çekince o rızaya bağlı veri silinsin (geri dönüşsüz, uyarıyla);
    (b) gizlensin, kullanıcı ayrıca silebilsin (şimdiki + silme düğmesi); (c) belirli süre sonra silinsin.
22. **(K-224 incelemesi, sağlık — YENİ)** ADR-027 #11 "bel/boy bandı **yalnız kapı için**" dedi. Kod RFM'i nokta tahmin
    olarak okuyor ve bu sayı faz kapısı + L-4'ün yanında **LEA tabanının kcal büyüklüğünü** de belirliyor (yağsız kütle =
    kilo × (1 − yağ); ±5 puan hata tabanı erkek 80 kg'da ~±100 kcal oynatır). İki tahmin varken alt olanı okur (temkinli).
    Seçenekler: (a) böyle kalsın — LEA ağı RFM'le de çalışsın (şimdiki; görünüş seçmeyen ama belini ölçen korunur);
    (b) LEA ağı ve tabanı yalnız görünüşle, RFM yalnız faz kapısı/L-4 için; (c) LEA'da RFM'in bandının temkinli ucu
    (alt − 5/6 puan) okunsun.
23. **(K-222 incelemesi, sağlık — YENİ)** Hard stop (adet kaybı → açık biter, plan BULK + bakım) **ne kadar sürer?** Şimdi:
    bakım gözlemi (kadında 28 gün) bitince motor normal işler; yağ tahmini bulk tavanının (%30) üstündeyse faz kapısı cut'a
    döndürür ve açık geri gelir. Döngü sorusu yalnız plan yine LOW olunca sorulur. Geri alma (undo) kapalı (L-1).
    Seçenekler: (a) hard stop'tan sonra N hafta (ör. 12) cut'a dönüş ve aşağı adım yok; (b) cut'a dönmeden önce döngü
    sorusu yeniden sorulsun ("hayır" gelirse dönülür); (c) kullanıcı "doktorum onayladı" diyene kadar sürsün.
24. **(K-222 incelemesi, veri/hukuk — YENİ)** ADR-027 #18 "karar saklanır, adet cevabının izi kalmaz" diyor; ama HARD_STOP
    yalnız "evet" cevabıyla çıkıyor → saklanan/dışa aktarılan karar türü cevabı ele veriyor (GDPR Md. 9). Şimdi: gerekçe
    genel etiket, metin "cevabın saklanmaz; planı değiştirirse o değişiklik saklanır" diyor. Seçenekler: (a) böyle kalsın
    (karar = denetim izi); (b) karar türü de genel saklansın (ör. INCREASE_CALORIES + "güvenlik" etiketi); (c) HARD_STOP
    kararı belirli süre sonra silinsin.

## Teknik kararlar (bu koşu, aktarımda anlatılacak)
- U14 çapa kuralı: çapa dosyada başlık (`### K-17 ·`, `## 3.4`, `### 🚨 L2.1 ·`) ya da kalın etiket (`**U2 ·`) olmalı;
  `SourceAnchorTests` parametreleri, spesifikasyonu ve koddaki dizgileri tarar.
- Snapshot record + wither kalıbı (`withEnergy`, `withMenstrualLossReported`); TrainingStatus aynı kalıp.
- EA bandı motordan enum olarak çıkar, sayı çıkmaz (U4); LEA sınırı "≤" (ADR metni); `leaFloorKcal` K-107'nin tabanı.
- Güvenlik fonksiyonları Snapshot/Parameters cinsiyet uyuşmazlığında hata fırlatır.
- `org.gradle.warning.mode=fail`: her Gradle deprecation CI'da kırmızı.

## Levent'i bekleyen (acil değil)
- **UI/UX geri bildirimi (7 Eki, ilk gerçek cihaz deneyimi — Levent):** "isteğimin uzağında"; onboarding sekansında karmaşa; koyu tema iç karartıcı, açık tema nerede bilinmiyor (uygulama iPhone ayarını izliyor, uygulama içi seçici yok — ADR-016); yazılar çok fazla ve çok düz, "insanlar kullanmaz". Kırpılacak ve düzeltilecek çok iş var. → Cihaz turundan sonra ayrı bir UI/UX revizyon oturumu: ekran ekran envanter, metin azaltma, onboarding sadeleştirme, tema seçimi; görsel dil ADR-016 yeniden ele alınır (Levent onayı).
- **M10: Claude Startups başvurusu** (6 Eki duyuru; 1.000 $ API kredisi 6 ayda yanar, 1 yıl Claude Team, ortak indirimleri, Applied AI ofis saatleri). Şart: alan adıyla eşleşen şirket e-postası → ürün adı/alan adı (M10) sonrası. Krediyi koç sağlayıcısı netleşmeden alma (V2).
- **Design eklentisi** (claude.ai kataloğu, `design-critique`): CLI'dan kurulamıyor, karttan bir tık. Kurulmazsa
  `frontend-design` + kendi eleştiri turum yeterli.
- **Expo MCP girişi:** `expo` eklentisinin MCP sunucusu (`mcp.expo.dev`) Expo hesabıyla giriş ister; EAS derlemesi
  (K-308) gelince gerekecek.
- İsteğe bağlı: RUBİN 5 saniye testi (8 kişiden 2'den fazlası "kadın uygulaması" derse Saha `#0B7F05`).

## Otomasyon (29 Eyl, ADR-019)
- GitHub: yalnız squash, auto-merge açık, birleşen dal silinir · `main` koruması: `Backend (Gradle build)` +
  `Mobile (typecheck, lint, test)` zorunlu, doğrusal geçmiş, force push kapalı
- Dependabot: güvenlik uyarıları + güvenlik düzeltme PR'ları; Actions sürümleri haftalık (`.github/dependabot.yml`)
- Zorunlu CI kontrolleri: Backend · Mobile · **Tooling (git guard)** · action'lar SHA'ya sabit (PR #133)
- Claude Code eklentileri (proje kapsamı): `expo`, `security-guidance`, `jdtls-lsp`, `typescript-lsp`, `pr-review-toolkit`
  (yerel: `brew install jdtls`, `npm i -g typescript-language-server typescript`)
- Vendor skill'ler: `test-driven-development`, `systematic-debugging`, `verification-before-completion`,
  `property-based-testing` · Git koruması: `.claude/hooks/git_guard.py` + `.githooks/commit-msg`
- **Zamanı gelince alınacak skill'ler** (L4, görev `refs`'inde): Postgres/Flyway → K-202 · sözleşme skill'i (spectral +
  oasdiff) → K-201 · RNTL → K-301 · app-store-review + `claude-security` → K-803/K-903

## Gece kurulumu — ne yapıldı (29 Eyl)
- [x] Anayasa ve hafıza: `CLAUDE.md`, `docs/anayasa.md` (U1-U15, V1-V6, K1-K10, G1-G4), `docs/aktarim-protokolu.md`,
      `docs/sozluk.md`, 7 skill, agent hata modları tablosu
- [x] 15 ADR (2 KABUL: yığın, görsel dil · 13 ÖNERİ) + `docs/mimari.md`
- [x] Yol haritası (11 kilometre taşı) + backlog: 95 görev, her birinde neden/kabul kriteri/test/kaynak/öğrenme
- [x] Prototip: 28 ekran, görsel dil C
- [x] Backend: Spring Boot 4.1.1 + Modulith 2.1.1, Java 25, 12 modül, mimari testler (modül sınırı, satır içi sürüm
      yok, parametre kaynağı) · `./gradlew build` yeşil
- [x] Motor parametreleri: 49 parametre, her biri kaynaklı (`data/parameters/`)
- [x] Haftalık check-in spesifikasyonu: 20 satır (`backend/src/test/resources/spec/weekly-checkin.yaml`) ·
      `./gradlew pendingTest` → 20/20 kırmızı (bilerek)
- [x] Mobil: Expo SDK 57 + expo-router (js-tabs), 4 sekme, C token'ları, metin sistemi · `npm run check` yeşil ·
      iOS paketi üretildi
- [x] Sözleşme iskeleti (`contracts/openapi.yaml`) · CI (GitHub Actions) yeşil
- [x] GitHub: private repo `leventtcaan/keel` + Project + 95 issue (`tools/sync_backlog.py`)

## Eklenen bağımlılıklar (K5 — gece kapsamında, Levent'in incelemesine)
- Backend: `spring-boot-starter`, `spring-modulith-starter-core`, test: `spring-boot-starter-test`,
  `spring-modulith-starter-test`, `snakeyaml` (Boot BOM sürümü; ParameterProvenanceTests için)
- Mobil: Expo SDK 57 varsayılan şablonunun paketleri + geliştirme: `eslint`, `eslint-config-expo`, `jest`, `jest-expo`,
  `@types/jest`, `@types/node` (hepsi `npx expo install` ile SDK uyumlu)
- Mobil (M4 Part 3, K5 gerekçesi PR'larda): `expo-camera` ~57.0.6 (K-407 barkod; mikrofonsuz), `react-native-svg` 15.15.4
  (`npx expo install`, SDK 57) + `react-native-body-highlighter` 3.2.0 (K-418 kas haritası; MIT; L1 §4; tek svg kopyası).
  `expo-video` henüz yok: ilk klip denetimden geçince (K-425).

## Açık sorular (Levent'e)
1. **Dil modeli sağlayıcısı** (29 Eyl'de açıklandı): M5'te üç sağlayıcı kendi değerlendirme setimizle ölçülüp seçilecek
   (görev K-511). Rıza ekranı seçilen şirketin adını yazacak.
2. **Güray'ın kurallarının açık kural kitabında yayınlanma izni**
3. **Kaynak bekleyen motor kuralları (U14):** "zor set" hangi RIR, aradan sonra dönüş yükü, yoğun hafta kısa seans

## 29 Eyl sabah turu — sonuç
- L1-L3 araştırmaları yapıldı · **ADR-016** (RUBİN, koyu mod, Liquid Glass sistem katmanı; ADR-014'ün yerine) ·
  **ADR-017** (hareket gösterimi: Levent çeker, ilk/son tekrar) · **ADR-018** (Health'e yazma, içe aktarma) — üçü KABUL
- Backlog 95 → **129 görev**; L3'ün 16 plan hatası onarıldı; M11 eklendi; senkron aracına sıralama doğrulaması eklendi
- Prototip v2 yayınlandı (K-012 ✓): 37 ekran, RUBİN açık/koyu, hareket gösterimi, ayarlar, durum modu, kilit ekranı, "ne değiştirir" simülatörü, karar defteri, paylaşım kartı
- K-011 kapandı: 13 ADR KABUL, prototip ve renk onaylandı (Levent: "her şey kabulüm")

## Levent cevapları (29 Eyl sabah)
- **Bildirim bütçesi: 3 tür** (antrenman öncesi · Pazartesi check-in · 7 gün sessizlik), haftalık adet sınırı yok. Tetikleyiciler (K-512) push değil uygulama içi soru (Levent onayladı).
- ADR'leri okudu; eksik buldu: **hareket gösterimi** → araştırılıyor (L1)
- Renklerin başka bir uygulamadan çalıntı olmaması ve güncel/psikolojik olarak doğru tasarım → araştırılıyor (L2)
- Eksik zorunlu özellikler + yaratıcı öneriler → araştırılıyor (L3)
- **Expo resmî eklentisi: onaylandı** (+ Anthropic Design eklentisi önerildi); Levent "ne yaptığını söyleyerek inisiyatif al" dedi
- VPS: Contabo giriş segmenti, boş · Alan adı: yok, sonra alınır (K-903 geçici `dev.leventtcaan.keel`)

## Gece yakalanıp düzeltilenler (bilgi için)
- **RIR mantık hatası:** "aynı yükte düşen RIR" ilerleme diye yazılmıştı — yanlış; aynı yük ve tekrarda RIR'ın düşmesi
  setin zorlaştığını (gerilemeyi) gösterir. Prototip, backlog ve araştırma düzeltildi (araştırmada düzeltme notuyla).
- **Kalori adımı ↔ BMR tabanı:** prototipteki "60 g karb düşür" örneği Güray'ın 500 kcal minimum adımıyla çelişiyordu;
  kalori tabana yakınken motor hareketi değiştirir (spesifikasyon WC-12).
- **Bakım kalorisi gözlemi 21 → 14 gün:** 14 hem Güray'ı (1-2 hafta) hem literatürün alt sınırını sağlıyor.
- **Expo SDK 57:** `import { Tabs } from 'expo-router'` deprecated → `expo-router/js-tabs` (kurulu sürümde doğrulandı).
  TypeScript 6 `@types/*` paketlerini otomatik dahil etmiyor → `tsconfig.json › types`.

## Kapananlar
- 2026-09-08 → 11 · Faz 1-4 araştırması (Studio'da yapıldı, `arastirma/`'ya taşındı)
- 2026-09-29 · Levent kararları: yığın Spring Boot + Expo · görsel dil C · günlük sayı tutarlılık · program ikisi de ·
  sadece İngilizce · isimsiz ürün sesi · ana ekran Bugün · commit'te AI imzası yok · yalnız Claude Code (AGENTS.md yok)
- 2026-09-29 · M0 gece kurulumu (yukarıda)

## Riskler
- **GDPR Md. 27 AB temsilcisi (ADR-059 Ek 1):** AB'de yayın + sağlık verisi → temsilci gerekebilir (ücretli). Karar M10'da (ülke listesi).
- **Yasal metinler avukattan geçmedi (ADR-059 #1, Levent'in kararı):** gizlilik politikası, şartlar, feragatname agent'ın resmî kaynaklardan
  yazdığı metinler; sağlık verisi (GDPR Md. 9) + AB kullanıcısı varken hata riski Levent'te. İnceleme her an eklenebilir.
- **Türk ürün kapsamı (K-207):** USDA FDC Branded'da Türk markaları yok denecek kadar az ("ülker" 2 ithal kayıt,
  "torku"/"tadım" 0). Barkod Türkiye'de çoğunlukla "bulunamadı"; genel gıda eşlemesi çalışır. Ürün kararı Levent'te
  (soru 10).
- **Dependabot #2 · decode-uri-component ≤0.4.2** (orta, DoS): expo-router → query-string@7 üzerinden uygulamada çalışıyor.
  Düzeltme 0.5.0 yalnız ESM, query-string@7 CJS → override kırar. Etki: bozuk bir derin bağlantı kullanıcının kendi
  uygulamasını dondurabilir. **Bekliyor:** Expo güncellemesi; her SDK yükseltmesinde kontrol. (#1 uuid kapatıldı:
  yalnız derleme zamanı, `uuid.v4()` tampon olmadan, etkilenmiyor.)
- **Retention ↔ geç değer:** Apple sıralaması retention'a bakıyor, değerimiz 4-8 haftada geliyor → U15 ve günlük
  tutarlılık sayısı bunun için var. `arastirma/05-faz4-pazarlama.md` §2
- **Apple Intelligence cihaz payı bilinmiyor** → cihaz üstü katmanın kapsamı belirsiz (ADR-004, K-510)
- **Egzersiz eşleme doğruluğu için benchmark yok** — kendimiz ölçeceğiz
- **Kadın parametrelerinin bir kısmı zayıf kanıtlı** (kas kazanım ×0,5) — `data/parameters` notlarında işaretli

# ADR-076 · Paylaşım: antrenman sonundan şeffaf çıkartma + kendi foto/videon, haftalık karar paylaşılmaz, Instagram Story yolu
- **Durum:** KABUL (Levent, 2026-10-07)
- **Tarih:** 2026-10-07 · **Karar veren:** Levent (tur 2: Strava kalıbı ve kendi foto; tur 3: "the call" paylaşılmaz, video; B12: logo
  kalıcı); öneren: agent
- **Yerine geçtiği:** ADR-054 (paylaşım kartı). ADR-054'ün güvenlik kararlarını dışarıda tutma ilkesi (ADR-055 #104) karar hiç paylaşılmadığı için
  kendiliğinden karşılanır.

## Bağlam
ADR-054 kartı yalnız kelimelerden, 4:5, İlerleme'den paylaşılan bir görüntüydü; Levent tur 2'de "çocuk eğler gibi" dedi. Ölçülmüş tek paylaşım
etkisi Hevy'nin Story entegrasyonu: kurulum +%12, paylaşım +%42 (Meta vaka çalışması, şirket beyanı, orta-zayıf; M4). Strava'yı Levent hiç
indirmeden reels ve story'lerden tanıyor (ADR-071 #6). Bugün paylaşım RN `Share.share({url})` ile; `react-native-share`, `expo-sharing`,
`react-native-view-shot` kurulu değil.

## Karar
1. **Giriş:** antrenman sonu "Share your workout". Haftalık karar paylaşılmaz ("the call" çıktı, Levent; 24 Ara'dan beri Ek 2'nin listesi hariç); B8+B10'un karar kartı yerine
   antrenman verisi.
2. **Dört çıkartma** (şeffaf PNG, ürünün sesiyle):
   - **Workout:** seans adı, dakika, kaldırılan toplam kilo, set sayısı, rekor ya da ilk seansta "Baseline set".
   - **PR:** hareket, gerçek en iyi set ("100 × 8"), ilk aydan bu yana kilo farkı.
   - **Streak:** "11 of 12" weeks on track ve 12 haftalık ızgara (af haftası görünür).
   - **Progress:** "12 weeks in" ve en çok artan üç hareketin kilo farkı.
   Hiçbirinde vücut ağırlığı, yağ yüzdesi, beden görseli, kalori, e1RM yok (U4, U5/B10, V3). Metin `en.json`'da; yasaklı ifade taramaları
   (`forbidden-phrases.json`, `share-forbidden.json`) sürer.
3. **Arka plan:** kullanıcının foto ya da videosu (galeri ya da kamera; telefonda kalır), "In Instagram" (yalnız çıkartma gider, arka planı
   Instagram'da seçer), düz koyu. İlerleme fotoğrafları (K-614'ün uygulama içi deposu) seçicide yok.
4. **Logo her zaman** çıkartmada (ADR-071 #6); logo belirlenene kadar kelime işareti. Otomatik paylaşım yok.
5. **Hedefler:**
   - **Share to Story** (birincil): Instagram'ın `instagram-stories://share?source_application={appId}` yolu; çıkartma `stickerImage`,
     arka plan `backgroundImage` ya da `backgroundVideo` (H.264/H.265, en çok 20 sn; Meta "Sharing to Stories", 7 Eki'de doğrulandı).
     **Facebook App ID gerekir** (Ocak 2023'ten beri; Levent, Story görevine gelince, ADR-071 #2). Kütüphane `react-native-share` (npm'de
     12.3.1, 7 Eki'de doğrulandı; Expo uyumu ve config plugin kurulumda doğrulanacak). `LSApplicationQueriesSchemes`'e `instagram-stories`.
   - **TikTok, Save, More:** sistem paylaşım sayfası (TikTok SDK yok). Foto arka planda çıkartma telefonda birleştirilir.
6. **Görüntü telefonda üretilir** (ADR-054 #2 kalıbı): çıkartma react-native-svg ile, foto arka planla birleşim aynı SVG'de, `toDataURL` →
   önbellek dosyası → paylaşım → dosya silinir. Sunucuya hiçbir şey gitmez. Yeni bağımlılık yalnız Story için `react-native-share`.
7. **Video ve hareketli çıkartma iki aşamalı:**
   - v1: Story'de video arka plan Instagram'ın kendi birleşimiyle (çıkartma ayrı katman). Diğer hedeflerde video arka plan yerine foto ya da
     yalnız çıkartma.
   - Ayrı görev: hareketli sayılar ve çıkartmanın videoya gömülmesi (yerel Swift modülü, AVFoundation; K-618 emsali). Bu görev v1.x'e
     kayabilir; kayarsa Levent'e sorulur.
8. **Boyut:** önizleme ve kayıt 9:16 (1080 × 1920); çıkartma şeffaf, Story'de kullanıcı yerleştirir.

## D1 · Sayılar ve listeler (K-975)
Kararın sayıları `data/parameters/share.json`'da (telefonun okuduğu parametre; kod değil): görüntü genişliği 1080 ve Story yüksekliği 1920 (#8:
`story_width_px`, `story_height_px`), Progress çıkartmasının andığı hareket sayısı 3 (#2: `progress_lifts`), Story'de video arka planın en çok süresi 20 sn (#5: `story_video_max_seconds`). `share_withheld_rules` kalktı: karar
hiç paylaşılmadığı için (#1) dışarıda tutulacak karar yok.

## Neden
Strava kalıbı (şeffaf istatistik + kendi görüntün) paylaşımı insanın anına bağlar, uygulamanın reklamına değil; logo markayı taşır. Antrenman
anı kategorinin paylaşılan anı (Hevy, Strava). Kararın paylaşılmaması sağlık sinyali taşıyan kararların (güvenlik ağı) dışarı çıkma riskini de
sıfırlar.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Karar kartı (ADR-054, B8) | Levent: "the call" paylaşılmaz |
| `react-native-view-shot` | SVG `toDataURL` yetiyor; ek native bağımlılık |
| TikTok Share Kit | Geliştirici hesabı ve SDK; sistem sayfası yetiyor |
| Videoya gömmeyi v1'e zorlamak | Yerel modül, büyük iş; Story yolu Instagram'ın birleşimiyle bugün çalışır |

## Sonuçlar
- Olumlu: paylaşım alışkanlık anında; Story tek dokunuş; kullanıcı verisi telefonda.
- Olumsuz: Story için Meta hesabı (Levent); Android'de Story yolu ayrı iş.

## Geri dönmenin maliyeti
Düşük-orta: çıkartmalar telefonda; tek yeni bağımlılık.

## Etkilenen
`apps/mobile/src/share/` (yeniden), `app/share.tsx`, `workout-summary`, `app.json` (`LSApplicationQueriesSchemes`, config plugin),
`apps/mobile/package.json` (`react-native-share`), `data/copy/en.json › share`, `data/parameters/share.json` (`share_withheld_rules` artık
kullanılmaz; kaldırılır), ADR-054 (YERİNİ ALDI), ADR-055 #104.

## Doğrulama
Çıkartma testleri: dört şablonun metni yasaklı ifade taramasından geçer, sayılar gerçek değer, kilo/kalori/yağ yok, logo her şablonda · paylaşım
servisi testi: dosya her durumda silinir · Story: App ID yoksa düğme sistem sayfasına düşer (çökmez) · cihazda Story'ye foto ve video arka
planla bir paylaşım (Levent).

## Ek 1 · Geri dönüş yolu: çıkartmada "App Store" satırı, paylaşımda mesaj (K-1544, 2026-12-16, agent, teknik)
- **Bağlam:** pazarlama araştırması: çıkartma Story'de görülüyor ama görenin uygulamayı bulacağı yol yok; `deviceShare.ts` paylaşım sayfasına
  yalnız dosyayı (`url`) veriyordu.
- **Karar:**
  1. Her çıkartmanın altında, kelime işaretinin hemen altında küçük ve soluk **"App Store"** / **"App Store'da"** (`share.sticker.find`).
     "On the App Store" denendi: paylaşım ekranının ilk görünüşü 25 kelime bütçesini 26'ya çıkarıyordu; bütçe gevşetilmedi, satır kısaldı.
  2. Paylaşım sayfasına dosyayla birlikte `message`: **"{app} on the App Store: {url}"** / **"App Store'da {app}: {url}"** (`share.message`).
     Adres derlemenin kendi App Store sayfası (`app.config.ts › ios.appStoreUrl`, expo-store-review `storeUrl()`); yoksa mesaj yok, uydurma
     bağlantı yok. Mesajda kişiye dair hiçbir şey yok (U4, V3). Story yolu (Instagram) mesaj almaz; çıkartmadaki satır orada da görünür.
- **Sonra:** ADR-280 #7 kampanya bağlantıları (`pt`/`ct`) gelince mesajdaki adres kanal başına olabilir (K-1531 belgesi); bugün düz sayfa.
- **Testler:** çıkartma görünümü (satır her çıkartmada, kelime işaretinin altında, soluk), cihaz paylaşımı (dosya + mesaj; sayfa yoksa
  yalnız dosya; istek yok), `shareMessage`, `appPage`.

## Ek 2 · "Bu haftanın kararı" paylaşım kartı (K-1545, 2026-12-16, öneren: agent) — **KABUL (Levent, 2026-12-24)**
- **Bağlam:** pazarlama araştırması (ikinci dalga): rakiplerin hiçbiri kuralı göstermiyor; bugün paylaşılan antrenman, rekor, haftalar ve
  gelişim. Ürünün tezi ("This one makes the call") paylaşılamıyor. #1 Levent'in kararı ("the call paylaşılmaz"); gerekçesi sağlık sinyali
  taşıyan kararların (güvenlik ağı) dışarı çıkma riskiydi (ADR-055 #104). Bu ek o riski kapalı tutan dar bir kart önerir.
- **Öneri:**
  1. **Yalnız listedeki kararlar**, kopya anahtarıyla, `data/parameters/share.json › call_card_keys`: antrenman ve uyum kararları
     (ağırlığı tut, hafif hafta, bir hafta ara, aynı plan, plan önce, bir gün ekle, uyan günler, toparlanma). **Asla:** güvenlik ağı
     (`safety`), bekleyen karar (`NO_DECISION_YET`), kalori, yön, kısa kesim, hareket artışı (`bmr_floor`), kilitli karar (abonelik yok).
  2. **Kart:** "This week's call" / "Bu haftanın kararı", kararın cümlesi (çağrı ekranındaki başlık, ör. "Keep the same weight this
     week."), tek gerekçe satırı (kuralın kısa cümlesi, `decision.ruleShort`), kelime işareti. Gerekçe yalnız planın ve seansların
     sayısını taşıyabilir (`call_card_reason_numbers`: done, planned, sessions, weeks); kilo hızı (`kgPerWeek`) ya da kalori adımı
     (`kcal`) okuyan gerekçe asla. Gerekçenin kendisi de listededir (`call_card_reason_rules`: planın ne kadarı yapıldı, kaldırışlar ne
     yaptı); beden, yemek ya da tartı söyleyen gerekçe ("Weight held steady while your waist went down.") sayısız da olsa asla.
     Söylenebilir gerekçe yoksa kart yok.
  3. Vücut ağırlığı, kalori, yağ sayısı yok (U4, U5); metinler yasaklı ifade ve paylaşım listesinden geçer (test).
  4. Sıra: antrenman, PR, **karar**, haftalar, gelişim. `STICKER_SHARED.kind` sözleşmede `CALL` (ADR-280 #2), sunucu enum'u aynı PR'da.
- **Alternatif:** kart yok (bugün). Ürünün tezi paylaşılamaz.
- **Durum:** KABUL, 2026-12-24. Levent sohbette: "görünmezlik problem dedin bunu optimize etmek adına ne gerekli ise yap tüm aksiyonları al
  ve uygulamayı görünür kıl". Koordinatör bunu bu eki bekleyen PR'ın (#1246) onayı olarak okudu. #1'in "karar paylaşılmaz"ı bu listeyle
  daralır. Sunucu (CALL enum'u) telefon sürümünden önce dağıtılır.

## Ek 3 · Kartlar antrenman sonunda, düz zeminde kart görüntünün kendisi (K-1590, 2026-12-29, öneren: agent) — **KABUL (Levent, 2026-12-29)**
- **Bağlam:** Levent'in seçtiği kare (`prototip/gorsel-yon/demir/bitis-*.webp`, ADR-288) kartları "Workout complete" ekranının içinde, kart boyunda
  gösteriyor; Share büyük düğme. ADR-286: burası uygulamanın kendi kendine yayılan tek yeri. #8 her görüntüyü 9:16 istiyordu; düz zeminde
  görüntünün yarısı boş kalıyordu.
- **Karar:**
  1. Kartlar ve zemin seçimi bitiş ekranında, başlığın altında. Share gösterilen kartı paylaşım sayfasına verir; Done yanında ikincil
     (ADR-070 Ek 2 #1 "tek birincil" sürer, birincil Share olur; ADR-094 Ek 2 › Uygulama #9'un "Paylaş yazı" kısmı değişir). Kart yoksa Done birincil.
     `/share` ekranı İlerleme'den açılmaya devam eder.
  2. Koyu ya da açık zeminde görüntü kartın kendisidir, kenardan kenara: 1080 × en az 1350 (4:5, `share.json › card_height_px`), kelimesi çoksa daha
     uzun. Fotoğrafta 9:16 kalır (#8). Saydam kart kelimeleri kadardır, değişmedi.
  3. Kartın söylediğini ekran bir daha söylemez: üç sayı kutusu ve rekor kartı kalkar (Levent, aynı onay). Kartta yeri olmayan kalır: ikinci ve
     sonraki rekorlar, geçen sefere göre toplam ağırlık (yalnız arttıysa).
- **Kabul edilen bedel:** düz zeminli kart Story'de ekranı doldurmaz; Instagram onu kenar rengiyle yerleştirir. Sohbet ve akışta daha büyük görünür.
- **Doğrulama:** `share-sticker-view` (iki boy), `share-preview`, `workout-end-screen › the cards`.

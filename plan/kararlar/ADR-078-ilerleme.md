# ADR-078 · İlerleme: ilk gün tıklanabilir hedefler ve planlanan kaslar, sonra tek cümle sonuç, güç + efor satırı, kas başına set
- **Durum:** KABUL (Levent, 2026-10-07)
- **Tarih:** 2026-10-07 · **Karar veren:** Levent (tur 2 "analitik, tek çıktı"; tur 3 "en kötü ekran"; prototip onayı); öneren: agent

## Bağlam
Bugünkü İlerleme analitik bir pano; ilk gün boş. Beslenme sekmesi kalkınca (ADR-069) hedefler (kalori, protein, adım) burada görünmeli. Rakiplerin
hiçbiri efor (RIR) geçmişini anlatmıyor (tur 2 strateji, B §6.4). Haftalık kas başına set hesabı çalışma zamanında yok (ADR-073 bağlamı).

## Karar
1. **İlk gün** (veri yokken): "Day 1. Today's targets." · dört **tıklanabilir hedef**: Calories ve Protein (öğün kaydına), Steps (Apple Health),
   Cardio ("0 of 3 this week", Antrenman'a) · **bu haftanın kasları** haritası, planlanan (kesik çizgi), antrenmanla dolar · güç grafiği
   kilitli önizleme ("After your first workout") · kilo: 7 noktadan kaçı dolu, "Shows after 7 weigh-ins" (U8).
2. **Sonra:** tek cümle sonuç, deterministik şablon ("Stronger on 4 of 5 lifts. Down 3.8 kg.") + "12 weeks · 11 on track" ·
   **Güç:** hareket çipleri, gerçek en iyi set ve başlangıçtan farkı, haftalık en iyi set grafiği (tutulan haftalar vurgulu) ve **efor satırı**:
   kayıtlı RIR ve tekrar geçmişinden şablon ("Same 100 kg, now with 1 rep left." · "Up one rep a week since November." · "Stuck at 72.5 kg for
   3 sessions. Held this week."); yeni kural değil, sunum · **Kas başına set** (bu hafta / hedef; G1 K-11 hedef 10, kol K-61 6) ·
   **Kilo** 7 günlük ortalama ve grafik (U8) · **Tutarlılık** 12 hafta ızgarası, af haftası "spare week" diye görünür (U7, 06 B2) ·
   **Calls** geçmiş kararlar listesi (karar ekranını açar, ADR-077) · **Photos** foto haftası, "They stay on this phone".
3. **Aralık kuralı:** yenen kalori tahmin olduğu için hedefe karşı aralık gösterilir ("1,650-1,820 / 2,916"), hedefin kendisi tek sayı (U5).
4. **Kas haritası** tek bileşen: antrenman sonu (ADR-075 #7) ve İlerleme aynı veriyi kullanır: katalogdaki birincil kas, haftalık hedefin
   payı (0-1); sunucu hesaplar (`weekly_sets_per_muscle`, `arm_weekly_sets_min`).
5. Kelime hedefi ≤50 (ilk görünüm).

## Neden
İlk gün boş ekran yerine eyleme dönük hedefler: her hedef bir dokunuşla kayda gider (M2 çıkarım 7). Tek cümle sonuç kullanıcının okuduğu %20'ye
sığar (M3 §7.1). Efor satırı rakipte olmayan, Güray'ın RIR kuralını (G1 K-5) kullanıcının diline çeviren bir anlatım; kanıtı kullanıcının kendi
kaydı.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Panoyu korumak | Levent: "analitik", "en kötü ekran" |
| e1RM grafiği | Tahmin tek sayı olamaz (U5, B10); gerçek set yeterli |
| Hedefleri Bu hafta'ya koymak | Bu hafta ≤40 kelime ve tek kahraman |

## Sonuçlar
- Olumlu: beslenme sekmesi olmadan hedefler görünür; ilk gün değer.
- Olumsuz: sunucuda yeni özet hesapları (kas başına set, efor satırı verisi, sonuç cümlesi verisi).

## Geri dönmenin maliyeti
Düşük-orta: ekran ve özet ucu.

## Etkilenen
`apps/mobile/src/app/(tabs)/progress.tsx`, kas haritası bileşeni (`data/parameters/workout.json › muscle_map_areas`), backend progress özeti
(yeni alanlar), `contracts/openapi.yaml`, `data/copy/en.json › progress`.

## Doğrulama
Ekran testleri: ilk gün dört hedef ve her birinin hedef rotası; kilo grafiği 7 tartıdan önce yok · özet testi: kas başına set birincil kasla,
efor şablonu girdi tablosuyla · U5 testi: yenen kalori aralık.

## Ek 1 · Sonuç cümlesinin kilo değişimi (K-988, 2026-10-09, agent, teknik)
- **Yer:** `GET /v1/consistency` › `weightChange {kg, since}` (decision): tutarlılık kaydının yanında, aynı dönemle (`since` = kaydın başladığı
  gün, ilk karar). Training modülü measurement'a bağlanamadığı için (K-965 notu) İlerleme'nin güç özetinde değil.
- **Kural (U8):** bugün biten `trend_display_days` ortalaması eksi `since`'de biten ortalama (`WeightTrend`). Yalnız iki pencere okunur
  (`[since-6, since]`, `[today-6, today]`), bütün geçmiş değil. Tek gün değeri asla. Her pencere `min_weighins_per_week` tartı ister,
  pencere uzunluğuna ölçeklenmiş (yukarı yuvarlanmış `min · pencere / 7`; ikisi 7'yken aynı sayı) ve pencereler çakışmaz; yoksa alan yok.
  Yeni eşik yok (DataSufficiency'nin haftalık kuralı). Yuvarlama trend noktasıyla aynı (2 ondalık).
- **Kaynak:** motorun kendi tartıları: elle girilen ve düzenli Apple Health eşitlemesi (APPLE_HEALTH) sayılır; yalnız bir kez getirilen
  geçmiş (IMPORT) sayılmaz (ADR-053, karar penceresi gibi).
- **Yön (#522 incelemesi, düzenleyici kararı):** `direction` DOWN | UP | STEADY. Fark motorun `flat_margin_kg` payını aşmıyorsa STEADY
  (motorun "sabit hafta" okumasıyla aynı karşılaştırma: pay aşılmalı, `WeeklySpine`), aşarsa işaretine göre. Telefon kural işletmez,
  yalnız yönü yazar; yeni eşik yok.
- **Sunucu cümle yazmaz:** telefon `data/copy/en.json` şablonuyla yazar ("Down 3.8 kg.").
- **Reddedilen:** ilk tartıdan bugüne (tek gün değeri, U8) · `/v1/weight-trend`'den telefonda fark almak (telefon kural işletmez; yeterlilik
  kuralı sunucuda) · ilerleme özetine (training) koymak (modül sınırı).

## Ek 2 · İlk günden sonraya geçiş ve Cardio kutusu (K-979 boşluk taraması, 2026-10-14; ürün kararı: **Levent KABUL**)
- **Geçiş bölüm bölüm:** İlerleme tek bir anda "ilk gün" düzeninden çıkmaz; her bölüm kendi verisi gelince açılır: ilk biten seans → güç
  grafiği ve efor satırı, `trend_min_weighins` (7) tartı → kilo trendi (K-1018 `trendReady`), ilk karar → sonuç cümlesi ve Calls. Verisi
  olmayan bölüm ilk gün biçiminde kalır (hedef ya da kilit); boş grafik çizilmez. Açılma koşulları sunucu alanlarından okunur, telefon sayaç tutmaz.
- **Cardio kutusu kardiyo kaydını açar** ('+ › Cardio' dakika girişi), Antrenman sekmesini değil: diğer üç kutu da kendi kayıt yerine gidiyor
  (öğün, Apple Health); kullanıcı yürüyüşünde beklenen buydu (`prototip/kullanici-testi.md`).
- **Prototipten bilerek ayrılan:** efor satırında `EffortLine` türleri dışındaki cümleler yok; kardiyo sayısı `Program.cardio`'dan (ADR-074: 3 × 30).
- Yeni arka uç kartları: K-1016 (hafta hafta tutarlılık), K-1017 (ilk gün protein ve adım hedefi), K-1018 (kilo özeti).

## Ek 3 · İlerleme B: güç grafiği, kas çubukları, kilo grafiği, Calls (K-979 PR B, 2026-10-15, agent, teknik)
- **Güç:** hareket çipleri programın sırasıyla; seçilen hareketin gerçek en iyi seti ve başlangıcı ("Started at 95 kg × 8"; fark telefonda hesaplanmaz),
  haftalık en iyi set çizgisi (`LiftProgress.weeks`; e1RM yok, B10). Çizgi en az iki haftayla çizilir (tek nokta çizgi değildir; boş grafik yok).
  Hiçbir hareketin iki haftası ve efor satırı yokken ilk gün biçimi (taban listesi) kalır. `held` haftalar halkayla işaretli. Efor satırı yalnız
  `EffortLine` türlerinden şablon (STUCK, EASIER, REPS_RISING); ek cümle yok (Ek 2).
- **Kas çubukları:** ilk karardan sonra "Sets per muscle" (bu hafta / hedef) harita yerine; ilk günler haritada kalır (ADR-078 #1).
- **Kilo:** `trendReady` ve pencerede `/v1/weight-trend` noktası varsa 7 günlük ortalama grafiği; `trendReady` yoksa ya da pencerede nokta yoksa
  tartı noktaları kalır. Pencere `data/parameters/progress.json › weight_chart_days` (12 hafta ızgarasıyla aynı dönem); tek nokta varsa yalnız değer.
- **Calls:** `GET /v1/decisions?limit=calls_shown` (`progress.json`, 12: bir hafta bir karar, ızgarayla aynı dönem); satır mevcut karar ekranını salt
  okunur açar (`/call?id=`), `DECLINED` "Not applied". Defter ekranı yüzeyden inmiş olduğu için (ADR-069 #3) ona giden yol yok; 12'den eskisi
  görünmez (açık soru: gerekirse "Show older" sayfalaması ayrı iş).
- **Grafikler SVG** (`react-native-svg`, mevcut bağımlılık); her grafiğin sesli metin özeti var.

## Ek 4 · Aksak haftanın adı: seri ya da seri dondurma dili yok (K-1541, 2026-12-16, agent, teknik / metin)
- **Bağlam:** mağaza "There is no streak to lose" / "Kaybedilecek bir seri yok" diyor. Uygulama ise aynı sayacın yanında "A single off week
  doesn't end your run", "1 forgiven week used" ve çıkartmada "1 spare week" (TR "sayılmayan hafta kullanıldı", "yedek hafta") diyordu. Sayaç
  kümülatif ve U7'ye uygun; çevresindeki dil seri dondurma (streak freeze) gibi okunuyordu (pazarlama denetimi, madde 7).
- **Karar:** motor davranışı aynen (tek aksak hafta SPARE, iç `currentRun` hiç gösterilmez). Kullanıcıya giden ad değişir:
  sayacın eki ve çıkartma satırı **"1 off week taken in stride"** / **"1 aksak hafta sorun olmadı"**; karar gerekçesi **"A single off week takes
  nothing away: your weeks on track stay counted."** / **"Tek bir aksak hafta hiçbir şey götürmez: hedefteki haftaların yerinde kalır."**
  (kısa: "One off week takes nothing away." / "Tek bir aksak hafta hiçbir şey götürmez."). Görev metnindeki "still counts in your weeks on
  track" önerisi alınmadı: SPARE hafta paydada sayılır ama hedefte sayılmaz, cümle yanlış olurdu.
- **Mekanik kapı:** `forbidden-phrases.json` U7 `streak-mechanics` kuralı ("your run", "spare/forgiven week", "streak freeze", "keep your
  streak"…; "no streak to lose" gibi olumsuzluk geçer), TR U7 kuralına "yedek hafta", "sayılmayan hafta". `Consistency.java` javadoc'u artık
  seri dondurmaya dayanmıyor; kaynak 04-faz3 §7.3 aynen. Sözleşmedeki SPARE açıklaması yeni adı söyler (yalnız açıklama, tip aynı).
- **K1 (gevşetmeyen, Levent'e toplu):** today-screen ve çıkartma testlerindeki metin beklentileri yeni metne; EN kural listesi testi U4+U6 →
  U4+U6+U7.

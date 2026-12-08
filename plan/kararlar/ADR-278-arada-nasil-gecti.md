# ADR-278 · "Arada nasıl geçti": kayıtsız günlerden dönüşte isteğe bağlı kısa özet; motor yalnız kanıt düşürür

- **Durum:** KABUL. Ürün kısımları (soru metinleri, bantlar, kart, duraklatma etkisi) Levent'in 8 Ara 2026 yetki devriyle ("karar ver,
  uygulamayı ilerlet; yarın ben bakarım") agent kararıdır ve **Levent'in incelemesi için işaretlidir**. Teknik kısımlar (şema, uç, okuma
  yerleri) agent kararı (ADR-019).
- **Tarih:** 2026-12-08 · **Karar veren:** agent (Levent'in devriyle) · **Kartlar:** K-1499 (karar + sözleşme), K-1500 (yemek: tipik gün
  okuması), K-1501 (sunucu: özet ucu, duraklatma), K-1502 (telefon: özet adımları, kısa boşluk kartı)
- **İlgili:** ADR-077 #5, #6, Ek 6, Ek 8, Ek 10, Ek 11, Ek 12 (dönüş akışı, durum, "Haven't trained") · ADR-038 (durum modu, duraklayan hafta)
  · ADR-250 (yenen kalori karara girmez) · ADR-090 #5 (tek sayı) · ADR-041 #66 (adım ve açılış kayıt değil) · ADR-053 (içe aktarılan tartı)

## Bağlam
Birkaç gün kayıt tutmayan kişi geri geldiğinde iki kötü yol var: her günü tek tek yeniden yazmak (yorucu, bırakılır) ya da hiçbir şey
söylememek (motor o günleri yalnız boşluk olarak görür). Bugünkü dönüş ekranı (ADR-077 #5) yalnız antrenman yükünü sorar
(EASE_BACK / PICK_UP / REBUILD) ve yalnız ≥ `return_prompt_days` (7) günlük boşlukta açılır. Levent'in fikri (8 Ara): kişiyi kendi tipik
gününe dayayıp ucuzca sormak, uzun boşluğu tek blok saymamak, "uygulama bunu benim için düşünmüş" hissi; motor sağlıklı kalmalı.

Kod haritası (origin/main, 8 Ara): motor yenen kaloriyi okumaz (ADR-250); uyumda kaydı olmayan gün protein ve adım paydasından düşer, planlı
seans ve tartı kaçırılmış sayılır; karar penceresi haftalık tartı ister, yetmezse `NoDecisionYet` (U3); beyan edilen durumlar yalnız bugünden
başlar, geriye dönük duraklatma yok; adımlar Apple Health'ten son 28 gün kendiliğinden gelir.

İki bağımsız inceleme (Codex, Antigravity) aynı brifle ayrı ayrı yapıldı; bu ADR'ye girenler aşağıda Opus tarafından doğrulananlardır.

## Kaynaklar (dış)
- **Hatırlama hatası ve eksik bildirim.** Biyobelirteçli OPEN çalışmasında 24 saatlik hatırlamada enerji eksik bildirimi ~%12-20, besin sıklığı
  anketinde ~%31-38; sosyal istenirlik eksik bildirimi öngörüyor. (*The OPEN Study*, 2003, pubmed.ncbi.nlm.nih.gov/12835280;
  *Psychosocial Predictors of Energy Underreporting*, 2004, pubmed.ncbi.nlm.nih.gov/15113717.) [doğrulanmadı: Codex aktardı, PubMed bu
  oturumda açılamadı.] Sonuç: geriye dönük
  gram/kalori sorulmaz; ancak yön (az, aynı, çok) ve sayılabilen olay (seans sayısı) sorulur.
- **Unutma günlerle artar.** Dört ve sekiz günlük gecikmede öğün atlama ve başka günden öğe karıştırma artıyor (*Errors in Memory for
  Dietary Intake and Their Reduction*, *Applied Cognitive Psychology*, 2000). [doğrulanmadı: Codex aktardı.] Sonuç: 2-3 günde gün gün, daha uzun boşlukta blok, en eski günler boş kalır.
- **Önceki uygulamalar.** MacroFactor kayıt arasında harcama güncellemesini kendiliğinden duraklatır ve ne zaman yeniden başlayacağını söyler
  ("Coaching Module: Logging Break", help.macrofactorapp.com, 2026'da açıldı, doğrulandı); normunun çok altında kalan günü check-in'de
  "eksik kayıtlı" diye işaretletir ("Coaching Module: Partial Logging", doğrulandı). Alınan: açık duraklatma, kolay dönüş; alınmayan: seri
  onarımı (U7).
- **Bozulan seri.** Bozulan seri sonraki katılımı düşürüyor, kişi kendini suçladığında etki büyüyor (Silverman ve Barasch, "On or Off Track:
  How (Broken) Streaks Affect Consumer Decisions", *Journal of Consumer Research* 49(6), 2023; çevrimiçi 2022; doğrulandı, özetle
  kısmen örtüşüyor: çalışma sağlam ve bozuk seriyi karşılaştırıyor). Sonuç: suçlama, "kaçırdın", seri dili yok.
- **Yeme bozukluğu duyarlılığı.** Bir yeme bozukluğu örnekleminde MyFitnessPal kullanıcılarının çoğu uygulamanın belirtilere katkı
  verdiğini bildirdi (*My Fitness Pal Calorie Tracker Usage in the Eating Disorders*, 2017, pubmed.ncbi.nlm.nih.gov/28843591)
  [doğrulanmadı: Codex aktardı]. Sonuç: iyi/kötü yemek
  etiketi yok, sayı yok, her soru atlanabilir.

## Karar sürücüleri
- **U1 / ADR-250:** özet cevabı sayı üretmez, kayıt yerine geçmez; yenen kalori hiçbir karara girmez.
- **U2:** özet bir kararı değişikliğe doğru itemez; yalnız kanıtı azaltabilir.
- **U7, U9:** suçlamasız, her soru atlanabilir, nedeni yanında, önceden doldurulmuş seçim yok; "Start from today" hiçbir şey göndermez.
- **V3:** cevaplar sağlık verisidir: rıza, silme, dışa aktarma; AI koça ve telemetriye gitmez.

## Karar
1. **Nerede.** (a) Dönüş akışında (boşluk ≥ `return_prompt_days`, ADR-077 Ek 8 ile aynı boşluk) antrenman seçiminden **önce** isteğe bağlı
   özet adımı; (b) Bu hafta'da kısa boşluk için hafif, kapatılabilir kart: kayıtsız tam gün sayısı `recap_min_unlogged_days` (2) ile
   dönüşün sorulmadığı boşluk arasında. Açılış: "Welcome back. Add a little context, or start from today?" (TR: "Tekrar hoş geldin. Biraz
   bağlam ekle ya da bugünden başla."). **"Start from today"** özetten tamamen çıkar ve hiçbir şey göndermez; dönüş akışında antrenman
   seçimi (kendi "Not now"uyla) gelir, kartta kart kapanır ve telefon o boşluk için kartı bir daha göstermez (cihazda, boşluğun son kayıt
   gününe bağlı; sunucuya gitmez).
2. **Boşluk ve bloklar** (sunucu sayar; telefon tarih hesaplamaz). Boşluk ADR-077 Ek 8'in boşluğudur: son kayıt günü (tartı, öğün, seans,
   kardiyo; adım değil) ile bugün arası. Sorulan günler son kayıttan sonraki gün ile dün arasıdır (bugün henüz bitmedi); sayısı
   `unloggedDays`. Hiçbir zaman tek cevap bütün günlere kopyalanmaz:
   | Kayıtsız gün | Bloklar | Parametre |
   |---|---|---|
   | 2-3 | her gün kendi bloğu (gün çipi) | `recap_day_by_day_max_days` (3) |
   | 4-14 | iki blok: hafta içi / hafta sonu (boş olan blok yok) | `recap_two_blocks_max_days` (14); hafta sonu `recap_weekend_first_day` (6, ISO cumartesi), `recap_weekend_days` (2) |
   | >14 | "son hafta" (son `recap_recent_days` gün, 7) + "ondan önce" (önceki 7 gün); daha eskiler boş kalır | `recap_recent_days` |
   Hafta sonu ülkeye göre değişir (U11): sabit kodda değil parametrede; tek değer bütün kullanıcılara uygulanır (sınır, Sonuçlar'da).
3. **Sorular** (her biri bir sayfa, bloklar satır satır çip; her soru atlanabilir; hiçbir çip önceden seçili değil; nedeni sorunun altında; en
   çok 5 soru = U9 anomali bütçesi, dönüş anomalidir):
   - **Yemek:** kişinin kendi yakın, **tam** kayıtlı günü gösterilir (son `recap_anchor_lookback_days` (28) gün içinde en az
     `recap_anchor_min_meals` (3) öğünlü günler; kalori orta noktası bu günlerin medyanına en yakın olan, eşitlikte en yeni). Öğünleri ad ve ev
     ölçüsüyle (kaydedildiği miktar birimiyle) gösterilir, **kalori ve gram yazılmaz**. Böyle gün `recap_anchor_min_days` (4) taneden azsa
     çapa gösterilmez, soru yine sorulur. Seçenekler: About the same / Ate less / Ate more / Varied / Not sure. Kalori yalnız hangi günün
     gösterileceğini seçer; gösterilmez, saklanmaz, karara girmez (ADR-250).
   - **Adım:** APPLE_HEALTH rızası varken hiç sorulmaz (Health son 28 günü kendisi doldurur); yoksa yalnız bütün günlerinde adım sayısı
     olmayan bloklar için: Usual / Less / More / Not sure.
   - **Antrenman:** planın haftalık seans sayısı bağlam olarak yazılır (program yoksa profilin günleri; sıfırsa soru yok). Blok başına sayı:
     0 … bloğun gün sayısı ya da Not sure.
   - **Tartı:** bugün tartı yoksa (içe aktarılan sayılmaz, ADR-053) tek, isteğe bağlı "Weigh in today" teklifi; akışın en sonunda, dönüş cevabı
     gönderildikten sonra açılır (bugünkü tartı boşluğu kapatır, önce açılsaydı dönüş cevabı CONFLICT alırdı).
   - **Artı bir soru:** "Did those days look like your usual plan?" Yes / Partly / No. Neden sorulmaz (V4; serbest metin yok).
4. **Motor (U1, U2, ADR-250).**
   - Cevaplar tarihli, düşük güvenli **bağlam** olarak saklanır: yeni tablo `decision.gap_recap` (boşluğun son kayıt günü başına bir satır;
     aynı boşluğa ikinci gönderim yerine geçer). Sağlık verisidir: uç HEALTH_DATA rızası ister (yoksa 403 CONSENT_REQUIRED, telefon özeti
     atlar); rıza geri çekilince ve hesap silinince silinir; dışa aktarmada `gapRecaps`; AI koça, telemetriye, loga gitmez.
   - Cevaplar **protein günü, adım günü, seans, öğün yaratmaz; uyumu ve hiçbir hedefi değiştirmez.**
   - **Tek motor etkisi, duraklatma:** bir blok için Partly ya da No, o bloğun günlerini (yalnız boşluğun kayıtsız günleri; başka bir durumun
     zaten kapsadığı günler hariç) geriye dönük duraklatır: `decision.declared_state`'e yeni tür `OFF_ROUTINE` satırları (ardışık günler bir
     satır), özetin kimliğine bağlı (özet silinince ya da yeniden cevaplanınca onlar da gider). `OFF_ROUTINE` `/v1/state` ile beyan edilemez
     (VALIDATION_FAILED), hep dünden önce biter, yani hiç "şu anki durum" olmaz ve STATE_STILL sorusunu doğurmaz. Takvim bilgisidir
     (`isHealthData` false), ama özete bağlı olduğundan özetle birlikte silinir.
   - **Duraklatmanın okunduğu yerler:** (a) check-in haftasının (bugün ve önceki 6 gün) bir günü duraklatılmışsa çağrı `NoDecisionYet /
     declared_context` (ADR-038 #3; güvenlik ağı önce çalışır, U13); (b) tutarlılık kaydı: o hafta ne on-track ne kaçırılmış (ADR-038 #4, U7);
     (c) kaçan seans sorusu o günlerde sorulmaz; (d) ilk haftaların risk sinyali o haftadan okunmaz. **Okunmadığı yerler:** uyum penceresi
     ve antrenman durumları/eğilimi (kaçan plan haftaları). Gerekçe aşağıda (Neden #2).
   - **Antrenman sayısı 0:** check-in haftasının geçmiş günlerinin (bugünden önceki 6 gün) hepsi seans sayısı 0 cevaplı bir blokta ve
     kayıtta o hafta hiç seans yoksa, motorun antrenman cevabı `NOT_TRAINED` olur (ADR-077 Ek 12'nin anlamı: olgu, eğilim değil); soru o
     hafta yeniden sorulmaz. Kayıt bir şey okuyorsa kayıt kazanır (ADR-091 Ek 7); check-in'de verilmiş açık cevap kazanır.
5. **Dil.** Suçlama yok, seri yok, "you missed" yok, "telafi" yok (U7). **Yeme bozukluğuna duyarlı yazım notu:** yemek için iyi/kötü,
   temiz/kirli, "cheat", "on track/off track", "overate", "binge" yok; seçenekler yalnız yön söyler (less/more/same/varied); hiçbir soruda
   kalori, gram, porsiyon sayısı istenmez; çapa günü "örnek gün" değil "kaydettiğin bir gün" diye adlandırılır (ideal gibi okunmasın).

## Neden
1. **Sayı değil yön.** Hatırlanan kalori ve gram düzenli olarak eksik bildiriliyor ve günler geçtikçe bozuluyor; yön soruları ve sayılabilen
   olay (seans) bunun dürüst sınırı. Bu yüzden cevap hiçbir sayıya dönüşmez (U1) ve kayıt yerine geçmez.
2. **Neden uyum penceresinde okunmuyor (Levent'in "o haftalar karar penceresinden çıkar" sözünden sapma).** Uyumdan duraklayan haftayı
   çıkarmak, boşluğun düşürdüğü uyumu yükseltir: kayıt yalnızken `FixAdherence` (plan değişmez) çıkan bir hafta, "No" cevabıyla bir kalori
   değişikliğine açılabilir. Bu, Levent'in koyduğu kuralı (özet kararı değişikliğe doğru itemez, U2) bozar; kişi istediği yöne bir cevapla
   ulaşırdı. Kural kazanır: duraklatma yalnız kararı **bekletir** (check-in haftası) ve tutarlılıkta suçlamaz; sonraki haftaların penceresi
   kaydı olduğu gibi okur. O haftalarda tartı da olmadığından pencere zaten haftalık tartı kapısında bekler (ADR-038 #6), yani boşluk
   kendiliğinden karara girmez. Bu sapma Levent'in incelemesine işaretlidir.
3. **Ispat edilebilir.** İki etki de motorun sırasından türer: durum kapısı güvenlik ağından sonra, gerisinden önce (ADR-038 #3) ve
   `NOT_TRAINED` hiçbir kapıda değişiklik üretmez (ADR-077 Ek 12). Özellik testi: her girdi için özetli karar, özetsiz kararın aynısı ya da
   `NoDecisionYet`.
4. **Kart kısa boşlukta, akış uzunda.** 2-6 gün H9 §1.3'ün kısa arasıdır (kayıp yok): tam ekranla durdurmak orantısız, kart yeter. 7+
   gün zaten dönüş ekranını açıyor; özet onun önüne girer, ikinci bir ekran açılmaz.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Cevabı tahmini kayıt olarak yazmak (ör. "aynı" → çapa gününün kalorisi) | Uydurma sayı (U1); ADR-250 kaloriyi karara sokmaz; MacroFactor'ın eksik gün hatası: yanlış tahmin boş günden kötü |
| Cevabı uyumda geniş belirsizlikle saymak | Kaynaklı bir genişlik yok (U14); yön cevabı sayıya çevrilemez |
| Uyumdan da duraklatmak (saf ADR-038 yeniden kullanımı) | Neden #2: bir cevap `FixAdherence`'ı değişikliğe açabilir (U2) |
| Uzun boşluğu tek blok sormak | Levent'in açık kuralı; hatırlama günlerle bozuluyor |
| Bütün boşluğu gün gün sormak | Yük; 4+ günde hatırlanan şey gün değil genel tablo |
| "Neden yoktun?" sorusu ya da serbest metin | V4 / GDPR Art. 9 özel veri davet eder; utandırır; LLM'e metin gider |
| Adımı her zaman sormak | Health bağlıysa veri zaten var; gereksiz soru U9'u yer |
| Kartı sunucuya "kapattı" diye kaydetmek | Kapatmak cevap değildir; hiçbir şey göndermeme sözü (#1) |

## Sonuçlar
- Olumlu: dönen kişi her günü yeniden yazmadan bağlam verir; o hafta yanlış okunmaz; seri dili yok; motor hiçbir yeni sayı okumaz.
- Olumsuz / bedel: yeni tablo ve uç; `declared_state`'e bir tür ve bir sütun; hafta sonu tek parametre (cuma-cumartesi hafta sonu olan
  ülkelerde bloklar kayık olur; düzeltme kullanıcı ya da ülke bazlı parametre ister, ayrı iş); kart kişinin bugün bir şey kaydetmesiyle
  kaybolur (boşluk son kayıttan sayılır; bilinçli: kayıt geldiyse kişi zaten dönmüştür).

## Geri dönmenin maliyeti
Orta: tablo + sütun + tür (göç), uç ve telefon adımları. Motor kuralı eklenmedi; yalnız mevcut durum kapısına yeni bir girdi ve
mevcut `NOT_TRAINED` anlamına yeni bir kaynak.

## Etkilenen
`contracts/openapi.yaml` (`/v1/return/recap`, `RecapPlan`, `RecapAnswer`; `StateKind.OFF_ROUTINE` sunucu PR'ında, motor enum'uyla birlikte) · nutrition (`MealTotals.typicalDay`) ·
decision (`GapRecap`, `RecapService`, `RecapStore`, `RecapController`, `StateStore`, `WeekLogs`, `DecisionService`, `DecisionAccountData`,
`StateController`) · engine (`DeclaredContext.OFF_ROUTINE`) · `data/parameters/windows.yaml`, `nutrition.yaml` · `docs/yasal/veri-envanteri.json`
· `docs/yasal/site/privacy.md` (taslak satır, yorum içinde) · mobil `src/return/*`, `src/app/return.tsx`, Bu hafta kartı, `data/copy/en.json`, `tr.json`.

## Doğrulama
- Motor özelliği (jqwik): her anlık görüntüde durum bağlamı eklenmiş karar = özetsiz karar ya da `NoDecisionYet`; `UNKNOWN` yerine
  `NOT_TRAINED` = aynı eylem ya da `NoDecisionYet`.
- `GapRecapTests` (saf): bant sınırları (1, 2, 3, 4, 14, 15 gün), hafta içi/hafta sonu, son hafta + önceki, eski günler boş, duraklatma
  günleri yalnız Partly/No bloklarından ve başka durum dışı.
- Uç testleri (CI'da veritabanıyla): rızasız 403, boşluksuz 404, yanlış blok 400, ikinci gönderim yerine geçer, rıza geri çekilince ve
  hesap silinince satırlar ve duraklatmalar gider, dışa aktarmada `gapRecaps`, `OFF_ROUTINE` `/v1/state`'e konamaz.
- Telefon (jest): "Start from today" hiçbir istek göndermez; Health rızasında adım sayfası yok; çip önceden seçili değil; kart kapatılınca
  aynı boşlukta yeniden çıkmaz.
- Simülatör: 2 günlük kart ve 9 günlük dönüş akışı kareleri.

## Gizlilik politikası taslak satırı (Levent onayı bekliyor; metin hukuku Levent'te)
"When you come back after a few days without logging, you can add a short recap (how eating, steps and training compared with usual, and
whether those days followed your usual plan). It is kept as health data under your consent, never sent to the AI coach or used for
analytics, and deleted when you withdraw consent or delete your account."

## Ek 1 · Duraklatma yalnız 3 gün ve üstü boşlukta (K-1503, 2026-12-08; ürün kararı: **Levent, 8 Ara: "Yalnız 3 gün ve üstü"**)
- **Neden:** #4'teki duraklatma mevcut "haftanın herhangi bir günü" kuralını (ADR-038 #4) kullanır; 2 günlük boşluğa verilen tek bir
  Partly/No o check-in haftasının kararını bütünüyle bekletiyordu (ilk sürümün Levent'e soru 5'i).
- **Karar:** Partly/No yalnız boşluk `recap_pause_min_gap_days` (3, `windows.yaml`, urun) kayıtsız gün ya da daha uzunsa günleri
  `OFF_ROUTINE` olarak duraklatır. Daha kısa boşlukta cevap bağlam olarak saklanır (`gap_recap`), hiçbir gün duraklamaz, o haftanın kararı
  bekletilmez. Kural sunucuda, duraklatmanın yazıldığı tek yerde (`GapRecap.pauses`, `RecapService.answer`).
- **Telefon metni:** olağan plan sorusunun neden satırı artık iki durumda da doğru: "Days off your usual plan are read with that in mind.
  Nothing counts against you." (TR: "Olağan planın dışındaki günler buna göre okunur. Hiçbiri aleyhine sayılmaz."). Kart metni kararın
  bekletildiğini söylemiyordu, değişmedi.
- **Doğrulama:** `GapRecapTests.onlyAGapOfThreeDaysOrMorePausesItsDays`, `RecapApiTests.aTwoDayGapsNoIsKeptAsContextAndPausesNothing`
  (2 gün: duraklatma yok, check-in haftasında durum yok); 3 günlük No'nun duraklattığını mevcut
  `anAnswerIsKeptOncePerGapAndAPartlyOrNoPausesItsDaysOnly` gösterir. Özellik testleri değişmeden yeşil.
- Neden #2'deki sapma (duraklatma uyum penceresine girmez) Levent'in incelemesinde açık kalır.

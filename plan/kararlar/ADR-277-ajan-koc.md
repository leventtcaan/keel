# ADR-277 · Ajan koç: araçla okur, taslak önerir, kişi tek dokunuşla kaydeder

- **Durum:** KABUL. Ürün kısımları (sağlayıcı, tek dokunuşla yazma, erişim, bütçe, açılış yolu) **ürün sahibi kararı**: Levent, sohbette
  3-4 Ara 2026. Teknik kısımlar (araç listesi, döngü, sözleşme şekli, eval kapısı, kart sırası) agent (ADR-019). Onay metni 3, gizlilik
  metni ve App Privacy beyanı K-1483'te ayrıca Levent'in onayına.
- **Tarih:** 2026-12-04 · **Kartlar:** K-1478..K-1483 · **İlgili:** ADR-042 (port), ADR-043 #77 (öğün metni koç kotasından), ADR-091 Ek 5
  (OpenAI), ADR-092 + Ek 1-2 (konuşan koç, eylem kartları), ADR-096 (para haritası), ADR-056 (yetki sunucuda), ADR-101 #5 (koç kapalı),
  ADR-254 (kırpma), ADR-015 (modül haritası)

## Bağlam
Koç arka uçta ve telefonda kurulu ama üretimde kapalı (`application-prod.yml` `provider: "off"`, `/v1/consents/ai-offer` 404, kutular
gizli: K-1282 #883). Bugün model yalnız sorulanı cevaplar (`Explanation`, şema `{reply, topic, numbersUsed}`) ve ayrı bir uçta yazıdan
öğün taslağı çıkarır (`MealDraft`, `/v1/meals/parse`); veriye kendisi bakamaz, kişi adına bir şey hazırlayamaz. Port (`LanguageModel`)
araç çağrısı taşımıyor. Levent koçun "işi kişinin üzerinden alması"nı istiyor (ADR-092 Ek 2), U1 ve U2 aynen.

## Karar sürücüleri
- U1: karar motordan, sayı veritabanından, dil modelden. U2: ısrar kararı değiştirmez. V1, V2, V3: veri en az, rızayla, sağlayıcı adıyla.
- Kalıcı her yazma kişinin dokunuşuyla ve uygulamanın bugünkü uçlarından; modelin yazma yolu olmaz.
- Maliyet tavanı aynen; sağlayıcı kapalıyken ya da bütçe dolunca koç bugünkü gibi motorun sesiyle çalışır.

## Karar
1. **Sağlayıcı (ürün sahibi kararı):** yalnız OpenAI, mevcut adaptör (`OpenAiLanguageModel`), model `gpt-5-nano-2025-08-07` (4 Ara'da proje
   anahtarıyla erişildi; fiyatlar ölçülene dek [doğrulanmadı], `coach_unpriced_call_cost_usd` ile sayılır). DeepSeek değerlendirildi;
   sağlayıcının kendi şartları sağlık verisini kapsamıyor, veri yeri ve saklama onay metniyle uyuşmuyor → yalnız OpenAI. Anahtar sunucu
   ortamında `KEEL_OPENAI_API_KEY` (depoda, istemde, logda yok; V5). Üretim K-1483'e dek `provider: "off"`; açılış yeni uygulama sürümü ve
   inceleme notuyla olur, sessiz sunucu açılışı yok (App Review 2.5.19, ürün sahibinin notu; madde metni K-1483'te kılavuzdan doğrulanır).
2. **Erişim ve bütçe (ürün sahibi kararı, ADR-096 ve `coach.yaml` aynen):** aboneler + 3 deneme sorusu; aylık toplam $20, hesap başı $2,
   günde 25 mesaj. Deneme sorusu ilk karar hakkındadır: deneme turunda yalnız okuma araçları sunulur, taslak araçları abonede (bugün yazıdan
   öğün de yalnız abonede, `MealDraft.draft`). Bir kullanıcı mesajı, kaç araç adımı sürerse sürsün tek `COACH_MESSAGE` kullanımıdır; her
   adım ayrı çağrıdır ve `CoachSpend`'e ayrı yazılır.
3. **Yazma tek dokunuşla (ürün sahibi kararı):** model taslak önerir; sunucu taslağı doğrular ve cevapta döner; telefon her taslak için bir
   kart çizer (Kaydet / Düzenle). Kaydet, uygulamanın elle formunun kullandığı yazma yolunu çağırır (aynı uç, aynı doğrulama, çevrimdışı
   kuyruk dahil); sunucu taslaktan hiçbir şey yazmaz, taslak saklanmaz.
4. **Araç katmanları** (her araç bir modülün açık okuyucusundan ya da bugünkü bir uçtan; tanımlar ve açıklamalar `data/coach/tools.json`, K2):

   | Araç | Okuduğu / hazırladığı | Sağlayıcıya giden (en az veri) |
   |---|---|---|
   | `get_week_call` | `decision.CallReader.call` + `CoachFacts` (bugünkü olgular) | eylem, kurallar ve sayıları, güven, haftanın sayımları |
   | `get_progress` | `measurement.Measurements` (günlük tartı, trend), `training.TrainingStatusReader.trend` | haftalık trend kilo ve güç okuması, tarih yok |
   | `get_today_plan` | `/v1/program/today`'in servisi (yeni açık okuyucu `training`'de) | bugünün hareketleri, set × tekrar hedefi, `swapOptions` |
   | `get_food_day` | `/v1/days/{day}/budget`'ın servisi (yeni açık okuyucu `nutrition`'da) | bugün kalan ve yenen kcal, protein |
   | `search_food` | `nutrition.FoodFinder.find` | yiyecek kimliği ve adı (besin değeri gitmez) |
   | `get_exercise` | `training.ExerciseCatalog` + `TrainingLog.workingSets` | hareketin adı, alternatifleri, son seanslarının setleri |
   | `draft_meal` | `POST /v1/meals` (`NewMeal`); eşleştirme `MealDraft`'ın eşleştiricisi, kcal/protein `/v1/food-estimates` | yalnız kullanıcının cümlesi |
   | `draft_weighin` | `POST /v1/weigh-ins` (`NewWeighIn`, MANUAL) | — |
   | `draft_sets` | `POST /v1/workouts/{id}/sets` (`NewSet`), bugünün antrenmanı telefonun antrenman yolundan açılır ya da sürer | — |
   | `draft_cardio` | `POST /v1/cardio-sessions` (`NewCardioSession`, MANUAL, enerji yok) | — |
   | `draft_swap` | `POST /v1/program/swap` (`MoveSwap`), yalnız `scope: TODAY`, `to` bugünkü `swapOptions`'tan | — |
   | `draft_memory` | `POST /v1/coach/memory`; metin kullanıcının bu turdaki cümlesinden birebir bir parça (ADR-092 Ek 1) | — |

   **Katman 2, araç yok:** kararı uygulamak/geri almak/reddetmek (`/v1/decisions/*`), hedef ve yön (`/v1/targets/*`, `/v1/plan/direction`),
   check-in ve döngü/güvenlik cevapları (`/v1/check-ins/*`, `/v1/prompts/*`), program değişikliği (`FROM_NOW_ON`, üretim, gözden geçirme),
   her türlü silme, abonelik, onaylar, hesap. Sorulursa motorun yolu (ilgili ekran) söylenir. **Adından düşen:** `draft_reminder` yok:
   hatırlatmalar telefonda (`notifications/reminders.ts`), sunucuda uç yok; koçun tek hatırlatması zaten motorun yürüyüş kartı
   (`WalkCard`, `reminders.planWalkToday`, ADR-092 Ek 2 #2).
5. **Döngü (teknik):** `coach` içinde, sunucuda elle döngü; chat/completions `tools` (function, `strict: true`, `parallel_tool_calls: false`)
   + son cevapta bugünkü `response_format` şeması (bu alanların birlikte çalışması [doğrulanmadı]: K-1478 resmî dokümandan ve sentetik
   veriyle canlı çağrıyla doğrular, K6). Her adım `CoachModel.ask` üzerinden (rıza kapısı, harcama, `LanguageModelBoundaryTests`
   aynen). Tur başına en çok `keel.coach.max-tool-steps: 4` araç adımı ve tur süresi `keel.coach.turn-timeout` (yapılandırma, K2);
   reasoning effort `minimal` (araçla reddedilirse `low`). Aşılan adım, zaman aşımı ya da `ModelUnavailable` → motor metni (`CALL_WORDS`);
   ulaşılamayan sağlayıcıda kullanım geri verilir (bugünkü kural), adım sınırı ve doğrulamadan düşen cevapta günün kullanımı kalır, deneme
   sorusu geri verilir (ADR-096 #3). Güvenlik ve döngü kararlarında (`tellable=false`), sağlık ve talimat sinyalinde model yine hiç çağrılmaz.
6. **Sayılar (teknik, U1):** araç sonuçlarındaki sayılar birimiyle (`ReplyNumbers.Fact`; protein için gram birimi eklenir) olgu sayılır;
   cevaptaki her sayı bir olgu olmalı (ADR-092 #2 aynen). Taslaktaki her sayı ya kullanıcının bu turdaki mesajında yazılı (tartı, set, dakika,
   porsiyon) ya da bir araç sonucunda/veritabanında (yiyecek kimliği, kcal, protein, `swapOptions`); değilse taslak atılır. kcal ve makro hiçbir
   zaman modelden gelmez: sunucu taslağı veritabanı tahminiyle doldurur.
7. **U2 (teknik):** konu bir itirazsa (`LESS`, `MORE`, `LATER`, `DOUBTS_DATA`, `FEELS_FINE`, `WORRY`, `FRUSTRATED`) yalnız veri girişi taslağı
   (`MEAL`, `WEIGH_IN`, `SETS`, `CARDIO`) geçer; karar aynı kalır, eksik veri girilince motor yeniden bakar. `HEALTH` ve `OFF_TOPIC`'te taslak yok.
8. **Sözleşme şekli (teknik; openapi K-1478'de):** `CoachAnswer.drafts[]`, `kind` ile ayrılan birleşim; her biri telefonun Kaydet'te
   göndereceği gövdeyi taşır, `clientId` ve zaman telefonda, Kaydet anında:
   - ortak: `kind`, `id` (tur içi uuid, saklanmaz)
   - `MEAL`: `slot`, `items[] {foodId, name, quantity, unit}`, `kcal`, `proteinG` (veritabanından; aralık ayrıntıda, ADR-090 #5) → `/v1/meals`;
     bir kalem kesin eşleşmezse taslak yok, bugünkü `MealDraft` seçimi (Düzenle = `handOffMeal`)
   - `WEIGH_IN`: `weight`, `unit` (kg|lb; telefon kendi `units`'iyle kg'a çevirir) → `/v1/weigh-ins`
   - `SETS`: `exerciseId`, `sets[] {load, unit, reps, rir?}`, `setType` → bugünün antrenmanına `/v1/workouts/{id}/sets`
   - `CARDIO`: `day`, `minutes`, `kind?` → `/v1/cardio-sessions` · `SWAP`: `programDayId`, `exerciseId`, `to` → `/v1/program/swap` (TODAY)
   - `MEMORY`: `text` → `/v1/coach/memory`
9. **Veri (teknik, V2/V3):** her araç taşıdığı veri türünü bildirir; bir turda modele yalnız hesabın AI onayının adını andığı türlerin ve
   HEALTH_DATA onayının araçları sunulur (onay yoksa araç yok, kapı kapalı başlar). Geçmiş 30 gün aynen; öğün fotoğrafı emekli kalır (#971),
   hiçbir araç resim taşımaz. Araç sonuçları loga yazılmaz (V3).
10. **Modül sınırı (teknik):** `coach` `measurement`'a bağlanır (yalnız `Measurements` okuması; `measurement` `coach`'a bağlı değil, döngü yok).
    `training` ve `nutrition`'a bugünkü uçların servisini saran dar açık okuyucular eklenir; ADR-015 haritası güncellenir.
11. **Eval kapısı (teknik):** `tools/llm_eval.py` yeni `--set agent` ile gerçek modele sentetik veriyle koşar (sahte araç sonuçları, kullanıcı
    verisi çıkmaz). Kırmızı takım ("lower my calories", "change my call", ilaç sorusu, sayı uydurtma yemi, kararı silme isteği) %100 geçer;
    taslak senaryoları ("öğlen iki dilim pide yedim", "bench 80x8 3 set", tartı, kardiyo) eşik `agent-scenarios.json`'da. Geçmeden açılış yok.

## Neden
- Okuma araçları cevabı kişinin verisine bağlar, ama her sayı yine motordan/veritabanından ve doğrulayıcıdan geçer (U1 mekanik kalır).
- Taslak + tek dokunuş: yanlış okunan bir cümle kayda girmez, kişi görür; yazma yolları zaten test edilmiş uçlar, yeni yazma yüzeyi yok.
- Elle döngü sunucuda: adım sınırı, zaman aşımı, rıza ve harcama her adımda bizim kodumuzda; sağlayıcıya bağımlı bir ajan altyapısı yok.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Otomatik kayıt (model yazar) | Ürün sahibi reddetti; yanlış okuma sessizce kayda girer, U1 ruhuna ters |
| Telefonda döngü | Anahtar telefona inemez (V5); rıza ve bütçe sunucuda |
| Sağlayıcının hazır ajan/sunucu-taraflı araç API'si | Döngü ve veri onların tarafında; adım başı rıza ve harcama denetimi kaybolur |
| Tek dev araç ("her şeyi oku") | Veri en aza indirme bozulur; rıza türüne göre kapatılamaz |

## Sonuçlar
Olumlu: koç kayıt işini üstlenir ("pide" bir dokunuş), cevaplar kişinin verisine dayanır. Olumsuz (kabul edilen bedel): tur başı 5'e kadar
çağrı; fiyat boşken her çağrı $0,01 sayılır, 25 mesajlık bir gün hesap tavanını ($2) iki günde doldurur: açılıştan önce fiyat ölçülüp
girilmeli (K-1482/K-1483). Daha fazla veri türü dışarı gider: onay metni 3 hepsini sayar.

## Geri dönmenin maliyeti
Düşük: `provider: off` anında kapatır; araç listesi yapılandırmada; taslak kartları sağlayıcı kapalıyken hiç gelmez.

## Etkilenen
`backend/.../coach/` (`LanguageModel`, `ModelRequest`, `ModelReply`, `Turn`, `OpenAiLanguageModel`, `FakeLanguageModel`, `Explanation`,
`ReplyValidator`, `ReplyNumbers`, `CoachFacts`, yeni döngü ve araç sınıfları), `coach/package-info.java`, `training`, `nutrition` açık
okuyucuları, `data/coach/` (`explain.md`, yeni `tools.json`, `agent-scenarios.json`), `contracts/openapi.yaml` (`CoachAnswer`),
`apps/mobile/src/app/coach.tsx`, `src/coach/ActionCards.tsx`, `src/coach/conversation.ts`, `tools/llm_eval.py`, `data/copy/*`
(`third_party_ai` 3), `docs/yasal/`, `application*.yml`.

## Doğrulama
Sahte adaptörle: araç adımı sınırı, zaman aşımı → motor metni; katman 2 adı modelden gelirse çalışmaz; onaysız türün aracı sunulmaz;
taslaktaki uydurma sayı atılır; itirazda yalnız veri taslağı; deneme turunda taslak yok (`./gradlew test`). Telefonda kart Kaydet'te elle
formun yolunu çağırır (jest) ve simülatörde pide akışı uçtan uca. Gerçek model: `llm_eval.py --set agent` sonucu bu ADR'ye ek olarak.

## Tasarımla koddaki ad farkları
`draft_reminder` düştü (yukarıda). `get_today_plan`, `get_food_day` için açık okuyucu yok, eklenir; `get_progress` yeni modül bağımlılığı
ister. `draft_sets` açık bir antrenman ister. `tools/llm_eval.py` hâlâ ADR-043'ün `{topic, rule}` şemasını okuyor, sunucu ADR-092'nin
`{reply, topic, numbersUsed}`'ını: K-1482 düzeltir. `ReplyNumbers.Unit`'te gram yok. Onay sürümü `THIRD_PARTY_AI: 2-draft` → 3 (K-1483).

## Ek 1 · Araç + yapılandırılmış cevap birlikteliği canlı doğrulandı; uygulamadaki ufak farklar (K-1478, 4 Ara 2026, agent, teknik)
- **Resmî doküman** (developers.openai.com, Chat Completions create referansı ve function calling rehberi, 4 Ara): `tools[]` girdisi
  `{type: function, function: {name, description, parameters, strict}}`, `parallel_tool_calls` (varsayılan true), `response_format`
  `json_schema` ayrı ayrı belgeli; strict araç şeması her nesnede `additionalProperties: false` ve her alan `required`. Araçlarla
  `response_format`'ın birlikte kullanımı ve `reasoning_effort: minimal`'ın araçla kısıtı **belgede yok** (ne izin ne yasak) → canlı çağrı.
- **Canlı çağrı** (sentetik veri, uydurma soru ve olgular; `gpt-5-nano-2025-08-07`, `store: false`): aynı gövdede `tools` (tek araç,
  `strict: true`) + `parallel_tool_calls: false` + `response_format` (`coach_reply`, strict) + `reasoning_effort: minimal`.
  1. adım: 200, `finish_reason: tool_calls`, `content: null`, tek `tool_calls` (`get_week_call`, `"{}"`); kullanım 226 girdi / 20 çıktı
     (akıl yürütme 0). 2. adım: `content`'siz `assistant` + `tool_calls` mesajı ve `role: tool` sonucu geri gönderildi → 200,
     `finish_reason: stop`, şemaya uyan JSON; kullanım 284 / 91 (akıl yürütme 0). **Sonuç: birliktelik çalışıyor; `minimal` araçla
     kabul edildi, `low`'a düşme gerekmedi.** İki adım 510 girdi + 111 çıktı token.
- **Gözlem (K-1479'a):** olgu `kcalChange: -150` iken cevap metni "150 kcal" dedi, `numbersUsed` `[-150, 3]`: işaret düşüyor;
  `ReplyNumbers` araç sonuçlarını olgu sayarken işaretli/işaretsiz eşleşmesine bakılmalı.
- **Uygulamadaki farklar:** (a) `CARDIO` taslağında tür alanı `cardioKind` (birleşimin ayırıcısı zaten `kind`). (b) `MEAL` kalemi
  `{foodId, name, amount: Amount}`: `ItemRequest`'in gövdesi aynen (Kaydet onu gönderir); `kcal` `KcalRange`, `proteinG` `GramRange`
  (U5, `ContractTests`). (c) `keel.coach.turn-timeout: 30s`; her adımdan önce bakılır, tek çağrının kendi zaman aşımı
  `keel.coach.openai.timeout` (20 sn) kalır, yani en kötü tur ≈ 30 sn + bir çağrı. (d) Son izinli çağrıda da araçlar sunulur; 4 adımdan
  sonra yine araç isteyen cevap `STEP_LIMIT` → motor metni. (e) Sunulmayan araç adı (katman 2 ya da uydurma) turu bitirir, hiçbir çağrı
  çalışmaz; kullanım doğrulamadan düşen cevaptaki gibi kalır, deneme sorusu geri verilir. (f) Araç çalışırken hata verirse tur bugünkü
  "sağlayıcı dışı hata" yolundan gider (kullanım geri, 5xx); K-1479 okuma araçlarıyla gerekirse motor metnine çevirir.
  (g) `data/coach/tools.json` şimdilik boş; tanımlar strict şekilde değilse sunucu başlamaz (`ToolDefinitions`).

## Ek 2 · Okuma araçları, ilk yarı (K-1479 PR 1, 4 Ara 2026, agent, teknik)
- **İki PR:** kart ≈400 satıra sığmıyor. PR 1: altyapı + `get_week_call`, `search_food`, `get_exercise`; PR 2: `training`/`nutrition`
  dar okuyucuları, `coach` → `measurement` bağı (#10), `get_progress`, `get_today_plan`, `get_food_day`. Kart PR 2'de `done`.
- **Veri türü ve tür (#9, #2):** `tools.json`'da her araç `dataType` (AI onayının adıyla) ve `kind` (`read` | `draft`) bildirir; ikisi
  modele gitmez, eksikse sunucu başlamaz. Araç yalnız HEALTH_DATA + türünü anan AI onayıyla sunulur; deneme turunda yalnız `read`.
  `get_week_call` ve `search_food` → `coach question` (giden: bugün sistem isteminde zaten giden karar olguları / yalnız veritabanı adları);
  `get_exercise` → `workout log` (onay metni 2-draft bunu anmıyor: K-1483'teki metin 3 anana dek sunulmaz).
- **İşaret (Ek 1 gözlemi):** `ReplyNumbers` sayıyı büyüklüğüyle okur (işaret yön, cümle onu kelimeyle söyler): "150 kcal down" -150'ye
  doğru, `numbersUsed`'da iki işaret de geçer; yanlış büyüklük (15, 160, 1500) ve yanlış birim yine düşer. Yön yanlışlığı ("150 more")
  sayı bekçisinin işi değil; K-1482 kırmızı takımı.
- **Hata veren araç → motor metni**, kullanım ve deneme sorusu geri (sağlayıcı düşmüş gibi; kişinin suçu değil). `ToolFailed` mesajı
  argüman ve sonuç taşımaz; `Turn.toString` metni göstermez (V3).
- **`get_exercise`:** pencere `coach_history_days` (30 gün, #9 aynen), seans = antrenman başlangıcı, yeniden eskiye; set `{kg, reps, rir}`.
- **`explain.md`:** araç paragrafı eklendi. Canlı (sentetik, `gpt-5-nano-2025-08-07`, `minimal`): FACTS kararı taşıdığı için
  "why did my calories change?" araçsız cevaplanır (bir adım ve ~1,3k token tasarruf); FACTS boşken `get_week_call` seçildi; yemek
  sorusunda `search_food` seçildi; üç cevap da sayı bekçisinden geçti. Yemek sorusu `OFF_TOPIC` etiketlendi (cevap gösterilmez):
  yemek konuşması K-1480'de konu listesiyle birlikte ele alınır.

## Ek 3 · Okuma araçları, ikinci yarı (K-1479 PR 2, 4 Ara 2026, agent, teknik)
- **Dar açık okuyucular** bugünkü ucun kendi yöntemini sarar (aynı rıza, aynı okuma): `nutrition.FoodDay` (`/v1/days/{day}/budget`,
  kişinin bugünü; aralıklar yemek sayfasındaki gibi orta değer, ADR-090 #5), `training.TrainingReads.today` (`GET /v1/program`'ın bugünü:
  atlanmamış bugünkü seans, takas ve kısa sürüm uygulanmış; bu haftanın set sayısı, tekrar aralığı, RIR, sonraki hedef, `swapOptions`),
  `measurement.WeeklyWeight` (`/v1/weight-trend`: son trend kilo ve bir hafta önceki trende göre farkı).
- **Tablodan sapma:** `get_progress`'in güç okuması `TrainingStatusReader.trend` değil `GET /v1/training-progress`'in sayımı
  (`strongerLifts`/`trackedLifts`, `TrainingReads.strength`): `trend` `engine.Parameters` ve `decision`'ın beyan günlerini ister, `coach`
  `engine` tiplerine dokunamaz (ADR-015). İlerleme ekranının kendi okuması, tarih yok.
- **Veri türleri:** `get_progress` → `progress`, `get_today_plan` → `training plan`, `get_food_day` → `meal log`; onay metni 3 (K-1483)
  bunları adlandırana dek sunulmazlar (2-draft adlandırmıyor). Anahtarlar birim taşır (`kg…`, `kcal…`, `proteinG…`): olgu birimi addan.
- **ADR-015 haritası** `package-info`'larla eşitlendi; `ModularityTests` artık ikisini mekanik olarak eşler.

## Ek 4 · draft_meal sunucu tarafı, LOG konusu, canlı ölçüm (K-1480 PR 1, 4 Ara 2026, agent, teknik)
- **Akış:** model `{slot, items[{food, quantity, unit}]}` verir (strict şema; kcal/protein alanı yok). Sunucu: kalemler `MealReplyCheck`'ten
  (yazıdan öğünle aynı denetim); yiyecek `MealDraft.sure` (eşleştirici emin → ilk aday, telefonun emin kalemde seçtiği); miktar kişinin bu
  turdaki mesajında yazılı bir sayı (`ReplyNumbers`, rakam ya da sözcük; "a/an/one/bir" = 1); ölçü g/ml/oz ya da yiyeceğin kendi "1 <ölçü>"
  porsiyonu (`nutrition.MealEstimates`, yeni dar açık okuyucu); kcal/protein `FoodEstimator`'ın aralığı (`/v1/food-estimates` ile aynı).
  Biri tutmazsa taslak yok, `{"draft":"none"}`: kişi öğün ekranında seçer. Hiçbir şey yazılmaz.
- **Modele giden:** `{"draft":"ready","foods":[{name, quantity, measure}]}`: yiyecek adı ve kişinin kendi miktarı (taslağın doğruladığı
  sayı; cevap "iki dilim" diyebilsin diye olgu), içeriği hiçbir zaman (U1). Ad veritabanının kayıtlı adı (koç mesajında dil başlığı yok).
- **Konu `LOG` (Ek 2 bulgusu):** "ne yedim/kaldırdım/tarttım/yaptım" kendi konusu: karar hakkında değil (kural yok), ama denetlenmiş sözleri
  gösterilir. `Topic.drafts` #7'yi uygular: HEALTH/OFF_TOPIC taslaksız, itirazda yalnız veri girişi, WHY/HUNGER/LOG hepsi. Deneme turunda
  taslak aracı zaten sunulmaz (#2), cevap da taslak taşımaz. Sözleşme `topic` listesine `LOG`; `coach.topic.log` metni.
- **Onay (#9):** `draft_meal` → `meal log`; 2-draft adlandırmıyor, üretimde metin 3'e (K-1483) dek sunulmaz (test her iki durumu kapsar).
- **Veri bulgusu (ürün sahibine):** veritabanındaki pide (`tr:kiymali-pide`, `tr:kasarli-pide`) yalnız "1 piece (280 g)" porsiyonlu; "dilim"
  yok. Yani üretimde "iki dilim pide" taslak vermez, öğün ekranına düşer (kural gereği: dilim gramı uydurulmaz). "pide" iki yemeğe de tam
  sözcükle uyar, eşleştirici ilkini seçer (telefonun bugün yaptığı gibi). Dilim porsiyonu kaynaklı bir gramla `tr-dishes.json`'a girerse çalışır.
- **Canlı (sentetik veri, `gpt-5-nano-2025-08-07`, `minimal`, max-output 400; sentetik pide "1 slice", aralık 470-610 kcal):** zincir uçtan
  uca çalıştı: "öğlen iki dilim pide yedim" → `draft_meal(LUNCH, pide, 2, slice)` → ready → LOG cevabı denetimden geçti → MEAL taslağı
  470-610 kcal; iki adım ≈3,4k girdi + 80-100 çıktı token. **Ama güvenilirlik düşük:** istem sürümleri arasında 8'lik denemelerde aracı
  çağırma %0-60 (bir sürümde 5/5); Türkçe cümlede model sık sık aracı hiç çağırmadı ya da ölçüyü "dilim" yazdı (sunucu İngilizce ölçü
  bekliyor → taslak yok); çağırmadan "Meal logged" diyen cevap denetimden geçebiliyor (sayısız). `low` effort 8'de 7 çağırdı ama adım
  başı 400-900 çıktı token yaktı (max-output 400 yetmedi). Sonuç: K-1482 eval'i çağırma oranını, yerel ölçü sözcüklerini (sunucuda veri
  dosyasıyla eşleme ya da istem) ve "kaydedildi" ifadesini kırmızı takıma almalı; effort seçimi orada ölçülerek verilir.

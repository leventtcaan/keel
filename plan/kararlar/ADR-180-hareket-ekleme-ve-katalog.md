# ADR-180 · Hareket ekleme: katalog 138 hareket, eklemede teknik soru yok, kendi hareketi Gelişim'e ve motora bağlı

- **Durum:** KABUL (agent, teknik; 1.0.2, Levent'in 30 Kas tam yetkisiyle, `1.0.2/ORTAK.md`)
- **Kartlar:** K-1380 (katalog ve eşleştirme), K-1381 (kendi hareketinin kasları, motor ve Gelişim), K-1382 (ekleme akışı) · **Sürüm:** 1.0.2
- **İlgili:** ADR-035 ve Ek 1 (kendi hareketi; bu ADR #4-#5 ile değişir), ADR-099 (belgeden program), ADR-017 (çekim), ADR-094 (Sıcak defter),
  ADR-073 #4 (PATCH /v1/program), U1, U3, U5, U14, K2, K6

## Sorun
Levent'in programında her iki antrenmanın sonunda "Cable crunch" vardı. Belgeden içe aktarma tanımadı: katalog 40 hareketti, karın kası
hiç yoktu. Elle eklerken uygulama anlaşılmayan sorular sordu ("tek eklem mi?"), 3 setin nereden geldiğini söylemedi, sırayı sormadı;
eklenen hareket Gelişim'e (güç, kas haritası) girmedi, çünkü kendi hareketi kas taşımıyordu ve motor ona hiçbir kural uygulamıyordu
(ADR-035 Ek 1). Levent: "satıcısın ve her şeyi müşteriden bekliyorsun; onun yerine düşün".

## Karar
1. **Katalog 40'tan 138 harekete çıkar** (`data/exercises/`, 98 yeni). Kaslar free-exercise-db'den (yuhonas, Unlicense; her dosyada kaynak
   kimliği), kendi sözlüğümüze eşlenmiş; 98 kaydın kimliği ve ana kası Antigravity ile kaynağın kendisinde denetlendi, ana kası tutmayan 4
   kayıt kaynağa göre düzeltildi (pullover göğüs, high row üst sırt, kettlebell swing ve power clean arka bacak), kaynakta olmayan 2 kayıt
   çıkarıldı (pendulum squat, belt squat). Tek bilinçli sapma: halat hammer curl ön kol önde (Güray G1 K-67, hammer curl ile aynı).
   Yeni kaslar `abs`, `obliques`, `adductors` (`data/muscles.yaml`); gövde kasları üst vücudun küçük yük adımını alır (K-217).
   Kas haritası (`muscle_map_areas`) ve seçicide altıncı grup **Core** (`move_picker_groups`) eklendi.
   **Yeni hareketler `offered: false`:** aranır, belgede ve başka uygulamanın dosyasında tanınır, kaydedilir, sayılır ve ilerletilir; motor
   onları kendiliğinden önermez (değiştirme listesinin aynı kas kısmı, program incelemesinin tamamlaması). Motorun ölçüldüğü liste (kurucu 40)
   aynen kalır; hangisinin önerileceği sonraki koçluk kararı. Bir hareketin adıyla seçtiği alternatif önerilir (aynı tür, aynı ana kas, G1 K-36).
   **Bilerek dışarıda:** saniyeyle tutulan duruşlar (plank, wall sit: set modeli tekrar sayar), taşımalar (farmer's walk: mesafe), destekli
   makineler (assisted pull-up: fazla kilo kolaylaştırır, yük modelini ters çevirir), kardiyo hareketleri (burpee, box jump) ve lastik
   hareketleri (ekipman sınıfı yok). Bunlar kendi hareketi olur (#4).
2. **Kapsam ölçülür:** `data/import/move-names-eval.json`, programların ve salon kâğıtlarının yazdığı 208 ad (İngilizce, Türkçe, çoğul,
   yazım hatası, parantezde ekipman), 200'ü kataloğun 137 farklı hareketine. **Sonuç: 200/200 belgeden içe aktarmada kesin eşleşme,
   "Add a move" aramasında ilk üçte 200/200; bilerek dışarıdaki 8 ad hiçbir harekete eşlenmez** (`move-names-coverage.test.ts`).
   Önce (40 hareket, yalnız İngilizce adlar): cable crunch, deadlift, shrug, skull crusher, leg raise ve Türkçe adların hiçbiri.
3. **Adlar her dilde aranır** (`copy.inEveryLanguage`, `train/moveWords.ts`): telefonun dili ne olursa olsun Türkçe ("Kablo crunch",
   "Mekik", "Barfiks", "Scott curl") ve İngilizce adlar ve takma adlar eşleşir; çoğul tekil sayılır ("Crunches" crunch); arama
   kelime kelime ("crunch cable") ve boşluksuz ("pulldown"/"pull down") bulur, adı tam yazılan hareket en önde. Başka uygulamanın dosyasında
   parantezdeki ekipman kullanıcının sözüdür: başka ekipmanlı hareket önerilerde sonra gelir.
4. **Ekleme akışı (K-1382), Codex'in iki yönünden A ("tek sayfa, üç dokunuş") seçildi**, B'den hareketin sıradaki yeri alındı
   (`1.0.2/hareket-ekleme/yon/`). Katalogda bulunan harekete **teknik soru yok** (kas, eklem, ekipman katalogdan). Set ve tekrar önerisi
   programın kalıbından: günün aynı türden hareketlerinin en sık set sayısı ve tekrar aralığı, yoksa programın; program boşsa
   `program_new_move_sets` ve motorun türün aralığı; gerekçe tek satır ("3 × 12-15, like your other one-joint moves"). Sıra: sona (varsayılan),
   bir hareketin ardına, sonra sürükleyerek. Seansta kapsam iki düğme: birincil "Add to every <day>" (programa PATCH /v1/program, geri
   alınabilir değişiklik), ikincil "Just today". Katalogda yoksa **en çok iki insan dili soru:** "Where do you feel it?" (göğüs, sırt, omuz,
   biseps, triseps, ön bacak, arka bacak, kalça, baldır, karın) ve "What do you move?" (makine ya da kablo, serbest ağırlık, vücudun);
   adın kelimeleri cevabı biliyorsa seçili gelir (`own-move-words.json`); tür, yük modeli, tek taraf ve ekipmanın inceliği (dambıl/halter,
   kablo/makine) çıkarılır, küçük satırda görünür ve değiştirilebilir. ADR-035 #2'deki "sınıflama kullanıcıya sorulur" bunun yerine geçer:
   U1 korunur, çünkü çıkarım kararı değil hareketin tanımını verir ve kullanıcı görür.
5. **Kendi hareketi kas taşır ve motora bağlıdır (K-1381):** `training.custom_exercise.muscles` (göç), sözleşmede `NewCustomExercise.muscles`
   (isteğe bağlı; eski telefon göndermez). Kası olan kendi hareketi, katalog hareketiyle aynı kaynaklı kurallarla işlenir: sonraki seans hedefi
   ve yük ilerlemesi (türüne ve bölgesine göre, G6 K-33), seans içi tablo, Gelişim'de güç satırı, haftalık kas haritası ve hacim. ADR-035 Ek 1'in
   "motor kendi hareketine hiçbir kural uygulamaz" maddesi bunun yerine geçer: kurallar hareketin kimliğine değil türüne, bölgesine ve yük
   modeline bakıyordu; eksik olan bölgeydi (kas). Alternatif ve ısınma kendi hareketinde yine yok (kaynak yok, U14). Kası olmayan eski kendi
   hareketi bugünkü gibi kalır.

## Neden
Katalog dışı hareket kullanıcıya soru, motor için kör nokta ve Gelişim'de boşluk demekti. En sık 150-200 hareketi kaynaklı veriyle kataloğa
almak soruyu ortadan kaldırır; kalan uzun kuyruk için iki insan sorusu, motorun ihtiyacını (bölge, yük) karşılar. `offered: false`, 98 yeni
hareketin motorun ölçülmüş önerilerini (değiştirme ve inceleme testleri) bozmadan kataloğa girmesini sağlar.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Kataloğu genişletmeden ad eşlemesini gevşetmek | Cable crunch'ın kası hiç yoktu; gevşek eşleme yanlış harekete bağlar (U5) |
| Yeni hareketlerin hepsini motora önermek | Değiştirme listesi 3'ten 10'a çıkıyordu, inceleme GHR'yi leg curl'ün önüne koyuyordu; koçluk kararı |
| Kendi hareketinde dört teknik soruyu korumak | Levent'in şikâyeti; adın kelimeleri ve iki insan sorusu aynı bilgiyi verir |
| Seansta kapsamı varsayılanla sessizce seçmek | Programı habersiz değiştirmek ya da kişiyi her seans yeniden ekletmek; iki düğme tek dokunuş |

## Geri dönmenin maliyeti
Düşük: veri dosyaları, bir alan (`offered`), bir sütun.

## Etkilenen
`data/exercises/`, `data/muscles.yaml`, `data/copy/{en,tr}.json`, `data/parameters/workout.json`, `data/import/`, mobil `train/`, `import/`,
`copy/`; backend `ExerciseCatalog`, `SwapOptions`, `ProgramReviews`; K-1381: `CustomExercise*`, `SessionProgress`, `SessionTable`,
`ProgressController`, `contracts/openapi.yaml`.

## Doğrulama
`move-names-coverage.test.ts`, `document-common-moves.test.ts`, `moves.test.ts`, `import-match.test.ts`, `move-picker.test.ts`;
`ExerciseCatalogTests`, `SwapOptionsTests`, `ProgramReviewChangesTests`. K-1381 ve K-1382 kendi testleri ve simülatör kareleri
(`1.0.2/hareket-ekleme/`).

**K1 (ADR'den doğan, gevşetmeyen beklenti değişiklikleri, Levent'e toplu):** `import-match` katalog boyu 40 → 138 ve "Deadlift (Barbell)"
artık önerilen değil kesin `deadlift`; `move-picker` gruplara `core`, popüler karışıma `cable_crunch`, göğüs listesine yeni göğüs hareketleri,
A-Z sırası kimlikle değil görünen adla; `ExerciseCatalogTests` 30-40 sınırı önerilen hareketlere, tüm katalog 130-200.

## Ek 1 · 1.0.2 eklemeleri değişim önerilerine açıldı (2 Ara 2026, Levent: "diğerleri senin önerinle ilerle")
- **Ne:** 98 yeni hareket artık motorun değişim önerilerinde (Swap, Taken?) çıkar. **Yalnız değişimde:** program üretimi (şablonlar) ve program
  incelemesinin tamamlaması (`ProgramReviews`, `offered()`) aynı kalır; `offered: false` artık "programa ve tamamlamaya girmez" demektir.
- **Neden güvenli:** kas verisi kaynaklı (free-exercise-db, Unlicense, her dosyanın başında) ve agy ile doğrulanmıştı; değişim kuralları
  aynı (aynı tür, aynı ana kas ya da `swap_groups` ile duran kas, G6 K-35, G1 K-77), gün içinde zaten olan ve salonun olmadığını söylediği
  ekipman çıkar.
- **Sıra:** hareketin kendi alternatifleri, sonra ölçülmüş kurucu hareketler (aynı kas, sonra duran kas), sonra eklemeler (aynı sırayla),
  her grupta kimliğe göre. Kurucu listelerin başı değişmez.
- **Kod:** `ExerciseCatalog.swappable()` (bütün katalog) ve `isOffered()`; `SwapOptions` onları okur. Veri dosyalarının baş yorumu güncellendi.
- **K1 (Levent kararından, gevşetmeyen):** değişim testleri kurucu hareketler üzerinde aynen tutar; eklemeler için yeni test (sıra ve tür).
- **Codex incelemesinden:** (1) eklemeler yalnız adlarını bilen telefona: `X-Keel-Features` içinde `moves-1-0-2` (parametre `quota.yaml`,
  `subscription.json`); 1.0.1 eski listeyi aynen alır (ham kimlik göstermez). (2) Değişim isteği salon filtresi olmadan doğrulanır: salonun
  "yok" dediği yalnız önerilmez; Undo (eski hareketi yeni bir değişim olarak gönderir) barı olmayan salonda da çalışır. (3) `kettlebell_swing`
  `swap: false`: yükü salonun dambıl rafına yuvarlanırdı; kettlebell ayrı modellenene kadar öneri olmaz. (4) Sözleşmenin `swapOptions` sırası
  güncellendi, mobil tipler yeniden üretildi.

## Ek 2 · Aletsiz altı hareket (29 Ara 2026, K-1593)
- **Ne:** `bodyweight_squat`, `bodyweight_walking_lunge`, `bodyweight_glute_bridge`, `single_leg_glute_bridge`, `hamstring_slide`, `bodyweight_calf_raise`.
  Kaslar yine free-exercise-db'den (Unlicense), her dosyada kaynak kimliği. Baldır kaynakta yalnız dambılla var; aynı kalkışın dambılsız, tek ayak hâli
  alındı ve dosyada yazılı. Köprü kaynakta barsız "isolation", barlı "compound"; katalogdaki barlı köprüyle aynı tutuldu (compound).
- **Eski telefon almaz:** `needs_names: true` olan hareket yalnız `X-Keel-Features` içinde `moves-bodyweight` diyen telefona gider (hareket listesi ve
  değişim önerileri). Koç taslağı bu hareketleri hiçbir telefonda seçmez (`everyPhoneKnows()`): taslağın hangi telefona gideceği bilinmez. Mağazadaki
  sürüm bu işareti göndermez; adları içeren sürüm gönderecek (mobil iş, K-1588).
- **Kaynakta olmayan, bu yüzden eklenmeyen:** aletsiz omuz (pike push-up kaynakta yok, handstand push-up uzman işi), yan ve arka omuz, demirsiz sırt ve biceps.
- **Form görseli:** altısının da yok.

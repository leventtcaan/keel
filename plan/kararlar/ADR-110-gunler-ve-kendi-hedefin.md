# ADR-110 · Antrenman haftasında günler yerinde açılır; günlük hedefi kişi kendisi koyar, motor onun sayısından devam eder
- **Durum:** KABUL (Levent, 30 Kas 2026: hedefte "senin sayın, motor devam"; BMR altına "uyarıyla izin"; günlerde "A · satır yerinde açılır";
  hedeflerde "B · hedefler satırı"; sürüm "hepsi 1.0.1'e")
- **Tarih:** 2026-11-30 · **Karar veren:** Levent (öneren: agent; teknik ekler agent, ADR-019)

## Bağlam
Levent TestFlight'ta sıfır hesapla gezdi (30 Kas):
1. **Antrenman › This week** listesinde her satırın solunda büyük bir sayı var; bu ayın günü (`train.tsx` `row.session.date.slice(8, 10)`), yanında ay
   ya da gün yazmıyor. Sayaç ya da sıra numarası gibi okunuyor. Satıra dokunulamıyor; o günün hareketleri görünmüyor. Programı değiştirmenin tek yolu
   sağ üstteki "Edit" ve kullanıcı bunu bulamıyor.
2. Uygulama kalori, protein ve adım hedefi öneriyor; kişi kendine uyanı farklı hissederse **değiştiremiyor**. Ayarlar'da da yok (Levent "hepsi
   Ayarlar'da var" sanıyordu; kodda Ayarlar › You yalnız hedef yönü, boy, aktivite, doğum yılı değiştiriyor). Sözleşmede hedefi yazan uç yok:
   `Targets` "each a plan number set by calls" (`contracts/openapi.yaml`).

Rakip deseni (agy araştırması, iki iddia resmî yardım sayfasında doğrulandı, 30 Kas 2026): MacroFactor "Collaborative" programda hedefi kullanıcı koyar,
uygulama ilerlemeye göre kalori bütçesini ayarlamaya devam eder (help.macrofactorapp.com › Program styles). Carbon'da "Custom Macros" seçmek koçu
tamamen kapatır (help.joincarbon.com › Setting custom macro targets). Strong/Hevy kalıcı değişiklik ile bu seferlik değişikliği seans sonunda ayırır;
RP Hypertrophy "Repeat" anahtarıyla. Ham çıktı paylaşılan not klasöründe `hedef-gunler/agy-cikti.md`.

Taslaklar: `prototip/gorsel-yon/hedef-gunler/gunler-yonler.jpg`, `hedefler-yonler.jpg` (Codex, üçer yön).

## Karar sürücüleri
- U2: kararı ısrar değil veri değiştirir. Kişinin tercihi bir **başlangıç sayısı** koyabilir; sonraki kararı yine tartı verisi verir.
- U3: bir seferde tek değişken; kararın beklediği pencere dürüst kalmalı.
- Uygulamaya yabancı biri ayarı bulabilmeli: değiştirmek, sayının göründüğü yerden bir dokunuş uzakta.
- Motorun tezi korunur ("This one makes the call"): kendi sayısını koyan kişide koç kapanmaz (Carbon deseni reddedildi).

## Karar
1. **Günler (A):** This week satırının solunda gün + tarih ("THU / 3"); satırın altında hareket sayısı yerine ilk iki hareket ve kalanın sayısı
   ("Bench press, Barbell row +4"). Satıra dokununca satır yerinde açılır: günün hareketleri (ad + set × tekrar aralığı), "Edit this day" ve altında
   "Changes this day every week". "Edit this day" program düzenleyicisini o gün açık olarak açar (kalıcı, ADR-073 #4'ün yolu). Bugün seans yoksa
   açık satırda "Start" de olur (bugünkü kural, `startable`). Bugünü tek seferlik değiştirmek bugünkü kartın "Change"i olarak kalır.
2. **Hedefler (B):** Bu hafta'daki sayıların altında tek satır: "Targets  2,350 kcal · 150 g · 8,000 steps  Edit" → tek sayfa "Daily targets":
   Calories, Protein, Steps; her satırda geçerli sayı ve altında "Suggested …", kişinin koyduğu sayıda "Yours". Ayarlar › You'da da "Daily targets"
   satırı aynı sayfayı açar. "Back to suggested" her satırda tek dokunuş.
3. **Kimin sayısı (Levent):** kişinin yazdığı sayı hemen geçerli olur. Motor tartıyı izlemeye devam eder ve sonraki kalori kararını **kişinin
   sayısından** verir (adım K-107 gibi bu sayının üstüne); kararı uygulamak ya da eski planda kalmak yine kişinin (ADR-077 #3 Keep/Use). Koç
   kapanmaz.
4. **BMR altı (Levent):** kişi BMR tahmininin altında bir kalori yazabilir; açık bir uyarı görür ("below what your body uses at rest"), iki seçenekle:
   kendi sayısı ya da BMR. Motorun kendi kararları BMR altına inmez (SafetyNet aynen); düşük enerji ya da hızlı kayıp kuralı sonraki kararda kaloriyi
   yine artırabilir, uyarı bunu söyler.

## Ek 1 · Motorla birlikte yaşama (agent, 30 Kas 2026, teknik)
Kodda doğrulandı (`DecisionService`, `CallStore`, `PlanChange`, `WeekLogs`, `PlanTargets`, `InitialTarget`; alt ajan incelemesi + Opus okuması):
1. **Kayıt:** her elle değişiklik yeni tablo `decision.target_change`'e bir satır (account_id, changed_at, field `KCAL|PROTEIN|STEPS`, before, after).
   Kararların defteri (`weekly_call`) değişmez; elle değişiklik bir karar değildir, ama aynı şekilde zamana bağlı okunur.
2. **Kalori:** `PlanChange.calories` gibi: `target_kcal` = kişinin sayısı, `plan_start` = bugün (karar penceresi yeniden bekler, U3),
   `observing_maintenance` = false (kişinin sayısı formülün bakım tahmini değildir; izlenmez). Evre (`phase`, `phase_start`) değişmez, bu yüzden
   uyum penceresi (`phase_start`) aynen kalır. Plan satırı yokken (ilk kontrol gününden önce) kalori yazılamaz: satır "Set from your first check-in"
   der; protein ve adım yazılabilir (aşağıda). Plan satırını erken kurmak ilk hafta mantığını, başlangıç hedefini ve ilk planın bakım gözlemini
   değiştirir (`startingTarget` CONFLICT, `firstPlan`); bunun bedeli küçük bir bekleme değerinde değil.
3. **Protein:** bugün her okumada kilodan hesaplanıyor (`PlanTargets.of` › `MacroTargets.proteinG`), saklanmıyor. Yemek bütçesi, `PlanTargets` ve protein uyumu (`WeekLogs.asked`) kişinin sayısını okur; makrolar
   (karbonhidrat, yağ) kalorinin geri kalanından aynı kuralla bölünür. Protein ve adım plan satırı yokken de yazılabilmeli; bu yüzden kişisel sayıları
   plan satırında değil yeni tablo `decision.own_target`'ta (account_id birincil, protein_g, steps_per_day; null = önerilen).
4. **Adım:** kişinin adım sayısı `own_target.steps_per_day`. "Daha fazla hareket" kararı bugünkü gibi `steps_target_raised`'e çıkarır, asla indirmez;
   kişinin sayısı daha yüksekse kişininki kalır (max). Geçmiş günlerin adım hedefi (`WeekLogs.stepTargets`) kararların ve elle değişikliklerin
   zaman sırasıyla kurulur: bir değişiklik geçmiş haftaların uyumunu yeniden yazmaz.
5. **Geri alma / eski planda kalma:** bir kararın `planBefore`'u, kararla elle değişiklik arasında yazılan kişisel sayıyı silmez. En son karar,
   kendisinden sonra bir elle kalori değişikliği varsa geri alınamaz ve reddedilemez (CONFLICT; arayüzde Undo/Keep görünmez, "Your number is in force
   since …"). Bekleyen bir kalori kararı kişinin sayısından önce yapılmışsa bugünkü koruma zaten CONFLICT verir (`apply` hedef karşılaştırması).
6. **"Suggested":** kalori için kişinin ilk değişikliğinden önceki motor sayısı (değişiklik satırının `before`'u; o zamandan beri bir karar
   uygulandıysa kararın `planAfter`'ı). Protein için formül, adım için motorun sayısı. "Back to suggested" bu sayıyı geri yazar (kalori için yine
   `plan_start` = bugün; protein/adım için kişisel sayı silinir).
7. **BMR:** cevap kişinin BMR tahminini taşır (motorun girdisi, `SafetyNet`'in tabanı); telefon uyarıyı bununla gösterir, sayı uydurmaz (U1).
8. **Sözleşme:** `PUT /v1/targets` (`targetKcal?`, `proteinG?`, `stepsPerDay?`; gönderilen alan değişir) ve `DELETE /v1/targets/{field}` (önerilene
   dön); ikisi de `PlanTargets` + her alanın `suggested` ve `own` bilgisini döndürür. Sınırlar parametre dosyasında (K2): kalori, protein, adım için en az
   ve en çok değer.

## Neden
Levent'in seçimi MacroFactor Collaborative'e en yakın desen: kişinin hissi bir başlangıç noktası olur, koç veriye bakmaya devam eder (U2 bozulmaz:
ısrar kararı değiştirmez, kişi yalnız kendi sayısını koyar; sonraki kararı tartı verir). Elle değişikliği bir plan değişikliği gibi saymak (pencere
yeniden başlar) motorun "bir seferde tek değişken" kuralını korur. Ayrı değişiklik defteri, bugünkü iki gizli hatayı önler: geri almanın kişinin
sayısını sessizce silmesi ve adım değişikliğinin geçmiş haftaları yeniden yargılaması.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Ya koç ya sen (Carbon / MacroFactor Manual) | O metrikte ürünün tezini kapatır; Levent seçmedi |
| Değiştirme yok, yalnız açıkla | Kişinin "bana uymuyor" hissine cevap vermez; Levent seçmedi |
| Elle değişiklik pencereyi yeniden başlatmasın | Pencere iki farklı kaloriyi karıştırır; karar yanlış kaloriyi yargılar (U3) |
| İlk kontrolden önce plan satırını erken kurmak | İlk hafta mantığı, başlangıç hedefi ucu ve bakım gözlemi değişir; risk kazancından büyük |
| Gün sayfası (B) / gün şeridi (C) | Levent A'yı seçti: bağlam kaybolmaz, yeni ekran yok |

## Sonuçlar
- Olumlu: sayı göründüğü yerden değişir; motor ve kişi aynı sayıda buluşur; geri alma ve geçmiş uyum dürüst kalır.
- Olumsuz: yeni göç (V68), yeni uç, motorun okuduğu üç yer (plan, protein uyumu, adım geçmişi) değişir; 1.0.1 yeni production derlemesi bekler.
- İlk kontrolden önce kalori yazılamaz (en çok 7 gün); satır bunu söyler.

## Geri dönmenin maliyeti
Orta: tablo ve uç kalır, arayüz satırı gizlenebilir; kişilerin koyduğu sayılar silinirse önerilene dönerler.

## Etkilenen
`backend/.../decision` (DecisionService, CallStore, PlanTargets, WeekLogs, yeni OwnTargets), `V68__decision_own_targets.sql` (`target_change` + `own_target`), `contracts/openapi.yaml`,
`data/parameters/targets.yaml` (sınırlar), mobil `(tabs)/train.tsx`, `train/week.ts`, `edit-program`, `today/TodayBlock`/`TodayNumbers`,
yeni `daily-targets` ekranı, `settings/YouSection.tsx`, `data/copy/*.json`. ADR-073 #4 (düzenleyici), ADR-077 #3 (Keep/Use), ADR-020 L-13, K-107, K-216.

## Doğrulama
Kartlar K-1310 (backend), K-1311 (mobil hedefler), K-1312 (mobil günler); testleri kartlarda. Simülatörde önce/sonra Levent'e.

## Ek 2 · Kendi kalori hedefi ilk günden (orkestratör, sahibin tam yetkisiyle, 1 Ara 2026; uygulama agent, K-1415)
- **Bağlam:** sahip ilk günlerinde ekranda 2.700'ü gördü, 2.200 istedi, değiştiremedi: Ek 1 #2 kalori satırını ilk kontrole kadar kapatıyordu
  ("Set from your first check-in"). Bu Ek, Ek 1 #2'nin o kısmının yerini alır.
- **Karar:** kişi kendi kalori sayısını ilk günden yazar. Plan satırı yine erken kurulmaz (ilk hafta mantığı aynen): sayı `decision.own_target.kcal`'da
  (V74) durur. İlk kontrole kadar motorun başlangıç hedefinin yerine o geçer: yemek bütçesi ve `GET /v1/targets/starting` onu okur. İlk kontrolde
  ilk plan o sayıdan başlar (`observing_maintenance` = false: kişinin sayısı formülün bakım tahmini değildir, Ek 1 #2), sayı plana geçer ve
  `own_target.kcal` boşalır; değişiklik defterindeki satır sayesinde "Yours" ve "Suggested" (motorun başlangıç tahmini) planla da doğru kalır.
  İlk karar bu sayıdan devam eder (#3, "senin sayın, motor devam").
- **Önerilen:** ilk kontrolden önce motorun başlangıç tahmini (K-114, `InitialTarget`). Tartı yoksa önerilecek sayı da yoktur: satır "Set after your first
  weigh-in" der, kalori yazmak CONFLICT; protein ve adım yine yazılır.
- **Değişmeyen:** BMR altı uyarısı (#4) aynen; Back to suggested ilk kontrolden önce kişinin sayısını siler.
- **K1:** `OwnTargetsApiTests.caloriesBeforeThePlanHasATargetAreAConflict…` bu kararla yeni davranışa taşındı (gevşetmiyor; orkestratörün kararı).
- **Bağımsız inceleme (Codex, #1109; Opus doğruladı):** (1) hiç tartısı olmayan hesapta sayfa zaten NOT_FOUND (sözleşme), test buna göre;
  (2) kişi sayısını yazıp tek tartısını silerse ilk plan yine hedefsiz başlar, sayı bir tahmin olunca plana geçer (hedefli ama okunamayan plan yok);
  (3) tartısız başlamış plana tartıdan sonra kendi sayı yazılabilir (önerilen: motorun tahmini); (4) kabul edildi: kişinin sayısında da `observationDays`
  dönüyor, ama onu gösteren tek ekran onboarding'in plan ekranı ve kişi sayısını onboarding'den sonra yazabiliyor; (5) kabul edildi: ilk kontrolle eşzamanlı
  bir okuma bir istek boyunca formülün sayısını görebilir, yazma yolları `lockTargets` ile sıralı.

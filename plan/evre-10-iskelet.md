# Evre 10 · İskelet ve veri dürüstlüğü denetimi (29 Kas 2026)

Kaynak: Levent'in sorusu (28 Kas gece): "+ içindekiler, alt bar, kartlardan yönlendirme ile aynı sekanslara erişiyoruz; doğru bir logic kurulmuş mu?
30 dk kardiyo nereye gitti? Apple Health yoksa adım ölçemiyor muyuz? Öğün altta major component olmalı; o zaman + fazlalık. Her gözle bakın, çöp kalmasın."

Yol: envanter (koddan, her kayıt kimin tarafından okunuyor) + pazar araştırması → Codex (gpt-6.2-sol) ve agy (Gemini 4) aynı brifle, ayrı ayrı →
Opus bulguları kodda doğruladı. Ham raporlar paylaşılan not klasöründe `ia-denetim/` (01 envanter, 02 pazar, 03 Codex, 04 agy).

## Doğrulanmış bulgular (Opus, kodda)
| # | Bulgu | Ciddiyet | Kanıt |
|---|---|---|---|
| 1 | Yağ yakan **kadın** kalori düşürme kararı hiç alamaz: motor yağ tahmini ister (ADR-027 #11b), tahminin iki kaynağı (bel, görünüm) telefonda hiçbir ekrandan gönderilmez. 1.0'da da canlı | kritik | `DecisionPipeline.java:154-156`, `DecisionService.java:363-374`, `onboarding/finish.ts:38-40` (draft.waist hep boş), `sync/queue.ts:20` (bodyLook üreticisi yok) |
| 2 | Apple Health uyku ve aktif enerji okunur, saklanır, **karara girmez**; iOS izin metni ve rıza "kararların için okuruz, kalori açığı aşırıya kaçmasın" der | kritik (5.1.1, V3) | `DecisionService.java:441` (`exerciseUnknown`), `en.json › permissions.healthRead`, `consent.apple_health.body` |
| 3 | Aynı yüzden düşük enerji güvenlik ağı (U13, `SafetyNet.energyAvailability`, `LOW_FAT_FLOOR`) üretimde hiç ateşlenmez | kritik | `SafetyNet.java` (agy raporu), #1 ve #2'nin sonucu |
| 4 | Kardiyo kaydı karara, bütçeye, uyuma girmez; yalnız haftanın "n / m" tiki ve dönüş ekranı | önemli | `ProgramController.java:546-558`, `CardioWeek.java` |
| 5 | Yenen kalori karara girmez (yalnız günlük "kalan" gösterimi); kalori kararı tartı eğiliminden, yemekten yalnız protein | önemli (tasarım gereği ama söylenmiyor) | `WeekLogs.java:145-153`, `DayBudget.java:21-26` |
| 6 | Adım yalnız Apple Health; elle giriş ve telefon sensörü (CMPedometer) yok; kutu Apple Health uygulamasını açar; bağlı değilken "7,000" hedef ölçüm gibi okunur | önemli | `health/activitySync.ts`, `today/TodayNumbers.tsx:101-115` |
| 7 | Koçun hafta arası 4 sorusu sunucuda hesaplanır, her açılışta istenir, `PromptCard` hiçbir ekrana bağlı değil | önemli | `today/today.ts:115`, `today/PromptCard.tsx` |
| 8 | Çok kapı: `/meal` 11+, `/workout` 7, izin sayfası 7, `/food` 5; "+ → Workout" bugünün seansını ana ekrandan farklı kuralla seçer | önemli | `app/plus.tsx:29-49` vs `today/today.ts:141-148` (Codex) |
| 9 | Ölü kod ve kırık bağ: 10 emekli ekran (1.419 satır); koçtaki "See the data" emekli `/why`'a gider; tarif okunur ama yaratılamaz | önemli | `app/coach.tsx:449`, `app/_layout.tsx:85-89`, `food/LogMeal.tsx:105` |
| 10 | Karar ekranındaki "Walk" bağlantısı yürüyüş sayfası yerine ana ekrana döner | küçük | `today/PracticeRow.tsx:12-20` |

## İskelet seçenekleri (Codex ve agy ikisi de A'yı öneriyor)
| | A · 4 sekme, "+" yok | B · 3 sekme, sade "+" | C · Karar önce, Progress dağıtılır |
|---|---|---|---|
| Alt bar | Bu hafta · Antrenman · **Yemek** · Gelişim | Bu hafta · Antrenman · Gelişim | Bu hafta · Antrenman · Yemek |
| "+" | kalkar; her sekme kendi tek birincil eylemi (Başla, Kaydet, Tartıl) | yalnız Tartı, Öğün, Durum | kalkar |
| Kazanç | en sık iş (öğün) her yerden bulunur, 11 kapı biter, Bu hafta yalnız karara döner | en az değişiklik | en sade |
| Maliyet | ADR-069 #4 değişir; tartı ve "hayat araya girdi" kapıları önce yerleşir | öğün yine ikinci katmanda (MyFitnessPal 2026 dersi) | Gelişim ve ADR-096 derinliği dağılır, yüksek yeniden yazım |

**Opus önerisi: A.** Levent'in sezgisi doğru: yemek sekmeden indirilince beş kapıdan geri sızdı; "+" artık kalanların kutusu.

## Veri dürüstlüğü: her toplanan sinyal ya karara bağlanır ya toplanmaz (öneri)
- **Bel ölçüsü (kadın kesimi açar):** Onboarding'de ve haftalık check-in'de isteğe bağlı bel; görünüm seçimi seçeneği. Sağlık kararı → Levent.
- **Uyku, aktif enerji:** 1.0.1'de okunmaz, izin ve rıza metninden çıkar (sonra kaynaklı bir kuralla geri gelebilir).
- **Kardiyo:** Antrenman'da "Plan / Yapıldı" tek akış; kayıt sonrası nereye gittiği söylenir. Karara bağlanması ayrı kural (U14 kaynak).
- **Adım:** Apple Health yoksa CMPedometer (Hareket ve Fitness izni) yedek; kutu uygulama içi yürüyüş sayfasına; hedef ve ölçüm ayrı yazılır.
- **Yenen kalori:** Göstermeye devam; metinler "kalori kararı tartı eğiliminden" der.
- **Koç soruları:** Bağlanır (Bu hafta'da tek sakin satır) ya da istek kalkar.
- **Emekli ekranlar:** Kod silinir, kırık bağlar düzelir.

## Günlük döngü (seri yasağı içinde; ikisinin ortak önerileri)
Tartı sayacı her hafta "karar için 3/4 tartı" (sıfırlanmaz) · ana ekran widget'ı · antrenmanda Live Activity (#765) · öğrenilmiş öğün saatinde
doğrudan öğüne açılan hatırlatma · "değişiklik yok" haftasında motorun kanıt özeti ("4/4 antrenman, 5 tartı, eğilim hedef hızında").

## Levent'i bekleyen kararlar
1. İskelet (A / B / C).
2. Kadın kesimi için bel ölçüsü ve/veya görünüm seçimi nasıl istensin.
3. Uyku ve aktif enerji: 1.0.1'de bırak (önerilen) ya da şimdi kurala bağla.
4. Sıra: hepsi 1.0.1'e mi, yoksa dürüstlük + kadın hatası 1.0.1, iskelet 1.1 mi.
5. Analitik (ADR-081): dönüşüm ve 10. hafta erimesi bugün görünmüyor (agy).

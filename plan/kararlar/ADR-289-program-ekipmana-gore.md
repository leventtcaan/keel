# ADR-289 · Program ekipmana göre: aynı şablon, evde yapılabilen hareketler
- **Durum:** KABUL (teknik; agent, ADR-019 ve ADR-286 kapsamında). **Dambıl listesi: Levent onayladı, 29 Aralık 2026** (benchsiz liste ve "bench var mı" sorusu).
  **Bench kitinin 8 hareketi (#7) ve aletsiz program ile listesi (#8): Levent onayladı, 29 Aralık 2026.** Barfiks demiri sorulmaz.
- **Tarih:** 2026-12-29 · **Kart:** K-1583 · **Karar veren:** agent

## Bağlam
Program yalnız gün sayısına göre kuruluyordu; evde dambılla çalışana bench press ve lat pulldown yazıyordu. ADR-286 programın kişinin ekipmanına göre
kurulmasını istiyor: tam salon, dambıl/ev, vücut ağırlığı.

## Karar
1. **Yeni şablon yok, kural var.** Kitin programı aynı gün sayısının şablonudur; kitte olmayan hareketin yerini ve setlerini, kitin aynı ana kas için
   günde olmayan ilk hareketi alır. Kaynak:
   - Kasın işlevi belli, o kası çalıştıran her makul hareket iş görür (G1 K-36, [tecrübe]).
   - Lat çekişi ile row birbirinin yerine geçer (`swap_groups`, G1 K-77). Bileşik hareketin yerine izolasyon gelmez (G6 K-35).
   - Uygun hareket kalmadıysa setler o kasın o günkü hareketine eklenir. Seans başına sınır `sets_per_session_per_muscle_max` (G1 K-10), yeni hareket
     için en az set `sets_per_session_per_muscle_min`. İkisi de var olan parametre; yeni sayı yok.
   - Kitin hiç hareketi olmayan kas programdan çıkar, yerine başka şey konmaz.
2. **Kit izin listesidir.** `data/program-kits.yaml` kitin yapabildiği hareketleri tek tek sayar. Kataloğa sonradan giren hareket kendiliğinden eve girmez.
   Dambıl kiti: dambıl, yer, arkalıklı sandalye ve merdiven basamağı (yalnız baldır). **Bench varsayılmaz**; bench, barfiks demiri, kutu ya da ayak
   sabitleme isteyen hareket listede yok.
3. **1.0.2 eklemeleri dambıl programına girer.** ADR-180 Ek 1 programı kurucu 40 hareketle sınırlıyordu. O 40'ta dambılla yapılan arka bacak, triceps ve
   baldır hareketi yok; sınır kalsa program kurulamaz. Tam salon programı aynen kalır, daralma yalnız kitlerde. Kas verileri ADR-180'deki kaynaktan.
4. **Program ekipmanını hatırlar** (`training.program.equipment`, boş olabilir; V83). Gün ekleme, değiştirme önerileri ve program incelemesi aynı kitte
   kalır. Yoksa dambıl programına eklenen gün salon günü olurdu. Süzülen yalnız **önerilerdir**: kişi kendi eliyle başka hareket koyabilir ve değiştirme isteği
   salonda olduğu gibi (ADR-180 Ek 1) kite göre reddedilmez, yoksa Undo eski hareketi geri koyamazdı.
5. **Geriye uyumlu.** İstekte `equipment` yoksa ya da `FULL_GYM` ise program bugünküyle birebir aynı. Boş alan "sorulmadı" demektir ve cevapta görünmez.
   Hesaptan önceki plan (ADR-287) da aynı alanı alır.
6. **Vücut ağırlığı için eksik hareketler K-1593'te eklendi** (ADR-180 Ek 2): squat, yürüyen lunge, iki glute bridge, kaydırmalı bacak curl'ü, baldır. Demirsiz
   sırt ve biceps, bir de omuz (ön, yan, arka) için kaynakta hareket yok; uydurulmadı, programda bu kaslar yok.

7. **Bench sorulur; cevap ayrı kittir** (`DUMBBELLS_AND_BENCH`, V84 yalnız izin verilen değerleri genişletir). Kit, dambıl kiti artı **düz** bench: kişiye
   bench'in eğilip eğilmediği sorulmuyor, olmayan aleti yazmamak için eğim isteyen hareket (incline press, incline fly, incline row, incline curl, spider curl)
   listede yok. Eklenen 8 hareket: dambıl bench press, dambıl fly, pullover, ayaklar yüksekte şınav, eller yüksekte şınav, tek kol row, bench dip, Bulgarian split squat.
   Sırtta bench destekli row önce gelir: ağırlık büyüyünce serbest row'u bel sınırlar (G1 K-58).
8. **Vücut ağırlığının kendi programı var** (`BODYWEIGHT`, V86; `data/programs/bodyweight-<n>-days.yaml`, 1-7 gün). #1'deki kural burada işlemez: salonun çekiş
   gününde aletsiz tek hareket yok, gün boş kalırdı. Üst ve alt vücut dönüşümlüdür; set ve sıklık sınırları öteki şablonlarla aynı parametrelerden, testle
   tutulur. Şablonları ve kitin listesini Levent onayladı (29 Aralık 2026). Barfiks demiri sorulmaz (Levent, aynı gün); bu yüzden programda sırt ve biceps yok.
9. **Yükü artmayan harekette tekrar 25'e kadar çıkar** (`rep_range_bodyweight_max`, [literatür], `arastirma/ham/H14-vucut-agirligi-tekrar.md` B2). Alt uç aynı kalır, yani
   şınav 6-25. Kural harekete bağlıdır (`load: bodyweight`), kite değil: dambıl programındaki şınav da böyle olur, program incelemesi 25'e kadar uyarmaz. Salon
   şablonlarında böyle hareket yok, salon programı aynen kalır.

## Alternatifler
| Alternatif | Neden değil |
|---|---|
| Kit başına 7 ayrı şablon | 14 dosya elle eşit tutulur; set sınırları her birinde yeniden bozulabilir |
| Katalogdaki `equipment` alanıyla süzmek | "Dambıl" dambıl bench press'i, "vücut ağırlığı" pull-up'ı da kapsıyor; ikisi de evde olmayan alet ister |
| Ekipmanı saklamayıp programdan çıkarmak | Kişi bir hareket değiştirince tahmin bozulur |
| Bench kitinde eğimi varsaymak | Düz bench'i olana ilk hafta yapamayacağı incline press yazılır; istenirse soru "eğimi ayarlanıyor mu" diye genişler |
| Dambıl kitinde bench varsaymak | Olmayan aleti yazmak en sık öneri şikâyeti; bench ayrı kittir (#7) |

## Sonuçlar
- Olumlu: evde ilk gün yapılabilen program; bütün gün sayılarında set ve sıklık sınırları tutuyor (test).
- Olumsuz: benchsiz göğüs yalnız şınav. Aletsiz programda sırt, biceps ve omuz yok; 10 tekrarın üstündeki setten e1RM üretilmediği için o hareketlerde güç eğilimi de çıkmaz.
  Yeni hareketlerin çoğunun form görseli yok. Omuz press, Arnold press, kickback ve concentration curl'ün yapılışı artık bench ya da sandalye diyor (29 Ara).
  Dambıl kitlerinde kalça ayrı hareketle çalışmaz (squat ve hinge'te ikinci kas).

## Geri dönmenin maliyeti
Düşük: bir veri dosyası, boş olabilen bir sütun, isteğe bağlı bir alan.

## Etkilenen
`training` (`KitTemplates`, `ProgramTemplates`, `ExerciseCatalog`, `SwapOptions`, `ProgramReviews`, `ProgramStore`), `decision` (plan ön izleme),
`data/program-kits.yaml`, `contracts/openapi.yaml`, `docs/yasal/veri-envanteri.json`.

## Doğrulama
`ProgramKitTests` (1-7 gün, ekleme, değiştirme, inceleme), `ProgramPreviewsTests`, `ProgramApiTests` ve `PlanPreviewApiTests` (CI).

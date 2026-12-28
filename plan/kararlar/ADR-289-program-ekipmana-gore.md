# ADR-289 · Program ekipmana göre: aynı şablon, evde yapılabilen hareketler
- **Durum:** KABUL (teknik; agent, ADR-019 ve ADR-286 kapsamında). **Hareket listesi taslak:** `data/program-kits.yaml` koçluk içeriğidir, uygulama bu seçeneği
  göstermeden önce Levent'in onayını bekler (#3).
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
6. **Vücut ağırlığı bu sürümde yok; K-1593'ü bekler.** Aletsiz yapılabilen hareketler yalnız göğüs, triceps ve karın için var:

| Kas | Katalogda aletsiz hareket | Eksik |
|---|---|---|
| Göğüs, triceps, karın, yan karın | push-up, diamond push-up, crunch ailesi | yok |
| Ön bacak, kalça | yok (hepsi dambıl ya da bar kayıtlı) | squat, split squat, lunge, glute bridge'in ağırlıksız hâli |
| Arka bacak | yalnız Nordic curl; ayak sabitleme ister, başlangıç için çok ağır | kaydırmalı bacak curl'ü, tek bacak hinge |
| Baldır | yok (tek bacak kalkış dambıl kayıtlı) | ağırlıksız kalkış |
| Sırt, biceps | yok; pull-up, chin-up, inverted row demir ister | demirsiz karşılığı zayıf; "barfiks demirin var mı" sorusu gerekebilir |
| Ön, yan, arka omuz | yok | pike push-up; yan ve arka omuz için karşılık yok |

   Bununla kurulacak "program" bacaksız ve sırtsız olurdu. Uydurmak yerine seçenek sözleşmeye konmadı; `ProgramEquipment`'a sonradan değer eklemek geriye uyumlu.

## Alternatifler
| Alternatif | Neden değil |
|---|---|
| Kit başına 7 ayrı şablon | 14 dosya elle eşit tutulur; set sınırları her birinde yeniden bozulabilir |
| Katalogdaki `equipment` alanıyla süzmek | "Dambıl" dambıl bench press'i, "vücut ağırlığı" pull-up'ı da kapsıyor; ikisi de evde olmayan alet ister |
| Ekipmanı saklamayıp programdan çıkarmak | Kişi bir hareket değiştirince tahmin bozulur |
| Dambıl kitinde bench varsaymak | Olmayan aleti yazmak en sık öneri şikâyeti; bench ayrı bir kit olarak eklenebilir |

## Sonuçlar
- Olumlu: evde ilk gün yapılabilen program; bütün gün sayılarında set ve sıklık sınırları tutuyor (test).
- Olumsuz: benchsiz göğüs yalnız şınav. Şınavda yük artmaz ve 6-10 tekrar güçlü birine kolay gelir; daha yüksek aralık için kaynağımız yok, uydurulmadı.
  Yeni hareketlerin çoğunun form görseli yok. Omuz press, Arnold press, kickback ve concentration curl'ün yapılış adımları "bench" diyor; sandalyeyle
  yapılır ama metin salona göre yazılmış, seçenek açılmadan düzeltilmeli. Kalça ayrı hareketle çalışmaz (squat ve hinge'te ikinci kas).

## Geri dönmenin maliyeti
Düşük: bir veri dosyası, boş olabilen bir sütun, isteğe bağlı bir alan.

## Etkilenen
`training` (`KitTemplates`, `ProgramTemplates`, `ExerciseCatalog`, `SwapOptions`, `ProgramReviews`, `ProgramStore`), `decision` (plan ön izleme),
`data/program-kits.yaml`, `contracts/openapi.yaml`, `docs/yasal/veri-envanteri.json`.

## Doğrulama
`ProgramKitTests` (1-7 gün, ekleme, değiştirme, inceleme), `ProgramPreviewsTests`, `ProgramApiTests` ve `PlanPreviewApiTests` (CI).

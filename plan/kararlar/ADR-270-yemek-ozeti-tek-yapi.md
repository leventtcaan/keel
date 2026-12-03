# ADR-270 · Yemek özeti tek yapı: kalan, çubuk, yenen; hedef bir kez, tek düzenleme kapısı

- **Durum:** KABUL (teknik/arayüz; 1.0.2 açıkları, ADR-260 "Açık kalan" #1, sahibin tam yetkisi)
- **Kart:** K-1470 · **Sürüm:** 1.0.2 · **İlgili:** ADR-110 #2 (Targets satırı, Daily targets), ADR-250 (protein önde), K-1412 (yenen ve hedef
  yazılı), ADR-090 #5 (tek sayı), ADR-094 (Sıcak defter)

## Bağlam
Yatırımcı provasında (ADR-260) Yemek kartı aynı sayıyı iki kez söylüyordu: "175 g protein left" ve hemen altında "0 / 175 g". Kalori de üç parça
taşıyordu: "1,100 kcal left", çubuk, "Eaten 1,200 · Target 2,300 kcal ✎". Bu hafta'da aynı ✎ hedef, birkaç satır altında ayrıca "Targets … Edit"
satırı: hedef bir ekranda iki kapıdan değişiyordu. K-1412'nin sahip bulgusu ise geçerli: yalnız "kalan" görünürse yenen görünmüyor, hedefin nereden
değiştiği bulunmuyor.

## Karar
1. **Her sayı tek yapı:** büyük satır kalanı söyler ("90 g protein left", "1,100 kcal left"), altında çubuk, altında küçük "Eaten 70 g" /
   "Eaten 1,200 kcal". Hedef bu üçlünün içinde yazılmaz (kalan + yenen zaten onu taşır). Hiç yenmediyse "Eaten 0" yazılmaz: kalan hedefin kendisidir.
2. **Protein önde** (ADR-250 aynen): protein büyük, kalori bir basamak küçük; karbonhidrat ve yağ "yenen / hedef g" (kalanları başlık değil,
   tekrar yok).
3. **Tek düzenleme kapısı:** hedefler bir kez, Targets satırında ("Targets  2,300 kcal · 160 g  Edit"), ADR-110 #2'nin satırı. Yemek kartının
   dibinde aynı bileşen (adımsız, Yemek adım saymaz), Daily targets'ı Kalori açık açar (K-1412). Bu hafta'da kalori satırındaki ✎ kalktı; yalnız
   "Eaten …" kalır, hedef Targets satırında. Bir ekranda hedefi değiştiren tek düğme var.
4. Ekran okuyucu: çubuk "70 of 160 g protein eaten" demeye devam eder (hedef sesli olarak çubukta), Targets satırı "Edit your daily targets".

## Neden bu, diğerleri değil
| Seçenek | Neden değil |
|---|---|
| Kalanı kaldır, yalnız "70 / 160 g" | ADR-250 günün işini "kalan protein" diye koydu; kalan, kişinin o an sorduğu soru |
| "0 / 175 g" kalsın, ✎ kalksın | Tekrar sürer; kalabalığın asıl nedeni |
| Her sayının yanında kendi ✎'i | Bir ekranda üç kapı; ADR-110 #2 tek satır ve tek sayfa dedi |

## Sonuç
Olumlu: kartta her sayı bir kez; hedef tek yerde ve tek kapıyla değişir; yenen görünür kalır (K-1412). Olumsuz: hedefi görmek için gözün kartın
dibine inmesi gerekir (Targets satırı); yenen ile kalan yan yana toplanmalı.

## Doğrulama
`day-totals-protein.test.tsx` (yenen satırı, "yenen / hedef" yok, tek Edit), `daily-targets.test.tsx` (Yemek: tek kapı Kalori açık; Bu hafta:
kalori satırında hedef düğmesi yok; adımsız Targets satırı), `food-screen.test.tsx` (hiç yenmediyse "Eaten 0" ve "0 / 140 g" yok). Simülatör
kareleri `1.0.2/aciklar/1-yemek/`.

## Codex incelemesinden (#1170)
Doğrulandı ve uygulandı: (P1) büyük yazı testi üç "yenen / hedef" bekliyordu, artık iki makro + proteinin yenen satırı, bölünmez boşluk denetimi
aynen; (P2) Targets okunamayınca Bu hafta'da satır adım hedefini bekliyordu: satır bilinen her hedefle çıkar, kalori bütçenin kendi hedefinden;
(P2) ekran okuyucu ipuçları kapalıyken sayılar duyulmuyordu: sayılar düğmenin değeri (`accessibilityValue`); (P3) protein hedefi 0 olan
bütçede kalori hedefi ve kapısı kayboluyordu: satır yalnız bilinen parçaları yazar ("2,350 kcal"), hiçbiri yoksa yok. Satır artık parçalardan
kurulur (`thisWeek.targets.kcal/protein/steps/join`), sabit kombinasyon anahtarları kalktı.

## K1 notu (toplu onay, 3 Ara)
Beklentisi değişen: `daily-targets.test.tsx` (K-1412 bloğu: ✎ hedef düğmesi yerine Targets satırı; aynı hedefe, aynı sayfaya; satır metni
anahtar yerine yazılı dize), `food-screen.test.tsx` ve `food-day-navigator.test.tsx` ("88 / 140 g", "0 / 140 g", "45 / 150 g" yerine kalan ve
yenen), `food-large-text.test.tsx` (3 → 2 makro + proteinin yenen satırı, bölünmez boşluk). Gevşeyen yok: her test eskisinden fazla şey bakar
(tek kapı, tekrar yok, sesli değer).

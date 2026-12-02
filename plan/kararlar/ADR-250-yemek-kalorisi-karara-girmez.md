# ADR-250 · Yenen kalori karara bağlanmaz; günün istenen yükü proteine iner

- **Durum:** KABUL (Levent, 2 Ara 2026: "IntakeCalibration'ın kaynağını bul; kaynaklıysa karara bağla, kaynaksızsa ya da veri seyrekse
  yükü proteine indir ve dürüstçe söyle. Seçimini kanıtla." Seçim ve uygulama agent önerisi.)
- **Kart:** K-1451 · **Sürüm:** 1.0.2 · **İlgili:** ADR-098 #4 (toplanan sinyal karara bağlanır ya da öne çıkarılmaz), ADR-090 #5 (tek sayı),
  ADR-020 L-6 (uyum: protein günü), ADR-020 L-7 (başlangıç formülü), K-1292 (ölçülen bakım kalorisi)

## Kullanıcı senaryosu
Ayşe her öğünü tartıp yazıyor; pazartesi kararı "−150 kcal" diyor. Kararın onun yazdığı kaloriyi hiç okumadığını bilmiyor. Ertesi hafta
kalorileri yazmayı bıraktığında karar aynı kalıyor; "neden yazıyordum?" diye soruyor. Ekranın en büyük sayısı ("1.100 kcal kaldı") ona
kararın okumadığı bir işi en önemli iş gibi gösteriyor.

## Kaynak incelemesi (seçimin kanıtı)
`IntakeCalibration` (K-115) sayıları kaynaklı: 7.700 kcal/kg (H6 A4, literatür), pencere ve yoğunluk (H1 §3.4, J1 D1), formül hatası ±%15 (H6 A4).
Ama **karara bağlamanın** kaynağı yok, iki kaynak buna karşı:
1. **G2 K-8 [tecrübe]:** "Maintenance formülle değil, gözlemle bulunur": koçun ağacı bakımı tartıdan okur, yazılan kaloriden değil. Motor
   bunu zaten yapıyor (gözlem, omurga, merdiven).
2. **G2 K-13 [tecrübe] + NASEM 2023:** beyan edilen kalori sistematik olarak eksik (~+500-1000 kcal). Ağaç bu yüzden yazılan kaloriyle adım atmaz.
3. **H6 A4'ün tablosu:** "kilo→kcal için sabit 7.700 kullanılmaz ya da kullanılırsa zayıf kişide fazla düzelttiği bilinerek" (Hall 2008). Ölçülen
   bakımı kalori adımına çevirmek tam bu dönüşümü karara sokar.
4. **Veri ihtiyacı:** yöntem her hafta ≥4 tartı **ve** ≥4 kayıtlı gün, art arda `logging_bias_min_windows` (2) pencere ister: erkekte en az 6,
   kadında 8 hafta yoğun kayıt. Kayıt yoğunluğu üretimde ölçülmedi [ölçülmedi]; ilk haftalarda zaten hiç yok.
Sonuç: kaynaklı bir ölçüm, kaynaksız bir karar kullanımı. U14 ile karara giremez.

## Karar
1. **Karar yenen kaloriyi okumaz** (değişmedi, artık açıkça söylenir). `IntakeCalibration` kod olarak kalır, hiçbir karar yolu çağırmaz;
   silinmesi testlerini de siler (K1: test silme Levent'e sorulur), bu yüzden bu ADR'de silinmedi.
2. **Yemek ekranında günün tek sayısı protein:** hedefi varsa büyük sayı "{n} g protein left" ya da "Protein target reached" (eksi sayı yok, U7; tamam, haftanın sayımı gibi yuvarlanmamış orta noktadan; gösterilen kalan yukarı yuvarlanır),
   altında çubuk ve "yenen / hedef g". Kalori kalır, bir basamak küçük: kalan, çubuk, yenen ve hedef (hedef dokununca düzenlenir).
   Makro satırında karbonhidrat ve yağ. Hedef yoksa ekran eskisi gibi.
3. **Dürüst satır** (kartın altında): "Your weekly call reads your scale and your protein days. Calories here are for you." TR: "Haftalık kararın
   tartını ve protein günlerini okur. Buradaki kalori senin için." (Check-in günü kişinin seçimi; "Monday" denmez.) Ayrıntıda kalan protein
   aralığı da yazar (U5).
4. **K-1292** (ölçülen bakım kalorisi okuması) bu sürümde yapılmaz: gösterilecek sayı karara girmeyen bir tahmin olur ve 6-8 hafta yoğun kayıt ister.
   Kart açık kalır, ürün yeniden isterse ayrı ADR.

## Codex incelemesinden
Uygulandı: check-in günü sabit değil ("weekly"), tamamlanma yuvarlanmadan, kalori aşımı etiketi kendi sayısının hemen üstünde, geçmiş günde
"bugün" denmez, kalan protein aralığı ayrıntıda. Açık (küçük): kalori bütçesi henüz yokken (ilk tartısız check-in) ayrı protein hedefi
başa geçmez; geçmiş günde bugünkü hedefle kıyaslanır (ekran zaten öyleydi).

## Neden bu, diğerleri değil
| Seçenek | Neden değil |
|---|---|
| Yazılan kaloriyi ölçülen bakımla karara bağla | G2 K-8/K-13 ve H6 A4'e karşı; 6-8 hafta veri; kaynaksız karar kuralı (U14) |
| Aynen bırak | Ekranın en büyük sayısı kararın okumadığı iş; ADR-098 #4'ün ruhuna aykırı, kullanıcıya dürüst değil |
| Kalori kaydını tamamen kaldır | Hedefi tutturmak isteyen için gerçek araç; arama ve barkod yatırımı boşa gider; karar kaloriyi hedef olarak veriyor |

## Sonuç
Olumlu: kullanıcıdan istenen günlük iş, kararın okuduğu işle aynı; kalori isteyene açık. Olumsuz: kalori odaklı kullanıcı büyük sayının yer
değiştirdiğini görür (kalori ikinci satırda, aynı ekranda).

## Doğrulama
`day-totals-protein.test.tsx` (protein başta, kalori ikinci, satır; hedefte "done"; hedefsiz gün eskisi gibi), yemek ekranı testleri değişmeden geçer.
Simülatör kareleri `1.0.2/urun-cekirdegi/2-yemek-kalorisi/`.

## Ek 1 · Kalori bütçesi yokken de protein (K-1459, 2 Ara 2026)
İlk tahminden önce (kalori sayısı yokken) günün protein hedefi Günlük hedefler'den (`/v1/targets/daily`) okunur ve yine başa geçer; kalori hedefi uydurulmaz, yenen kalori yazar. Koordinatör isteği.

## Ek 2 · `IntakeCalibration` silindi (3 Ara 2026)
Levent (3 Ara, koordinatör aracılığıyla: "ne öneriyorsan onu yap"; öneri silmekti) onayıyla `IntakeCalibration`, `IntakeBias`, `DailyIntake`,
testleri (`BiasCalibrationTests`) ve yalnız onların okuduğu üç parametre (`energy_per_kg_weight_change`, `logging_bias_daily_smoothing`,
`logging_bias_min_windows`) kalktı. Karar #1'deki "kod olarak kalır"ın yerini alır. Ölçülen bakım kalorisi (K-1292) yeniden istenirse kod ve
kaynak notları git geçmişinden geri gelir: son hâli bu Ek'in birleştiği commit'in bir öncesinde.

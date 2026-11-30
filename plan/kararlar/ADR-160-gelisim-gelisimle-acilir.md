# ADR-160 · Gelişim gelişimle açılır: günlük hedef kutuları kalkar, fotoğraf düğmesi pencereyle, tartı listesi kartın içinde

- **Durum:** KABUL (agent, Levent'in 30 Kas gece verdiği tam yetkiyle; 1.0.1 son cila)
- **Değişti:** #3'ün ilk fotoğraf kısmı (4. hafta) ADR-220 ile: başlangıç fotoğrafı ilk günden.
- **Kart:** K-1361 · **Sürüm:** 1.0.1
- **İlgili:** ADR-098 #3 (Bu hafta yalnız haftanın kararına ve bugüne döner), ADR-094 Ek 3 #1, #2 (Gelişim sırası, fotoğraf satırı),
  ADR-096 (Gelişim'in ücretli derinliği), ADR-150 #4 (tartı geçmişi), H1 §2.5 (fotoğraf penceresi)

## Sorun
1.0.1 son cila gezintisinde (sıfır hesap, `progress-day1`) Gelişim sekmesi "Today's targets. Tap one to log it." diye açılıyordu: kalori,
protein, adım ve kardiyo kutuları. Aynı sayılar Bu hafta'nın kompakt "bugün"ünde (ADR-098 #3) ve Yemek sekmesinde zaten var. Gelişim'in işi
gelişimdir (kilo eğilimi, güç, fotoğraf, kaslar); ilk günde sekmeyi başka sekmenin işiyle açmak, gelişim sekmesini bir kopyaya çeviriyordu.
Başlık da sayfanın geri kalanından ayrı duruyordu: karar bloğunun iç boşluğuyla girintili serif cümle, sonunda nokta, altında kalın satır.

Aynı gezintide: Fotoğraflar kartı "First photo: week 4." derken yanında "Take photos" düğmesi vardı (biri bekle, biri şimdi diyor);
"Your weigh-ins" kartların arasında tek başına duran bir bağlantıydı; "This week's muscles" haritası sıfır hâlde neredeyse görünmüyordu
(planlanan kas `accentSoft`, gövde `track`; ikisi de kartın kum zemininde kayboluyor).

## Karar
1. **Gelişim'de günlük hedef kutuları kalkar** (ilk günler ve rıza yokken). ADR-094 Ek 3 #1'deki "ilk günlerde hedef kutuları" YERİNİ ALDI.
   Bugünün sayıları ADR-098 #3'e göre Bu hafta'da, yemek Yemek'te; Gelişim'de "bu hafta özeti" de yok, çünkü o özet Bu hafta'nın kendisi.
2. **Üst satır gelişimin cümlesi**, sayfanın kendi hizasında: ilk günlerde "Your numbers build week by week.", ilk antrenmandan sonra
   "First workout in. Your baseline is set."; ilk karardan sonra sonuç cümlesi (aynen). Karar bloğunun iç boşluğu yok (kartlarla aynı kenar),
   alt satır kalın değil, ikincil metin.
3. **Fotoğraf düğmesi pencereyle gelir.** Kural kodda (`photos/window.ts`, H1 §2.5): ilk fotoğraf ilk sekiz haftanın 4. haftasında, sonrakiler
   her 4 haftada bir; onboarding de "4. haftada kamerayı isteriz" diyor. Pencere açılmamışken (`first`, `next`) kart yalnız ne zaman açılacağını
   söyler, düğme yok; açıkken (`firstDue`, `anytime`, `open`) "Take photos". Sayı, Karşılaştır ve Sil aynen.
4. **"Your weigh-ins" kilo kartının eylemi:** tartılar 7'ye varmadan da (noktalar), grafik çizilince de kartın içinde, kartın son satırı.
5. **Kas haritası sıfır hâlde görünür:** iki yeni renk rolü, `mapBody` (gövde, kum zeminden ayrılır) ve `mapPlanned` (planlanan kas, gövdeden
   ve kısmen dolu `accentMid`'den ayrılır). Açıklamadaki "Planned" karesi aynı renk. Hareket ekranındaki harita da aynı bileşen, aynı renkler.

## Neden
Ürün tezi "veriyi gösteren değil kararı veren": her sekmenin bir işi var (ADR-098). Gelişim'in ilk günü boş değildir: kilo kartı tartıları
sayar, kaslar haftanın planını gösterir, güç ilk antrenmanı bekler, fotoğraf penceresini söyler. Hedef kutuları bunların üstünde durunca
sekme "bugün ne yiyeceğim" ekranı gibi okunuyordu. Bir düğme kartın söylediğiyle çelişmemeli; kural zaten 4. hafta diyor.

## Seçilmeyenler
| Seçenek | Neden değil |
|---|---|
| Hedef kutuları altta "bu hafta" özeti olarak kalsın | Bu hafta sekmesinin kopyası; iki yerde aynı sayı, iki yerden aynı kayıt |
| Fotoğraf her zaman çekilebilsin, metin "şimdi çek" desin | H1 §2.5 ve onboarding sözüyle çelişir; haftalık değişim fotoğrafta görünmez |
| Haritada planlananı `accentMid` ile boyamak | Kısmen dolu kasla aynı renk olur, "yapıldı" sanılır |

## Sonuçlar
`TargetsGrid` ve `targetsOf` kalkar (Gelişim'den başka kullanan yok), `progress.targets.*` ve `progress.hero.targets/tap/tapLocked` metinleri
silinir. Test beklentisi değişen yerler (K1, bu ADR'den, gevşetmeyen): hedef kutularının testleri "Gelişim'de hedef kutusu yok" testine döner;
kas haritasının renk testi yeni rollerle; fotoğraf kartında pencere kapalıyken düğme yok.

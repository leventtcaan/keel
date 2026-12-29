# ADR-288 · Görsel dil: Demir (iri dar rakam, turuncu eylem; telefonun temasını izler)
- **Durum:** KABUL (Levent, 29 Ara 2026: "Demir olsun, telefonun temasını izlesin")
- **Tarih:** 2026-12-29 · **Karar veren:** Levent (öneren: agent)
- **Yerine geçtiği:** ADR-094 (Sıcak defter: renk, yazı, biçim). ADR-070'in #3 varsayılanı ve #4 "oturum her zaman koyu" kuralı da değişir.

## Bağlam
ADR-286 ana işi antrenman kaydı yaptı ve görsel dilin yeniden seçilmesini istedi. Aynı düzen ve aynı veriyle üç yön çizildi (Temiz, Demir, Blok);
her birinde altı ekran, açık ve koyu. Levent yan yana sayfadan Demir'i seçti. Seçilen kareler: `prototip/gorsel-yon/demir/`.
Aşağıdaki değerler o karelerden alındı; renk, boy ve biçim ayrıntısını agent yazdı.

## Karar sürücüleri
- Set tablosu salonda, terli elle, bir bakışta okunur.
- Açık ve koyu tema eşit değerde; hiçbiri sonradan eklenmiş gibi durmaz.
- Metin 4,5:1, işaret ve denetim sınırı 3:1 (WCAG 1.4.3, 1.4.11); dokunma alanı en az 44 pt.
- Uygulamaya font dosyası eklenmez.

## Karar
Uygulamanın tek görsel dili **Demir**: düz zemin, köşeli bloklar, dar ve çok iri rakamlar, tek canlı renk turuncu. Bütün ekranlarda, alt sayfalarda, boş ve
hata durumlarında ve ileride eklenecek ekranlarda aynı rol tablosu geçerlidir. Tablonun dışında renk kullanmak hatadır.

**Tema:** varsayılan **System**. Ayarlardaki Light / Dark / System seçici kalır ve kişinin seçtiği korunur. Hiç seçim yapmamış mevcut kullanıcı Light'tan
System'a geçer. Antrenman ekranı da temayı izler (K-1510'dan beri öyle; zorla koyu tema geri gelmez).

### 1 · Renk rolleri
| Token (öneri adı) | Açık | Koyu | Rolü |
|---|---|---|---|
| `ground` | `#E9EAEB` | `#0A0A0B` | sayfa zemini |
| `surface` | `#FFFFFF` | `#18191B` | kart ve hareket bloğu |
| `field` | `#EEEFF0` | `#26282B` | kutu, ikincil düğme, sayı alanı |
| `ink` | `#0D0D0E` | `#F7F7F5` | metin, rakam; sıradaki setin kutusu bunun tersidir |
| `inkSecondary` | `#55585D` | `#A5A8AD` | ikincil metin, önceki set |
| `hairline` | `#D3D5D8` | `#303236` | ince ayırıcı |
| `edge` | `#7D8086` | `#75797F` | bekleyen setin ve düzenlenebilir alanın çerçevesi |
| `action` | `#E9510F` | `#FF6B2C` | birincil düğme, + düğmesi, sıradaki setin ✓ kutusu, yapılan gün |
| `onAction` | `#160700` | `#160700` | turuncu üstü metin ve işaret (beyaz değil) |
| `actionText` | `#AD3A05` | `#FF8A55` | metin düğmesi, bağlantı |
| `progress` | `#D94C0C` | `#FF6B2C` | ilerleme çubuğunun dolgusu |
| `progressTrack` | `#DCDEE0` | `#33363A` | çubuğun kalanı |
| `up` | `#0B6B3B` | `#5DDC93` | ağırlık artışı: ↗ ve sayısı |
| `done` | `#D3F0DF` | `#143823` | biten setin satırı |
| `onDone` | `#0A4A2A` | `#C4F5D9` | biten satırın metni |
| `doneMark` | `#0F7A44` | `#38C878` | biten setin ✓ kutusu |
| `onDoneMark` | `#FFFFFF` | `#03200F` | o kutunun işareti |

- Turuncu eylem ve ilerlemedir; uyarı ya da hata olmaz. Yıkıcı eylem ADR-094'teki `warn` rolüyle sürer (açık `#B3261E`, koyu `#FF8A80`).
- Yeşil yalnız "bitti" ve "ağırlık arttı" demektir. Kaçan gün nötr çizilir, suçlama yok (U7).
- Renk tek başına anlam taşımaz: biten sette dolu ✓, bekleyen sette boş kutu vardır.

Hesaplanan kontrast (WCAG formülü):
| Çift | Açık | Koyu |
|---|---|---|
| `ink` / `surface` | 19,43 | 16,40 |
| `inkSecondary` / `ground` | 5,93 | 8,30 |
| `inkSecondary` / `field` | 6,20 | 6,20 |
| `onAction` / `action` | 6,94 | 6,94 |
| `actionText` / `ground` | 5,15 | 8,50 |
| `actionText` / `surface` | 6,21 | 7,56 |
| `up` / `surface` | 6,60 | 10,16 |
| `onDone` / `done` | 8,54 | 10,75 |
| `onDoneMark` / `doneMark` | 5,40 | 7,97 |
| `edge` / `surface` (sınır, 3:1) | 3,96 | 4,02 |
| `progress` / `progressTrack` (işaret, 3:1) | 3,12 | 4,27 |

### 2 · Yazı
- **Başlık ve rakam:** sistem yazısının dar hâli, 800 ağırlık. React Native'de `fontFamily: 'SystemCondensed'`; kurulu 0.86.3'ün `React/Views/RCTFont.mm`
  ve `RCTFontUtils.mm` dosyalarında var (29 Ara 2026). Çizimdeki genişlik %62; iOS'un verdiği genişliğin buna ne kadar yakın olduğu
  cihazda görülmedi **[doğrulanmadı]**, ilk ekranda bakılır.
- **Gövde, etiket, düğme:** sistem yazısı, normal genişlik. Rakamlar sabit genişlikte.
- Başlangıç boyları (pt): ekran başlığı 42, bölüm 29, kalan kalori 62, dinlenme sayacı 52, set tablosunda kilo ve tekrar 36, önceki set 23, gövde 16,
  etiket 13; yalnız sekme adı 12 ve "Pro" rozeti 11.
- Serif, tamamı büyük harf ve arayüzde uzun ya da orta tire yok. Dynamic Type sürer; büyük yazıda tablo taşmaz, satır yükselir.

### 3 · Biçim
- Köşe: kart ve düğme 6, kutu 3-4, alt sayfa 10. Yalnız + düğmesi daire. Kenar boşluğu 12.
- Kart gölgesiz ve çerçevesizdir; zeminden rengiyle ayrılır. Gradyan, parıltı, cam ve süs yok.
- **Set satırı:** 54 pt, hücreler arası 3 pt. Biten: yeşil satır, dolu ✓. Sıradaki: kilo ve tekrar ters renkte, ✓ kutusu turuncu. Bekleyen: `edge`
  çerçeveli alanlar ve **boş** kutu. Bekleyen sete gri ✓ konmaz, bitmiş gibi okunuyor.
- **Dinlenme çubuğu** altta sabittir; içeriğin alt boşluğu çubuk kadar olur, "Add set" altında kalmaz.
- **Alt çubuk:** Today, Workout, Food, Progress ve yanında ayrı +; arkasında bant yok.
- İkonlar SF Symbols, kalın çizgi. Hareket çizimleri uygulamanın kendi çizimleri; çalışan kas turuncu.

### 4 · İkon
**Levent seçti (29 Ara 2026): A · Harf** (K-1580). Dört seçenek, bugünkü ikonun ve kategorideki ikonların yanında, açık ve koyu ana ekranda
gösterildi: A · Harf, B · Sıradaki ağırlık (yukarı giden halter), C · Dambıl, D · Setler. ADR-097'nin yerini alır.
- **İşaret:** `#FF6B2C` zeminde `#0D0D0E` dar ve kalın küçük "n" ile kare nokta. Elle çizilmiş tek yol; font yok (Apple'ın sistem yazısı ikonda
  kullanılmaz). Kaynak `docs/magaza/icon/v3-demir/icon.svg`; bütün görseller ondan `uret.py` ile çıkar.
- **iOS:** açık (turuncu zemin), koyu (`#18191B` zeminde turuncu harf), renklendirilmiş (siyahta beyaz harf, rengi iOS verir). Üçü tek Icon Composer
  dosyasında, `apps/mobile/assets/AppIcon.icon`; cam, gölge ve saydamlık kapalı. Düz PNG'de iOS 26 kendi cam ışığını ekliyor, siyah harf altta
  kahverengiye dönüyordu (29 Ara, simülatör).
- **Açılış ekranı:** her temada kendi ikonu; açıkta turuncu kutu, koyuda turuncu harf. Teklif ekranı ve paylaşım kartı açık ikonu gösterir.
- **Android:** Expo şablonunun görselleri kalktı, aynı işaret (Android yayında değil).
- **Neden A:** iki ana ekranda da seçiliyor. Siyah zeminli B ve C koyu ana ekranda kenarını kaybediyor, C kategorideki dambıllara yakın, D borsa
  uygulaması sanılabilir. Bedeli: harf tek başına spor uygulaması demiyor; bunu ad söylüyor.
- **Ne zaman:** ikon derlemeye gömülü. 1.0.4 eski ikonla incelemede, dokunulmaz; yenisi sonraki sürümle çıkar. Site, yasal sayfalar ve sosyal
  hesapların görselleri o sürüme kadar eski işarette kalır, sonra birlikte değişir.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Temiz: beyaz, petrol, ince çizgi | En tanıdık olan, ama ayrışmıyor; set rakamları 23 pt |
| Blok: kobalt ve sarı, yuvarlak | En akılda kalan, ama biten satırlar ve sayaç sıradaki setle dikkat için yarışıyor |
| Demir, her zaman koyu | Telefonunu açık kullanan kişiye siyah ekran dayatır |

## Sonuçlar
- Olumlu: ana ekran en iri rakamlarla okunur; iki tema aynı kurallardan çıkar; yeni font ya da bağımlılık yok.
- Olumsuz: bütün ekranlar yeniden boyanır; geçiş bitene kadar eski ve yeni dil yan yana durur, bu yüzden ara sürüm çıkmaz (ADR-286). Yemek tarafı biraz
  sert görünebilir; Food yapılırken bakılır.

## Geri dönmenin maliyeti
Orta: renk ve yazı token dosyalarında, ama tablo ve kart biçimleri bileşenlere yayılır.

## Etkilenen
`apps/mobile/src/theme/` (`tokens.ts`, `appearance.ts`), bütün ekranlar, paylaşım kartları · ADR-070, ADR-094 · K-1585 ve sonrası.
Açılış sayfası ve yasal sayfalar şimdilik eski dilde kalır.

## Doğrulama
- `contrast.test.ts` ve `colour-roles.test.ts` bu tabloya geçer. Eski renkleri bekleyen testlerin değişmesi bu karardan doğar; gevşetme olmaz (K1).
- Tema testi: seçim yoksa System, seçim varsa korunur.
- Her ekran simülatörde açık ve koyu, Levent'le birlikte görülür.

## Uygulama notları (K-1585)
- **Açık temada eylem turuncusu `#E9510F`.** Seçilen karedeki `#FF6B2C` açık zeminde 2,36:1 kalıyordu; depodaki kontrast testi birincil düğmeden
  3:1 ister ve gevşetilmedi. Yeni ton zeminde 3,09:1, üstündeki koyu yazıda 5,31:1. Koyu tema aynen `#FF6B2C`.
- Koddaki adlar eski kaldı, roller yeni: `ground` → `background`, `field` → `raise`, `ink` → `text`, `inkSecondary` → `muted`, `hairline` → `line`,
  `action` → `cta`, `actionText` → `accent` ve `progressText`, `progressTrack` → `track`.
- ADR-094'ün üç yumuşak zemini (`tintTime`, `tintDay`, `tintSuggest`) o ekranlar yeniden çizilene kadar kutu, kart ve açık turuncu rengine iner.
- **Büyük yazıda ekran başlığı (Levent onayı, 29 Ara, 5. tur).** 42 pt'lik ekran başlığı iOS'un yazı boyutuyla en çok 1,25 kat büyür (`tokens.textScale`,
  tek yer `components/Text.tsx`); gövde ve ara başlıklar 2 kata kadar büyümeye devam eder. En uzun başlık sözcüğü 375 pt ekranda yaklaşık 1,3 kata sığıyor.

# ADR-100 · Yemek verisi ve arama: ölçülen kaçaklar, çok dilli adlar, İngiltere verisi, ODbL
- **Durum:** KABUL (teknik 1-3 agent, ADR-019; 4-7 Levent, 30 Kas 2026, Ek 2)
- **Tarih:** 2026-11-30 · **Karar veren:** agent (1-3), Levent (4-7) · **Öneren:** agent

## Bağlam
Levent 30 Kas: Türkçe "bal" araması bal getirmedi, "Balsamic" getirdi. Bütün yemek araması ve içeriği baştan denetlendi.

**Bugün üretimde (30 Kas, salt okuma sorgusu):** `nutrition.food` 2.098.991 satır.
| dataset · kaynak · bölge | satır |
|---|---|
| FDC · BRANDED · US (2026-04-30) | 1.796.355 |
| OFF · BRANDED · US | 286.131 |
| FDC · SR_LEGACY · US (2018-04) | 7.793 |
| FDC · FNDDS · US (2024-10-31) | 5.431 |
| OFF · BRANDED · TR | 2.848 |
| FDC · FOUNDATION · US (2025-12-18) | 376 |
| RECIPE · RECIPE · TR (Türk ev yemekleri, K-1213) | 57 |

İngiltere için 0 satır; `en-GB` cihazı bölge tercihi almıyor (`FoodRegion.KNOWN` = US, TR). Genel (markasız) 13.657 gıdanın hepsi İngilizce adlı;
Türkçe ad yalnız 2.848 OFF ürününde ve 57 yemekte. Yemeklerin İngilizce adları aranır ama gösterilmez (V64 `aliases`).

**Değerlendirme seti (K-1285):** 50 Türkçe + 52 İngilizce (ABD 48, İngiltere 4) yaygın sorgu, `backend/src/test/resources/nutrition/search-eval.json`;
araç `./gradlew foodSearchEval` (üretim tablosu, salt okuma, SSH; uygulamanın SQL'i ve sıralaması). Taban (30 Kas):
| set | isabet@1 | isabet@3 | ilk sonuç Türkçe adlı | ilk sonuç genel gıda |
|---|---|---|---|---|
| tr (50) | 28 | 34 | 25 | 8 |
| en (52) | 50 | 51 | — | 12 |

(Puanlayıcı Codex incelemesinden sonra düzeltildi: isabet yalnız addan okunur, marka okunmaz; Türkçe ad, adın Türkçe harfleriyle okunur. İlk ölçümün
tr 28/36/28, en 51/51 sayıları bu yüzden biraz iyimserdi.)

**Kök nedenler (kodda ve ölçümde doğrulandı):**
1. **Türkçe ad yok.** USDA'nın "Honey"si Türkçe "bal" ile eşleşmez; eşleşenler adı "bal" ile başlayanlar ("Balsamic", ad eşleşmesi basamak 3 = 40 puan)
   ve "Çiçek Balı" gibi ürünler (basamak 4 = 20 + bölge 15 = 35). "Türkçe arayüzde katalog adları İngilizce" aynı kökten: tek `name` sütunu var.
2. **Yazım hatası eşleşmesi tam puan alıyor.** `FoodScoring.score` ad basamağını kelimenin adın yazdığı haliyle okuyor; "pide" → "Pie" basamak 0 (100 puan),
   gerçek eşleşme "Kıymalı pide" basamak 4 (20). Aynısı "karpuz" → "Karpedo", "badem" → "Bader", "portakal" → "Portal", "köfte" → "Kofta".
3. **Marka puanı ürün adını tekrarlayan markaya da veriliyor.** "Honey (Rice's Honey, LLC)": marka "honey" içeriyor → +30, USDA'nın genel "Honey"sini
   (125 + bölge 15) geçiyor. İngilizcede ilk sonuç 52 sorgunun 40'ında bir marka ürünü (genel gıda değil).
4. **Türkçe ek:** "zeytin" → "Zeytinyağlı taze fasulye", "kıyma" → "Kıymalı pide": genel "Zeytin"/"Kıyma" olmadığı için ekli bileşik önde.

**Araştırma (Codex, 30 Kas; agy ikinci göz; Opus doğruladı):** ham rapor paylaşılan not klasöründe `yemek-verisi/codex-kaynaklar.md`.
| kaynak | kapsam | Türkçe ad | lisans | doğrulama |
|---|---|---|---|---|
| USDA FDC (4 küme) | ABD genel + 2 milyon marka | yok | CC0, atıf istenir | ADR-008 |
| Open Food Facts | TR ≈12 bin, GB ≈201 bin, US ≈1 milyon (arama API sayaçları) | `product_name_tr` ürün bazında | ODbL (veritabanı) + DbCL (içerik) | ADR-088 |
| CoFID 2021 (GOV.UK) | 2.887 İngiliz genel gıda ve tarif | yok | Open Government Licence v3.0 (GOV.UK sayfası: "All content is available under the Open Government Licence v3.0, except where otherwise stated"; OGL: ticari kullanım serbest, kaynak belirtilir) | Opus, GOV.UK sayfası ve OGL metni |
| Wikidata | çok dilli gıda öğeleri | etiket (Q10987 tr "bal", en "honey") | CC0 | Opus, Q10987 |
| TürKomp | 645 gıda | TR + EN | ticari kullanım ayrı sözleşme, yıllık ücret; yeniden dağıtım yazılı izin `[doğrulanmadı: sayfa bizden açılmadı, Codex okudu]` | ADR-088: lisans yok |
| EuroFIR, NEVO, Quadram CoFID API | — | — | yazılı izin / ücretli ürün yasağı | Codex |
| BLS 4.0 (DE), Ciqual 2025 (FR), Frida (DK), CNF (CA), AUSNUT (AU) | ülke genel gıdaları | yok | CC BY 4.0 / Etalab 2.0 / OGL-Canada | global genişleme için, şimdi değil |
| OFF taksonomisi, AGROVOC Türkçe | eş adlar | var | dosyaya özel lisans beyanı yok / Türkçe hakları çevirmende | kullanılmaz |

## Karar
### Teknik (agent, KABUL)
1. **Ölçüm önce (K-1285):** değerlendirme seti ve araç depoda; her arama değişikliği önce/sonra bu setle ölçülür, sonuç PR'da. Hedef (bu ADR'nin kartları
   bitince): tr isabet@1 ≥ 45/50, ilk sonuç Türkçe adlı ≥ 40/50; en isabet@1 ≥ 50/52, ilk sonuç genel gıda ≥ 35/52 (ürün sorguları: coke, protein bar, whey,
   digestive hariç tutulmaz, hedef bunu kaldırır).
2. **Sıralama düzeltmeleri (K-1286):** (a) bir sorgu kelimesi kesin eşleşmelerde en az `typo-known-word-hits` adın tam kelimesiyse gerçek bir kelimedir,
   onun için yazım hatası aranmaz (o kelime için benzer yazılış getirilmez); (b) marka puanı yalnız kelime markada olup adda **yokken** (kelime üreticiyi
   söylüyor, yiyeceği değil): "chobani yogurt" aynen, "Honey (… Honey, LLC)" puan almaz. SQL havuz puanı ve `FoodScoring` aynı kuralla.
   **(b) K-1287'ye taşındı** (Ek 1).
3. **İngiltere bölgesi:** `en-GB` → `GB` bölgesi (`FoodRegion.KNOWN`), veri gelince bölge puanı çalışır; veri yokken tercih yoktur (bugünkü gibi).

### Levent'e (ürün/veri)
4. **Çok dilli adlar (K-1287):** genel gıdalara (USDA genel, Türk yemekleri) **Türkçe ad ve eş anlamlılar**, yemeklere İngilizce görünen ad; arayüz dilinde
   gösterilir, iki dilde aranır. Kaynak: **kendi yazdığımız sözlük** (`data/foods/names.tr.csv`, gıda kimliği → Türkçe ad + eş adlar) Wikidata (CC0) etiketleriyle
   denetlenir; OFF taksonomisi ve AGROVOC Türkçesi alınmaz (lisans belirsiz). Kapsam önce en çok aranan ~600 genel gıda (değerlendirme seti + temel gıda listesi),
   sonra kayıt verisinden genişler. Besin değeri değişmez; yalnız ad.
5. **İngiltere verisi (K-1288):** Open Food Facts İngiltere alt kümesi (barkod, market ürünleri; bugünkü TR/US hattı) ve **CoFID 2021** (İngiliz genel gıdaları,
   OGL v3.0, Ayarlar'daki veri kaynakları satırına "Contains public sector information licensed under the Open Government Licence v3.0").
6. **ODbL paylaşımı (K-1289):** Codex'in bulgusu: ODbL §4.6 kamuya sunulan türetilmiş veritabanının tamamını ya da değişikliklerini ister; ADR-088'deki "süzme
   betiği + kaynak bağlantısı" güncel dökümü çeker, sunduğumuz sürümü birebir üretmeyebilir (USDA'da aynı barkod varsa OFF satırı atlanıyor). Öneri: sunucunun
   içe aktardığı her OFF dosyası (TR, US, GB; JSONL, ODbL bildirimiyle) ücretsiz indirilebilir bağlantıda (ör. `https://api.getlure.xyz/data/off/…`), Ayarlar'daki
   satırdan bağlantı. Kullanıcı verisi içermez.
7. **TürKomp alınmaz** (ticari kullanım ücretli sözleşme, yeniden dağıtım yazılı izin); Avrupa kaynakları (BLS, Ciqual, Frida) yeni ülke açılınca, o ülkenin kararıyla.

## Neden
Kaçakların üçü kod hatası (2, 3) ya da ölçülmüş eksik veri (1); hepsi ölçülebilir ve setle kanıtlanır. Adları kendimiz yazmak lisans riskini sıfırlar ve
"bal" gibi temel gıdaları kesin kapsar; Wikidata denetimi uydurma adı yakalar. CoFID ve OFF GB lisansı ürüne uygun, İngiltere bugün boş.

## Sonuçlar
Kartlar K-1285 (ölçüm), K-1286 (sıralama), K-1287 (adlar; 4'e bağlı), K-1288 (İngiltere; 5'e bağlı), K-1289 (ODbL; 6'ya bağlı).
Yeni tablo `nutrition.food_name` (K-1287, göç). Önce/sonra sonuçları bu ADR'ye ek olarak yazılır.

## Ek 1 · K-1286 ölçüldü, marka kuralı K-1287'ye (agent, 30 Kas 2026)
- **(a) uygulandı (#918):** "bilinen kelime" yalnız kesin eşleşmelerdeki **genel** (markasız) gıdalardan sayılır (`typo-known-word-hits: 1`). Ürün sayılmaz: mevcut
  test, 40 ürün "chiken" yazarken genel "chicken"ın öne çıkmasını istiyor (`FoodUsSearchTests.theTypoPassRunsAlthoughManyFoodsHoldTheWordsAsTyped`) ve yeşil kaldı.
  Ölçüm: tr isabet@1 28 → 29, @3 34 → 36, Türkçe ad @1 25 → 26; en aynen (50/51/12). Değişen: pide ✗→✓, köfte @3 ✗→✓; gerileme yok.
- **(b) tek başına gönderilmedi:** denendi ve ölçüldü; en genel gıda @1 12 → 35'e çıktı ama USDA'nın genel listesinin zayıf sırası açığa çıktı ("milk" → "Milk, sheep,
  fluid", "egg" → "Egg, yolk, dried", "bread" → "Bread, egg"); en isabet@1 51 → 49. Genel gıdalara temiz görünen ad (K-1287, #4) bu sırayı düzeltir; marka kuralı
  onunla birlikte gelir.
- **Bağımsız inceleme (Codex):** 6 bulgu, hepsi düzeltildi (eski katlama yolunda bilinen kelime; puanlayıcı markayı, Türkçe olmayan adı ve türetilmiş ürünü isabet sayıyordu).

## Ek 2 · Levent'in kararları (30 Kas 2026)
- **#4 Adlar:** "Evet, kendi sözlüğümüz": genel gıdalara Türkçe ad + eş adlar ve temiz İngilizce görünen ad, Wikidata (CC0) denetimiyle. K-1287.
- **#5 İngiltere → ülke paketi standardı.** Levent: "hitap ettiğimiz ülkelerce bu işi olabildiğince standarta oturtmak gerekli; marketing stratejimizi de buna
  göre güdebiliriz, o nedenle kritik." Okuma (agent): her pazar aynı katmanlarla açılır ve aynı ölçütle ölçülür:
  1. **Ulusal genel gıda kaynağı**, lisansı ürüne uygun olan (ABD USDA FDC; İngiltere CoFID 2021, OGL v3.0; Türkiye kendi adlarımız USDA genelleri üstünde + Türk
     ev yemekleri, TürKomp yok; sonraki ülkeler Ek'teki tablodan: DE BLS, FR Ciqual, DK Frida, CA CNF, AU AUSNUT).
  2. **Open Food Facts ülke alt kümesi** (barkod, market ürünleri; bugünkü TR/US hattı, `off-<ülke>:` kimliği, `OFF_<ÜLKE>` kaydı).
  3. **Yerel ad sözlüğü** (`data/foods/names.<dil>.csv`: görünen ad + eş adlar, Wikidata denetimi) ve dil ile bölge eşlemesi (`FoodRegion`).
  4. **Ülke değerlendirme seti** (o ülkenin yaygın 50 sorgusu, aynı araç) ve aynı hedef: isabet@1 ≥ %90, ilk sonuç yerel adlı ≥ %80.
  Bir ülke dört katman tamamlanmadan "destekleniyor" sayılmaz; mağaza ve pazarlama metni yalnız tamamlanmış ülke için yerel yemek kapsamından söz eder.
  İlk uygulama İngiltere (K-1288); ABD ve Türkiye eksik katmanları (3 ve 4) K-1287 ile tamamlar.
- **#6 ODbL:** "Evet, dosyaları sun". K-1289.
- **#7 TürKomp:** bırakıldı.

## Ek 3 · Başka bölgenin ürünü (Levent, 30 Kas 2026; uygulama agent, K-1325 #929)
- **Levent:** "TR'den giren biri İngilizce görmesin; ABD'den appi açan biri TR marka bir şeyi çok isterse tamam görsün." Gizleme yok, aşağı itme var.
- **Kural:** kullanıcının bölgesi biliniyorsa (`Accept-Language`, yoksa saat dilimi), başka bölgenin **markalı** ürünü `foreign-product-penalty` (150) tam puan
  kaybeder: herhangi bir ad eşleşmesinin kazandığından fazla (5 basamak × 20 + marka 30). Bu yüzden kullanıcının bölgesinin her yiyeceğinden ve her genel gıdadan
  sonra gelir. Genel gıda (USDA genel, anket, ev yemekleri) ve kullanıcının kendi yemeği bölgesizdir, itilmez. Bölge yoksa değişiklik yok. SQL havuzu aynı kuralla.
- **Ölçüm:** tr isabet@1 29 → 30, Türkçe ad @1 26 → 27, @3 36 → 35 (düşen sonuç Fransızca adlı "Patates précoces"); en aynen. "yoğurt" ilk üçünde ABD ürünü yok artık.
- **Ülke seçimi araştırması (agy, 30 Kas):** paylaşılan not klasöründe `yemek-verisi/agy-ulke-secimi.md`. Çerçeve: iOS × salon pazarı, ödeme isteği, İngilizce yeterliliği,
  gıda veritabanı lisansı, rekabet; önce mağaza + Search Ads ile ucuz talep testi, sonra ülke paketi. Sayılar Opus tarafından henüz doğrulanmadı; karar verilmedi.

## Ek 4 · Ülke değil dil: uygulama İngilizce ve Türkçe ile her yerde (Levent, 30 Kas 2026)
- **Levent:** deneme için reklam parası yakılmaz; diller belirlenir, İngilizce dünya dili, uygulama dünyanın her yerine çıkar. Ek 2'deki "ülke paketi" ve Ek 3'teki
  agy talep testi önerisi (Search Ads) bu yüzden **kalktı**.
- **Yeni model (agent, teknik):** iki eksen ayrılır.
  1. **Dil** = adlar: genel gıdaların görünen adı ve eş adları dil sözlüğünden (`data/foods/names.<dil>.csv`). Diller bugün **en** (her yer) ve **tr**. İngilizce yazım
     farkları (en-GB "biscuit", "crisps", "porridge"; en-AU) aynı İngilizce sözlükte eş ad olarak. Yeni dil, uygulamanın kendi verisi (App Store Connect'te bölge başına
     sayfa görüntüleme, indirme ve satın alma; ücretsiz, uygulama 175 bölgede yayında) bir dilin İngilizceyle yetinmediğini gösterirse açılır.
  2. **Ülke** = ürünler: cihazın ülkesi (`Accept-Language` bölge kodu, yoksa saat dilimi) o ülkenin markalı ürünlerini öne alır (K-1325 kuralı, `FoodRegion.KNOWN`
     sabit liste değil veriden: veritabanında ürünü olan her ülke). Ürünler **Open Food Facts'in bütün ülkeleri** için içe aktarılır (bugünkü TR/US hattı, ülke başına
     `off-<ülke>:`), ABD'de USDA Branded ek olarak. Genel gıdalar her ülkede aynı (USDA genel + Türk ev yemekleri).
- **Bedel:** VPS diski 72 GB, 60 GB boş; `nutrition.food` bugün 1,4 GB. OFF'un tamamından besin değeri dolu ürünler [ölçülecek: süzme betiği sayar].
- **CoFID:** zorunlu değil, İngiliz genel gıdası için sonra (İngiltere verisi bunu gösterirse); İngilizce eş adlar önce.
- **Kartlar:** K-1287 (dil sözlüğü, en + tr) aynen; K-1288 "OFF bütün ülkeler + ülke veriden" olur.

## Ek 5 · K-1287 ölçüldü: adlar üretimde (agent, 30 Kas 2026; #936, dağıtım 627e8b77)
- **Yüklenen:** `data/food/names.json` 152 gıda (95 USDA SR Legacy genel + 57 ev yemeği), `food_import` NAMES 152 / atlanan 0. 42 kaydın Türkçe ve İngilizce adı
  Wikidata'da betikle birebir tuttu, kalanı elle denetlendi. Kimlikler üretim tablosundan alındı.
- **Değerlendirme seti, üretim tablosu, salt okuma:**

| set | isabet@1 | isabet@3 | ilk sonuç Türkçe adlı | ilk sonuç genel gıda |
|---|---|---|---|---|
| tr önce (#932 main) | 30 | 35 | 27 | 9 |
| tr sonra | **50** | **50** | **50** | 47 |
| en önce | 50 | 51 | — | 12 |
| en sonra | **51** | 51 | — | **45** |

  "Önce" Türkçe ad sütunu eski puanlayıcıyla sayıldı (ç/ı sonrası `\b` sınırı tanınmıyordu; #937 düzeltti); taban bu yüzden birkaç puan düşük olabilir.
  Hedefler (tr @1 ≥ 45, Türkçe ad ≥ 40, en @1 ≥ 50, genel ≥ 35) aşıldı. Tek kaçak: "crisps" (İngiliz eş adı yok).
- **İncelemeler (Codex, iki tur; 4 bulgu, hepsi düzeldi):** porsiyon ve Türk ölçüsü saklı addan okunur, yalnız görünen ad yerelleşir; tahmin, kaydedilen öğün ve
  öneriler aynı dilde ad taşır; katlanmamış eski yolda tablo taraması yok; SQL havuzu bütün dillerin adlarıyla da sıralar.
- **Simülatör (Türkçe arayüz, üretimin gerçek sırası ve değerleri):** `prototip/gorsel-yon/k1287/bal-tr-sonra.png`: 1. **Bal**, sonra "Baldo Pirinç" ürünleri ve
  "Balik kraker". Sonraki iş (K-1326): Türkçe iyelik eki ("Çiçek Balı" = bal + ı) kelimenin kendisi sayılsın ki bal ürünleri pirinçten önce gelsin; balın varsayılan
  porsiyonu "1 packet (0.5 oz)" yerine Türk ölçüsü/yemek kaşığı.


## Ek 6 · K-1326a ölçüldü: Türkçe iyelik eki üretimde (agent, 30 Kas 2026; #939, dağıtım ac8995dd)
- **Değerlendirme seti, üretim tablosu, salt okuma (`./gradlew foodSearchEval`):**

| set | isabet@1 | isabet@3 | ilk sonuç Türkçe adlı | ilk sonuç genel gıda |
|---|---|---|---|---|
| tr önce (Ek 5) | 50 | 50 | 50 | 47 |
| tr sonra | 50 | 50 | 50 | 47 |
| en önce (Ek 5) | 51 | 51 | — | 45 |
| en sonra | 51 | 51 | — | 45 |

- Toplamlar tavanda kaldı; değişen, sıranın kendisi: "bal" ilk üçü artık **Bal · Sivas Balı · Süzme Çiçek Balı** (önce Bal, sonra "Baldo Pirinç"). İyelik ekli ad
  ("Balı") kelimenin kendisi sayılıyor. Tek kaçak yine "crisps" (İngiliz eş adı yok; K-1326'nın kalanı: ~600 ad, İngiliz eş adları, balın Türk porsiyonu).

## Ek 7 · Porsiyon adları da arayüz dilinde (agent, 30 Kas 2026; K-1341, #949)
- **Bağlam:** veritabanı porsiyonlarını İngilizce adlandırır ("1 large", "1 cup, chopped", "1 packet (0.5 oz)"); Türkçe arayüzde çip, satır ve miktar alanı
  İngilizce kalıyordu. #4 "adı dil belirler" kuralı porsiyon adına da uzar.
- **Karar:** telefon porsiyon adındaki bilinen kelimeleri `data/copy` (`meal.item.servingWord`) üzerinden gösterilen dilde okur; sayı, parantez ve bilinmeyen
  kelime aynen kalır. ABD kupası adıyla söylenir ki su bardağıyla karışmasın ("1 ABD kupası", "1 yemek kaşığı", "1 tatlı kaşığı"); yumurta "1 büyük boy".
  İlk sürüm kelimenin yanına sabit "(240 ml)" yazıyordu; "2 cups" ve "1/2 cup" yanında bu yanlış bir hacimdi (U1), inceleme yakaladı, kalktı. Sunucuya giden birim değişmez, yalnız görünen söz. Kelime listesi metin dosyasındadır (K2); dil eklemek bir dosya işidir.
- **Bedel:** liste elle; bilinmeyen kelime İngilizce kalır (zarar yok, yalnız çevrilmemiş). Kayıtlı öğünün kalem adları da istek dilinde okunur (#943).

## Ek 8 · Porsiyon adımında miktar için tek kontrol (agent, 30 Kas 2026; K-1341 #8, orkestratör kararı, sahip tam yetki)
- **Bağlam:** porsiyon sayfasında miktar üç yerden değişiyordu: ½/1/2/3 çipleri, −/+ adımlayıcı ve onun "× 1 large" eki. İlk ikisi aynı işi yapıyordu.
- **Karar:** adımlayıcı kalır, çipler kalkar (porsiyon adımı ve öğün düzeltmesi). Gerekçe kullanım sıklığı: kayıtların çoğu varsayılan miktarda
  (1 porsiyon ya da önerilen gram) hiçbir kontrole dokunmadan girer; değişen kayıtta gram ve ölçü birimlerinde zaten tek kontrol adımlayıcıydı, çipler
  yalnız sayılan porsiyonda vardı. Adımlayıcı her değeri alır (yazılır, VoiceOver ile ayarlanır, sayılan porsiyonda yarım adımla 1 → 2 iki dokunuş);
  çipler yalnız dört değeri. Birim çipleri (1 large, g, oz, Türk ölçüleri) seçim olarak kalır; "× 1 large" eki kontrol değil, sayının neyi saydığıdır.
- **Bedel:** 1'den 2'ye bir yerine iki dokunuş. `portion_quick_quantities` parametresi ve `meal.item.half`, `meal.item.quantitySpoken` metinleri kalktı.
- **K1:** meal-system ve meal-log-day'de çiplere basan üç beklenti adımlayıcıya ve yazmaya taşındı; Levent'e toplu listede.


## Ek 9 · Hız, bölge, Türkçe set ve barkod ölçüldü (agent, 1 Ara 2026; sahibin spor günü bulguları, ADR-210, K-1410…K-1414)
- **Gecikme, önce (üretim istek günlüğü, 24-30 Kas, yalnız yol/durum/süre):** `POST /v1/foods/search` n=46, p50 2.442 ms, p95 10.449 ms, en çok 30.914 ms.
  Kök neden ve çare ADR-210'da (43 bin eşleşmenin hepsi puanlanıyordu; iki harf tablonun yarısını okuyordu; PostgreSQL varsayılan ayarda).
- **Gecikme, sonra (#1072 dağıtıldı; `foodSearchEval`, üretim tablosu, veritabanı süresi, sıcak):**

| koşu | p50 | p95 | en çok | 1,5 sn sınırını geçen |
|---|---|---|---|---|
| önce (main 23799d00) | 500 ms | 7.940 ms | 17.772 ms | — |
| sonra, yeniden başlatmadan hemen sonra (soğuk tampon) | 195 ms | 1.281 ms | 8.960 ms | 5 |
| sonra, 2. koşu | 95 ms | 289 ms | 450 ms | 0 |
| sonra, 3. koşu | 102 ms | 310 ms | 393 ms | 0 |

  Sıcak p95 hedefte (< 300 ms sınırında; ağ Türkiye → VPS ~100 ms ayrıca). Kalite aynı (tr 50/50, en 51/52). Kalan yavaş kısım tanınmayan kelimenin
  yazım hatası okuması ("salep" 1,4-2,2 sn); uygulama 1,5 sn'de keser ve tam eşleşmelerle cevap verir. Telefon tarafı (#1087): aynı kelimeler
  hafızadan, yeni harf listeyi hemen daraltır.
- **Bölge (ADR-210 #5):** uygulama yalnız `en`/`tr` gönderiyordu; İngilizce arayüzlü Türkiye kullanıcısı ABD sayılıyordu (ABD ürünü +15, Türk ürünü −150).
  Artık saat dilimi ülkesiz dilden önce gelir; 1.0.1 derlemeleri için de sunucuda düzeldi.
- **Türkçe set 50 → 100 (K-1414):** yemekler, etler, balıklar, meyve, içecek, iki harfli kelimeler. Önce: tr isabet@1 92/100, @3 93, Türkçe ad @1 90, genel @1 78.
  Kaçaklar adsız genel gıdalardı (su, et, dana eti, kuzu eti, hamsi, levrek, kola, mandalina; şalgam için lisansı uygun genel kaynak yok); 7 ad eklendi
  (`data/food/names.json` 152 → 159, kimlikler üretimden, elle denetim). **Sonra (#1092 dağıtıldı, 1 Ara):**

| set | isabet@1 | isabet@3 | Türkçe ad @1 | genel @1 | veritabanı p50 / p95 |
|---|---|---|---|---|---|
| tr (100) önce | 92 | 93 | 90 | 78 | 26 / 332 ms |
| tr (100) sonra | **99** | **99** | **98** | 85 | 18 / 274 ms (152 sorgu) |
| en (52) | 51 | 51 | — | 45 | aynı |

  Kalan kaçaklar: "şalgam" (lisansı uygun genel kaynak yok; ev yemeği/içecek tablosuna girmesi için besin değeri kaynağı gerekir), "crisps" (İngiliz eş adı,
  K-1326), "börek" Türkçe adlı ilk sonuç değil (İngilizce adlı ürün önde; ev yemeği "Su böreği" ikinci sırada değil).
- **Barkod (K-1413):** yol kodda gerçek: kamera (expo-camera) → GTIN adayları (UPC-E açılır) → kişinin kendi yiyeceği → USDA Branded → OFF (bölge önce)
  → porsiyon adımı; bulunamazsa "Add it" (etiket formu, barkod dolu; kendi yiyecek olarak saklanır ve sonraki taramada ilk bakılan odur) ya da
  "Search instead". **Kapsam:** Türkiye için OFF dökümünde 27.987 ürün var, dördü (kcal, protein, karbonhidrat, yağ) dolu olan yalnız 2.897
  (%10,4; 24.902'sinde kcal yok); veritabanımızda 868/869 önekli 2.613 + ABD kaynaklarında 555 barkod. Yani Türkiye'de taranan bir market ürününün
  bulunma olasılığı en çok ~%10 (OFF'a girilmiş ürünlerde bile; piyasanın tamamında daha düşük). ABD'de USDA Branded 1,8 milyon + OFF 286 bin.
  Üretim istek günlüğünde 24 Kas'tan beri hiç `barcode-lookup` yok. **Karar:** özellik kalır (ABD'de kapsam yüksek, Türkiye'de "bir kez ekle,
  sonra bulunur" döngüsü kişinin kendi ürünleri için çalışıyor); bulunamayınca metin bunu söyler (#1086). OFF'a canlı sorgu (bulunamayan barkodu
  üçüncü tarafa göndermek) V2 gereği yapılmadı; orkestratöre not.

## Ek 10 · Bulunamayan barkod OFF'a sorulmaz; OFF dökümü haftalık yenilenir (2 Ara 2026, Levent: "diğerleri senin önerinle ilerle"; K-1448)
- **Canlı sorgu yok (V2):** bulunamayan barkod Open Food Facts'e (ya da başka bir üçüncü tarafa) gönderilmez; Ek 9'daki karar kalıcı.
  Bulunmazsa "Add it" (kişinin kendi yiyeceği, sonraki taramada ilk bakılan) ya da "Search instead" (#1086).
- **Onun yerine haftalık döküm:** `deploy/keel-off-refresh.timer` her Pazar 03:00 UTC (kaçırılırsa açılışta, ±15 dk) `fetch-off.sh`'yi
  keel kullanıcısıyla çalıştırır (en çok 3 saat, düşük öncelik). Bölgeler: TR, US ve `/opt/keel/off`'ta zaten olan her bölge dosyası
  (K-1288 bir ülke eklediğinde kendiliğinden haftalığa girer). Mevcut araç aynen: döküm bir kez akar, diske yalnız süzülmüş küçük dosyalar
  yazılır, yarım dosya görülmez, ürünü kalmayan bölge eski hâliyle kalır.
- **Backend yeniden başlatılmadan alır:** `OffImportRunner` açılışta ve `keel.off.recheck` ile saatte bir (açılışın içe aktarımı USDA'nın
  arkasına sıraya girdikten sonra) her bölge dosyasını `loadIfChanged` ile kontrol eder; değişmeyen dosya bir hash'ten ibarettir. Geç
  telafi edilen indirme de bir saat içinde girer.
- **Codex incelemesinden:** süzücünün tanımadığı bölge dosyası (ör. GB, K-1288'den önce) atlanır ve söylenir, çalışmayı durdurmaz
  (`off_filter.py --known`); `release.sh` zamanlayıcıyı dosya değişmese de etkin değilse etkinleştirir, olmazsa sürüm durur.
- **Kurulum:** `release.sh` birim dosyalarını ana makineye kopyalar ve zamanlayıcıyı etkinleştirir (yedek zamanlayıcısıyla aynı yol); ilk
  sürümle kendiliğinden kurulur. Test: `tools/test_deploy.py` (zamanlayıcı, servis, sunucu kodunda OFF API çağrısı olmadığı).


## Ek 11 · Gündelik söz pişmiş temel gıdanın; çiğ hâli "çiğ"/"raw" ile (agent, 4 Ara 2026; K-1495, teknik)
- **Bulgu (ADR-277 Ek 6):** `names.json` "Pirinç"/"White rice", "Makarna"/"Pasta", "Mercimek"/"Lentils", "Bulgur", "Nohut", "Kuru fasulye" adlarını
  USDA'nın çiğ (kuru) satırlarına vermişti. "pirinç" ya da "200 g pirinç" yazan pişmişi kasteder; çiğ pirinç 100 g'da ~365 kcal, pişmiş ~130 kcal
  (ağırlıkça ~3 kat). Arama ilk sonuç olarak çiği getiriyordu ("pirinç" → Pirinç = `Rice, white, long-grain, regular, raw, enriched`).
- **Karar 1 · Gündelik söz pişmiş satırda.** Pişmiş SR Legacy satırı olan on temel gıdada (beyaz/esmer pirinç, bulgur, makarna, kuskus, kinoa,
  mercimek, nohut, kuru fasulye, kırmızı fasulye) görünen ad hâli söyler ("Pirinç (pişmiş)", "Makarna (haşlanmış)", "White rice (cooked)"), gündelik söz
  ("pirinç", "makarna", "rice", "pasta", "lentils") pişmişin eş adıdır ve başka hiçbir gıdanın adı değildir. Çiğ satır "Pirinç (çiğ)", "Makarna (kuru)",
  "Pasta (dry)" adlıdır; "çiğ pirinç", "kuru makarna", "raw rice" eş adlarıyla bulunur. "porridge" yulafın kuru satırından pişmiş yulaf lapasına geçti;
  "yulaf", "oats", "oatmeal" kuru yulafta kalır (yulaf çoğunlukla kuru tartılır, "oatmeal" ABD'de iki anlamlı). Kimlikler üretim tablosunda saklı
  adıyla okundu (salt okuma, 4 Ara): 168877→168878, 169703→169704, 170688→170287, 169736→169737, 169699→169700, 168874→168917, 172420→172421,
  173756→173757, 175202→175203, 175193→173740; yulaf lapası 173905. Besin değeri USDA'nındır; dosya yalnız ad taşır.
  - Reddedilen: çiğ satırı adlar dosyasından çıkarmak (kuru tartan ya da tarif yazan kişi bulamaz); görünen adı yalın "Pirinç" bırakmak (çiğle yan yana
    hangisinin tabakta olduğu okunmaz).
- **Karar 2 · Ev ölçüsü tartılan hâlin.** `tr-measures.json`'a Tablo 2'nin iki satırı eklendi: çiğ pirinç/bulgur (su bardağı 165 g, çay bardağı 82,
  yemek kaşığı silme 15, tatlı 8, çay 4) ve çiğ kuru baklagil (170, 85, 20, 10, 5); değerler aralığın ortası, [doğrulanmadı] aynen. Sınıf saklı addan
  okunur: çiğ sözcüğü raw/dry/dried/uncooked/çiğ; Türkçe "kuru" sayılmaz ("Kuru fasulye" yemeğin adı). Taze bezelye/fasulye, filiz, un, şehriye
  bu sınıflara girmez. "Pirinç pilavı", "Bulgur pilavı" (iyelik eki) artık pişmiş tahıl ölçüsünü alır. Not: Ek 6 (ADR-277) "çiğ pirince su bardağı
  sunuluyor" diyordu; saklı adla bu doğru değildi (çiğ pirincin Türk ölçüsü yoktu). Eksik olan çiğin kendi ölçüsüydü.
- **Koç:** `MealDraft` değişmedi. "pirinç", "makarna", "mercimek" emin eşleşmede pişmişi seçer (eş ad = sözcük); ağırlıkta kayıtlı ad kuralı
  (ADR-277 Ek 6 Karar 2) aynen, yani "200 g pirinç" yine seçim kartıdır, kartta pişmiş başta. Aynı sözcükle adlı bir ürün varsa ("Pirinç" (Ovadan))
  iki aday aynı derecede olduğundan yine seçimdir (Ek 5 kuralı). "bir kase pilav" üç pilavdan seçimdir (Ek 6); hepsi pişmiş yemek.
- **Değerlendirme seti:** "pirinç", "bulgur", "makarna", "mercimek", "nohut", "fasulye", "rice", "brown rice", "pasta", "lentils", "chickpeas"
  vakalarında çiğ/kuru satır artık yanlış (sıkılaşma, gevşeme yok); üç yeni vaka çiği ister ("çiğ pirinç", "kuru makarna", "raw rice").
- **Ölçüldü (#1190, dağıtım fae98c18; `food_import` NAMES 169 / atlanan 0; `./gradlew foodSearchEval`, üretim tablosu, salt okuma):**

| set | isabet@1 | isabet@3 | ilk sonuç Türkçe adlı | ilk sonuç genel gıda |
|---|---|---|---|---|
| tr önce (eski set, 100) | 99 | 99 | 98 | 85 |
| tr önce (yeni set, 102) | 99 | 99 | 98 | 85 |
| tr sonra (102) | **101** | **101** | **100** | 87 |
| en önce (eski set, 52) | 51 | 51 | — | 45 |
| en önce (yeni set, 53) | 52 | 52 | — | 45 |
| en sonra (53) | 52 | 52 | — | 46 |

  İlk sonucu değişen yalnız amaçlanan 15 vaka: pirinç, bulgur, makarna, mercimek, nohut, fasulye, rice, brown rice, pasta, lentils, chickpeas, porridge
  çiğ satırdan pişmişe (ör. "pirinç": `fdc:168877` → `fdc:168878` "Pirinç (pişmiş)"); "çiğ pirinç", "kuru makarna", "raw rice" çiğe. Kalan kaçaklar
  öncekiyle aynı (şalgam, crisps; börek Türkçe adlı değil). Önce/sonra yeni sette ölçüldü: önce, çiğ satır henüz "(çiğ)" adını taşımadığı için tablo
  hatayı saymıyordu; ilk kimlik dökümü gösteriyordu (11 vakanın hepsinde ilk sonuç çiğ satırdı).

## Ek 12 · Arama ve barkod sabit listelerle ölçüldü; Open Food Facts'in taşınan besin alanı (agent, 29 Ara 2026; K-1581, ADR-286 #5)
- **Yöntem:** 50 arama (ABD 20, İngiltere 10, Türkiye 20), 24 yedek arama ve 30 barkod (pazar başına 10) ilk sonuçtan **önce** commit'lendi
  (`backend/src/test/resources/nutrition/quality/`). Aramada beklenen kalori USDA SR Legacy satırlarının aralığı, barkodda üretici ya da satıcı sayfasındaki etiket.
  `gh workflow run food-quality.yml` açık veriyi sunucunun kendi içe aktarıcılarıyla bir koşucuda kurar ve uygulamanın uçlarını sorar; canlı sunucu ve
  veritabanı okunmaz (`foodSearchEval` okur). Hazırlık ortamında markalı ürün olmadığı için orada ölçülmedi.

| ölçü | önce | sonra | eşik |
|---|---|---|---|
| arama, doğru yiyecek ilk 3'te ve kalorisi makul | 46/50 | **48/50** | 45 |
| yedek arama (düzeltme yapılmayan liste) | 21/24 | 22/24 | |
| barkod, kalori etiketten en çok %10 sapar | 8/30 | **25/30** | 24 |
| OFF ürünü: TR · US · GB | 2.702 · 266.968 · 0 | 14.364 · 457.031 · 151.837 | |

- **Kök neden 1:** Open Food Facts besini `nutriments`'ten `nutrition.aggregated_set`'e taşıyor (ürün şeması 1003); iki biçim dökümde yan yana. Süzgeç eskisini
  okuyordu, yeni biçimli ürün "kalorisi yok" sayılıp atılıyordu. 30 barkodun 29'u dökümdeydi, hiçbirinde eski alan yoktu. Ek 9'daki "Türkiye'de ürünlerin
  %10,4'ünde besin dolu" sonucu bu yüzden veri eksikliği sayılmamalı. Süzgeç iki biçimi de okur; tahmin, porsiyon ve hazırlanmış değer alınmaz.
- **Kök neden 2:** İngiltere ürünü içe aktarılmıyordu ve "en" + Europe/London ABD sayılıyordu. `GB` bölgesi: süzgeç, haftalık indirme, dil başlığı, saat dilimi (#3, #5).
- **Kalan 5 barkod:** Chobani (+%70) ve Fairlife (+%140) USDA Branded'da yanlış, porsiyon değeri 100 g değeri gibi duruyor; kutu Coca-Cola'nın OFF'taki Türkiye etiketi
  İspanyolca (`en:Turquía`), süzgeç onu tanımıyor; Dardanel (4x75 g) dökümde yok; İçim Labne'nin besini dökümde boş. Kalan aramalar: "patates kızartması" (kalori aralığın altında), "haşlanmış yumurta" (sonuç yok);
  yedekte "tavuk but" (Türkçe adı yok) ve "mashed potatoes" (öncekinde geçiyordu; yeni gelen kuru ürün ilk üçe girdi).
- **Sınır:** 50 aramanın 34'ü sıralamanın ayarlandığı değerlendirme setinde de var; yedek liste bu yüzden ayrı. 30 barkod bilinen ürünlerdir, piyasanın tamamı için oran değildir.
- **Canlıya geçiş:** yeni süzgeç sunucuya dağıtımla gider, ürünler bir sonraki `fetch-off.sh` koşusunda (Pazar 03:00 UTC) gelir.

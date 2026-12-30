# ADR-130 · "Foods you avoid" kalkar: toplanmaz, okunmaz, saklananlar silinir
- **Durum:** KABUL
- **Tarih:** 2026-11-30 · **Karar veren:** Levent (öneren: agent)

## Bağlam
Levent 30 Kas TestFlight gezintisinde Ayarlar › "Foods you avoid"u hem arayüz hem mantık olarak dağınık buldu; bir yere bağlı mı belli değil.
Koddan çıkarılan bugün (main 4a1aa400):
- **Soruluyor:** onboarding adımı `foods` emekli (`apps/mobile/src/onboarding/flow.ts` RETIRED_STEPS); yalnız Ayarlar sayfası: 11 sabit çip
  (pork, beef, shellfish, fish, dairy, eggs, gluten, nuts, peanuts, soy, alcohol), kendi yazdıkların, "Add your own" çipi + alan, Save.
  HEALTH_DATA onayına bağlı (ADR-027 #14, K-225).
- **Saklanıyor:** `profile.profile.food_avoid text[]`; çip kimliği İngilizce düz kelime.
- **Okuyan:** karar motoru okumuyor. (1) `MealSuggestions` (sık yenenler, son yenenler, "Kalana uyanlar", koçun öğün kartı): bunların hepsi kullanıcının
  **kendi geçmiş öğünlerinden**; kendi kaydettiği yiyeceği kendine önermekten saklıyor. (2) Arama/barkod yanıtında `avoided: true` → "You avoid this"
  işareti (gizlemez).
- **Eşleşme:** kelime adın içinde geçiyor mu (`MealSuggestions.avoids`); veritabanında kategori, içerik, alerjen yok (`nutrition.food`: ad, marka,
  makrolar). Çip kategori vaat ediyor, eşleşme düz metin: "eggs" → "Egg, whole, raw" işaretlenmez, "dairy" → yoğurt/peynir işaretlenmez,
  "gluten" → "Gluten-free bread" ve "dairy" → "Non-dairy creamer" **işaretlenir**, "nuts" → "Doughnuts" işaretlenir; Türkçe arayüzde "Yumurta" çipi
  "eggs" saklar, Türkçe adlı ürünü yakalamaz.

Rakip deseni (agy, 30 Kas; ham rapor not klasöründe `uzak-yiyecek/agy-rakip.md`, bağlantılar arama yönlendirmesi, tek tek `[doğrulanmadı]`):
yalnız kayıt tutan uygulamalar (MacroFactor, Lose It!) yiyecek dışlaması tutmuyor; Cronometer, MyFitnessPal, Yazio, Lifesum bunu yalnız tarif/plan
üreten yüzeyde kullanıyor, günlük aramayı süzmüyor; Eat This Much'ın metin eşlemesi tekil/çoğul ve markalı üründe kaçırıyor (bilinen şikâyet).

## Karar sürücüleri
- ADR-098 #4: toplanan her sinyal ya bağlanır ya toplanmaz; metin ne okunduğunu doğru söyler.
- U6 (tıbbi dil yok) ve güvenlik: alerjisi olan biri eksik işarete güvenebilir; içerik verisi olmadan güvenilir işaret yapılamaz.
- Veri azaltma (GDPR Art. 5(1)(c)): kullanılmayan sağlık verisi saklanmaz.

## Karar
"Foods you avoid" üründen kalkar. Ayarlar satırı ve sayfası, aramadaki işaret, önerilerdeki süzme kalkar; sunucu bu listeyi artık almaz, saklamaz,
döndürmez; saklı listeler bir göçle silinir (kolon düşer). Sözleşmede `FoodPreferences.avoid` ve `Food.avoided` geriye uyum için kalır ama
**deprecated**: PUT'ta yok sayılır, yanıtta hiç yoktur (1.0 istemcisi "None" görür). HEALTH_DATA onay metni "foods you avoid"ı sayımdan çıkarır:
sürüm 5 → 6, `covers: [5]` (5 daha çok istiyordu, onay geçerli kalır, yeniden onay sorulmaz). Gizlilik politikası ve veri envanteri güncellenir.
1.0.1'e girer (Levent, 30 Kas); derleme 13 yerine yeni production derlemesi.

## Neden
Tek gerçek okuyucu (arama işareti) içerik verisi olmadan doğru çalışamıyor ve ters sonuç veriyor; öneriler zaten kullanıcının kendi yediklerinden geliyor.
Ürün öğün planı ya da tarif üretmiyor; rakipler bu ayarı yalnız plan üreten yüzeyde tutuyor. Yarım çalışan bir alerjen benzeri işaret, hiç olmamasından
daha risklidir.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| B · iki dilli kelime grupları (data dosyası, "-free/-sız" tanıyan), yalnız arama işareti, sayfa sadeleşir | Yine adda geçmeyeni kaçırır (markalı ürün, sos, türev); güvence hissi verip veremez; Levent A'yı seçti |
| Aynen bırakmak | ADR-098 #4 ihlali, ters işaretler |
| Yalnız arayüzü sadeleştirmek | Mantık hatası kalır |

## Sonuçlar
Olumlu: Ayarlar bir satır kısalır; HEALTH_DATA'ya bağlı bir veri daha azalır; önerilerde gizli süzme kalmaz.
Olumsuz: öğün planı/tarif önerisi gelirse dışlama yeniden, içerik verisiyle kurulmalı. Saklı listeler geri gelmez.

## Geri dönmenin maliyeti
Orta: kod geçmişte; ama silinen kullanıcı listeleri geri gelmez, yeni kurulum içerik verisi ister.

## Etkilenen
`backend/…/profile` (ProfileController, ProfileStore, Profiles, ProfileAccountData), `backend/…/nutrition` (MealSuggestions, MealController,
FoodController), yeni göç, `contracts/openapi.yaml`, `application.yml` (consent sürümü), `apps/mobile/src/settings` (FoodGroup, FoodEditor,
foodChoices, detail), `apps/mobile/src/food` (FoodPicker, FoodHome), `apps/mobile/src/onboarding` (emekli adımın taslak alanı), `data/copy`,
`docs/yasal/site/privacy.md`, `docs/yasal/veri-envanteri.json`. Değiştirdiği: ADR-027 #14 (alan kalktı), ADR-069 #3 (Ayarlar'daki yer), K-1062 (çipler).

## Doğrulama
- Sunucu: profil PUT'u `food.avoid` taşısa da saklamaz, GET döndürmez; arama yanıtında `avoided` yok; öneriler profil okumaz (testler).
- Mobil: Ayarlar'da satır yok; arama satırında işaret yok; onay metni sürüm 6 ve "foods you avoid" içermez (jest).
- `tools/anayasa-denetimi.sh` yeşil; simülatörde önce/sonra Ayarlar ve arama kareleri.

## Ek 1 — Sağlık izni geri çekilince boy, cinsiyet, doğum yılı ve aktivite de silinir (30 Aralık 2026)
- **Karar veren:** Levent (DURUM, 9. ve 10. tur, 30 Ara 2026; öneren: agent).

Bu ADR'den sonra profilde izne bağlı veri kalmadığı kabul edilmiş, geri çekme profile dokunmamıştı. Oysa uygulama bu dört alanı sağlık verisi
sayıyor ve ADR-287 Ek 1'den beri yalnız izinle soruyor. O kabul değişti:

1. Geri çekme 1.1.0 ya da sonrasından gelirse dört alan **aynı işlemde** silinir. Hedef, günler, ekipman, birim, saat dilimi ve antrenman kaydı kalır.
2. 1.0.4 ve öncesinden gelirse alanlar kalır; hesap 1.1.0 ya da sonrasıyla **ilk açıldığında** (`GET /v1/profile`) silinir. Önceden geri çekmiş hesaplar da böyle;
   canlı veriye toplu işlem yapılmaz.
3. İznini yeniden vermiş kişinin alanları silinmez: ölçü, son izin olayının "geri çekildi" olmasıdır. Eski metne verilmiş izin geri çekme sayılmaz.

**Neden sürüme göre:** 1.0.4 `/v1/profile/basics` ucunu bilmiyor. Tam profil yoksa kişiyi kurulumun başına atıyor; kayıtlar, dışa aktarma ve hesap silme görünmez oluyor,
tek çıkış silinen bilgiyi yeniden vermek. **Ayrım:** istek başlığındaki `moves-bodyweight` (`quota.yaml` `moves_bodyweight_feature_token`); 1.0.4 göndermiyor,
uygulama `basics` ucunu öğrendikten sonra göndermeye başladı. Göç yok: V85 bu alanların boş olmasına izin veriyor.

| Alternatif | Neden değil |
|---|---|
| Herkes için hemen silmek | 1.0.4'teki kişi uygulamadan atılır |
| 1.0.4 bitene kadar beklemek | Yeni sürümde de silinmez; iznin geri çekilmesi eksik kalır |
| 1.0.4'e sahte değer döndürmek | Uydurma sayı motora ve ekrana girer |

**Bilinen bedel:** 1.0.4'te kalan kişinin alanları güncelleyene kadar durur (politika söyler). Aynı hesap iki telefonda ve biri 1.0.4 ise, yeni sürüm açıldıktan sonra o telefon
kurulumun başına döner. **Test:** `ProfileBodyOnWithdrawalTests`, `BasicsPhonesTests`.

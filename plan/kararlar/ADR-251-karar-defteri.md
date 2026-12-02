# ADR-251 · Karar defteri: her kararın yanında ardından ölçülen

- **Durum:** KABUL (Levent, 2 Ara 2026: "her kararın sonucu: uygulandı mı, ardından tartı/güç/adımda ne oldu; U2, U7; karar ekranından ve
  Gelişim'den açılır; sade ve güçlü". Biçim agent önerisi.) ADR-069 #3'ün "defter ekranı yüzeyden kalktı" kısmının yerini alır.
- **Kart:** K-1452 · **Sürüm:** 1.0.2 · **İlgili:** K-611 (`readTrendKg`, "ne geldi, neden değil"), ADR-078 #2 (Gelişim'de kararlar),
  ADR-094 Ek 3 #7 (katlanan liste)

## Kullanıcı senaryosu
Mert üç haftadır uygulamada. Pazartesi "−150 kcal" kararı geldi, uyguladı. İki hafta sonra "işe yarıyor mu?" diye bakıyor: Gelişim'de
kararın altında "14 days after: weight 84.1 → 83.5 kg · steps 6,200 → 8,100 a day · lifts holding" yazıyor. Kararı uygulamadığı bir
haftada aynı satır "Not applied" der ve yine yalnız ölçülenleri yazar; kimse onu suçlamaz.

## Karar · ne ölçülür, nerede görünür
1. **Sunucu ölçer, yargılamaz** (`CallOutcome`, `GET /v1/decisions` her açık kararda `outcome`): kararın gününden bir sonraki karara
   (ya da en son kararsa bugüne) kadar
   - trend kilo iki uçta (`trend_display_days`, uygulamanın gösterdiği trend; son uç yalnız karardan sonraki tartılardan),
   - günlük ortalama adım: kararın öncesindeki hafta ve sonrası, her biri en az `min_logged_days_per_week` (4, H1 §3.4) sayılı günle,
   - güç: bir sonraki kararın antrenmandan okuduğu (set kaydı okuyorsa o, yoksa cevap: IMPROVING / STABLE / DECLINING).
   Bir ölçü iki ucuyla ya da hiç verilmez. "İşe yaradı / yaramadı" yok: kararı veri değiştirir (U2), defter yalnız yan yana koyar.
2. **Telefonda tek satır:** "14 days after: weight 84.1 → 83.5 kg · steps 6,200 → 8,100 a day · lifts holding". En son karar bir haftadan
   kısaysa "Too early to tell: 3 days in"; iki ucu olan ölçü yoksa "nothing measured on both ends". Renk yok, yeşil/kırmızı yok (U7).
   Uygulanmayan karar "Not applied" der, cezası yok.
3. **Nereden açılır:** Gelişim'deki Kararlar kartının altında "Open the call ledger", karar ekranının altında aynı bağlantı (defterden
   açılan kararda yok: defter bir geri adım). Defter ekranı (`/ledger`) bütün kararları (`ledger_calls_shown`, 50: yaklaşık bir yıl, sözleşmenin
   sayfa sınırı) aynı satırlarla gösterir; satır kararı salt okunur açar. Kilitli karar defterde günüyle ve "hazır" olarak durur.
4. Ücretli liste (madde 6) "karar defteri"ni sayar; defterin kendisi kilitli değil, kilitli kararların sonucu yazmaz.

## Codex incelemesinden
Uygulandı: kilitli bir sonraki kararın antrenman okuması yazılmaz (yalnız tarih sınırı); sonrası adımları kararın ertesi gününden;
kilo, Gelişim grafiğiyle aynı tartılardan (içe aktarılanlar dahil; karar motorunun okuması değişmedi); satırın sesli etiketi ölçüm satırını
da okur; defter her dönüşte yeniden okunur; "Not used yet" ve "Put back" durumları yazar; sayfa için tartı ve adım bir kez okunur;
"erken" eşiği `ledger_too_early_days` (7). Açık (küçük): kilitli karar ekranından deftere bağlantı; abonelik listesi madde 6'da.

## Neden
- Tezi görünür kılan tek yüzey: rakipler hedef ayarlar ama kararın sonucunu geriye dönük göstermez (urun-haritasi BOSLUKLAR b-2).
- Yeni kural yok: üç ölçü uygulamada zaten var olan okumalar (trend, adım günü, antrenman okuması); eşik yalnız H1 §3.4'ün haftalık gün sayısı.

## Alternatifler
| Seçenek | Neden değil |
|---|---|
| "Worked / didn't" etiketi | Kaynaksız yargı; tek hafta gürültüsü (J1 D1) ve U2 |
| Kararın hedefine göre yüzde ("hedefin %80'i") | Kalori kararı bir hıza bakar, iki haftada hız gürültülüdür; yeni kaynaksız eşik ister |
| Ayrı uç (`/v1/ledger`) | Var olan defter ucu (`/v1/decisions`, K-611) zaten "ne geldi"yi taşıyor; alan eklemek yeter |

## K1 (ADR'den)
`progress-screen.test.tsx`'in "defter ekranına yol yok (ADR-069 #3)" testi tersine döndü: "defter karttan bir dokunuş". `retired-entries`
örneği `/ledger` yerine `/projection` ile kuruluyor (ledger artık emekli değil). Levent'in toplu onayına.

## Doğrulama
`CallOutcomeTests` (iki uç, en son karar, tek uç yok, adım günleri), `LedgerOutcomeApiTests` (CI), telefonda `call-outcome.test.ts`,
`progress-screen.test.tsx`. Simülatör kareleri `1.0.2/urun-cekirdegi/3-karar-defteri/`.

## Ek 1 · Kilitli kararda da (K-1458, 2 Ara 2026)
Kilitli karar ekranında karar defteri bağlantısı (defter ücretsiz; kilitli kararın sonucu yine görünmez). Koordinatör isteği.

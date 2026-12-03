# ADR-273 · Karar ekranında güvenin anlamı tek satır; grafikte tarih ekseni

- **Durum:** KABUL (teknik/metin; 1.0.2 açıkları, ADR-260 "Açık kalan" #4, sahibin tam yetkisi)
- **Kart:** K-1473 · **Sürüm:** 1.0.2 · **İlgili:** K-112 (güven: veri yoğunluğu), U3 ("henüz karar yok"), 9c-4a (kararın haftaları grafiği),
  ADR-094 (Sıcak defter)

## Bağlam
Karar ekranının tarih satırı "Mon, Nov 30 · Confidence Medium" diyor; "Medium"un ne demek olduğu, neyin onu yükselteceği söylenmiyor. Kararın
okuduğu haftaların grafiği (9c-4a) çizgi ve iki uçta kilo taşıyor, zaman ekseni yok: hangi haftalardan söz edildiği görülmüyor.

## Motorun kuralı (kodda doğrulandı)
`DecisionPipeline.withDensity` (K-112): "henüz karar yok" her zaman LOW; kilo kararı, pencerenin her haftasında en az
`dense_weighins_per_week` (6, `windows.yaml`, H1 §3.4) tartı varsa HIGH, yoksa MEDIUM; güvenlik ağının kararları (SafetyNet) kendi kanıtıyla
HIGH. Yani MEDIUM = karar verecek kadar tartı var ama her hafta yoğun değil.

## Karar
1. **Tek satır, tarih satırının altında, sayı yok (K2):**
   - MEDIUM: "Enough weigh-ins to decide; more make it surer." (TR "Karar için yeterli tartı var; fazlası onu kesinleştirir.")
   - HIGH: "Enough data to act on with little doubt." (TR "Az şüpheyle uygulanacak kadar veri var.")
   - LOW: "Too little data to decide yet." (TR "Karar için henüz veri az.") — "bekleyen" kararda güven gösterilmediği için satır da yok.
   Satır kuralı söyler, kişiyi suçlamaz (U7): "daha çok tart" emri değil, neyin güveni artırdığı.
2. **Tarih ekseni:** grafiğin altında ince bir çizgi ve iki uçta haftaların son günü ("Nov 2" … "Dec 7"), sunucunun `DecisionBasis.weeks[].ends`
   değerlerinden (U1: hesap yok). Kilolar eksenin altında aynen. Ekran okuyucu tek öğe olarak kilo cümlesinin ardından "Weeks from Nov 2 to
   Dec 7" duyar.
3. Karar ekranı kelime bütçesi 53 → 65 (satır 8 + iki tarih 4 kelime), kaynak bu ADR.

## Neden bu, diğerleri değil
| Seçenek | Neden değil |
|---|---|
| "Confidence"a dokununca açılan açıklama | Kimse dokunmaz; sahibin bulgusu görünür satır istedi |
| Eşiği sayıyla söylemek ("6 weigh-ins a week") | Metne sayı gömmek (K2); parametre değişince metin yalan olur |
| Her haftaya etiket | 6-7 etiket dar ekranda çakışır; iki uç zamanı söyler |

## Doğrulama
`call-warm-notebook.test.tsx` (eksen iki ucu "Nov 2", "Dec 7"; ekran okuyucu etiketi kilo + tarih; güven satırı MEDIUM), `copy-budget.test.ts` (65).
Test verisindeki geçersiz tarih ("2026-11-37") gerçek tarih aritmetiğine çevrildi (beklenti değil, veri). Simülatör kareleri `1.0.2/aciklar/4-guven/`.

## K1 notu (toplu onay, 3 Ara)
`call-warm-notebook.test.tsx` "the weeks are one element for VoiceOver": etiket artık kilo cümlesi + tarih cümlesi; tam eşleşme, daha sıkı.

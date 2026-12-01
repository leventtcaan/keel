# ADR-245 · Kardiyo süresi Apple Health egzersizinden önerilir

- **Durum:** KABUL (Levent, 2 Ara 2026: "Health okunsun, diğerleri senin önerinle ilerle")
- **Kart:** K-1443 · **Sürüm:** 1.0.2 · **İlgili:** ADR-242 (kardiyo sayacı), ADR-018 (Health okuma/yazma), ADR-221 kalıbı (izin kendi bağlamında, önce neden + Continue), ADR-074 Ek 1 (`health_cardio_workout_types`)

## Karar · egzersizden süre
1. **Yeni HealthKit okuma türü: egzersizler (`HKWorkoutTypeIdentifier`).** Açılışta adım ve kiloyla birlikte sorulmaz; kişi uygulamada
   zamanladığı bir kardiyonun **Done**'una bastığında, Health bağlıysa (HEALTH_DATA ve APPLE_HEALTH rızaları) bir kez nedeni söyleyen kart:
   "Timed on your watch too?" · Continue / Not now. Continue Apple'ın yalnız egzersiz için penceresini açar. Cevap telefonda saklanır
   (`train.healthWorkoutsAsked`), çıkışta silinir.
2. **Okunan:** [Start − 5 dk, şimdi] aralığındaki, `health_cardio_workout_types` türlerinden egzersizlerin başlangıç, bitiş ve türü.
   En çok örtüşeni önerilir: "Apple Health has Bike, 33 min" · Use 33 min / Log 20 min. Aynı dakikaysa ya da yoksa sayaç süresi doğrudan
   kaydedilir. Tür eşlemesi `health_workout_cardio_kinds` (parametre), payı `health_workout_overlap_margin_minutes`.
3. **Veri telefondan çıkmaz;** yalnız kişinin seçtiği dakika ve tür kardiyo kaydı olarak gider (kaynak `APPLE_HEALTH`, sözleşmede zaten var).
4. Kilit ekranındaki Log it öneri göstermez (ekran yok): sayaç süresini kaydeder.
5. Belgeler: izin metni `permissions.healthRead` EN/TR, veri envanteri (izin + anahtar), gizlilik politikası Apple Health bölümü, App Privacy
   tablosu ve `docs/magaza/1.0.2.md` App Review notu.

## Codex incelemesinden
- "Not now" ayrı saklanır; sonraki kardiyolarda Health okunmaz (V3). Yalnız Continue okumaya izin verir.
- Done anı bir kez alınır: sorgu aralığı, "Log N min" ve kayıt aynı anı okur. Stop bekleyen sorguyu ve kartı bırakır.
- Eşleşme sayacın kendi aralığıyla örtüşmeli (pay yalnız aramada); önerilen dakika Health'in kendi süresi (`HKWorkout.duration`, duraklama hariç).
- Bu telefonda Health süresiyle kaydedilen kardiyo Antrenman'da kişinin kendi kaydı sayılır (geri alınabilir, yeniden sorulmaz).

## Rıza metni neden değişmedi
Apple Health rızası (`consent.apple_health.body`, sürümlü) sürekli okunanı anlatır: adım ve kilo, sunucuya gider. Egzersiz sürekli
okunmaz, sunucuya gitmez; zamanlanmış kardiyonun sonunda bir kez kendi nedeniyle ve Apple'ın ayrı penceresiyle istenir, kişi "Use"a
basmadıkça hiçbir şey kaydedilmez. Rıza metnini değiştirmek sürüm yükseltip herkesten yeniden onay ister; bu yüzden değişmedi. iOS'un izin
metni (`permissions.healthRead`) egzersizi adıyla söyler, çünkü Apple'ın penceresi onu gösterir. K1 (ADR'den): Health okuma testleri
egzersizin yalnız bu ayrı yoldan okunduğunu bekler.

## Sonuç
- Saatle kardiyo yapan kişi süreyi iki kez saymaz; izin tam ihtiyaç anında, nedeniyle istenir.

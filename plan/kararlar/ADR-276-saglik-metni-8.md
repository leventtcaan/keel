# ADR-276 · Sağlık verisi metni 8: uyku ve aktif enerji kalkar; sunucu onları tutmaz, tutulanlar silinir

- **Durum:** KABUL (ürün sahibi Levent, sohbette 3 Ara 2026: "Metin + sil"; silmenin geri alınamadığını ve kendi hesabını da kapsadığını
  bilerek)
- **Kart:** K-1477 · **Sürüm:** 1.0.2 · **İlgili:** K-204 (sürümlü rıza), ADR-130 ve ADR-275 (`covers`), ADR-098 #4 ve K-1271 (uyku ve aktif
  enerji okunmaz, #871), ADR-074 #5 (saatin ölçtüğü enerji), ADR-007 (kardiyo antrenman verisidir), GDPR md. 5(1)(c) ve 7(1)

## Bağlam
Telefon uyku ve aktif enerjiyi #871'den (29 Kas) beri okumuyor; `READ_TYPES` adım ve kilo. Motor da hiçbirini okumuyor. Ama mağazadaki 1.0.0
(derleme 11) hâlâ okuyup `PUT /v1/activity-days` ile `sleepMinutes` ve `activeEnergyKcal` gönderiyor; sunucu bunları `measurement.activity_day`
tablosunda tutuyordu. Kardiyo oturumu da saatin enerjisini (`activeEnergyKcal`, yalnız APPLE_HEALTH) `training.cardio_session`'da tutuyordu.
Sağlık verisi metni 7 hâlâ "sleep and active energy" sayıyor. Kullanılmayan sağlık verisini tutmak veri en aza indirme ilkesine aykırı; metin
de tutulmayanı saymamalı.

## Karar
1. **Metin 8:** "collected" maddesinden uyku ve aktif enerji kalkar: EN "Your weight, waist and steps, your meals and recipes, …", TR
   "Kilon, belin ve adımların; öğünlerin ve tariflerin; …". Geri kalanı aynen. Telefonda `consent.health_data.version` 8, sunucuda
   `keel.consent.versions.HEALTH_DATA: 8`. Sağlık verisi silme onayının gövdesinden ("Deleted for good: …") "sleep" / "uyku" kalkar.
2. **Yeniden onay yok:** 8 daha az istiyor; 5, 6 ve 7 kapsanır (`covers: HEALTH_DATA: [5, 6, 7]`, telefonda `"5, 6, 7"`). ADR-275 #3 gereği
   mağazadaki uygulamanın 7'ye (ya da 6, 5'e) yeni eveti de alınır.
3. **Sunucu tutmaz:** `PUT /v1/activity-days` `sleepMinutes` ve `activeEnergyKcal`'ı hâlâ kabul eder ve eskisi gibi denetler (negatif 400; 1.0.0
   istemcisi 400 alıp sonsuza dek yeniden denemesin, ADR-006), ama yalnız adımı yazar; cevapta ikisi yok. Adımı olmayan gün (yalnız uyku ya da
   enerji gönderilmiş) **satır bırakmaz**: o günün satırı silinir, cevap yalnız `day`. Neden: o satır tarihten başka bir şey tutmaz; `Measurements`
   zaten adımsız günü okumuyor; PUT "o günün değerlerini değiştirir" anlamını korur (adımsız PUT = boş gün = satır yok); dışa aktarmada anlamsız
   tarih satırı kalmaz. Kardiyo `activeEnergyKcal` da kabul edilir, aynı denetimden (yalnız APPLE_HEALTH, 0–5000) ve sağlık verisi rızasından
   geçer (sunucuya ulaşan sağlık verisidir, tutulmasa da), ama oturum enerjisiz yazılır.
4. **Göç, kalıcı silme:** iki göç, çünkü her göç yalnız kendi modülünün şemasına dokunur (ADR-023, `MigrationConventionTests`):
   `V76__measurement_activity_day_sleep_energy_deleted.sql` uyku ve enerjiyi boşaltır, adımı olmayan satırları siler (tablonun sütunları
   `account_id, day, steps, sleep_minutes, active_energy_kcal`; adımsız satırda başka bir şey kalmaz). `V77__training_cardio_active_energy_deleted.sql`
   oturumların enerjisini boşaltır; oturumlar kalır (ADR-007). Denetimler (`>= 0`, `active_energy_kcal is null or source = 'APPLE_HEALTH'`) null ile
   sağlanır. Sütunlar **düşürülmez**: geri dönüşte önceki imaj aynı şemada çalışır (V75 notu gibi). Geri dönüş olursa önceki imaj 1.0.0'dan gelen
   değerleri yeniden yazar; ileri dönüşte göç tekrar çalışmaz, ama `put` her yazışta o günün uyku ve enerjisini de boşaltır.
5. **Dışa aktarma ve silme yolu değişmez:** dışa aktarma tablonun tuttuğunu okumaya devam eder (artık boş); hesap silme ve rıza geri çekme
   eskisi gibi. `CardioStore.clearActiveEnergy` kalır (zararsız, geri dönüş penceresi için).
6. **Belgeler:** `privacy.md` "export'ta kalır" yerine "3 Aralık 2026'da kalıcı olarak silindi" der. `veri-envanteri.json` amaç satırları aynı
   şeyi söyler (sütun listeleri şemayla aynı kalır). Sözleşmede alan açıklamaları "eski sürüm gönderir, tutulmaz" der; mobil tipler üretildi.
   Telefonda `cardioToday.ts`'in `activeEnergyKcal` geçişi bırakıldı: sunucu artık göndermediği için hiç dolmaz, testleri yeşil.

## Neden bu, diğerleri değil
| Seçenek | Neden değil |
|---|---|
| Yalnız metni değiştir, veriyi tut | Metin tutulanı saymazsa dürüst değil; kullanılmayan sağlık verisini tutmak en aza indirmeye aykırı |
| Alanları 400 ile reddet | Mağazadaki 1.0.0 her günü yeniden dener ve adımları da gönderemez |
| Sütunları düşür | Geri dönüşte önceki imaj çalışmaz; boş sütunun maliyeti yok |
| Adımsız günü boş satır olarak tut | Tarihten başka bir şey tutmayan satır; okuyan yok |

## Doğrulama
`consent-versions.test.ts` (sürüm 8, kapsananlar 5, 6, 7 ve sunucuyla aynı; metin 8'de uyku/enerji yok, TR'de de; kalan maddeler duruyor; silme
onayında uyku yok), `MeasurementApiTests` (uyku ve enerji alınır, 200, tutulmaz; adımsız gün satır bırakmaz), `CardioLogTests` (enerji rızasız
403, MANUAL 400, rızayla 201 ve tutulmaz), `AccountDataTests` (dışa aktarmada uyku ve enerji yok), `SleepAndActiveEnergyDeletedMigrationTests` ve
`CardioActiveEnergyDeletedMigrationTests` (göç eski satırlarda; CI'da, veritabanlı).

## K1 notu (Levent kararından doğan, gevşetmeyen beklenti değişiklikleri)
- `MeasurementApiTests.anActivityDayReplacesThatDaysValues`: cevap `{day, steps, sleepMinutes, activeEnergyKcal}` → `{day, steps}`.
- `AccountDataTests.sleepAndActiveEnergyStoredByAnEarlierAppVersionAreStillExportedAndDeleted` →
  `…AreNeitherKeptNorExported`: dışa aktarmada 431/517 bekleniyordu, artık hiç olmamaları bekleniyor; silme kontrolü aynen.
- `CardioLogTests.activeEnergyIsAWatchsReadingFromAppleHealthBehindTheHealthDataConsent` → `…AndIsNotKept`: cevapta 280 bekleniyordu, artık
  alanın olmaması ve tabloda null; 403 ve 400 beklentileri aynen.
- `consent-versions.test.ts`: sürüm 7 → 8, kapsanan ['5', '6'] → ['5', '6', '7'], "nothing of the paragraph is dropped" listesinden "sleep" ve
  "active energy" kalktı (bilerek); metin 7 testinden sürüm beklentisi metin 8 testine taşındı.

# ADR-281 · Girişten önce oynanabilir örnek karar

- **Durum:** KABUL (teknik ve onboarding hunisi, ADR-019 yetkisiyle; Levent tam yetki verdi, 16 Ara gece). **Ekranın görünüşü Levent'in
  incelemesine işaretli** (PR metninde; "Tasarım önce yön" kuralı: küçük ekran, mevcut bileşenlerle).
- **Tarih:** 2026-12-16 · **Kartlar:** K-1532 (veri + motor kanıtı + sözleşme), K-1533 (telefon ekranı)
- **Dayanak:** ADR-280 #3 (oturum öncesi kimliksiz sayaç), ADR-069 #4 ve `word-budgets.json` (karşılama 25 kelime), K-113 (golden yolculuklar),
  K-610 `whatIf` ("aynı kurallar, örnek veri, AI yok"), U1, U2, U3, U5.
- **Değiştirdiği:** karşılama ekranı (`app/sign-in.tsx`): örnek kararlar bloğu dokunulabilir olur.

## Bağlam
Gece denetimi (`side-session-notes/local_db405007…/pazarlama/gece/DENETIM.md` #2): TikTok'tan gelen kişi, değeri görmeden Sign in with Apple duvarına
çarpıyor. Karşılamadaki örnekler ("Hold the weight", "Add one rep") yalnız etiket; kuralı ve verisi yok.

## Karar maddeleri
1. **Üç örnek, motorun kanıtlı kararı.** `data/demo/demo-calls.json`: her örnek bir golden yolculuğa (`backend/src/test/resources/golden/scenarios.yaml`)
   ve haftasına bağlı: haftalık ortalamalar, kararın türü ve kuralı, kalori adımı. `DemoCallsTests` (motor testi, veritabanı yok) her örneğin
   haftalarını, cinsiyetini, evresini, uyumunu ve kararını golden yolculukla birebir karşılaştırır; `GoldenScenarioTests` o yolculuğu motorda
   koşar. Böylece ekrandaki her sayı ve her karar motorun kendisidir (U1); telefon motoru koşmaz, sunucuya gitmez (giriş yok), örnek uydurmaz.
   - `flatWeek` — GS-24, 5. hafta: dört hafta kayıp, bir düz hafta → **Wait** ("Hold steady one more week"; `wait_one_more_week`).
   - `planHalf` — GS-03, 2. hafta: kilo düz, planın %45'i yapıldı → **Back to the plan** (`adherence_low`), kalori aynı.
   - `twoFlat` — GS-02, 6. hafta: planla iki düz hafta → **New calorie target**, günde −500 kcal (`not_toward_goal`).
   İstenen "bir gecede +1,2 kg" örneği seçilmedi: motor haftalık ortalama okur, tek sabahı karar girdisi yapan golden yolculuk yok; uydurmak U1'e
   aykırı. Yerine aynı dersi veren `flatWeek` ("one flat week is usually water").
2. **Metin gerçek kararın metnidir.** Ekran kararın etiketini, başlığını, gövdesini ve kuralını aynı anahtarlardan okur
   (`decision.<tür>.label`, `decision.<tür>.<kural>.title/body`, `decision.rule.<kural>`); yeni metin yalnız örneğin durumu, ekran başlığı ve
   kalori adımı satırıdır. Altında `whatIf.example`: "This runs the same rules on example data, not yours. No AI involved."
3. **Giriş:** karşılamadaki örnek kararlar bloğu bir düğme olur (sağda ok işareti, yeni görünen kelime yok: karşılama 24/25 kelimede).
   Erişilebilirlik etiketi "Example calls" + ipucu (ekranda görünmez, `notFirstView`). Dokununca `demo-call` (modal, yalnız girişsiz yığında)
   açılır; kapatınca karşılamaya döner, Sign in with Apple orada.
4. **Sayım:** `DEMO_CALL_VIEWED` ADR-280 #3'ün kimliksiz günlük sayacına eklenir (`AnonymousEventName`), kurulum başına bir kez, ilk örnek
   açıldığında. Hangi örnek olduğu sayılmaz (sayaç küçük kalsın; gerekirse ayrı ek). Rapor (`before_sign_in`) sırası: karşılama → örnek → Apple
   düğmesi → sonuç. Göç gerekmez (`name` metin, enum sözleşmede ve sunucuda).
5. **Birim:** haftalık ortalamalar kişinin birim sistemiyle (`formatWeight`; girişten önce telefonun yerel varsayılanı).

## Alternatifler
- **Açık bir "örnek karar" ucu, motoru sunucuda koşar:** gerçek zamanlı ama girişsiz, oturumsuz bir uç motoru herkese açar (maliyet, kötüye
  kullanım); örnekler sabit olduğu için sonuç da sabit. Seçilmedi.
- **Motoru telefona taşımak:** iki uygulama, sapma riski (ADR-003: motor tek). Seçilmedi.
- **Yeni bir karşılama düğmesi:** 25 kelimelik bütçeyi aşar. Seçilmedi.

## Sonuçlar
- Pozitif: değer girişten önce, gerçek kurallarla; sayaç örneği açanın girişe geçip geçmediğini gösterir.
- Negatif: örnek veri kodda değil `data/`'da, motor değişirse `DemoCallsTests` kırılır (istenen).

## Testler (kabul ↔ test)
- `DemoCallsTests`: her örnek golden yolculuğun haftası, verisi ve kararıyla aynı; her kararın metin anahtarları en.json ve tr.json'da var.
- Sözleşme: `AnonymousEventName` sunucunun enum'u (`TelemetryContractTests`).
- Mobil: blok düğmedir ve örneği açar; üç örnek, seçilen kararın metni ve kuralı; `DEMO_CALL_VIEWED` bir kez; kelime bütçesi aynen.

# ADR-271 · Adım sayılmıyorken bağlamında tek çağrı: Apple Health ya da Hareket ve Fitness; reddedilince iOS Ayarları

- **Durum:** KABUL (teknik/arayüz; 1.0.2 açıkları, ADR-260 "Açık kalan" #2, sahibin tam yetkisi)
- **Kart:** K-1471 · **Sürüm:** 1.0.2 · **İlgili:** ADR-221 kalıbı (PR #1093, açık: izin bağlamında, önce kısa neden + Continue, reddedilince
  tek dokunuşla iOS Ayarları), ADR-018 Ek 1 (Apple Health ilk kullanımda), ADR-083 (Continue, App Review 5.1.1 (iv)), K-1275 (telefonun
  adım sayacı), ADR-111 Ek 1 #3 ("Not counted")

## Bağlam
Bu hafta'nın adım karosu adım okunmadığında "Goal 10,000 · Not counted" der. Haftalık kararın adım parçası (K-107, "Move more") o zaman
ölçülemez; karo yürüyüş sayfasını açıyor, ne Apple Health'e ne telefonun sayacına bağlanma yolu var. Kişi nedenini bilmez.

## Karar
1. **Yer:** Bu hafta'da, sayıların altında, Targets satırının üstünde, yalnız adım karosu "Not counted" derken tek satır + tek düğme.
   Karonun kendisi değil (ADR-221: karo bir sayı ve yol, neden ve düğme sığmaz); hemen altı, aynı kartta.
2. **Tek yol, ilk çalışabilecek olan:**
   - Apple Health bu derlemede var ve bağlı değil → "Your call reads steps. Apple Health can count them." + **Continue** → uygulamanın
     Apple Health rıza sayfası (Ayarlar › Apple Health: ne okunur, adım **ve tartı**, rıza metni, sonra Apple'ın penceresi; ADR-083 §4).
     Bu satır rıza kaydetmez: rızanın kapsamı adımdan geniştir, kişi metni görmeden verilmez.
   - Değilse telefonun sayacı (Hareket ve Fitness) hiç sorulmadıysa → "Your call reads steps. This iPhone can count them." + **Continue** →
     iOS penceresi; izin verilince yeniden okunur, satır gider.
   - Reddedildiyse → "Motion & Fitness is off, so steps go uncounted." + **Open iOS Settings** (`Linking.openSettings`, uygulamanın
     sayfası). Dönüşte ekran haftayı bir kez okur (kendi odak okuması) ve satırı yeniden kurar; yol o an yeniden okunur.
3. **Sağlık verisi rızası yoksa satır yok:** adım sağlık verisidir, Bu hafta'nın kilit satırı önce rızayı ister (ADR-072 Ek 1). Hiçbir
   kaynak olamıyorsa (simülatör, iPad) satır yok. Satır kendiliğinden hiçbir şey sormaz; kişi dokunur.
4. **Sayacın izni ayrı okunur ve yalnız burada sorulur:** `motionAccess` (`state` yalnız okur, `ask` sorar), `expo-sensors` Pedometer'ın
   `getPermissionsAsync` / `requestPermissionsAsync`'i (kurulu ~57.0.3). Arka plandaki adım okuması (`phoneSteps.readable`) artık izin
   **istemez**, yalnız verilmişse okur (ADR-221 boşluk #1'in bu parçası; #1093 aynı değişikliği taşıyor, açık ve çakışmalı). Yoksa iOS
   penceresi Bu hafta okunurken nedensiz açılır ve bu satırın "motion" yolu hiç görünmezdi.
5. Ev ekranı kelime bütçesi 85 → 97 (bu satırın en uzun hâli 9 + düğme 3 kelime, yalnız adım sayılmıyorken).

## Neden bu, diğerleri değil
| Seçenek | Neden değil |
|---|---|
| Karoya dokununca doğrudan iOS penceresi | Bağlamsız ilk soru; ADR-221 önce neden ister, red geri alınamaz |
| Yalnız yürüyüş sayfasında | Kişi "Not counted"u Bu hafta'da görür; çağrı sayının yanında olmalı |
| Apple Health reddini tahmin edip "kapalı" demek | iOS okuma reddini söylemez (ADR-221); yanlış "kapalı" olur |

## Codex incelemesinden (#1171)
Doğrulandı ve uygulandı: (P1) Apple Health rızası adım + tartı kapsar, satır yalnız adımı söylüyordu → Continue rıza sayfasını açar, satır rıza
kaydetmez; (P1) hata satırı ekran okuyucuya duyurulmuyordu → satırda artık hata yok (bağlantı rıza sayfasının işi, orası `ProblemText`);
(P2) arka plan okuması izni kendisi istiyordu, "motion" yolu ulaşılamazdı → okuma sormaz; (P2) Ayarlar'dan dönünce yol eski kalıyordu ve
(P3) iOS Ayarları dönüşünde hafta iki kez okunuyordu → satır her hafta okumasında yeniden kurulur (`key`), kendi `AppState` dinleyicisi yok.

## K1 notu (toplu onay, 3 Ara)
`phone-steps.test.ts`: "not asked yet: asks once, reads when allowed" → "not asked yet: no count, and the read never asks". Davranış bu ADR'yle
değişti; test daha sıkı (okuma asla sormaz, iki okuma yolu da).

## Sonuç
Olumlu: "Not counted" bir çıkmaz değil, tek dokunuşla düzelir; adım kararı ölçülebilir hâle gelir. Olumsuz: Apple Health bağlı ama okuma
reddedilmişse (iOS söylemez) satır Apple Health için bir şey diyemez; telefonun sayacı varsa onu önerir.

## Doğrulama
`steps-call.test.tsx` (yol seçimi dört durum; sayaç izni okunur ve ayrıca sorulur; Apple Health: rıza sayfası açılır, burada rıza ve pencere
yok; Hareket: sorulur, izinle satır gider; red: iOS Ayarları, yeniden kurulunca yol yeniden okunur; sunulacak yol yoksa satır yok; Bu hafta'da
yalnız "Not counted" iken), `phone-steps.test.ts` (okuma sormaz), `permission-buttons.test.ts` (Continue), `copy-budget.test.ts` (97). Simülatör kareleri `1.0.2/aciklar/2-adim/`.

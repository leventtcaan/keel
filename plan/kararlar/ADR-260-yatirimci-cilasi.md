# ADR-260 · Yatırımcı cilası: iki demo yolunda görülen kusurlar kapanır

- **Durum:** KABUL (teknik/metin; Levent'in 3 Ara gece isteği: "yarın yatırımcıya gidecekmişiz gibi düşün, en ufak nokta kalmasın", tam yetki)
- **Kartlar:** K-1460…K-1466 · **Sürüm:** 1.0.2 · **İlgili:** ADR-077 #4 (ilk haftanın kararı), ADR-251 (karar defteri), ADR-253 (Gelişim),
  ADR-150 #2 (çark önerisi), ADR-094 (Sıcak defter)

## Yöntem
İki 5 dakikalık demo yolu simülatörde (sahte sunucu senaryoları) gezildi: (a) yeni kullanıcı: onboarding → ilk hafta → ilk karar;
(b) 12 haftalık kullanıcı: Bu hafta → karar → karar defteri → Gelişim → seans → yemek → abonelik. Açık/koyu, EN/TR, en büyük metin.
Kareler iki bağımsız göze verildi (Fable alt ajanı; Codex kotası 03:07'ye kadar dolu olduğundan Sonnet alt ajanı), bulgular tek tek
karelerle doğrulandı. Sahte sunucu kararı kanıtlamaz: demo yolunun kararları motor testleriyle doğrulandı (`app.keel.engine.*`, 1061 test).

## Karar
1. **İlk haftanın "bir gün daha" kararı nereden nereye gittiğini söyler (K-1460).** "Training days" satırı programın şimdiki gün sayısını
   üstü çizili, kararın sayısını yanında gösterir; program okunmadıysa ya da gün zaten eklendiyse yalnız yeni sayı (tahmini "önce" yok).
   "Food and weight wait until day N" anlaşılmıyordu ("day 28" neyin günü?): "Calories hold until day N while the scale finds your real
   maintenance." (TR aynı anlam). Sayı motorun `maintenance_observation_days`'i, kadın 28 / erkek 14 (J1-cinsiyet D1); metin onu açıklar.
2. **Karar ekranı hizalanır (K-1461, #1155).** Başlık bloğu sayfanın rengindeydi ama kart iç boşluğunu taşıyordu: başlık altındaki her
   bölümden 24 pt içerideydi. `DecisionBlock flush` yalnız karar ekranında yan boşluğu kaldırır. Düğmelerin üstünde ince çizgi: kaydırmanın
   son satırı yarım kesik bir çip gibi değil, bir kenar gibi biter (ilk haftanın düğmeleri de). "Move more"un kısa nedeni ("A lower target
   would crowd out training fuel") adım kararını açıklamıyordu: "Eating less would cut training fuel, so you move more." (aynı kural, aynı
   kaynak; kısa satır 10 kelime sınırında, RuleShortLinesTests).
3. **Karar defterinde her satır kararın adını taşır (K-1462, #1157).** Tarihin yanında "Keep going", "Move more", "New calorie target":
   bekleyen ve değiştiren karar bir bakışta ayrılır. Cümle, taşınan hedef, "No change" kuralı ve sonuç satırı aynen (ADR-251); ölçülür,
   yargılanmaz (U2, U7). Yeşil/kırmızı hüküm yok.
4. **Antrenman (K-1462).** "Last 26 kg × 10 → 26 kg × 10" kendine giden ok: aynı set ise yalnız "Last 26 kg × 10" (bugünün hedefi sağda).
   Train başlığı ("Today · Thu  about 95 min · 9 moves") en büyük metinde ekrandan taşıyordu: satır kırılır. Tur adım 2 dinlenme gününde
   "Today's training shows here" diyordu: "On training days, your session shows here." Gelişim'in protein/adım sinyali "Last week's days short
   of the plan" okunmuyordu: "Short of target on too many days last week" (ProgressSignals: yapılan/planlanan oranı eşiğin altında).
5. **Abone sayfası boş kalmaz (K-1463, #1158).** Aboneyken paywall iki satırdı: Ayarlar'daki gibi "Cancel or change plan" (App Store'un
   yönetim sayfası) eklendi.
6. **Seçim yumuşak petrol (K-1464, #1159).** Segmented kontrolün seçili parçası siyah haptı (metin rengi), paletin dışında: ADR-094'ün
   seçimi gibi yumuşak petrol + halka + karar mürekkebi. Tartı grafiğinin eğilim noktaları siyahtan vurguya.
7. **Ayarlanmamış çark ne yapılacağını söyler (K-1464).** ADR-150 #2 aynen (çark öneriyle açılır, dokununca/çevrilince sayılır), ama "Set your
   height" 178 gösteren çarkın altında donmuş düğme gibi okunuyordu: "Turn the height wheel" (kilo, yıl aynı; ob-about kelime bütçesi 28).
8. **Kilo değişimi süresini söyler (K-1465, #1160).** Bu hafta kutucuğu "-5.7 kg" diyordu, Gelişim "-5.7 kg since Sep 11": artık "-5.7 kg in
   12 weeks" (ekran okuyucunun zaten duyduğu süre, grafiğin penceresi; kısaltma yok).
9. **Kararın altındaki bağlantılar nereye gittiğini söyler (K-1466, #1161).** "In practice: Training / Walk" → "Go to: Train / Walk".

10. **Bağımsız incelemenin bulguları (K-1467, #1164).** Codex altı PR'ın farkını salt okuyarak inceledi; Opus tek tek doğruladı:
   gözlem satırı fazla vaat ediyordu → "Calories hold until day N while your scale is read."; "Move more"un kısa nedeni "so you move more"
   diyordu, adım hedefi zaten yükseltilmiş düzeydeyse doğru değil (PlanChange yüksek olanı tutar) → "Eating less would cut your training
   fuel."; aynı sette bugünün hedefi kaybolmuştu → "Last 26 kg × 10, same today"; defter testi aynı etiketi iki kez bakıyordu → değişen
   satır "Move more" olmalı; segmented testi halkanın çizildiğini (borderWidth) de bakar; kilo süresi ev ekranı kelime bütçesine sayılır,
   bütçe içinde kalmak için "-5.7 kg, 12 weeks" (TR "12 hafta: -5,7 kg").

## Bilerek dokunulmayan (iki göz önerdi, gerekçeyle kaldı)
- Çarkların "ayarlanmamış" açılması (ADR-150 #2): başlangıç sayıları varsayılandan değil cevaptan gelir; yalnız ipucu metni değişti.
- Hafta şeridindeki mercan çizgi: kaçırılan gün değil, Pazartesiden bugüne geçen zaman (WeekStrip, ADR-094); kayıt öncesi günler boş nokta.
- Hareket adları TR'de İngilizce: katalog kararı (salonda kullanılan ad; TR takma adlar aramada).
- "Got it / Keep last week's plan" ile ilk haftanın "Sounds right / Change it" ayrı eylemler (K-1013, ADR-077 #4).
- `first-call` senaryosunda tur kartı "Open your call"un üstünde: senaryo değişimi yerel veriyi sildiği için; gerçek kullanıcı turu ilk gün görür.

## Açık kalan (bu turda kapanmadı)
- Yemek özeti kartında tekrar ("175 g protein left" + "0 / 175 g"; "Target … ✎" + This week'te ayrıca "Targets … Edit" satırı): ADR-110 #2 ve
  ADR-250'nin (K-1459, başka oturum) alanı; birleştirmek ayrı bir tasarım kararı.
- Adım sayılmıyorken ("Not counted") adım kararı ölçülemez: kutucuk yürüyüş sayfasını açıyor, Apple Health'e bağlama çağrısı yok.
- Abone sayfası hâlâ kısa (durum, yenileme, yönetim): planın adı ve fiyatı sunucunun aboneliğinde yok.
- Karar ekranında "Confidence Medium"un anlamı söylenmiyor; grafiğin tarih ekseni yok.
- İncelemeden alınmayan (P2): ilk haftanın satırı onaydan önce ekran okuyucuda "was 3, now 4" der; paywall'da App Store yönetimi
  açılamazsa not yok ve dönüşte abonelik yeniden okunmuyor (Ayarlar okur); sürenin hafta yuvarlaması (11 gün "2 weeks").

## K1 notu (Levent'e toplu)
Metin ya da görünüm bu ADR ile değişti, beklenti yeniye çevrildi, hiçbiri gevşemedi: `call-screen.test.tsx` (gözlem satırı 2, "Go to" 1),
`segmented.test.tsx` (seçili renk), `today-numbers.test.tsx` (değişim + süre, 6).

## Sahte sunucu notu
`first-call` senaryosu deneyimi NEW olan bir kadına "I could do more" ile gün ekletiyordu; gerçek motor NEW'e gün eklemez ve soruyu
sormaz (`FirstWeekAdjustmentTests.aBeginnerGetsNoAddedDay`, `theFeelIsAskedOnlyWhenItsAnswerCouldAddTheDay`). Senaryo UNDER_1Y yapıldı
(rig dosyası, depoya girmez). Telefonda demo: onboarding'de "Under a year" ya da üstü seçilmeli.

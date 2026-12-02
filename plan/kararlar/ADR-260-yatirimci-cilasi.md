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
2. Sonraki maddeler aynı turun PR'larında bu ADR'ye eklenir.

## K1 notu (Levent'e toplu)
`call-screen.test.tsx` iki satırda eski metni bekliyordu; metin bu ADR ile değişti, beklenti yeni metne çevrildi (gevşetmez).

## Sahte sunucu notu
`first-call` senaryosu deneyimi NEW olan bir kadına "I could do more" ile gün ekletiyordu; gerçek motor NEW'e gün eklemez ve soruyu
sormaz (`FirstWeekAdjustmentTests.aBeginnerGetsNoAddedDay`, `theFeelIsAskedOnlyWhenItsAnswerCouldAddTheDay`). Senaryo UNDER_1Y yapıldı
(rig dosyası, depoya girmez). Telefonda demo: onboarding'de "Under a year" ya da üstü seçilmeli.

# ADR-242 · Kardiyo sayaçla yapılır: başlat, telefon cepte, hedefte bildirim, kilit ekranından tek dokunuşla kayıt

- **Durum:** KABUL (agent, Levent'in 1.0.2 tam yetkisiyle; arayüz ve teknik karar, bulgu Levent'in salon kullanımından)
- **Kart:** K-1442 (sayaç), K-1443 (Apple Health'ten süre önerisi) · **Sürüm:** 1.0.2 · **İlgili:** ADR-200 (tek kardiyo akışı), ADR-241, K-411

## Sorun
Levent salonda: kişi kardiyoya geçince uygulamanın işi bitiyordu; "Done, 30 min"e basmak için uygulamayı açık tutmak ya da sonra hatırlamak
gerekiyordu. Kart da eski stildeydi: yedi chip, dakika, üç konuşma testi satırı ve dört düğme hepsi baştan açık.

## Karar
1. **Adımın tek düğmesi Start.** Tür (son kaydedilen), dakika (programın) ve konuşma testi zaten seçili; "Change" açar. Seçimler chip değil,
   ikonlu karolar (Sıcak defter seçenek kartları gibi). "Already done? Log 30 min" (önceden yapılmışsa), Later today, Skip today ve Finish durur.
2. **Start'tan sonra** büyük yukarı sayan saat ve hedefe doğru mercan çubuk (ADR-094: mercan "ne kadar geldin"). Dock: "Done · 18 min"
   (geçen dakika) ve Stop (kayıt yok, adım eski hâline döner). Saat çalışırken Finish yok: önce kayıt ya da durdurma.
3. **Başlangıç zamanı telefonda günüyle saklanır** (`train.cardioClock`): uygulama arkaya atılsa ya da öldürülse de saat kaldığı yerden
   görünür. Çıkışta silinir.
4. **Hedefte tek yerel bildirim** ("30 min done, log it?"), dinlenmeninki gibi kişinin başlattığı bir sayaç (K-411): kendi kimliği, hatırlatma
   türlerinin dışında, yalnız bildirim izni zaten varsa; burada izin sorulmaz.
5. **Kilit ekranı ve Dynamic Island** kardiyo hâlinde yukarı sayan sistem saatini (`Text(timerInterval:, countsDown: false)`), "Goal 30 min ·
   talk test" satırını ve **Log it** düğmesini gösterir (ADR-241'in `LiveActivityIntent` yolu). Log it ve Done aynı işlevi çağırır.
6. **Kaydedilen dakika geçen dakikadır:** tam dakika, en az 1, en çok sunucunun sınırı (`cardio_minutes_max`). Erken bitirilen kısa, hedefi
   aşan uzun kaydedilir; telafi ya da suçlama yok (U7).
7. **Apple Health (K-1443, ayrı PR):** saat durduğunda aynı aralıkta Health'te bir kardiyo egzersizi varsa (Apple Watch), süresi öneri
   olarak gösterilir. Bu, Health'ten egzersiz okuma izni ister; o PR'da ayrıca karar.

## Codex incelemesinden
- Seans bitince, sonraya bırakılınca ya da silinince sayaç ve bildirimi temizlenir; yalnız arka plana almak korur.
- Saklanan yalnız başlangıç değil, tür, hedef ve konuşma testi; öldürülen uygulama açılınca kardiyo adımı kendiliğinden açılır.
- Başlat/durdur sırayla: izin beklenirken gelen durdurma bildirim bırakmaz.
- Log it hedefi bu koşunun anahtarını taşır (`cardio-<başlangıç>`); başka bir an için çizilmiş basış bırakılır.
- Uygulama öndeyken de hedefte bildirim (afiş + ses) gösterilir; biten kardiyonun gösterilmiş bildirimi listeden kalkar.
- Konuşma testi saat çalışırken işaretlenebilir; kaydedilen dakika hedefin üstüne yazılmaz (Undo hedefe döner).

## Sonuç
- Kişi "Start"a basar, telefonu cebe koyar; 30 dakikada kilit ekranı haber verir, tek dokunuşla kayıt.
- K1 (ADR'den, gevşetmeyen): kardiyo adımının tek birincil düğmesi Done yerine Start; seçimler Change'in arkasında.
- Native doğrulama (Live Activity, bildirim) yeni derlemede.

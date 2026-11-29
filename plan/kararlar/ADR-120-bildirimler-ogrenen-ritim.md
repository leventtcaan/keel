# ADR-120 · Bildirimler: uygulama ritmi öğrenir, her bildirim kendi yerini açar, teklif tek ve bağlamlı
- **Durum:** KABUL (Levent, 30 Kas 2026: yön "B · uygulama öğrenir"; sürüm "1.0.1 için olacak her şey"; çip düzeltmesi 1.0.1'e)
- **Tarih:** 2026-11-30 · **Karar veren:** Levent (öneren: agent; teknik ayrıntı agent, ADR-019)
- **Değiştirdiği:** ADR-036 #2 (haftalık tetikleyici), #4 (kapalı başlar → provisional), ADR-089 Ek 2 (tartı satırı → kendi sabahı)

## Bağlam
Levent TestFlight'ta (30 Kas) Ayarlar › Reminders › "Your routine"un ne sağladığını sordu. Koddan çıkan durum (not: `side-session-notes/…/bildirim/01`):
1. "Your routine" yalnız antrenman bildiriminin **metni**. Saat `Schedule.usualTrainingTime − 30 dk`; bu saati yazan ekran yok (ADR-072 #4) →
   herkese 17:30. "First thing in the morning" çipi akşam çalıyordu (#906, PR #911 ile çipler saat söylemiyor).
2. Dört türü teklif eden onboarding kutusu (`RemindersOffer`) emekli `expectations` adımında; hiç görünmüyor. Tek teklif plan ekranındaki
   "Tell me {day} morning" ve yalnız check-in'i açıyor (`only: 'check_in'`), sağlık rızası yoksa hiç yok → antrenman, öğün, sessizlik çoğu kişide çalmıyor.
3. Dokununca yalnız öğün bildirimi yerini açıyor (K-1278); check-in "Open Next Call" diyor ama hiçbir yere gitmiyor.
4. Haftalık tetikleyici, o gün seans yapılmış olsa da "Training in 30 minutes" çalıyor.

Kanıt (doğrulanmış, not `03-dogrulanmis.md`): kişiselleştirilmiş zamanlama küçük ama gerçek etki (04 §7.4, MRT n=1.255); App Review 4.5.4 pazarlama
push'u için rıza ister, hatırlatmalarımız pazarlama değil; `provisional` izin sayfa göstermeden Bildirim Merkezi'ne sessiz teslim eder; HIG
"uygulamada şunu yap" diyen bildirimden kaçınmayı söyler; Time Sensitive düzeyi hiçbir türümüze uymaz.

## Karar
1. **Her bildirim kendi yerini açar.** `opens` her türde: antrenman → Antrenman sekmesi (`/train`), check-in → `/check-in`, sessizlik → Bugün (`/`),
   yürüyüş → `/walk`, tartı → `/weigh-in`, öğün → `/meal?slot=` (aynen). Dokunuşun verisi yalnız bu listedeki bir hedefse izlenir (dış veri).
2. **Bugünün hafta günü tarihli planlanır** (agent, teknik; ilk taslak "hepsi tarihli" idi): bugün bir antrenman günüyse o gün ve aynı hafta günü
   `plan_days_ahead` (14) güne kadar tarihli kurulur, bugün bir seans varsa (bitmiş ya da süren) bugününki kurulmaz; öbür antrenman günleri haftalık
   kalır (haftalık tetikleyici tek bir günü atlayamaz, ama yalnız bugün atlanabilir olmalı). Her açılış bugünden yeniden planlar. Check-in haftalık
   kalır. En fazla 6 haftalık + 3 tarihli antrenman (iOS sınırının çok altında).
3. **Antrenman saati öğrenilir.** Son `training_rhythm_window_days` (28) günün bitmiş seanslarının başlangıç saati, hafta gününe bakmadan medyan;
   en az `training_rhythm_min_sessions` (3) seans. Öncelik: kişinin kendi koyduğu saat (telefonda) › öğrenilen › profildeki saat › `default_training_time`.
   Bildirim o saatten `training_reminder_lead_minutes` önce.
4. **"Your routine" bir özet olur:** "Around 7:10 · Mon, Wed, Fri" (öğrenilmiş ya da varsayılan olduğunu söyler), saati değiştir (kendi saati;
   "Learn from my sessions" geri döner) ve cümle aynen. Kendi saati telefonda kalır (ADR-036 #5 gibi), sunucuya gitmez.
5. **Tartı kendi sabahını alır** (yeni tür `weigh_in`): hafta tartısı geride ve hâlâ yetişebilirken, bloğun check-in gününden önceki sabahlarında,
   öğrenilmiş tartı saatinde (son 14 gün, en az 3 tartı, medyan; yoksa `weigh_in_reminder_time` 08:00), o gün tartılmamışsa. Antrenman bildirimindeki
   tartı satırı kalkar (akşam bildirimi sabah tartısına geç kalıyordu). Sayı sunucunun (ADR-089); metin borç değil teklif (U7).
6. **Teklif tek ve bağlamlı:** plan ekranındaki anahtar bütün türleri açar ("Remind me: training days, meals, the check-in morning"),
   sağlık rızası olmasa da gösterilir (check-in o zaman zaten planlanmaz). Ayarlar'daki ana anahtar aynı.
7. **Provisional:** plan ekranında anahtar açılmadıysa onboarding bitince iOS'tan sayfasız `provisional` izin istenir; hatırlatmalar Bildirim
   Merkezi'ne sessizce düşer. İlk seans bitince seans sonu ekranında bir kez: "Reminders arrive quietly. Show them on the lock screen?" → tam izin.
   Kişi Ayarlar'dan kapatırsa provisional bir daha istenmez. Rozet yok, ses yalnız tam izinde.
8. **Metin:** öğün bildirimi "Log it in a few taps." yerine bilgi verir ("{slot} usually around now."), görev buyurmaz (HIG).
9. **Eylem düğmeleri bu turda yok** (agent, teknik): "Same as yesterday" bir öğün kopyası ister (bugün yalnız gün kopyası var, `CopyDay`),
   arka planda kayıt yazmak uygulama açılmadan JS çalıştırmayı ister [Expo 57'de doğrulanmadı]; "Not today" yalnız kapatır ve iOS'un kaydırması
   zaten bunu yapar. Dokununca açılan ekran tek dokunuş uzaklıkta. Ayrı karar olarak döner.

## Bilinen sınırlar (bağımsız inceleme, 30 Kas; kabul)
- Bugün bir seans **başlayınca** (bitmesi beklenmez) bugünün antrenman bildirimi kalkar (`sessionBegun`); sabah açılıp bırakılan bir seans akşamki
  bildirimi de susturur. Seans sürerken "Training in 30 minutes" çalmasından iyidir.
- Uygulama 14 günden uzun açılmazsa yalnız son açılan günün hafta günü susar; öbürleri haftalık sürer, sessizlik notu 7. gün gelir.
- Medyan gece yarısını aşan saatlerde (23:50 ve 00:10) yanılır; gece antrenmanı nadir, kişi kendi saatini koyabilir.

## Alternatifler
| Alternatif | Neden değil |
|---|---|
| A · saati kişi söyler (onboarding'e soru) | ADR-072 #4 soruyu sadeleştirme için kaldırdı; B soru sormadan aynı saati bulur, isteyen yine kendi saatini koyar |
| C · günde tek sabah notu | Ana bağlı ipucu (if-then) kaybolur; öğün ve seans anında hatırlatma kanıtı daha güçlü |
| Haftalık tetikleyici + "bugün yapıldı" iptali | Haftalık tetikleyici tek bir günü atlayamaz; iptal bütün haftaları siler |
| Time Sensitive | Apple: dakikalar içinde değerini yitiren olaylar; Odak'ı delmek U7 ruhuna aykırı |

## Sonuçlar
- Parametreler `data/parameters/notifications.json`: `plan_days_ahead`, `training_rhythm_window_days`, `training_rhythm_min_sessions`,
  `weigh_in_rhythm_window_days`, `weigh_in_rhythm_min_logs`, `weigh_in_reminder_time` (kaynak: 04 §7.4 kişiselleştirme; değerler `urun`).
- Telefonda yeni anahtarlar (veri envanteri): `reminders.training` (öğrenilmiş ritim, bugün yapıldı mı), `reminders.trainingTime` (kendi saati),
  `reminders.weighInRhythm`, `reminders.provisionalAsked`, `reminders.upgradeOffered`. Hiçbiri sunucuya gitmez; çıkışta silinir.
- Kartlar: K-1320 (tarihli plan + yerini açar), K-1321 (öğrenilen saat + Your routine), K-1322 (tartı sabahı), K-1323 (teklif + provisional + metin).
- 1.0.1 derlemesi bu kartlar birleşince alınır (1.0.1 son adımlar oturumu bekliyor).

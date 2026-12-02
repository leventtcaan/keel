# ADR-243 · Dinlenme sesi seansın içinde: hoparlör düğmesi ve ilk dinlenmede tek seferlik teklif

- **Durum:** KABUL (agent, Levent'in 1.0.2 tam yetkisiyle; arayüz kararı, bulgu Levent'in salon kullanımından)
- **Kart:** K-1444 · **Sürüm:** 1.0.2 · **İlgili:** ADR-170 §2 (ses Ayarlar'dan, varsayılan kapalı), K-410 (iOS seans ortasında sorulmaz)

## Sorun
Levent dinlenme sesini bulamadı: Ayarlar › Training › Rest'in içindeydi. Salonda kulaklıkta müzikle dinlenmenin bittiğini kaçırıyor.

## Karar
1. **Hoparlör düğmesi** dinlenme kadranında −15 / +15'in yanında (setler arası ve hareketler arası): bir dokunuşla açar/kapatır, durumu
   ikonla (dalgalı hoparlör / çizili) ve ekran okuyucuya "switch, açık/kapalı" olarak söyler. Açılınca o anki dinlenmenin uyarısı yeniden
   kurulur, tonları bu dinlenmede de çalar.
2. **Tek seferlik teklif:** sesi hiç ellememiş kişinin ilk dinlenmesinde, kadranın altında sakin bir kart: "A sound in your earbuds when the
   rest ends? Two soft tones, over your music." · Turn on / Not now. Herhangi bir cevap (ya da hoparlöre dokunmak) teklifi kalıcı kapatır
   (`train.restSoundOffered`). Ayarlar'da zaten seçmiş olana gösterilmez.
3. **iOS izni:** "Turn on" ya da hoparlör, bildirim izni henüz cevaplanmadıysa iOS'u o anda sorar. K-410'un "seans ortasında sorma" kuralı
   kişinin kendiliğinden bir set kaydı sırasında beklemediği bir pencere için konmuştu; burada kişi sesi açmayı kendisi seçiyor, izin tam ihtiyaç
   anında ve tek kez soruluyor. Bu nedenle bu eylem için istisna.
4. **Müziğin üstünde:** tonlar yerel bildirim sesidir (ADR-170 §2: kendi kısa WAV'larımız). iOS bildirim sesini kulaklık bağlıyken kulaklıktan
   çalar ve müziği kesmez; bunun cihazda gerçekten duyulduğu (ve kısa süreli kısılma) **[doğrulanmadı]**: simülatörde müzik ve kulaklık yok.
   Yeni derlemede Levent cihazda dinleyecek; duyulmazsa sonraki adım `expo-audio` ile `mixWithOthers` + `duckOthers` oturumu (yeni paket).

## Sonuç
- Ses, ihtiyaç duyulduğu ekranda, tek dokunuş uzaklıkta; teklif bir kez gelir, ısrar yok.

## Ek 1 · Ses cihazda duyulmadı: uygulama kendisi çalar, tonlar yeniden (2 Ara 2026, K-1449)
**Bulgu (Levent, derleme 28, kulaklıkta müzikle):** dinlenme sesi yok.
**Kod ve paket incelemesi (kanıtlı):**
- Paketleme doğru: `expo-notifications` 57.0.21 eklentisi iki WAV'ı ana hedefin Resources aşamasına koyuyor (yerel `expo prebuild`:
  `rest_end.wav in Resources`); `sound: 'rest_end.wav'` yerelde `UNNotificationSound(named:)` olur; ön planda `shouldPlaySound` `.sound`
  seçeneğini ekler; izin isteği `allowSound: true`, provisional izin `tonesAllowed` ile sessiz sayılır ve açınca tam izin istenir.
- Tonların kendisi zayıftı: `rest_soon` 0,18 sn, `rest_end` 0,50 sn, tepe −10 dBFS, saf sinüs.
- Yol tek başına bildirim sesiydi: ekran kilitlenince uygulama arkadadır ve iOS'ta bildirim sesi zil/sessiz anahtarına ve uyarı
  ses düzeyine bağlıdır; sessiz modda çalmaz **[doğrulanmadı: cihaz yok; Apple'ın bildirim sesi davranışı]**. Salonda telefon çoğu
  zaman sessizdedir.
**Karar:**
1. **Uygulama öndeyken tonları kendisi çalar** (`expo-audio` 57.0.5, kurulu sürümde doğrulandı): `playsInSilentMode: true`,
   `interruptionMode: 'duckOthers'` (müzik tonda kısılır), bitince `setIsAudioActiveAsync(false)` (notifyOthersOnDeactivation, müzik
   geri gelir). Arka plan ses modu ve mikrofon yok (eklenti: `enableBackgroundPlayback: false`, `microphonePermission: false`).
   Bu yapı varsa ön planda bildirim sesi çalınmaz (çift ton yok); yoksa eskisi gibi bildirim.
2. **Ses açıkken dinlenme boyunca ekran açık kalır** (`expo-keep-awake`, kendi etiketi): sehpadaki telefon uygulamayı önde tutar, ton
   sessiz modda da müziğin üstünde çalar. Kilitliyse (cepte) bildirim sesi kalır.
3. **Tonlar yeniden** (`tools/rest_tones.py`): `rest_soon` iki kısa bip 1319 Hz (0,44 sn), `rest_end` üç yükselen nota (0,82 sn),
   tepe −2 dBFS, ikinci harmonikli. Bildirim de aynı dosyaları kullanır.
**Cihazda kanıtlanacak:** (a) ekran açık, sessiz mod açık, kulaklıkta müzik: iki ton duyulur, müzik kısılıp geri gelir; (b) ekran kilitli,
zil modu: bildirim tonu duyulur; (c) ekran kilitli, sessiz mod: ton beklenmez (yalnız titreşim/bildirim) — bu iOS sınırı.
**Codex incelemesinden:** tonlar çizilen sayaca değil dinlenmenin kendisine bağlı (`useRestTones`, `rest_tone_tick_ms` 250 ms): başka
hareketin kartı açıkken de çalar; tam saniye değil eşik geçişi (atlanan saniye tonu kaybettirmez), her dinlenmede bir kez, 5 sn'den geç
olan çalınmaz; ekran dinlenmenin bitişinde serbest kalır (Ready beklenmez; +15 yeni bitiş verirse yeniden sayar). Ton çalamazsa ses oturumu
kapatılır (müzik kısık kalmaz). Metinler ayrıldı: ekran açıkken sessiz modda da çalar, kilitliyken sessiz modda titrer; bildirim izni
yoksa yalnız kilitli telefonda ton olmaz (`settings.rest.soundBlockedLocked`).


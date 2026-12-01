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

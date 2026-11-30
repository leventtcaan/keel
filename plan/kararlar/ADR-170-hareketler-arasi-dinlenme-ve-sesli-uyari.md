# ADR-170 · Hareketler arası dinlenme sayılır; dinlenmenin sesli uyarısı Ayarlar'dan açılır

- **Durum:** KABUL (agent, Levent'in 30 Kas 1.0.2 tam yetkisiyle; teknik ve arayüz kararı, ürün kapsamı Levent'in bulgusundan)
- **Kart:** K-1370 (hareketler arası), K-1371 (sesli uyarı) · **Sürüm:** 1.0.2
- **İlgili:** ADR-075 #1 (C4: hareketin son setinden sonra dinlenme yok, Next), K-1207 (dinlenme kendi hâli), K-1214 (bant, kişinin kendi
  süresi, gerçek dinlenme kaydı), K-411 (arka plan bildirimi), K-1215 / ADR-094 (Live Activity, başka oturum), G1 K-49, G1 K-77

## Sorun
Levent salonda gerçek kullanımda buldu: setler arası dinlenme 2 dakikadan geri sayıyor, ama bir hareketin son setinden sonra sonraki harekete
geçerken hiçbir şey saymıyor. ADR-075 #1 (C4) bunu bilerek yapmıştı: son setten sonra kart "Next" der, dinlenme gelmez. Gerçekte o an da
dinlenmedir: kişi nefeslenir, başka istasyona yürür, makineyi ayarlar; sonraki hareketin ilk seti de bir çalışma setidir. Sayaç yoksa kişi
ya çok erken başlar ya da telefona bakıp saati kendisi tutar. Gerçek dinlenme kaydı (`NewSet.restSeconds`, K-1214) da hareketin ilk setinde
hep boş kalıyordu.

İkinci bulgu: çoğu kişi kulaklıkla müzik dinliyor. Dinlenmenin bittiği yalnız elde (son 3 saniyede hafif, sıfırda güçlü titreşim) ve
uygulama arkadayken bir bildirimle söyleniyor; telefon cepteyse ya da sehpadaysa titreşim kaçıyor, son saniyeleri haber veren bir şey yok.

## Karar
### 1 · Hareketler arası dinlenme (K-1370)
1. **Hareketin son seti, sonra gidilecek bir hareket varsa, dinlenmeyi başlatır.** Günün son hareketinden sonra (kardiyo ya da Finish)
   dinlenme yok. Süperset grubunun son turu da aynı: grup biter, sonraki hareket varsa dinlenme başlar.
2. **Süre kaynağı G1 K-49** (setler arası 2-3 dk, düşük volüm / yüksek şiddet; gerekçe "kasın ve nefesin toparlanması"). Sonraki hareketin
   ilk seti de bir çalışma setidir ve aynı toparlanmayı ister. `arastirma/` hareket değişimi için ayrı bir sayı vermiyor, bu yüzden ayrı bir
   sayı uydurulmadı (`[kaynak yok]`, izolasyon için ayrı bant uydurulmadığı gibi). Yeni parametre yok: `rest_seconds_min` / `rest_seconds_max`
   (`data/parameters/workout.json`). Kişi Ayarlar'da kendi süresini seçtiyse, **sonraki hareketin türünün** süresi (dinlenme o hareketin
   setinden önce).
3. **Ekranda:** biten hareket kartını korur (setleri, form sorusu, Up next ve Taken?), dinlenme dock'ta Next'in üstünde tek satır:
   "Rest before One-arm row · Suggested 2-3 min · 1:45". Kadran yok, çünkü biten hareketin kartı (form sorusu ADR-094 Ek 2 › Uygulama #5,
   analiz satırı) o an söylenecek şeydir. Sayaç aynı titreşimleri verir, basılı tutunca ±15 sn (aynı sayfa), ekran okuyucu kaydırır.
4. **Atlamak = Next.** Next, Ready gibi dinlenmeyi bitirir ve sonraki hareketi açar. Sonraki hareketin noktasına dokunmak dinlenmeyi bitirmez:
   orada dinlenme kadranıyla devam eder (Ready ile biter). Duraklat, atla, değiştir, geri al dinlenmeyi aynen bitirir (K-1214).
5. **Gerçek dinlenme kaydı:** son setten Next'e (ya da Ready'ye) geçen süre, sonraki hareketin ilk setinin `restSeconds`'ı olur. Sunucu tarafı
   değişmez; motor bu alanı bugün okumuyor (K-1214). Hareketin ilk setinde dolu `restSeconds`, hareketler arası dinlenme demektir (aynı hareketin
   setleri arası değil); onu okuyacak bir kural ayrı bir öneri ister (kural-ekle).
6. Arka plan bildirimi (K-411) aynı: dinlenme başlarken bandın alt ucuna kurulur, Next ya da bitiş kaldırır. Live Activity (başka oturum)
   aynı `rest` durumunu okur, ayrı bir durum tutulmaz.

### 2 · Sesli uyarı (K-1371)
1. **Ayarlar › Antrenman › Dinlenme'de bir anahtar: "Rest sound".** Varsayılan **kapalı**: salonda hoparlörden beklenmedik ses çıkmasın,
   bugünkü davranış (titreşim + arka planda tek bildirim) kimseyi şaşırtmasın. Açınca bildirim izni yoksa izin o anda istenir (Ayarlar sorar,
   set sırasında asla sorulmaz, K-410). İzin verilmezse anahtar açık kalır ama altında "iOS Ayarlar'dan bildirimlere izin ver" satırı görünür;
   titreşimler her durumda sürer. Sessiz teslim (provisional, ADR-120 #7) ve iOS Ayarlar'da kapalı "Sesler" ton saymaz: açarken tam izin
   istenir, satır görünür; satır uygulama öne her geldiğinde yeniden okunur.
2. **Ne zaman:** son 10 saniye (`rest_warn_seconds`, ürün parametresi, Levent'in bulgusu) ve bitişte. İki kısa, yumuşak ton: uyarı tek nota,
   bitiş iki nota (kendi ürettiğimiz WAV, lisans yok). Elde: 10 saniyede bir titreşim, son 3 saniye ve sıfır aynen.
3. **Nasıl çalar (yeni paket yok):** iki yerel bildirim (`rest-soon`, `rest`) kendi sesleriyle kurulur. Uygulama öndeyken bildirim
   işleyicisi yalnız bu iki kimlik için **yalnız ses** gösterir (afiş yok, listede yok); başka hiçbir bildirim önde gösterilmez (bugünkü gibi).
   Arkadayken ve kilitliyken iOS sesi ve afişi kendisi verir. Dinlenme bitince ya da yenisi başlayınca teslim edilmiş iki bildirim bildirim
   merkezinden silinir.
4. **Müzik ve sessiz mod:** iOS bildirim sesi çalan müziği durdurmaz, onunla birlikte kulaklıktan çalar. Müziğin kısılıp kısılmadığı (ducking)
   iOS'un kararı `[doğrulanmadı]`: uygulama ses oturumu açmaz. Sessiz modda iOS sesi çalmaz, kendi titreşim ayarına göre titreştirir; uygulama
   öndeyse uygulamanın kendi titreşimleri zaten çalar.
5. **Neden expo-audio değil:** kurulu SDK 57'de `expo-audio` yok; eklemek yeni yerel paket, ses oturumu yönetimi (mixWithOthers / duckOthers)
   ve arka planda çalmak için ayrıca `UIBackgroundModes: audio` ister, App Review'da gerekçe gerektirir. Bildirim sesi önde, arkada ve
   kilitliyken tek yoldan çalar ve müziği hiç kesmez. `expo-notifications` 57.0.21 kurulu sürümde doğrulandı: içerik `sound` (özel dosya adı),
   `setNotificationHandler` (`shouldPlaySound`, `shouldShowBanner`, `shouldShowList`, iOS'ta `UNNotificationPresentationOptions`), yapılandırma
   eklentisi `sounds`, `dismissNotificationAsync`.

## Sonuçlar
- ADR-075 #1 (C4) değişir: "hareketin son setinden sonra dinlenme yok" yerine "son setten sonra hareket kartı kalır, sonraki harekete
  dinlenme Next'in üstünde sayar". K1: bu beklentiyi söyleyen test (C4) yeni karara göre değişti, gevşemedi (yeni sayaç ve bildirim sayısı
  daha sıkı denetleniyor); toplu K1 listesine yazıldı.
- Sesli uyarı yeni yerel derleme ister (eklenti ses dosyalarını pakete koyar). Eski derlemede dosya yoksa iOS varsayılan sesi çalar.
- Kalan: dinlenme sesini kulaklık takılıyken otomatik açmak (kulaklık algılama yeni paket ister) bu kararın dışında.

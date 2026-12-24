# ADR-095 · Uygulama içi puan isteme: Apple'ın penceresi, rekorlu bitişte
- **Durum:** KABUL (Levent, 2026-11-28)
- **Tarih:** 2026-11-28 · **Karar veren:** Levent (öneren: agent) · **Kart:** K-1254 (#821)
- **Kaynak:** `arastirma/ham/puan-isteme-2026-11-28.md`

## Bağlam
Levent 28 Kas'ta (9c-8 sırasında) mağaza puanının uygulamadan istenmesini istedi: "app dünyasına yabancıyım, yapılması gereken ne varsa yapmalıyız".
Mağazada yorum yok; puan hem dönüşümü hem aramayı etkiler. Apple yalnız kendi penceresine izin verir (5.6.1), zorla ya da ödülle puan yasak (3.2.2(x)),
süzgeçli geri bildirim manipülasyon sayılır (Business giriş paragrafı). Pencere yılda en çok 3 kez çıkar, TestFlight'ta hiç çıkmaz, düğmeye bağlanmaz.

## Karar sürücüleri
- Apple kuralı ve hesap riski: yaptırım geliştirici programından çıkarmaya kadar gidebilir.
- U7: suçlama, baskı, telafi yok; puan isteği bir ödül ya da kilit değildir.
- Kişinin gerçekten iyi hissettiği an (HIG: "demonstrated engagement"), kesinti anı değil (set, dinlenme, kayıt).
- Veri telefonda kalır (V1-V3): "en son ne zaman sorduk" yalnız cihazda.

## Karar · Apple'ın penceresi, rekorlu bitişte
1. **API:** `expo-store-review` `~57.0.3` (Expo'nun kendi paketi; alternatif: kendi yerel modülümüz → bakım yükü, gerekçe yok). `app.config.ts` › `ios.appStoreUrl`.
2. **An (önerilen A):** antrenman bitiş ekranında, sunucu bu oturumda en az bir **yeni rekor** (`RECORD`) listelediyse, ekran açıldıktan kısa süre sonra.
   Şartlar parametre dosyasında (`data/parameters/review.json`): en az N bitmiş antrenman (öneri 3), ilk kullanımdan en az M gün (öneri 7), iki istek
   arası en az 14 gün (HIG "a week or two"); aynı gün paywall/satın alma olduysa sorulmaz; antrenman oturumunda (odak modu) asla.
3. **Ayarlar:** "Uygulamayı puanla" satırı mağazanın yorum sayfasını açar (`…?action=write-review`, Apple'ın izin verdiği kalıcı bağlantı).
4. **Yok:** "Uygulamayı sevdin mi?" ön penceresi (süzgeç), ödül, kilit, bildirim ya da e-postayla puan isteme.
5. **Dağıtım:** yerel modül → yeni dev build + yeni mağaza ikilisi (OTA değil); mağaza yayını Levent'te. TestFlight'ta pencere görünmez:
   simülatörde (geliştirme derlemesi) görülür, gerçek davranış ancak mağazada.

## Alternatifler
- **B · Haftalık karardan sonra** ("Anladım"a basınca, 2. karardan itibaren): ürünün kalbi ama karar her zaman iyi haber değil (hedefe doğru değil, kalori düşüyor); kötü haberden sonra puan istemek ters teper.
- **C · A + B:** daha çok fırsat; Apple zaten 3/365 ile sınırlar, fazla tetik bir şey kazandırmaz.
- **D · Yalnız Ayarlar satırı:** risksiz ama neredeyse kimse basmaz.

## Sonuçlar
- Pozitif: mağazada puan birikir; Apple'ın penceresi uygulamadan çıkmadan puan aldırır.
- Negatif: yeni paket ve yeni ikili; etkisi ancak mağaza sürümünde ölçülür (TestFlight'ta görünmez).

## Levent'in kararı (28 Kas)
1. **An: A · rekorlu bitiş.** B ve C seçilmedi.
2. **Eşikler uygun:** en az 3 bitmiş antrenman, ilk kullanımdan en az 7 gün, iki istek arası en az 14 gün; aynı gün paywall ya da satın alma olduysa sorulmaz.
3. **Ayarlar'da "Uygulamayı puanla" satırı olsun.**

## Ek 1 · İkinci an: "Helped" denen haftalık karar (K-1542, 2026-12-16, öneren: agent) — **KABUL (Levent, 2026-12-24)**

> **GERİ ALINDI (24 Ara 2026, agent; K-1567).** Yalnız "Helped" diyene puan sormak süzülmüş geri bildirimdir. App Review Guidelines, giriş bölümü 3:
> "manipulate reviews, inflate your chart rankings with paid, incentivized, filtered, or fake feedback" (24 Ara'da okundu). Mağazaya hiç çıkmadı.
> Puan yalnız ana karardaki anda sorulur (antrenman bitişi, cevaba bakmadan). Karardan sonra sormak yeniden istenirse her cevapta aynı olur.
- **Bağlam:** pazarlama denetimi (madde 15): puan isteği yalnız rekorlu antrenman bitişinde; yalnız yemek ya da tartı kaydeden kişiye hiç
  sorulmuyor, ürünün kalbi olan haftalık karar hiç tetiklemiyor. Puanlar yalnız ağırlık kaldıranlardan geliyor.
- **28 Kas kararıyla ilişkisi:** Levent B'yi (her karardan sonra) "karar her zaman iyi haber değil, kötü haberden sonra puan istemek ters
  teper" diye seçmedi. Bu ek o gerekçeyi karşılayan dar bir an önerir: kişi kararın sonundaki tek soruya (ADR-230 #6) kendisi **"Helped"**
  dediğinde. Kötü haber ya da "emin değilim" sonrası yok.
- **Öneri:** `CallHelp` "Helped" cevabında "Thanks, noted." görüldükten `review_prompt_delay_ms` sonra aynı korumalı `maybeAsk`
  (`{ helpedCall: true }`): ilk kullanımdan en az 7 gün, iki istek arası en az 14 gün (iki an aynı aralığı paylaşır), paywall günü yok,
  Apple'ın yıllık 3 sınırı. Antrenman sayısı şartı yalnız bitiş anında (yardım eden karar zaten bir haftanın yaşandığını söyler). "Not sure",
  "Didn't help" ve bekleyen karar ("not yet", `NO_DECISION_YET`: soru hiç sorulmaz) asla. Yeni eşik yok; eşikler `review.json`'da aynen.
- **StoreKit:** istek dokunuşun kendisinden gelmez; teşekkür satırı görüldükten sonra gelir (bitiş ekranındaki gecikmenin aynısı).
- **Durum:** KABUL, 2026-12-24. Levent sohbette: "görünmezlik problem dedin bunu optimize etmek adına ne gerekli ise yap tüm aksiyonları al
  ve uygulamayı görünür kıl". Koordinatör bunu bu eki bekleyen PR'ın (#1238) onayı olarak okudu.

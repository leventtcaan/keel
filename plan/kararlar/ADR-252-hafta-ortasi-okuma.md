# ADR-252 · Hafta ortası okuma: sonraki karar ne bekliyor, her gün tek satır

- **Durum:** KABUL (Levent, 2 Ara 2026: "Bu hafta'da her gün tek satır: kararın için şu eksik ya da veri yeterli, pazartesi hazır; motorun
  eşikleri, LLM yok". Biçim agent önerisi.)
- **Kart:** K-1453 · **Sürüm:** 1.0.2 · **İlgili:** ADR-089 (tartı sayacı), ADR-098 #5, 04-faz3 Ö-7 ("ölç sık, yorumla seyrek"), U2, U3

## Kullanıcı senaryosu
Zeynep çarşamba Bu hafta'yı açıyor. Tartı sayacı "2 of 4" diyor; altında tek satır: "Watching your real maintenance until Thu, Dec 10.
Food calls start then." Ertesi hafta gözlem bitince satır "Everything Monday's call reads is in." olur. Bel girmediyse ve kesim adımı
gerekiyorsa: "A waist measurement lets Monday's call lower calories." Hiçbir gün kararın ne diyeceğini görmez, yalnız hazır olup olmadığını.

## Karar
1. **Sunucu (`Readiness`):** ilk karardan sonra `GET /v1/consistency` her okumada motoru, check-in'in cevapsız hâliyle, **bugünkü veriyle ve
   sonraki check-in gününe göre** çalıştırır. Döner: `callOn`, `ready`, değilse `waitingOn` (motorun "henüz değil" kuralı) ve `from`
   (o kuralın adlandırdığı gün). Kararın eylemi, sayısı, kelimesi dönmez (U2: önizleme veriyi yönlendirtir).
2. **Check-in'in kendi sorduğu** (antrenman, toparlanma, uyum, döngü) "henüz değil" sayılmaz: cevaplar check-in'de gelir, satır "hazır" der.
3. **Tartı eksiği** (`data_insufficient`) için ikinci satır yok: tartı sayacı (ADR-089) zaten söylüyor.
4. **Telefon:** Bu hafta'nın karar bloğunda sayacın altında tek satır. Gözlem, pencere, bel ve profil kendi sözleriyle; diğer "henüz değil"ler
   kendi başlığıyla ("Monday's call will wait: Give the new target time to work."). Renk ve suçlama yok (U7).
5. Yeni eşik yok: hepsi motorun kendi kuralları (U14); LLM yok (U1).

## Codex incelemesinden
Uygulandı: beyan edilen durum ve antrenman pencereleri sonraki check-in gününe göre okunur; bu hafta dolu ama pencerenin önceki bir
haftası eksikse satır onu söyler ("one was short: calls from …"); plan ileri bir günde başlıyorsa (saat dilimi) satır yok, `/v1/consistency`
bozulmaz. Açık (küçük): kilitli karar kartında satır yok.

## Neden, Ö-7 ile gerilim
Karar haftada bir kalır (pencere gürültüsü, J1 D1). "Bugün bitseydi" önizlemesi (BOSLUKLAR b-3) kişiyi ara okumaya göre davranmaya iter;
bu yüzden yalnız "veri yeterli mi" söylenir. Yorum seyrek, durum görünür.

## Doğrulama
`ReadinessTests`, `DecisionServiceTests.afterTheFirstCallTheWeekSaysWhatTheNextCallWaitsOnNeverTheCall` (CI), telefonda
`readiness-line.test.ts`. Simülatör kareleri `1.0.2/urun-cekirdegi/4-hafta-ortasi/`.

## Ek 1 · Kilitli kararda da (K-1458, 2 Ara 2026)
Bu hafta kartı kilitli bir kararken de sonraki kararın durum satırı görünür; sayaç o kartta olmadığından "hazır" satırı yalnız sunucunun sözüyle. Kilitli kararın içeriğinden hiçbir şey yok.

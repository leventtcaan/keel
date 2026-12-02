# ADR-256 · Kuzey yıldızı: açık ve değiştiren karar ayrı sayılır

- **Durum:** KABUL (Levent, 2 Ara 2026: "`deploy/product-report.sql` kilitli, Continue ve uygulanmış/geri alınmış kararları ayrı saysın".)
- **Kart:** K-1457 · **Sürüm:** 1.0.2 (sunucu raporu) · **İlgili:** ADR-230 #12 (ürün raporu), ADR-081 (küçük hücre kuralı), ADR-077 #3 (varsayılan
  uygulama), ADR-091 Ek 1 (kilit), urun-haritasi CODEX-KARSI #4

## Neden
Rapor "NO_DECISION_YET olmayan her kararı" gerçek karar sayıyordu: kilitli (kişinin göremediği) ve "aynen devam" kararları da. `applied_at` ise
varsayılan uygulamayla kararla birlikte dolar; "uygulandı" bir dokunuş değildir. Tezin ölçüsü bu yüzden şişiyordu.

## Karar
`#section north_star` haftalık beş sütun (her biri `keel.min_cell` altındaysa boş):
1. `people_with_a_changing_call`: açık (`held_back` değil), CONTINUE olmayan karar alan kişi (planı değiştirmeyen tavsiyeler dahil). **Tezin sayısı bu.**
2. `people_with_a_continue`: açık "aynen devam" alan kişi.
3. `people_with_a_held_call`: kilidin tuttuğu karar alan kişi.
4. `changing_calls_kept`: açık değiştiren kararlardan yerinde kalan (APPLIED).
5. `changing_calls_put_back`: geri alınan ya da reddedilen (UNDONE, DECLINED).
Varsayılan uygulama dokunuş sayılmaz: "kept" yalnız geri alınmamış demektir. Rapor sayfası (`tools/olcum_raporu.py`) bölümü böyle anlatır.
Kararın kendi durumu (`application`, `held_back`) sağlık değeri değil; rapor testinin izinli sütunlarına eklendi.

## Codex incelemesinden
Uygulandı: karar sayıları yalnız arkalarındaki kişi sayısı küçük hücreyi geçince gösterilir; yerinde kalan ve geri alınan rapor
anına göre (`applied_at`, `undone_at`, `declined_at`); kilit şimdiki hâliyle, sayfada söylenir; ilk sütunun planı değiştirmeyen tavsiyeleri
de (ör. uyumu düzelt) kapsadığı yazılır; eski CSV eski başlığıyla gösterilir.

## Doğrulama
`ProductReportTests.theNorthStarCountsOpenChangingCallsApartFromContinueAndHeldCallsAndWhatStayedApplied` (CI, sentetik satırlar),
`tools/test_olcum_raporu.py`.

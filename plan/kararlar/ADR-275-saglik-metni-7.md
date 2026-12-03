# ADR-275 · Sağlık verisi metni 7: fotoğraf sonucu ve görünüş kalkar; kapsanan eski metne verilen evet alınır

- **Durum:** KABUL (1.0.2 açıkları, ADR-260 / ADR-254 Ek 2 "look" kalıntıları; sahibin tam yetkisi ve brifi: "onay metninin yeni sürümünü çıkar,
  mevcut yeniden onay mekanizmasını kullan")
- **Kart:** K-1476 · **Sürüm:** 1.0.2 · **İlgili:** K-204 (sürümlü rıza), ADR-130 (metin 6, `covers`), ADR-254 Ek 2 ve Ek 3 (look yolu silindi),
  GDPR md. 7(1)

## Bağlam
Fotoğraf "look" yolu silindi (#1163): uygulama artık "fotoğraflardan çıkardığın sonuç"u ve "seçtiğin görünüş"ü toplamıyor. Sağlık verisi rıza
metni (sürüm 6) hâlâ bunları sayıyor. Metin sürümlü (K-204): değişiklik yeni sürümdür. Mevcut mekanizma `keel.consent.covers` (Levent, 29 Kas):
daha **çok** isteyen eski metne verilmiş evet, yeni metin için de geçerlidir; kimseye yeniden sorulmaz (ADR-130'da 5 → 6 böyle geçti).

Kodda bulunan bir boşluk: sunucu **yeni** evette yalnız güncel sürümü kabul ediyordu (`ConsentController.grant` → `current`). Mağazadaki uygulama
(1.0.1, derleme 15) metin 6'yı gösteriyor; sunucu 7'ye geçerse o uygulamayla gelen yeni kişinin eveti 400 olur ve onboarding'de sağlık verisi
rızası verilemez. Aynı boşluk bugün de var: 1.0.0 metin 5'i gösteriyor ve sunucu 6'da.

## Karar
1. **Metin 7:** "collected" maddesinden "what you conclude from your progress photos and the look you pick" (TR "gelişim fotoğraflarından ve
   seçtiğin görünümden çıkardığın sonuç") kalkar; geri kalanı aynen. Telefonda `consent.health_data.version` 7, sunucuda
   `keel.consent.versions.HEALTH_DATA: 7`.
2. **Yeniden onay mekanizması:** metin 7 daha az istiyor; 5 ve 6 kapsanır (`covers: HEALTH_DATA: [5, 6]`, telefonda `covers: "5, 6"`). 5 ya
   da 6'ya evet demiş kimseye yeniden sorulmaz. 4 ve öncesi (daha az isteyen ya da başka metin) eskisi gibi OUTDATED: yeniden sorulur.
3. **Kapsanan metne yeni evet alınır:** sunucu yeni eveti güncel sürüme **ya da** güncelin kapsadığı bir sürüme kabul eder (`holds`), evet
   kişinin gördüğü sürümle kaydedilir. Kapsanan metin daha çok istediği için ona evet, güncele de evettir; mağazadaki eski uygulamalar
   kesintisiz çalışır. Yapay zekâ rızası hiçbir zaman kapsanmaz (sağlayıcı ve veri adıyla verilir, V2).
4. **Tablolar ve veri hakları (değişmez):** `measurement.photo_check` ve `measurement.body_look` tabloları kalır (göç yok), hesabın dışa aktarma
   ve silme yolu onları okumaya/silmeye devam eder: eski satır varsa kişinin hakları sürer (ADR-254 Ek 2).
5. **Açık (Levent'e, metin hukuku):** `docs/yasal/site/privacy.md` ("the reference look you picked") ve `docs/yasal/app-store-beyanlari.md`
   ("görünüş, fotoğraf sonucu") yayımlanmış yasal metinler; eski satırlar tutulduğu sürece doğrular, ama yeni toplama yok. Güncellemeleri
   gizlilik politikası değişikliğidir, bu ADR'de yapılmadı.

## Codex incelemesinden (#1176)
Doğrulandı ve uygulandı: (P2) telefon çevrimdışıyken önbellekteki `GRANTED@6`'yı yalnız `GRANTED@7` ile karşılaştırıyordu; güncellemeden sonra
bağlantı gelene dek tartı rıza istiyordu → çevrimdışı da güncel ya da kapsanan sürümler (`consentState.granted`), sunucunun okuduğu gibi.

## Neden bu, diğerleri değil
| Seçenek | Neden değil |
|---|---|
| Herkese yeniden sor (5 ve 6 OUTDATED) | Metin daha az istiyor; ADR-130 ve 29 Kas kararı bu durumda sormamayı seçti; gereksiz sürtünme |
| Sunucuyu 6'da bırak, metni değiştirme | Metin artık toplanmayanı sayıyor (dürüst değil) |
| Yalnız güncel sürüme yeni evet | Mağazadaki uygulama yeni kişiden rıza alamaz: üretim kesintisi |

## Doğrulama
`consent-versions.test.ts` (sürüm 7, kapsananlar 5 ve 6, sunucu listesiyle aynı, metin 7'de look/fotoğraf yok, kalan maddeler duruyor),
`consent-state.test.ts` (çevrimdışı GRANTED@5/@6 verilmiş, WITHDRAWN@6 değil), `ConsentCoversTests` (yapay zekâ listelense de kapsanmaz), `ConsentTests` (5 ve 6'ya eski evet geçerli; 6 ve 5'e yeni evet alınır ve 6 diye
kaydedilir; 4 reddedilir; 7 alınır; CI'da, veritabanlı).

## K1 notu (toplu onay, 3 Ara)
`ConsentTests.aYesToVersion5OfTheHealthTextStillHoldsForVersion6` → 5 ve 6 için; "5'e yeni evet 400" beklentisi bu ADR'nin #3'üyle değişti
(yeni test 6 ve 5'in alındığını, 4'ün reddedildiğini, kaydın gördüğü sürümle olduğunu bakar). `consent-versions.test.ts`: sürüm 6 → 7, kapsanan
['5'] → ['5', '6'], "nothing of the paragraph is dropped" listesinden kalkan iki madde (bilerek kaldırıldı), yerine "sick or in pain".

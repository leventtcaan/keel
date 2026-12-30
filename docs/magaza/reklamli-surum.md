# Reklamlı sürüm: mağaza notları ve gönderim gününün sırası

K-1554, ADR-283. Sürüm numarası belli değil. Reklam kapalı çıkan sürümlerde bu sayfa kullanılmaz.

## Gönderim gününün sırası
Hepsi aynı gün, sürüm gönderilmeden önce. Gönderim Levent'in ayrı onayını ister.
1. AdMob'da uygulama doğrulanmış ve incelemesi bitmiş olmalı; mesajın başlığında uygulamanın yeni adı görünmeli.
2. Açma PR'ı birleşir. Önce: `_config.yml`'de `last_updated` o günün tarihi; `privacy.md` ile `privacy.tr.md`'nin başındaki "bir önceki sürüm" bağlantısı o
   gün yayında olan metnin commit'ini gösterir.
3. AdMob'da "Next Call EEA consent" mesajı yayınlanır. Yayından önce ortak sayısı 1, "meşru menfaat" varsayılanı kapalı mı bakılır.
4. EAS `production` ortamında `KEEL_ADMOB_IOS_APP_ID` ve `EXPO_PUBLIC_ADMOB_WORKOUT_END_UNIT_ID`; sonra yeni mağaza derlemesi (OTA yetmez).
5. App Store Connect: App Privacy ve yaş anketi (`docs/yasal/app-store-beyanlari.md`; Advertising: Yes, izleme: Hayır).
6. App Review notuna aşağıdaki bölüm eklenir.

## App Review notuna eklenecek bölüm
Notun geri kalanı o sürümün sayfasındadır.
```
ADS
Members without a subscription or trial may see one banner (Google AdMob) at the bottom of the screen after a finished workout, below Done and Share. It is the only ad in the app. Requests are non-personalized, the content rating is G, and no health, fitness or account data is passed. The app does not use the App Tracking Transparency prompt and does not access the IDFA. Each ad is labelled and can be reported with "Report this ad" under it. In the EEA, the UK and Switzerland Google's consent form comes first; a refusal means no ad. The answer can be changed in Settings > About > Ad choices.
```

Mağaza açıklaması değişmez: "reklamsız" sözü yok.

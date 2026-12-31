# Reklamlı sürüm (1.1.0): mağaza notları ve gönderim gününün sırası

K-1554, ADR-283. 1.1.0 reklam açık gider (Levent, 31 Ara 2026, `DURUM.md`).

## Gönderim gününün sırası (31 Aralık 2026)
Sürümün incelemeye gönderimi Levent'in onayıyla olur.
1. **Tek birleştirme.** #1376, #1292'yi ve #1374'ü içinde taşır: tabanı `main` yapılıp yalnız o birleştirilir, hukuk metinleri ve reklam cümleleri tek yayında
   çıkar. #1292 sonra elle kapatılır. `_config.yml`'deki `last_updated` birleştirme gününün tarihidir; gün dönerse önce o değişir ve
   `data/parameters/ads.json › ads_start_day` da o tarih + 14 gün olur (`tools/test_veri_envanteri.py` yoksa kırılır). O durumda ADS notundaki tarih de değişir.
2. **Yayını gör:** "Legal pages" bitti; politika sayfası "31 December 2026" ve Google maddesini, Türkçesi de aynısını gösteriyor.
3. **AdMob:** "Next Call EEA consent" yayınlanır. Önce ortak sayısı 1 ve "meşru menfaat" varsayılanı kapalı mı bakılır.
4. **Derleme:** EAS `production` ortamında `KEEL_ADMOB_IOS_APP_ID` ve `EXPO_PUBLIC_ADMOB_WORKOUT_END_UNIT_ID` durmalı; biri eksikse sürüm sessizce reklamsız çıkar.
   İkisi de 31 Ara 2026'da eklendi, düz metin. Sonra mağaza derlemesi (OTA yetmez): EAS bulutu ya da `gh workflow run store-build.yml --ref main`; iki yol da
   değişkenleri Expo'dan okur (eas-cli 28.5.0'ın kodunda görüldü). Derleme çıktısında "AdMob app ca-app-pub-9942072715823598~4399553503" yazmalı, "none" değil.
5. **App Store Connect:** App Privacy ve yaş anketi (`docs/yasal/app-store-beyanlari.md`; Advertising: Yes, izleme: Hayır).
6. **App Review notu:** sürümün notuna aşağıdaki bölüm eklenir.

**AdMob gönderimi bekletmez.** Uygulama 31 Ara 2026'da doğrulandı, Google'ın incelemesi sürüyor; bitene kadar reklam az gelir ya da hiç gelmez. Google'ın sayfaları (31 Ara 2026, okundu): doğrulanmamış ve incelenmemiş uygulamaya reklam tam sunulmaz, inceleme
uygulama mağazada yayındayken yapılır ve genellikle 2-3 gün sürer, onaydan sonra sınır kalkar (support.google.com/admob/answer/10564477, /14538460). Sınır AdMob
hesabında durur; yeni derleme gerektiği yazmıyor, gerekmediği de açıkça yazmıyor. İnceleme olumsuz biterse reklam sunumu tamamen kapanır.

## App Review notuna eklenecek bölüm
Notun geri kalanı o sürümün sayfasındadır.
```
ADS
Ads start on January 14, 2027, so no ad may appear during review. From that day, members without a subscription or trial may see one banner (Google AdMob) at the bottom of the screen after a finished workout, below Done and Share. It is the only ad in the app. Requests are non-personalized, the content rating is G, and no health, fitness or account data is passed. The app does not use the App Tracking Transparency prompt and does not access the IDFA. Each ad is labelled and can be reported with "Report this ad" under it. In the EEA, the UK and Switzerland Google's consent form comes first; a refusal means no ad. Once given, the answer can be changed in Settings > About > Ad choices.
```

Mağaza açıklaması değişmez: "reklamsız" sözü yok.

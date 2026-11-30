# ADR-190 · Seans kilit ekranında ve Dynamic Island'da (Live Activity)
- **Durum:** KABUL (agent, teknik; kapsam 1.0.2 brifinde Levent'in isteği: "antrenmanda kilidi açmadan hareketi ve dinlenmeyi görmek")
- **Tarih:** 2026-11-30 · **Karar veren:** agent · **İş:** K-1390 (PR #765'in, K-1215'in devamı)
- **İlgili:** ADR-075 Ek 10/11 (dinlenme kendi durumu, ±15 sn), K-411 (arka plan bildirimi), K-1026 dersi (açılışta çöken native modül), ADR-094 (Sıcak defter renk rolleri), ADR-191 (widget'lar aynı uzantıyı paylaşır)
- **Yerini aldığı:** PR #765'teki "ADR-094 · Dinlenme Live Activity" taslağı (numara main'de görsel dil kararına geçmişti; o taslak hiç birleşmedi)

## Bağlam
#765 yalnız dinlenmeyi kilit ekranına koyuyordu; Levent'in 1.0.2 isteği bütün seansı görmek: o anki hareket, kaçıncı set (3/4), dinlenme geri sayımı, sıradaki hareket. Seans başlayınca açılmalı, bitince kapanmalı, uygulama arka plandayken ya da öldürülünce yanlış bir şey göstermemeli.

## Karar
### 1 · Paket: `expo-widgets@~57.0.28`
(npm dist-tag `sdk-57`, Expo'nun kendi paketi), beraberinde `@expo/ui` `~57.0.20` → `~57.0.26` (paketin bağımlılığı). Doğrulama (K6): `npm view expo-widgets dist-tags`, kurulu tipler (`build/Widgets.d.ts`: `createLiveActivity`, `start(props, url?, staleDate?)`, `update(props, staleDate?)`, `end(policy)`, `getInstances()`; `LiveActivityEnvironment.isStale`, `colorScheme`), `@expo/ui` `Text timerInterval/countsDown`, `activityBackgroundTint`; config plugin kaynağı (`plugin/build/ios/*`). Reddedilen: `@bacons/apple-targets` (Swift'i elle yazdırır), `expo-live-activity` (Expo ekibi dışı), elle native hedef (CNG ile çelişir).

### 2 · Tek etkinlik, bütün seans
seans ekranı bir hareketle açıldığı andan, ekran gidene (Finish, Later, geri) ya da seans atılana, çıkışa kadar. Aşamalar: `set` (hareket, "Set 3 of 4", "Then <sonraki hareket>"), `rest` (geri sayım + ekrandaki "Up next · Set 3 · 80 kg × 8"), `paused` (saat yok). Sunucunun kapattığı kadar uzun açık seansta (K-961) ve kardiyo adımında etkinlik yoktur.

### 3 · Arka plan ve öldürülme
Süre sistemin saatidir (`Text(timerInterval:)`), saniyede güncelleme yok; etkinlik yalnız ekranın söylediği değişince güncellenir (aynı metin ikinci kez gönderilmez). Her güncelleme bir **bayatlık tarihi** taşır: dinlenmede bitişten, sette o andan `live_activity_stale_minutes` (30 dk, ürün sınırı) sonra; geçince etkinlik saat yerine "Open the app to carry on" der. Uygulama öldürülürse etkinlik kalır ve doğru kalır; yeniden açılan seans ekranı onu **devralır** (`getInstances()`), ikincisini açmaz. Ekran yüklenirken (henüz hareket yokken) bırakılan etkinlik kapatılmaz, ilk gösterim devralır. Apple her Live Activity'yi 8 saatte kendisi bitirir.

### 4 · Tek dinlenme kaynağı
dinlenmenin ±15 sn kayması (`restShift`) seansta tutulur; ekrandaki saat (`RestTimer` `shift`), arka plan bildirimi (`restAlert.start`) ve Live Activity aynı değerden sayar. `RestTimer` `shift` verilmezse eski kendi durumunu korur (başka ekranlar için geri uyum).

### 5 · Düğme yok (#765'ten değişen)
−15/+15/Ready düğmeleri `LiveActivityIntent` ile JS'e ancak uygulama süreci canlıyken düşer; askıdaki uygulamada basılan düğme hiçbir şey yapmazsa kilit ekranı yalan söyler. 1.0.2'de etkinlik salt görünümdür; dokunmak uygulamayı açar (sistem varsayılanı, derin bağlantı yok: açık seans ekranı zaten oradadır, öldürülmüşse Bugün'deki devam kartı karşılar).

### 6 · Görünüm (ADR-094)
kilit ekranı afişi kâğıt zemin (`activityBackgroundTint`, koyu temada koyu zemin), hareket adı serif, set sayısı petrol (yapılacak iş), dinlenme saati mercan (uygulamadaki dinlenme yayı gibi). Dynamic Island her zaman siyah: koyu paletin renkleri. Bütün metinler kopya dosyasından (`workout.live.*`, `workout.rest.label`, `workout.setOf`; en + tr), renkler `palettes`'ten props olarak gelir (K2); düzen fonksiyonu uzantıda çalıştığı için dosyadan başka bir şey okuyamaz.

### 7 · K-1026 koruması
`src/train/liveSession.ts` bağlantı noktasıdır (`haptics.ts` gibi): düzen dosyası (`liveSessionActivity.tsx`, paketleri üstte içe aktarır) ilk kullanımda tembel `require` ile, her çağrı `try/catch` içinde. Modülsüz derleme açılır ve hiçbir şey göstermez (`live-session-no-module.test.tsx`).

### 8 · Veri (V1)
etkinlik hareket adı, set metni ve dinlenme anlarını taşır; telefondan çıkmaz, push ve sunucu yok (`enablePushNotifications: false`).

## Bedeli ve açık noktalar
- **Native ayar:** uzantı hedefi `<bundle id>.ExpoWidgetsTarget`, App Group `group.<bundle id>` (ikisi de `KEEL_IOS_BUNDLE_ID`'den türer); Apple Developer'da uygulama ve uzantı için App Group kaydı, `NSSupportsLiveActivities` (eklenti yazar). Yeni native hedef: **yeni derleme** (OTA yetmez).
- **Görsel doğrulama bekliyor:** `expo prebuild` hedefi, entitlement ve Info.plist anahtarlarını üretti; yerel Xcode derlemesi disk (paylaşımlı makinede 374 MB boş kalana kadar düştü) ve Xcode sürümü (yerel 16.1, simülatördeki geliştirme derlemesi EAS Xcode 26.6) yüzünden yapılmadı. Uzantıdaki çizim, Dynamic Island ve kilit ekranı bir sonraki geliştirme derlemesinde görülür; Dynamic Island yalnız iPhone 14 Pro ve sonrası.
- Düğmeler (±15, Ready) ancak uygulama uyandırılarak güvenilir yapılabilir (App Intent'in uygulama sürecinde `perform`'u); 1.0.2 sonrası ayrı iş.

# ADR-191 · Ana ekran ve kilit ekranı widget'ları ("This week")
- **Durum:** KABUL (agent, teknik; kapsam 1.0.2 brifinde Levent'in isteği: "genel özet için ana ekran ve kilit ekranı widget'ları")
- **Tarih:** 2026-11-30 · **Karar veren:** agent · **İş:** K-1391
- **İlgili:** ADR-048 (kilit ekranı karar widget'ı, sayısız varsayılan; bu ADR onun cihaz adımıdır), ADR-190 (aynı `expo-widgets` uzantısı ve App Group), ADR-090 #5 (tek sayı, aralık detayda), ADR-094 (Sıcak defter), V3, U1, U7

## Bağlam
ADR-048 widget metnini saf fonksiyona (`src/widgets/lockScreen.ts`) koymuş, kurulumu cihaz adımına bırakmıştı. 1.0.2'de istenen: bugünün antrenmanı ya da dinlenme günü, kalan kalori ve protein, haftanın kararı ve sonraki karar günü, tartı sayacı; küçük ve orta ana ekran ile kilit ekranı; sunucuya ek çağrı yok; dokununca ilgili ekran.

## Karar
### 1 · Tek widget, her boy
`expo-widgets` `createWidget('KeelToday')`, ailesi `systemSmall`, `systemMedium`, `accessoryRectangular`, `accessoryInline`, `accessoryCircular`. Galeride tek "This week" (adı ve açıklaması kopya dosyasından, `widget.gallery.*`). Küçük: bugünün antrenmanı + kalan yemek (yoksa kararın etiketi). Orta: solda antrenman ve kalan yemek, sağda karar, sonraki karar günü ve haftanın tartıları. Kilit ekranı dikdörtgen: karar etiketi, sonraki karar, "Upper A · Weigh-ins 2 of 4"; satır içi: karar · antrenman; yuvarlak: "2/4" tartı.

### 2 · Veri ve tazeleme: sunucuya ek çağrı yok
Bugün ekranı her okuduğunda (açılış, odak, kayıt sonrası) okuduğu parçalardan (`todayCardOf`, karar, tartı haftası, `DayBudget`) saf `widgetSnapshot` widget metnini kurar ve `updateTimeline` ile App Group'a yazar; aynı metin ikinci kez yazılmaz. Arka plan getirmesi yok. Zaman çizelgesi iki girdi: şimdi ve **gelecek gece yarısı** (`nextDay`): gece yarısından sonra dünün antrenmanı ve kalan kalorisi gösterilmez ("Open for today's plan"), karar haftanındır, kalır; tartılar haftanın bitişine (`WeighInWeek.to`) kadar kalır. Çıkışta widget boş metne döner (`emptySnapshot`), kimsenin haftası kalmaz.

### 3 · Kilit ekranında sağlık sayısı yok (V3, ADR-048 #2)
Kilit ekranı aileleri kalori ve protein almaz (düzen yalnız ana ekranda yemeği çizer); kilo hiçbir ailede yok. Tartı sayacı bir ölçü değil kayıt sayısıdır ("2 of 4"), kilit ekranında kalır. Ana ekranın yemek bloğu ayrıca `privacySensitive()`: StandBy ya da kilitliyken gösterilen ana ekran widget'ında, kullanıcı iOS'tan istediyse gizlenir.

### 4 · Karar motorun, metin uygulamanın (U1, U7)
Karar `lockScreenCall`'un etiketidir (güvenlik kararı genel faz değişimi, ADR-028 #24); yemek, Bugün'deki satırın sözcükleri ve sunucunun aralığının ortası (ADR-090 #5); aşım bir kez, suçlamadan ("Over by"). Hiçbir metin uzantıda kurulmaz: bütün cümleler kopya dosyasından (`widget.*`, `thisWeek.food.*`, `food.budget.*`, en + tr), renkler `palettes`'ten (K2).

### 5 · Derin bağlantı
Uygulamanın şeması (`keel://`) ve expo-router yolları: küçük ve orta widget Bugün'ü (`keel:///`), ortanın karar sütunu kararı (`keel:///call`), kilit ekranı dikdörtgen ve satır içi kararı, yuvarlak tartıyı (`keel:///weigh-in`) açar. Bağlantılar `WIDGET_LINKS`'te tek yerde.

### 6 · Görünüm (ADR-094)
Ana ekran: kâğıt zemin (`containerBackground`, koyu temada koyu zemin), antrenman adı serif, kararın etiketi petrol, yemek rakamları yuvarlak. Tinted (iOS 18 accented) ve kilit ekranında iOS tek renge çevirir; hiyerarşi yalnız ağırlık ve boyla kurulduğu için okunur kalır. Simgeler yok: uygulamanın erişilebilirlik denetimi (`accessibility.test.ts`) SwiftUI resmine etiket veremez; widget metinle anlatılır.

### 7 · K-1026 koruması
`src/widgets/homeWidgets.ts` bağlantı noktası: düzen dosyası (`todayWidget.tsx`) tembel `require` ve `try/catch` ile; modülsüz derleme açılır, hiçbir şey yazmaz.

## Bedeli ve açık noktalar
- Widget yalnız uygulama açılınca tazelenir (expo-widgets modeli); gece yarısı girdisi dünün sayısını gösterme riskini kapatır, yeni günün sayısını göstermez.
- Ortanın karar sütunu `Link` ile ayrı ekrana gider; küçük widget tek dokunuş alanıdır (WidgetKit kuralı).
- Native ayar ADR-190 ile aynı: uzantı hedefi ve App Group. Yeni derleme gerekir.

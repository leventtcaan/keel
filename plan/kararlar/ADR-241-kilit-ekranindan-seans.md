# ADR-241 · Seans kilit ekranından yönetilir: set hedefi, sıradaki set, etkileşimli düğmeler

- **Durum:** KABUL (agent, Levent'in 1.0.2 tam yetkisiyle; teknik ve arayüz kararı, bulgu Levent'in salon kullanımından)
- **Kart:** K-1441 · **Sürüm:** 1.0.2 · **Değiştirir:** ADR-190 §5 ("Düğme yok")

## Sorun
Levent salonda: dinlenmede süre yok gibi, harekette yalnız set sayısı var, telefonu yine açmak zorunda. Kilit ekranı bir bakışta "ne
kaldırıyorum, ne kadar dinleniyorum" demeli ve en sık iki işi (seti bitirdim, dinlenmeyi geç / uzat) telefonu açmadan yaptırmalı.

## Kanıt (K6)
- Apple, `LiveActivityIntent`: "the system launches your app process without opening the app, performs the intent" (iOS 17.0+).
- Apple, WidgetKit "Adding interactivity…": intent `LiveActivityIntent`'e uyuyorsa "the system performs the app intent in the app's process".
- Kurulu `expo-widgets` 57.0.28: `ios/Widgets/AppIntent.swift`'te `LiveActivityUserInteraction: LiveActivityIntent`; `Buttons.swift`'te
  `LiveActivityButtonView` bu intent'le `SwiftUI.Button(intent:)` çizer; `DynamicView.swift` Live Activity düzenindeki `Button`'ı ona çevirir
  (`target` prop'u `@expo/ui` `ButtonProps.target`). `perform()` `NotificationCenter`'a yazar, `WidgetsModule` bunu JS'e
  `onExpoWidgetsUserInteraction` olarak iletir (`addUserInteractionListener`). Pod bağlama eklentisi `ExpoWidgets`'ı hem uygulamaya hem
  uzantıya bağladığı için intent iki ikilide de var, bu yüzden uygulama sürecinde koşar.
- ADR-190 §5'in "askıdaki uygulamada çalışmaz" endişesi yalnız uygulamanın **öldürüldüğü** durumda geçerli: sistem süreci başlatır ama JS
  dinleyicisi kurulmadan bildirim gelir ve kaybolur. Askıdaki (arka plandaki) uygulama uyandırılır, JS dinleyicisi canlıdır.
  Expo belgesi de dinleyicinin "only fires while the app process is alive" olduğunu söyler.

## Karar
1. **Set sırasında:** hareket (serif), "Set 1 of 3 · 110 kg × 9" (ekranda girili değer, yoksa hedef: "Set done"un kaydedeceği), sıradaki
   hareket, tek geniş düğme **Set done**. Ağırlığı henüz seçilmemiş set (ilk seans) düğme göstermez; uygulama açılır.
2. **Dinlenmede:** sistem saatiyle geri sayım (`Text(timerInterval:)`, değişmedi), "Up next · Set 2 · 110 kg × 9"; hareketler arasıysa
   sıradaki hareketin adı ve ilk seti ("Set 1 · 50 kg × 8"). İki düğme: **Skip rest** (setler arası Ready, hareketler arası Next ile aynı)
   ve **+15 s** (ekranın +15'i: saat, arka plan uyarısı ve etkinlik birlikte).
3. **Dynamic Island:** compact/minimal aynı (hareket adı ya da "Rest" + saat / sayaç); expanded altında "Then …" ve aynı düğmeler.
4. Duraklatılmış ya da bayat etkinlikte düğme yok. Uygulama öldürülmüşse basış bir şey yapmaz; etkinlik zaten bayatlık tarihiyle "Open the
   app to carry on" der (ADR-190 §3). Bu sınır kabul: açık bir seansın uygulaması iOS'ta nadiren öldürülür ve yanlış bir şey kaydedilmez.
5. Her basış, ekranın kendi düğmesinin işlevini çağırır (`log`, `readyRest`, `goNext`, `shiftRest`); ayrı bir yol yok, kayıt aynı kuyruktan.

## Codex incelemesinden (PR #1133)
- Basışın `source`'u etkinliğin kimliğidir (`WidgetsDynamicView(name: context.activityID, kind: .liveActivity…)`), düzen adı değil: port
  basışı bu seansın etkinliği (ya da devralınmamış bir önceki) ile eşler.
- "Set done" hedefi çizildiği seti taşır (`done:<satır anahtarı>`); set değiştiyse (süperset, ekrandan kayıt) basış bırakılır.
- iOS 17 öncesinde düğme çizilmez (orada `Button` intent'siz çizilir, basış uygulamaya ulaşmaz); etkinlik salt görünümdür.
- Tek taraflı harekette taraf yazılır ("· Left"); bitiş formu açıkken Set done yok; art arda iki +15 s 30 sn eder.

## Sonuç
- Kişi kilit ekranından seti bitirir, dinlenmeyi geçer ya da uzatır; telefonu açması gereken an yalnız ağırlık değiştirmek ya da yeni hareket.
- Native doğrulama simülatörde/cihazda ister (yeni derleme). K1: kilit ekranı "detail" beklentileri set hedefiyle ve hareketler arası ilk setle
  güncellendi (gevşetmeyen).

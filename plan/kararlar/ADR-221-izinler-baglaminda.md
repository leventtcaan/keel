# ADR-221 · İzinler doğru anda, bağlamında: kısa neden + Continue, sonra iOS; reddedilince dürüst boş hâl ve tek dokunuşla Ayarlar

- **Durum:** KABUL (agent, Levent'in 30 Kas spor günü bulgusu ve 1.0.2 tam yetkisiyle)
- **Kart:** K-1421 · **Sürüm:** 1.0.2
- **İlgili:** ADR-018 Ek 1 (Apple Health ilk kullanımda), ADR-083 ("Continue", App Review), ADR-120 #7 (bildirim provisional),
  K-1055 (fotoğraf çekiminde kamera), K-1275 (telefonun adım sayacı), App Review Guidelines 5.1.1 (iv) (izin vermeyi zorlamak yok;
  ön ekranın düğmesi "Continue"/"Next", "Allow" değil)

## Sorun
Levent bazı özellikler için iOS Ayarlar'ına girip izin vermek zorunda kaldı. Envanter (kod okundu, aşağıda) üç boşluk gösterdi:
1. **Hareket ve Fitness (adım sayacı) bağlamsız soruluyordu:** `phoneSteps.readable()` izin "undetermined" ise isteği kendisi açıyordu;
   bu, Bu hafta ilk okunduğunda (`syncHealth`) çalışıyordu: kişi ne olduğunu bilmeden iOS penceresi, sağlık verisi rızasından bile önce.
   Hayır deyince bir daha sorulamaz; adım "Not counted" kalır, uygulama bir şey söylemez, Ayarlar'da da görünmez.
2. **Barkod kamerası** tarayıcı açılır açılmaz soruluyordu (neden ekranı yok); reddedilince iOS'ta bir daha sorulamadığı hâlde yalnız
   "Allow it in Settings" metni vardı, Ayarlar'a götüren düğme yoktu (yalnız Android'in "tekrar sor"u).
3. **Uygulama Ayarları'nda izinlerin durumu yok:** bildirim satırı dışında kamera, hareket, Apple Health'in iOS tarafı görülmüyor,
   düzeltme yolu yok. Paylaşım kartının kamerası reddedilince de yalnız metin.

## Envanter (1.0.2 sonrası)
| İzin | İlk kez ne zaman | Neden ekranı | Reddedilince | Ayarlar › Phone access |
|---|---|---|---|---|
| Bildirimler | Onboarding sonu provisional (sessiz, pencere yok, ADR-120 #7); plan ekranında Pazartesi teklifi; Ayarlar › Reminders anahtarı; dinlenme sesi anahtarı (ADR-170, açarken sorar, verilmezse anahtarın altında iOS Ayarlar satırı) | Teklifin kendisi ("Reminders, if you want them") | Reminders altında "Notifications are off in iOS Settings" + Open iOS Settings (vardı) | Durum + dokununca: sorulabiliyorsa sorar, değilse iOS Ayarları |
| Apple Health (adım, kilo okuma; antrenman/tartı yazma) | Onboarding son adımı, yoksa ilk tartının altında tek kart (ADR-018 Ek 1) | Adımın/kartın kendisi, "Continue" (ADR-083) | iOS okuma reddini uygulamaya söylemez (Apple'ın gizlilik tasarımı); dürüst satır: "Health uygulamasında profil › Apps" (yol iOS sürümüne göre küçük farklar gösterir; cihazda [doğrulanmadı]) | Apple Health sayfasına gider (vardı) |
| Hareket ve Fitness (telefonun adım sayacı) | **Yeni:** adım sayılmazken Today's walk sayfasında tek kart, kişi adıma baktığında | **Yeni:** "Count steps with this iPhone" + Continue (sayfanın geri kalanı izinsiz çalışır; ayrı "Not now" yok) | **Yeni:** "Motion & Fitness is off…" + Open iOS Settings | Durum + aynı yol |
| Kamera: gelişim fotoğrafı | İlk "Take photos" | Vardı ("Allow the camera" + Continue) | Vardı (Open Settings + galeriden seç) | Durum + aynı yol (tek kamera izni) |
| Kamera: barkod | **Yeni:** tarayıcıda neden satırı + Continue, sonra iOS | **Yeni** | **Yeni:** metin + Open iOS Settings, sayı yazma yolu aynen | (kamera satırı) |
| Kamera: paylaşım kartı | Sheet'te "Camera" seçilince (seçim bağlamın kendisi) | Seçimin kendisi | **Yeni:** metnin yanında Open iOS Settings | (kamera satırı) |
| Foto kitaplığı | — | — | — | Yok: iOS 14+ sistem seçicisi (PHPicker) izin istemez, yalnız seçilen fotoğraf gelir. `expo-image-picker` 57.0.20 `launchImageLibraryAsync` izin denetlemiyor (ios/ImagePickerModule.swift okundu). Sayfada tek satır bunu söyler |
| Konum, mikrofon | Kullanılmıyor (mikrofon eklentide kapalı) | — | — | — |

## Karar
1. **Hiçbir izin bağlamsız sorulmaz.** Arka planda okuyan kod (adım senkronu) izin istemez; yalnız verildiyse okur.
2. **İlk kez, özelliğe ilk girişte:** kısa neden (ne okunur, ne okunmaz) + "Continue"; reddetmenin yolu her zaman yanında (Apple Health için "Not now", ya da özelliğin izinsiz yolu:
   barkodu yazmak, galeriden seçmek, adım kartını görmezden gelmek); Continue iOS penceresini açar. Düğme "Allow" değil (5.1.1 (iv); ADR-083).
3. **Reddedilince dürüst boş hâl:** ne eksik kaldığını söyler, suçlamaz, tek dokunuşla iOS Ayarları (`Linking.openSettings`, uygulamanın
   sayfası: kamera, hareket, bildirim anahtarları orada). Özelliğin geri kalanı çalışır (5.1.1: izin vermeyi şart koşmak yok).
4. **Ayarlar › Health and data › Phone access:** her iznin durumu (On, Off, Not asked yet) ve tek dokunuş: sorulmadıysa sorar, kapalıysa
   iOS Ayarları; Apple Health kendi sayfasına; foto kitaplığı "izin gerekmez" satırı. Uygulamaya dönünce yeniden okunur.
5. **Neden satırı işin yanında durur, ısrar etmez:** adım kartı yalnız adım sayılmazken ve yalnız Today's walk sayfasında, sayfayı açan kişinin
   gözü önünde; fotoğraf ve barkod her girişte neden satırını gösterir, çünkü kişi o an o işi yapmak istiyor. Hiçbiri kendiliğinden açılmaz.

## Neden
iOS her izni bir kez sorar; bağlamsız ilk soru en çok reddedilen sorudur ve reddi geri almak kişiyi Ayarlar'da aramaya iter (Levent'in
yaşadığı). Apple'ın kılavuzu (HIG › Privacy, "request permission only when your app clearly needs it", ve 5.1.1) ön ekranı serbest bırakır,
zorlamayı yasaklar. Durumun uygulama içinde görünmesi "neden adımım sayılmıyor" sorusunu kişi sormadan cevaplar.

## Seçilmeyenler
| Seçenek | Neden değil |
|---|---|
| Hepsini onboarding'de tek ekranda iste | Bağlamsız; red oranı yüksek; Apple izinleri ilk kullanımda ister |
| Hareket iznini Bu hafta'nın adım karosunda sor | Karo bir sayı ve yol; açıklama ve iki düğme sığmaz. Karo zaten Today's walk'u açıyor |
| Apple Health okuma reddini tahmin et (veri gelmiyorsa "kapalı" de) | iOS söylemez; tahmin yanlış "kapalı" der (veri olmayan gün de olur). Dürüst yol: nereden değiştirileceğini söyle |
| Reddedilince her girişte iOS Ayarları'na yönlendiren tam ekran | Zorlamaya döner (5.1.1); izinsiz yol öne çıkar |

## Sonuçlar
`phoneSteps` izin istemez (`readable` yalnız okur); yeni `phoneAccess` hizmeti (kamera, hareket: durum + istek) cihazda `expo-camera` ve
`expo-sensors` Pedometer ile, testte "unavailable". Test beklentisi değişen yer (K1, bu ADR'den, gevşetmeyen): phone-steps "undetermined
ise sorar" → "undetermined ise okumaz, sormaz"; barkod tarayıcısı "açılınca sorar" → "Continue'dan sonra sorar".

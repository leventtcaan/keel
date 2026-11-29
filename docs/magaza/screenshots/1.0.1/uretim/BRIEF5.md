# Görsel görevi: App Store ekran görüntüleri, 5. tur (son set)

`BRIEF-tur4.md` bu işin tam brifidir (kararlar, sıra, başlıklar, yasaklar): aynen geçerli. 4. turu yedek bir işçi yaptı (`render4.py`, çıktı `tur4.jpg`);
Opus'un denetiminde kusurlu bulundu. Bu turda `render5.py` yaz (render4/3/2'den istediğini al) ve `out5/en-us`, `out5/en-gb`, `out5/tr` (7'şer kare, 1320×2868),
`onizleme5.jpg` (üç satır) üret. Çıktını mutlaka gözle kontrol et (küçült, bak, düzelt) ve 2. turdaki kalitenin (`../ss-final/` yok sayılabilir) üstüne çık.

## 4. turun kusurları (düzelt)
1. **Telefon cihaz gibi okunmuyor:** büyütülmüş kart telefonun üst kenarını örtüyor, çentik/köşe kayboluyor. Telefonun üstü (yuvarlak köşe, Dynamic Island,
   durum çubuğu) her karede görünür olsun; telefon başlığın hemen altından başlar ve alt kenardan taşar.
2. **Boş kâğıt:** 1, 3, 5, 7'de başlık ile içerik arasında büyük boşluk. Koç girişini kadraj dışında tutmak için telefon aşağı itilmiş. Doğrusu: telefonun
   ekranında ham ekranın **üstten kesim satırına kadar** olan kısmı görünsün ve telefon karenin alt kenarına kadar uzasın; gerekirse telefon ekranı ham ekranın
   üst kısmını biraz daha büyük ölçekte göstersin (kırpma + ölçek serbest, boyama yasak). Kesim satırları render4.py'de ölçülü (01: ~2297, 03: ~1377,
   05: ~1332, 07: ~1741 ham piksel; koç girişleri bunların altında).
3. **Tekrar:** büyütülmüş kart, telefonda zaten okunan bölümün aynısı ve neredeyse aynı boyda. Büyütülen kart daha küçük ve seçici olsun (karenin %70-80'i),
   telefonun yan kenarına (sol ya da sağ) hafif açıyla binsin, telefondaki aynı bölgenin hizasında; telefon içeriğinin yarısını örtmesin.
4. **2. kare:** `02b` dinlenme ekranı; başlık "Your next set, already decided". Büyütülen satır "Set 1 · … × 7 / Same as last time. One more rep is the next step."
   kalsın; ama telefon ekranında dev 1:56 sayacı başrolde: telefon ekranını sayacın altından (set satırları + Up next) başlayacak şekilde kırpabilirsin,
   ya da `02a` (set ekranı) kullanıp büyütülen satırı `02b`'den al (iki ham ekran aynı oturum; ikisi de gerçek).
5. Not el yazısı yalnız 6 ve 7'de (4. turdaki gibi); konumları içeriğe ok çizerek bağlasın, başlıkla çakışmasın.

## Kalite ölçütü
Rakiplerin (`rakip/half1.jpg`, `half2.jpg`) ilk 3 karesiyle yan yana küçük boyutta (230 px genişlik) bakınca: başlık okunur, telefon bir telefon,
büyütülmüş kart ilk bakışta "karar" / "set" / "yemek"i söyler. Boşluk yok, kalabalık yok.

## Son mesaj
Dosya listesi, kare başına bir satır (koç girişinin kadraj dışında kaldığı nasıl sağlandı); kalan kusur.

# App Store kampanya bağlantıları ve Custom Product Page (K-1531, ADR-280 #7)

Amaç: hangi kanalın (TikTok, Instagram, YouTube, Reddit, X) indirme ve ilk açılış getirdiğini **kodsuz ve kimliksiz** okumak. Apple'ın kendi
ölçümüdür: App Store Connect › Analytics › Acquisition. Uygulama içindeki "How did you hear about Next Call?" cevabı (ADR-280 #1) ve oturum
öncesi sayaç (#3) bunun yanında, **ayrı** okunur; ikisi toplanmaz (biri Apple'ın indirme ölçümü, öteki bizim beyan ve huni sayımız).

Bu dosyada sır yok. `<APP_ID>` ve `<PT>` yer tutucudur: ikisi de gizli değildir ama hesaba aittir, repo public olduğu için buraya yazılmaz.

## 1. Bağlantının biçimi
Apple'ın örneği (App Store Connect Help › Campaign links):

```
https://apps.apple.com/app/apple-store/id<APP_ID>?pt=<PT>&ct=<KAMPANYA>&mt=8
```

| Parça | Ne | Kural |
|---|---|---|
| `id<APP_ID>` | Uygulamanın Apple ID'si | ASC › App Information › Apple ID |
| `pt=` | Sağlayıcı (provider) belirteci | Geliştirici hesabını tanır, **her kampanyada aynı** |
| `ct=` | Kampanya belirteci | Kampanya başına bir tane; en çok **30** harf/rakam ve boşluk, Apple'ın listelediği noktalama; boşlukla başlamaz, bitmez |
| `mt=8` | Medya türü | Uygulama için 8 |

**Nerede üretilir:** ASC › Apps › Next Call › Analytics › Acquisition › Campaigns › `+` › kampanya adı. ASC bağlantıyı `pt` doluyla verir.
Kampanya bağlantısı API'de yoktur; ASC'nin verdiği bir bağlantının `ct=` değerini değiştirmek de geçerli bir bağlantı üretir (Apple forum yanıtı).

## 2. Kanal başına `ct` adı
Kural: `<kanal>-<biçim>-<ay>`; küçük harf, tire, en çok 30 karakter. Aynı içeriğin farklı kanaldaki kopyası farklı `ct` alır.

| Kanal | Nereye konur | Örnek `ct` |
|---|---|---|
| TikTok | profil bağlantısı (bio), video açıklaması | `tiktok-bio-2612`, `tiktok-video-2612` |
| Instagram | profil bağlantısı, Story bağlantı çıkartması | `ig-bio-2612`, `ig-story-2612` |
| YouTube | Shorts açıklaması, kanal bağlantısı | `yt-shorts-2612` |
| Reddit | gönderi veya yorum (kurallar izin veriyorsa) | `reddit-post-2612` |
| X | profil, gönderi | `x-post-2612` |
| Mikro influencer | kişi başına ayrı (ad yerine kısa kod) | `inf-a01-2612` |

Bio bağlantısı tek kalır ve uzun yaşar: ay eki yerine `tiktok-bio` yeterli. Kısa bağlantı servisi kullanılırsa hedef bu tam bağlantıdır;
kısaltıcı kendi ölçümünü yapar, App Store'un `ct` ölçümü bozulmaz.

## 3. Kitle başına Custom Product Page (CPP)
App Store'da aynı uygulamanın farklı ekran görüntüsü, tanıtım metni ve videoyla ayrı sayfaları. Apple: uygulama başına **70** sayfaya kadar;
sayfa adresi ASC'de sayfanın kendi ekranında otomatik üretilir. Sayfa metrikleri, sayfa en az 5 ilk indirme alınca App Analytics'te görünür.

| Kitle (kanal) | Sayfanın vaadi | İlk ekran görüntüsü |
|---|---|---|
| Kesimde kadın (TikTok, Reels) | "Kilo düşmüyorsa ne değişmeli: kararı uygulama verir" | Haftalık karar kartı + bel ekranı |
| Kas kazanan erkek (TikTok, YouTube Shorts) | "Ağırlığı ne zaman artıracağın, her hafta" | Antrenman › önerilen yük, "Add one rep" |
| Veri seven / tracker yorgunu (Reddit, X) | "Everything else shows you the data. This one makes the call." | Karar defteri + "3 of 4 signals" |
| Türkçe kitle (TR TikTok, Instagram) | Türkçe sayfa, Türkçe yemek araması | Türkçe ekran görüntüleri (`docs/magaza/screenshots/<sürüm>/tr`) |

Sayfanın metni mağaza metninin kurallarına uyar (`data/copy/store.*.json`, U4/U6, yağ yüzdesi ve tıbbi dil yok). Yeni sayfa App Review'dan geçer.

**CPP + kampanya belirteci:** Apple belgesi bir CPP adresine `pt`/`ct` eklenip App Analytics'te kampanyaya bağlandığını **söylemiyor**
`[doğrulanmadı]`. Önerilen deneme: CPP adresinin sonuna `&pt=<PT>&ct=<KAMPANYA>&mt=8` ekle, kendi telefonundan değil bir test kitlesiyle
5+ ilk indirme bekle, Acquisition › Campaigns'te `ct` satırı çıkıyor mu bak. Çıkmıyorsa CPP'yi yalnız kitle için, `ct`'yi yalnız kanal için kullan.

## 4. Okuma
- **ASC › Analytics › Acquisition › Campaigns:** `ct` başına gösterim, ürün sayfası görüntüleme, ilk indirme, oturum, ücretli. Yalnız
  Apple'la paylaşmayı açan kullanıcılar sayılır; 5'ten küçük grup gösterilmez, 1-2 gün gecikmelidir.
- **Bizim raporumuz (`tools/olcum_raporu.py`):** `sources` bölümü (cevap veren kanal → onboarding → ilk gerçek karar → paywall → deneme/ücretli)
  ve `before_sign_in` bölümü (karşılama → Apple düğmesi → giriş sonucu). Kanal oranı ASC'nin `ct` oranıyla aynı yönde değilse önce
  `before_sign_in`'deki kayba bak.
- Karar kuralı: bir kanalda 2 hafta içinde 5'ten az ilk indirme ya da beyan → o kanalın içerik biçimini değiştir, kanalı bırakmadan önce
  CPP'yi değiştir. Bu bir pazarlama önerisidir, ürün kararı Levent'in.

## 5. Ne yapılmaz
- Üçüncü taraf atıf SDK'sı (AppsFlyer, Adjust, Branch) ve ATT istemi yok (ADR-280 Alternatifler, V2).
- Bağlantıya kişi adı, e-posta ya da kullanıcı kimliği konmaz (URL'de kişisel veri yok, V3).
- `pt` değeri bu repoya yazılmaz; kampanya listesi ve sonuçları repo dışında (`.icerik/`, repo public).

Kaynaklar: Apple, App Store Connect Help › [Campaign links](https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/);
App Store Connect Help › [Configure multiple product page versions](https://developer.apple.com/help/app-store-connect/create-custom-product-pages/configure-multiple-product-page-versions)
(16 Ara 2026'da okundu).

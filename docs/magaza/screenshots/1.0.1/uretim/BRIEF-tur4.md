# Görsel görevi: App Store ekran görüntüleri, 4. tur (son set): 7 kare × 3 yerel

## Hedef ve bitti ölçütü
`out/tr/01…07.png`, `out/en-us/01…07.png`, `out/en-gb/01…07.png` (her biri 1320×2868) ve `onizleme.jpg` (21 kare, üç satır: en-us, en-gb, tr).
`render3.py`'yi temel alıp `render4.py` yaz. Önceki tur `onizleme.jpg`; iki bağımsız inceleme `INCELEME-codex.md`, `INCELEME-agy.md` (oku, gerekçeler orada);
rakiplerin ilk 5 karesi `rakip/half1.jpg`, `rakip/half2.jpg`. Ham ekranlar `raw/<yerel>/` (gerçek uygulama, simülatör; değiştirilmez).

## Kararlar (Opus sentezi; uygula)
1. **Telefon büyük:** genişliğin %80'i, alttan taşar (kare alt kenarında kesilir). Telefon kesimi öyle seçilir ki **"Message the coach / Koça mesaj yaz" ve
   "Ask about this call / Bu kararı sor" kadrajda görünmez** (koç üretimde kapalı; Apple 2.3.1/2.3.3). Bunun için telefonun görünen kısmını
   kırp ya da ekranın ilgili bölgesini seç; hiçbir ekran öğesini silme, boyama, üstüne çizme.
2. **Büyütülen parça** aynı ekrandan, telefonun kenarına hafif açıyla biner (Hevy/MyFitnessPal gibi); aynı şey iki kez okunacak kadar büyük kopya olmaz.
3. **El yazısı mercan not** (2. turun fontu) yalnız ekrandakine **yeni bilgi katıyorsa**, karede en çok bir; tekrar eden notu koyma.
4. **Başlık** iki satır, cümle düzeni, serif, tek sözcük petrol; üst etiket yalnız 1. karede.
5. Kâğıt zemin `#F7F5F0` korunur; koyu set ekranı 2. karede ritim kırar.

## Sıra (dosya adları raw/<yerel>/ içinde)
| # | Ekran | EN başlık (petrol) | TR başlık (petrol) | Büyütülen | Not (yalnız yeni bilgi) |
|---|---|---|---|---|---|
| 1 | `01-call-detail.png` | üst etiket "Next Call · training & nutrition"; "Not more data." / "A weekly decision." (decision) | üst etiket "Next Call · antrenman ve beslenme"; "Daha çok veri değil." / "Haftalık bir karar." (karar) | What changes 2,050 → 1,800 kcal + altındaki Why'ın ilk satırı tek kart | yok |
| 2 | `02b-set-after.png` (yoksa 02a) | "Your next set," / "already decided" (decided) | "Sıradaki setin" / "çoktan belli" (belli) | "Same as last time. One more rep is the next step." satırı | yok ya da "from your last session" / "son antrenmanından" |
| 3 | `03-food.png` | "Today's food," / "in one glance" (glance) | "Bugünün yemeği," / "tek bakışta" (bakışta) | kalan kcal + makro çubukları | "a range, never one made-up number" / "aralık, uydurma tek sayı değil" yalnız ekranda aralık görünüyorsa; yoksa not yok |
| 4 | en: `04-meal-sheet.png`, tr: `04-search.png` | "Log a meal" / "in one tap" (tap) | "Türk yemekleri," / "ev ölçüleri" (ev ölçüleri) | en: "Same as yesterday's dinner" satırı; tr: iki çorba sonucu porsiyon/kâse ile | yok |
| 5 | `05-nochange.png` | "Sometimes the plan" / "stays as it is" (stays) | "Bazen plan" / "olduğu gibi kalır" (kalır) | "Keep going / Devam et" + kanıt satırı | yok |
| 6 | `06-progress-strength.png` | "Watch every lift" / "climb" (climb) | "Her hareketin" / "yükselişini gör" (yükselişini) | grafik + en iyi set | "move by move" / "hareket hareket" |
| 7 | `07-this-week.png` | "One call a week," / "from what you log" (call) | "Haftada bir karar," / "kaydettiklerinden" (karar) | tartı sayacı "1 of 4" satırı | "how many weigh-ins it still needs" / "kaç tartı daha gerekli" |

en-us ve en-gb aynı başlıkları kullanır (ham ekranlar farklı: lb/kg).

## Yasaklar
Commit, push, gh, ağdan paket kurma yok (sayfa içinde font CDN serbest). Bu klasör dışına yazma. Ham ekranda olmayan sayı/özellik yazma.
Koç, AI, "personal", "guarantee", büyük harf yazı, kişi adı yok.

## Son mesaj
Dosya listesi, her kareye bir satır: koç girişinin kadraj dışında kaldığını nasıl sağladın; emin olmadığın yer.

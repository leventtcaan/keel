# ADR-274 · ADR-260 incelemesinin P2'leri: ilk haftanın sesli satırı, paywall'ın yönetim bağlantısı, sürenin yuvarlanması

- **Durum:** KABUL (teknik/metin; 1.0.2 açıkları, ADR-260 "Açık kalan" #5, sahibin tam yetkisi)
- **Kart:** K-1474 · **Sürüm:** 1.0.2 · **İlgili:** ADR-260 #1, #5, #8 ve #10, ADR-077 #4 (ilk haftanın kararı), ADR-272 #5

## Bağlam
Codex, ADR-260'ın altı PR'ını incelerken üç P2'yi açık bıraktı (o gece alınmadı):
1. İlk haftanın "Training days 3 → 4" satırı ekran okuyucuda onaydan önce "was 3, now 4" diye okunuyor: "Sounds right"a basılmadan
   hiçbir şey değişmedi, "now 4" yanlış.
2. Paywall'ın abone hâlinde App Store yönetimi açılamazsa not yok; dönüşte abonelik yeniden okunmuyor (Ayarlar okuyor).
3. Bu hafta'nın kilo süresi haftaya yuvarlanıyor: 11 gün "2 weeks" oluyor.

## Karar · üç P2
1. **Öneri öneri gibi okunur:** ilk haftanın değişen satırları (gün sayısı, taşınan seans) "{what}: {from} now, {to} if you go ahead"
   (TR "{what}: şu an {from}, onaylarsan {to}"). Gün henüz yoksa (sunucu önermedi): "{what}: {from} now. Pick its day under Change it",
   çünkü "Sounds right" gün bekler. Normal kararın satırları ("was … now …") aynen: onlar uygulanmış kararın satırı.
2. **Paywall'ın yönetim bağlantısı:** ADR-272 #5'te (#1172) kapandı: açılamazsa Ayarlar'ın satırı + rapor; dönüşte sınırlı yeniden bakış.
3. **Süre yukarı yuvarlanmaz:** tam hafta ise hafta ("2 weeks", "12 weeks"); dört haftanın altında değilse gün ("11 days", "10 days"); dört
   haftadan uzunsa sürdüğü tam haftalar, aşağı yuvarlanmış ("86 days" → "12 weeks"). Süre değişimin sürdüğünden uzun söylenmez. Dört hafta
   eşiği parametre: `progress.json › change_span_days_below` (K2).

## Codex incelemesinden (#1174)
Doğrulandı ve uygulandı: (P2) gün önerilmediğinde "Pick a day if you go ahead" onaydan sonra seçiliyormuş gibi okunuyordu → "Change it"i
gösteren ayrı cümle; (P3) 28 gün eşiği koda gömülüydü → parametre.

## Neden bu, diğerleri değil
| Seçenek | Neden değil |
|---|---|
| Hep gün ("84 days") | Uzun pencerede okunmaz; grafiğin penceresi zaten tam hafta |
| En yakın haftaya yuvarla (eski) | 11 günü 2 hafta der: değişim olduğundan yavaş görünür |
| "about 2 weeks" | Kelime bütçesi; kısa sürede günü söylemek hem kısa hem doğru |

## Doğrulama
`call-week1.test.tsx` (öneri cümlesi, "was … now" yok; taşınan seanslar da), `today-numbers.test.tsx` (11 gün, 14 gün, 7 gün, 10 gün, 86 gün,
30 gün; ekranda "-0.3 kg, 11 days"), `copy-budget.test.ts`. Simülatör karesi gerekmez (ekran okuyucu ve süre metni testle kanıtlanır);
`1.0.2/aciklar/5-p2/` altında süre satırının karesi.

## K1 notu (toplu onay, 3 Ara)
`call-week1.test.tsx`: "was 3, now 4", "was Wed, now Thu", "was Fri, now Sun/Sat" beklentileri öneri cümlesine çevrildi; eski cümlenin olmadığı
da bakılıyor. Daha sıkı, gevşeyen yok.

# ADR-098 · Dört sekme, "+" yok; toplanan her sinyal ya karara bağlanır ya toplanmaz (Evre 10)
- **Durum:** KABUL (Levent, 29 Kas 2026: "A · 4 sekme, + yok", "Bel ölçüsü, isteğe bağlı", "Hepsi 1.0.1", "Okumayı bırak")
- **Tarih:** 2026-11-29 · **Karar veren:** Levent (öneren: agent; dış göz: Codex gpt-6.2-sol, agy Gemini 4; denetim `plan/evre-10-iskelet.md`)

## Bağlam
Levent'in sorusu: aynı akışa "+", alt bar ve kartlardan giriliyor; kaydedilen veri nereye gidiyor? Denetim (envanter koddan, iki dış göz ayrı ayrı,
Opus kodda doğruladı) şunu buldu: yemek sekmeden indirilince beş kapıdan geri sızdı, `/meal`'a 11+ yol var; "+" kalanların kutusu oldu ve
"+ → Workout" bugünün seansını ana ekrandan farklı kuralla seçiyor. Uyku ve aktif enerji okunuyor ama karara girmiyor, izin metni girdiğini söylüyor
(App Review 5.1.1, V3). Kadında kalori düşürme kararı için gereken yağ tahmininin iki kaynağı (bel, görünüm) hiçbir ekrandan gönderilmiyor: yağ
yakan kadın kalori adımı hiç almıyor (1.0'da da). Kardiyo kaydı yalnız bir tik; koçun hafta arası soruları hiçbir ekrana bağlı değil.

## Karar
1. **Alt bar: Bu hafta · Antrenman · Yemek · Gelişim.** ADR-069 #4'ün 3 sekme + "+" iskeleti YERİNİ ALDI; ADR-086'nın `food` sayfası Yemek sekmesi olur.
2. **Yüzen "+" kalkar.** Önce her eylemin kendi görünür kapısı yerleşir: tartı ve "hayat araya girdi" Bu hafta'da, kardiyo Antrenman'da, öğün Yemek'te;
   bir eylemin tek bir seçicisi olur (bugünün seansı tek kuralla).
3. **Bu hafta yalnız haftanın kararına ve bugüne döner:** karar, hafta yolu, koç satırı, kompakt "bugün" (yemek/protein, adım, tartı, antrenman başla).
4. **Veri dürüstlüğü:** toplanan her sinyal ya karara bağlanır ya toplanmaz, metin ne okunduğunu doğru söyler.
   - **Bel ölçüsü** onboarding'de ve haftalık check-in'de isteğe bağlı (sayısı gösterilmez, U4); motor okur, kadında kalori adımı açılır. Görünüm seçimi yok.
   - **Uyku ve aktif enerji** Apple Health'ten okunmaz; izin, rıza ve veri envanteri metinleri düzelir. Kaynaklı bir kuralla ileride geri gelebilir (yeni ADR).
   - **Kardiyo** Antrenman'da "Plan / Yapıldı" tek akış; kayıttan sonra nereye gittiği söylenir. Karara bağlanması ayrı, kaynaklı kural işi (U14).
   - **Adım:** Apple Health yoksa telefonun kendi sayacı (Hareket ve Fitness izni) [kurulu Expo sürümünde doğrulanacak, K6]; kutu uygulama içi yürüyüş
     sayfasını açar; hedef ve ölçüm ayrı yazılır.
   - **Yenen kalori** gösterilir; metin kalori kararının tartı eğiliminden geldiğini söyler.
   - **Koçun hafta arası soruları** Bu hafta'da tek sakin satır olarak bağlanır.
   - **Emekli ekranlar** silinir, kırık bağlar (koç "See the data" → `/why`, karar "Walk" → ana ekran) düzelir.
5. **Günlük döngü (seri yasağı U7 içinde):** tartı sayacı her hafta "karar için n/m tartı" (sıfırlanmaz, kırmızı yok); "değişiklik yok" haftasında motorun
   kanıt özeti; öğrenilmiş öğün saatinde doğrudan öğüne açılan hatırlatma. Widget ve Live Activity (#765) ayrı kartlar.
6. **Hepsi 1.0.1'e girer**; mağaza görselleri ve metni son iskeletle bir kez çekilir.

## Neden
Yemek günde birkaç kez kullanılan çekirdek iştir; sekmeden indirilmesi kapıların çoğalmasıyla sonuçlandı (MyFitnessPal'in 2026 yeniden tasarımında
günlüğü gizlemesinin bedeli, `ia-denetim/02-pazar.md`). Apple'ın sekme kılavuzu kalıcı bölümleri sekmede ister; "+" yüzen bir iOS dışı desendir ve
içeriği örter. Toplanıp kullanılmayan sağlık verisi hem güveni hem App Review'u riske atar; ürünün tezi "veriyi gösteren değil kararı veren" olduğu için
okunmayan veriyi toplamak tezin tersidir.

## Seçilmeyenler
| Seçenek | Neden değil |
|---|---|
| B · 3 sekme, sade "+" | Öğün ikinci katmanda kalır, Bu hafta kalabalık kalır |
| C · Gelişim dağıtılır | Yüksek yeniden yazım, ADR-096'nın ücretli derinliği dağılır |
| Bel + görünüm seçimi | Görünüm daha belirsiz tahmin, ekran yükü |
| Uyku/enerjiyi şimdi kurala bağlamak | Kaynak araştırması + kural + test 1.0.1'i uzatır; önce dürüstlük |

## Sonuçlar
ADR-069 #4 ve ADR-086 #2 (food sekme değil) YERİNİ ALDI. Kartlar K-1271…K-1279. 1.0.1 derlemesi bu kartlar bitince alınır.

## Ek 1 · "Tartıldı" düğmesi kalkar; miktarın kesinliği kullanıcının yaptığından gelir (30 Kas 2026, KABUL: Levent, "Evet, kaldır")
**Bağlam.** Yemek eklemede gram ya da ons biriminde bir "Weighed / Tartıldı" anahtarı vardı. Açılınca miktar payı ±%50'den (göz kararı,
`amount_error_estimated_ratio`) ±%5'e (`amount_error_weighed_ratio`) iniyor ve "kaç gram?" sorusu o kalemde susuyordu (`FoodRanges.question`).
Tek sayıyı ve kararı değiştirmiyordu (aralık tek sayının etrafında, ADR-090 Ek 8; protein orta noktayı okur; kalori tartı eğiliminden).
Levent sordu: 60 g'ı zaten ben yazıyorsam neden ayrıca "tarttım" diyeyim? Simülatörde 60 g yazılıyken altında "Kaç gramdı?" duruyordu.
**Karar.** Anahtar kalkar. Kullanıcı miktarı g ya da oz biriminde kendisi girer ya da değiştirirse kalem tartılmış sayılır (WEIGHED). Porsiyon
adı (su bardağı, 1 cup, 1 large) kendi ölçüsüdür (MEASURED, ±%25). Yiyecek gelirken dolan miktar, birim değişince hesaplanan gram, boş alan,
fotoğraf ve koç tahmini tartılmış sayılmaz (ESTIMATED). Kural tek yerde: `apps/mobile/src/food/draft.ts › withChange`. Sunucu ve sözleşme aynen.
**Neden.** Birim seçimi kesinliği zaten söylüyor; aynı bilgiyi ikinci kez sormak kullanıcıyı kendi verisinden şüphe ettirir ve karara bir şey
katmaz (bu ADR'nin #4'ü). Gram sorusu yalnız porsiyonla ya da dolu varsayılanla girilmiş kalemlerde kalır; orada cevabı olan bir sorudur.
**Seçilmeyen.** Anahtar + açıklama satırı (#903'ün ilk hâli): anlamı söyler ama gereksiz adımı bırakır. Gram ±%25: gram yazanı kaşıkla ölçenle bir
tutar. **Kart:** K-1324 (#902).

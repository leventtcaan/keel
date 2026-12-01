# ADR-240 · Hareketler arası dinlenme sayfanın ana öğesi; form sorusu tek dokunuşluk satır

- **Durum:** KABUL (agent, Levent'in 1.0.2 tam yetkisiyle; arayüz kararı, bulgu Levent'in salonda kendi kullanımından)
- **Kart:** K-1440 · **Sürüm:** 1.0.2 · **Değiştirir:** ADR-170 §1.3 (Next'in üstünde tek satır), ADR-094 Ek 2 › Uygulama #5 (kartta iki seçenekli form sorusu)

## Sorun
Levent 1.0.2'yi salonda kullandı: hareketin son setinden sonra dinlenme "bir saniye görünüyor, hemen 'form nasıldı' geliyor". Gerçekte
dinlenme ölmemişti: ADR-170 onu dock'ta Next'in üstüne tek satır koymuştu, ekranı ise biten hareketin kartı (setleri, analiz satırı, büyük
"How was your form? Clean / Not clean" kutusu, Up next) kaplıyordu. Salonda (kulakta müzik, telefon sehpada, eller terli) göz kartın ortasına
düşer; altta küçük bir sayaç okunmaz. Setler arası dinlenme ise tam ekran kadran: aynı dinlenme iki ayrı ağırlıkta görünüyordu.

## Motor form cevabını okuyor mu?
Evet. `NextTargets` her hareket için `techniqueClean` alır; `Progression` (G6 K-31, `technique_gate_required`) form temiz değilse sonraki
seansta ağırlığı ve tekrarı sabit tutar. Varsayılan temizdir; yalnız "temiz değildi" cevabı bir şey değiştirir. Soruyu kaldırmak kişinin
"bu hafta formum bozuldu, artırma" deme yolunu kaldırır (Codex incelemesi de aynı sonuca vardı). Ama iki seçenekli bir soru gerekmez.

## Karar
1. **Hareketler arası dinlenme sayfanın ana öğesidir:** hareket şeridi, setler arasıyla aynı kadran (başlığı "Rest before Leg extension",
   bant, -15/+15, basılı tutunca ±15 sayfası, ekran okuyucu kaydırır), Up next (Taken? ile), sıradaki hareketin ilk seti
   ("Set 1 · 40 kg × 12"; tek taraflıda taraf, ağırlık bilinmiyorsa yalnız tekrar), biten hareketin analiz satırı ve form satırı. Dock'ta
   Next aynı: dinlenmeyi bitirir, süre sonraki hareketin ilk setine yazılır (ADR-170 §1.5 değişmez).
2. **Form sorusu tek satır:** "Form wasn't clean" ve yanında boş bir kutu (checkbox rolü). Bir dokunuş işaretler, ikincisi kaldırır. Soru
   başlığı yok, hiçbir şey cevabı beklemez. Aynı satır, dinlenme olmayan yerde (günün son hareketi) biten kartta durur. Seans sonu
   sorusu (bitmeden bırakılan hareketler) değişmez.
3. **Setleri düzeltmek:** dinlenme sırasında biten hareketin noktasına dokunmak o hareketin kartını açar; dinlenme o zaman eskisi gibi
   Next'in üstünde satır olarak sayar. Yeni dinlenme yine sayfayı alır.
4. Süpersette tur içi dinlenme yok (değişmedi); duraklatma dinlenmeyi bitirir; kardiyo adımında yok. Live Activity aynı `rest` durumunu okur.

## Sonuç
- Dinlenme her iki yerde de aynı görünür; kişi göz ucuyla saati ve sıradaki işi okur.
- Seansın kişiye sorduğu her hareket sonu sorusu kalktı; form geri bildirimi tek dokunuşla duruyor.
- K1 (ADR'den, gevşetmeyen): form sorusu testleri checkbox'a; analiz yardımcısı `rest-between`'i de bekler; set silme testi önce noktaya
  dokunur; Taken? kapanınca biten hareketin dinlenme sayfası beklenir.

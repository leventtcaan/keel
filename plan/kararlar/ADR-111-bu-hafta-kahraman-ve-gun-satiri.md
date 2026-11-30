# ADR-111 · Bu hafta: karar kartı kahraman, gündelik eylemler karo; haftanın günleri tek satır
- **Durum:** KABUL (agent; Levent'in 30 Kas şikâyetleri üzerine, gece verdiği tam yetkiyle, 1.0.1 derleme 14)
- **Tarih:** 2026-11-30 · **Karar veren:** agent (Levent'in yetkisiyle)

## Bağlam
Levent TestFlight'ta: (1) Bu hafta'nın dibindeki iki zayıf metin bağlantısı ("Log a weigh-in", "Life got in the way?"); (2) "This week's call"
kartı etkisiz, oysa uygulamanın adı ondan geliyor; (3) gün çipleri güçsüz ve "Sun" ikinci satıra düşüyor. Kart sayfanın kâğıdında duruyordu
(`decisionBackground` = sayfa), etiket ilk ekran kelime bütçesi için çıkarılmıştı (ADR-069 #4). Rakip kalıpları (agy; paylaşılan not klasörü
`bu-hafta/`): tek baskın kahraman, gerekçe bir dokunuş ötede, ikincil kayıtlar ayrı bir eylem noktasında.

## Karar
1. **Kahraman:** `DecisionBlock hero`: seçimin yumuşak petrolü (`accentSoft`) + ince petrol halka, "This week's call" etiketi geri, başlık
   36 pt serif (`type.decisionHero`). Düz petrol dolgu değil: o, ekranın tek birincil düğmesinin rengi (ADR-094 §1). İlk ekran bütçesi 78 → 81.
2. **Eylemler:** dipte iki karo yan yana (`ActionTile`: ikon + kelime, liste satırı yüksekliği, yüzey zemini); büyük yazıda alt alta, sayfadan
   taşmadan. Aynı kelimeler, aynı kapılar.
3. **Haftanın günleri (`WeekdayRow`):** tek satırda yedi eşit hücre, 44 pt; seçili = yumuşak petrol + 2 pt halka + kalın etiket + nokta (yalnız
   renk değil); başka günün aldığı gün soluk ve seçilemez; büyük yazıda (fontScale ≥ 1,35) tek harf (Bu hafta şeridinin harfi), ekran okuyucu
   tam gün adını söyler. Program düzenleyici ve kontrol günü seçici bunu kullanır.
4. Bugünün kartındaki hareket satırı büyük yazıda hedefi adın altına indirir (ad harf harf ezilmez).

## Elenenler
- Düz petrol seçim ya da kahraman: ekranda iki birincil olur (ADR-094 §1).
- "+" eylem merkezi (MacroFactor, WHOOP, Oura deseni): ADR-098 "+"ı kaldırdı.
- Eylemleri kahramanın içine almak: karar kartı kalabalıklaşır; tartı sayacı zaten kartta.
- Büyük yazıda iki satır ızgara ya da dikey liste: tek satır istendi; tek harf tek satırı korur.
- `adjustsFontSizeToFit` ile küçültmek: erişilebilirlik kuralı yasaklıyor (metin büyür ve sarar, kesilmez).

## Sonuçlar
Kahraman ilk bakışta okunur; dipteki eylemler görünür kapı olur. K1: `this-week-screen` "etiket yok" beklentisi "etiket var" oldu;
`copy-budget` home 81 (prototipte de). Kartlar K-1313 (gün satırı), K-1314 (kahraman + eylemler). Kareler (EN/TR, açık/koyu, normal/en
büyük yazı) paylaşılan not klasöründe `bu-hafta/`.

## Geri dönmenin maliyeti
Düşük: görünüm değişikliği; motor ve sözleşme aynen.

# ADR-244 · Sadelik denetimi: kişiden istenen her giriş ve soru, kalanların gerekçesi

- **Durum:** KABUL (agent, Levent'in 1.0.2 tam yetkisiyle; arayüz kararı)
- **Kart:** K-1445 · **Sürüm:** 1.0.2 · **İlgili:** ADR-240..243 (bu turun salon düzeltmeleri)

## Ölçüt (Levent)
Kişi günde 1-1,5 saat antrenmanda ve öğün anlarında uğrar: az metin, az soru, telefonu açmadan iş görsün. Hedef: **seans sırasında hiç yazı
yazdırmamak, yemek kaydında en fazla bir arama.**

## Envanter ve karar (1 Ara, kod taraması + simülatör)
| Akış | Ne soruluyor | Karar |
|---|---|---|
| Seans · set | ağırlık, tekrar (stepper, dolu gelir) | kalır: kaydın kendisi, yazı yok |
| Seans · set | "Reps left in the tank" 0/1/2+ (isteğe bağlı, seçili gelmez) | kalır: motor RIR'i okur, boşsa planlanan RIR (NextTargets); tek dokunuş, beklemez |
| Seans · set notu | serbest metin | kalır: yalnız More › Add a note, varsayılan kapalı |
| Seans · hareket sonu | form | ADR-240: tek satır "Form wasn't clean" |
| Seans · bitiş | hareket başına Clean/Not clean chip'leri + **varsayılan açık serbest metin notu** | **değişti:** hareket başına aynı tek satır; not "Add a note" bağlantısının arkasında |
| Seans · hareket ekleme | arama (serbest metin), kendi hareketin adı | kalır: adla bulmak aramanın kendisi; ad aramadan dolu gelir |
| Kardiyo | tür, dakika, konuşma testi | ADR-242: seçili gelir, Change'in arkasında; tek düğme Start |
| Yemek | öğün (saatten dolu), arama | kalır: geçmiş/favori/son yiyecekler tek dokunuş, listede yoksa yiyecek başına tek arama; porsiyon dolu gelir |
| Check-in | sunucunun soruları (seçim, 1-10), isteğe bağlı bel | kalır: motorun okuduğu haftalık girdi; bel isteğe bağlı |
| Tartı | kilo (son tartıdan dolu) | kalır |
| Onboarding | yeni kişide 7 ekran, ~9-10 zorunlu cevap | kalır: hedef, deneyim, gün, rıza, boy/yaş/cinsiyet (BMR), aktivite motorun girdisi; kilo yalnız rızayla, bel isteğe bağlı |

## Sonuç
- Seans boyunca hiçbir alan yazı istemiyor; serbest metin yalnız kişi isterse (not, yeni hareket adı).
- Yemek kaydı yiyecek başına en fazla bir arama; çoğu öğün sıfır.
- K1 (ADR'den, gevşetmeyen): bitiş formunun testleri tek satıra ve "Add a note" dokunuşuna.

# ADR-200 · Kardiyo: ihtiyaca göre, kişinin seçtiği türle, antrenmanın son hareketi olarak tek akış
- **Durum:** KABUL (agent, Levent'in 1.0.2 tam yetkisiyle, 2026-11-30)
- **Tarih:** 2026-11-30 · **Karar veren:** agent (ORTAK.md: "tam yetki"; ürün kapsamı Levent'in bulgusundan)
- **Genişlettiği:** ADR-074 (reçete, kalori yalnız saatten), ADR-098 #4 (Antrenman'da tek akış). İkisinin geri kalanı aynen sürer.

## Bağlam
Levent 1.0.1'de kardiyoyu "vasat" buldu (30 Kas): tempo yazısının yanındaki "You can talk, in short sentences" kayıyor; kardiyo antrenmanın
içinden bir şey gibi değil; değiştirilebildiği anlaşılmıyor; bisiklet, kürek, yürüyüş, merdiven, dışarıda yürüyüş ve hiç istemeyen kişi
düşünülmemiş; eğim ya da hız girişi kötü fikir (makineden makineye değişir). Ürün tezi: kişinin ihtiyacına göre şekil alan, gelişimiyle
şekil almayı sürdüren, tercihine göre esneyen yapı; kardiyo çoğu kişide atlanıyor, ihtiyaç yoksa olmaması mantıklı olabilir.

Bugün: Antrenman'da yalnız planlı günde "Cardio, easy · 30 min · Done" tek tik (K-1274); planlı olmayan günde kardiyo kaydının hiçbir kapısı
yok ("+" kalktı, ADR-098 #2); seans sonu sabit "Bike, incline walk or cross-trainer"; tür ve zorluk kaydedilmiyor; kapatmak Ayarlar ›
Program › Cardio'nun içinde.

Araştırma: `arastirma/ham/kardiyo-2026-11-30.md` (Antigravity, agent doğruladı) ve G2 K-30..K-46.

## Karar sürücüleri
- U1, U14: dozu motor verir, kuralı kaynaklı; LLM ve telefon kural işletmez.
- U7: "Not today" telafi doğurmaz, kaçan seans nötr.
- K2: eşik ve metin parametre/metin dosyasında.
- Levent'in ölçütü: kullanıcıdan her şeyi bekleme, onun yerine düşün; gerçek hayat (salon, dışarısı, yorgunluk, hiç istememek).

## Karar
1. **Kimde, ne kadar (motor).** ADR-074 #1 aynen: yağ kaybında antrenman günü sayısı kadar seans (3-5) × 30 dk ağırlıktan sonra
   (G2 K-32, K-31, K-35), eksik seans off güne çok düşük tempo (K-36); çok aktif işte varsayılan yok (K-46). Literatür aynı yönde:
   kısıtlamaya eklenen aktivite toplam kaybı artırır (Donnelly 2009), telafi yeme ile yer (Thomas 2012, K-30).
   **Yeni, kas kazanımında adım yeterse kardiyo yok:** son `cardio_build_steps_window_days` günde en az `cardio_build_steps_min_days`
   adım günü varsa ve ortalama `cardio_build_steps_enough` (7.000) ve üstündeyse varsayılan reçete yoktur; Antrenman ve Ayarlar "Your steps
   cover it" der (G2 K-42: "bulk'ta adım 5.000-7.000'in altındaysa haftada 2-3 gün kardiyo eklenir"; 7.000 bandın üstü). Adım verisi yoksa
   ya da az ise 2 × 20 (ADR-074) sürer. Yağ kaybında adım muafiyeti yok: K-42'nin 10.000 istisnası "yağ oranından memnunsan" koşulludur.
2. **Kişi kapatır, açar, değiştirir.** Kapatmak her yerde bir dokunuş: onboarding plan ekranında "Not for me", Antrenman'da kardiyo sayfasında
   "Turn off cardio", Ayarlar › Cardio anahtarı. Kapalıyken metin ne olduğunu söyler: haftanın kararı tartı eğilimini okumaya devam eder,
   adım sayılır. Açmak koçun varsayılanına döner (ADR-074 Ek 1, DELETE). Gün, süre ve yer Ayarlar › Cardio'da (ADR-074 #4).
3. **Tür kişinin, motor türe karışmaz.** Türler: Bike, Walk, Walk outside, Rower, Stairs, Cross-trainer, Other (`CardioKind`). Eğim, hız,
   seviye sorulmaz: makineye göre değişir, tempoyu konuşma testi taşır (#4). Tür kayıtla gelir; ayar olarak ayrıca sorulmaz: sunucu en son
   kaydedilen türü `lastKind` olarak verir ve sıradaki seans onunla başlar (bisiklet süren kişiye bir dahakine bisiklet). Hiç tür yoksa
   satır "Easy cardio" der. Literatür türler arasında yalnız koşu ile bisikleti karşılaştırır (koşu hipertrofiden çalar, bisiklet çalmaz:
   Wilson 2012, Lundberg 2022); koşu ayrı bir tür olarak önerilmez, "Other" kaydeder (K-34 hız yok).
4. **Zorluk konuşma testiyle kaydedilir.** Üç seçenek: Full sentences (kolaydı), Short sentences (tempo bu), A few words (zordu)
   (`CardioEffort`; G2 K-33; konuşma testi ventilatuar eşiği izler, Persinger 2004). İsteğe bağlı, Done'dan önce tek dokunuş. Seçilen
   kayda girer; doz ya da karar değişmez. Seçimin ardından tek satır: zordu ise "a little slower next time", kolaydı ise "a little brisker"
   (K-33: 150-160'a çıkana "daha yavaş"). Nabız, kalori yazılmaz (ADR-074 #5).
5. **Haftalık kararda nereye girdiği söylenir.** Kayıttan sonra: "2 of 3 this week. The call reads your weight trend; cardio isn't added to
   your food." Doğrusu bu: kalori kararı tartı eğiliminden gelir ve kardiyonun etkisi o eğilimdedir; kardiyo kalorisi bütçeye eklenmez
   (K-30; MacroFactor aynı yolu izler: harcama yenen ve tartı eğiliminden, egzersiz kalorisi eklenmez). Haftalık tutarlılık ağırlık
   seanslarıyla sayılır (ADR-074 #6).
6. **Tek akış, antrenmanın son hareketi (görsel yön B, `prototip/gorsel-yon/kardiyo/`).** Antrenman kartında kardiyo hareket listesinin
   son satırıdır: türün ikonu, "Bike · 30 min", "Done" tek dokunuş (planın süresi, son tür) ve "Change". Change bir sayfa açar (yön A'nın
   sayfası): tür hapları, süre adımlayıcısı, konuşma testi, "Save cardio", altta "Turn off cardio". Planlı olmayan günde (ya da off günde)
   aynı yerde sakin "Did some cardio? Log it" satırı aynı sayfayı açar: dışarıda yürüyüş ya da ekstra bisiklet kaydedilir. Seansın son
   adımı aynı bileşenin tam ekran hâlidir: başlık tür, süre, "Pace · talk test" satırı tek satırda kaymadan, konuşma testi seçenekleri,
   Done / Not today / Finish. Kardiyo kapalıysa hiçbir yerde satır yoktur.
7. **Onboarding önerisi.** Plan ekranındaki Cardio satırı reçeteyi söyler ("3 × 30 min, after your weights") ve "Not for me" ile kapatılır;
   kas kazanımında adım yeterse satır "Your steps cover it" der.

## Neden
Kanıt (Paluch 2022; Levine; Rosenbaum ve Leibel 2010) adımı diyetteki ilk ve en ucuz kaldıraç sayar; G2 K-42 aynı şeyi koç diliyle
söyler. Bu yüzden kardiyo, ihtiyaç kanıtlanmayan yerde (kas kazanımı + yeterli adım) sessizce düşer, ihtiyaç olan yerde (yağ kaybı) kalır.
Rakiplerin hiçbiri kardiyoyu adıma göre gerekli ya da gereksiz saymıyor, hiçbiri konuşma testini sormuyor: bu ürünün tezine uyan fark.
Tür ve zorluk birer dokunuş, ayar sayfası değil: kişinin yerine hatırlanır.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Eğim/hız/seviye alanları | Makineden makineye değişir; Levent reddetti; tempo konuşma testinde |
| Ayarlar'da sabit "favori tür" | Bir ayar daha; son tür aynı işi sormadan yapar |
| Kardiyoyu kalori bütçesine eklemek | K-30, ADR-074 #5 |
| Yağ kaybında 10.000 adımla kardiyoyu düşürmek | K-42 bu istisnayı "yağ oranından memnun" koşuluna bağlar |
| Yön A (ayrı satır + sayfa) | Kardiyo antrenmanın dışında kalır; Levent'in "bütünlük yok" bulgusu |
| Done'dan sonra "How did it feel?" (B'nin ilk hâli) | Kayıt gitmişken ikinci yazım; seçim Done'dan önce, isteğe bağlı |

## Sonuçlar
- Sözleşme: `CardioKind`, `CardioEffort`, `NewCardioSession.kind/effort`, `ProgramCardio.lastKind`; adım kuralı için `Program.cardioStepsCover` (ortalama; K-1403).
- Göç: `training.cardio_session.kind`, `effort` (boş olabilir).
- Olumsuz: kas kazanımında adım ortalaması eşiğin çevresinde gidip gelen kişide reçete hafta hafta görünüp kaybolabilir (pencere 14 gün
  bunu yumuşatır); kişinin kendi kardiyosu (USER) buna hiç girmez.

## Geri dönmenin maliyeti
Düşük: sütunlar boş olabilir; adım kuralı tek parametre bayrağıyla devre dışı bırakılabilir.

## Etkilenen
contracts, training (CardioStore, CardioController, ProgramController, CardioWeek), decision (adım okuması `RecentSteps` arayüzüyle),
engine (`CardioPrescription`), `data/parameters/cardio.yaml`, mobil (`CardioRow`, `CardioStep`, `CardioSheet`, onboarding plan, Ayarlar),
`data/copy/en.json`, `docs/yasal/veri-envanteri.json`. Kartlar K-1400..K-1403.

## Doğrulama
Backend: tür ve konuşma testi saklanır ve geri okunur, sözleşme dışı değer 400, `lastKind` en son tür; `CardioPrescription` tablo testi
(kas kazanımı × adım ortalaması × veri günü). Mobil: tek dokunuş Done tür ve süreyle kaydeder; sayfa tür/süre/konuşma testiyle kaydeder;
planlı olmayan günde kayıt kapısı var; kapalıyken satır yok; tempo satırı tek satır. Simülatör kareleri `1.0.2/kardiyo/`.

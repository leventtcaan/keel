# ADR-286 · Önce antrenman kaydı, yanında yemek; haftalık karar arkada
- **Durum:** KABUL (Levent, 28 Ara 2026: dört karara "Başla")
- **Tarih:** 2026-12-28 · **Karar veren:** Levent (ürün), agent (uygulama yolu)

## Bağlam
Uygulama haftalık kararın etrafında kuruldu. Yeni gelen kişi ilk tam kararı ancak haftalar sonra görüyor; ilk gün gördüğü ekran boş bir karar kartı.
Levent: "Biz çok kendimizce bir uygulama oluşturduk. Piyasa ne istiyorsa onu yapmamız lazım." Büyük uygulamaların akışı, 7.722 App Store yorumu ve kendi
envanterimiz incelendi. Kanıt, rakip ayrıntısı ve ekran ekran akış depo dışında (`donus/URUN.md`; repo public).

## Karar
1. **Ana iş antrenman kaydı, ikinci iş yemek kaydı.** Ana ekran bugünün iki kaydına götürür. Haftalık karar motoru kalır ve kararı yine yalnız o verir (U1);
   iki yerde görünür: sıradaki ağırlık ve haftada bir "weekly update". Bize özgü sözcükler (call, check-in, ledger, floor, signals) arayüzden çıkar.
2. **Abonelik teklifi plandan hemen sonra bir kez çıkar.** İlk andan kapatılabilir, ücretsiz olanlar üstünde yazar, deneme süresi aynı. ~~Uygulamada reklam yok.~~ *(29 Ara: değişti, Ek 1.)*
   Kayıt, barkod, programlar ve sıradaki ağırlık önerisi ücretsiz kalır.
3. **Fotoğrafla ve yazıyla yemek kaydı yalnız abonede** açılır: OpenAI'ı adıyla söyleyen açık onay (V2), küçültülmüş fotoğraf, sunucuda saklanmaz, kişi miktarları
   görüp onaylamadan kayıt yok. Ücretsiz üyede model çağrısı yok. **Açma şartı:** 30 tartılmış öğünde deneme ve sonucunu Levent'in görmesi.
4. **Silinir, testleriyle birlikte:** koç sohbeti, Duvar ve Salon, yürüyüş ekranı, karar defteri ekranı, örnek karar, recap, kardiyo ekranı, hiç açılmayan
   onboarding ekranları, rehber örtüsü. Kullanıcının verisi silinmez; sunucu uçları mağazadaki eski sürümler çalıştığı sürece durur.
5. **Yemek tarafı ölçülmeden duyurulmaz.** 50 sık yiyecek araması ve 30 barkod: doğru yiyecek ilk 3 sonuçta en az 45/50; barkodda kalori etiketten en çok
   %10 sapmayla en az 24/30 [ürün eşiği].

## Değiştirdiği kararlar
| Karar | Ne değişir |
|---|---|
| ADR-072 #2 | Hesap plandan sonra istenir; rıza yine sağlık sorularından önce |
| ADR-075, ADR-094, ADR-098 #2 | Seans ekranı set tablosu; sekmeler Today, Workout, Food, Progress ve ayrı +; görsel dil yeniden seçilir |
| ADR-091 Ek 7 | Teklif ilk kilitli kararı beklemez |
| ADR-250 #2 | Yemekte ilk sayı kalori. Kararın yazılan kaloriyi okumadığı gerçeği değişmez ve metinde böyle söylenir |
| ADR-277, ADR-279 | Koç sohbeti kalkar; öğün okuma ayrı özellik olur |
| ADR-282, ADR-284 | Duvar ve Salon kalkar |
| ADR-101 #3 | *(29 Ara, Ek 1)* Ücretsiz üyeye tek reklam; AdMob taslağı (#1253, ADR-283) sürer |

## Alternatifler
| Alternatif | Neden değil |
|---|---|
| Foto-kalori uygulaması | En kalabalık ve reklam bütçesi isteyen alan; doğrulukta ve veride yarışamayız |
| İki işi eşit göstermek | İki alanda da ikinci olma riski; ilk ekran tek iş söylemeli |
| Yalnız mevcut ekranları düzeltmek | İlk günün boşluğu kalır |

## Sonuçlar
- Olumlu: ilk dakikada iş gören bir uygulama; mağaza adı ile ekran aynı şeyi söyler; ekran sayısı yarıya iner.
- Olumsuz: güçlü ücretsiz rakiplerle doğrudan kıyaslanırız. Yemek zayıf kalırsa insanlar onu ayrı uygulamaya taşır (#5 bu yüzden var).
- Yanıldığımızı gösterecek ölçü yayından önce panoya yazılır; ilk günkü kayıtların çoğu yemekse sıra tersine çevrilir.

## Uygulama sırası
Görsel yön ve Levent'in seçimi → set tablosu → Today ve + → Food → onboarding, hesap, teklif → weekly update ve Progress → bitiş ve paylaşım → silme ve metin
taraması. Sürüm hepsi bitmeden çıkmaz. Sunucu işi ve yemek ölçümü görsel seçimi beklemez.

## Uygulama notu · kalan tekrar sorusu (K-1584, K-1585)
Ana (bileşik) harekette son iki sette sorulur; izolasyonda sorulmaz; ağırlığı henüz bulunmamış harekette bulunana kadar her sette sorulur. Tek taraflı
harekette iki taraf ayrı sayılır. Atlanabilir, atlanan cevap boş gider. Şıklar 0 · 1 · 2+ (`rir_choices`, G6 K-40). Yalnız son set sorulsaydı, tek tek
atlanan cevaplarda gerçek kuvvet düşüşü çoğu zaman görülmüyordu (`LastSetRirTests`).

## Uygulama notu 2 · Progress'in altı parçası (K-1589)
Sırasıyla: bu hafta, kilo, en çok yapılan üç hareket, haftalık kalori, fotoğraf, geçmiş güncellemeler. Kalori çubukları bu hafta dahil sekiz tam haftadır:
`GET /v1/days` tek okumada en çok 62 gün verir. Yemek yazılmayan gün ortalamaya girmez. Hedef çizgisi bugünün hedefidir ve ekranda böyle yazar.
Toplam ve ortalama yalnız gösterim içindir, karar okumaz (U1).

## Ek 1 · 29 Ara 2026: reklam geri, herkese 18+ onayı (Levent)
1. **Reklam:** ücretsiz üyeye reklam olacak; aynı AdMob hesabı sonraki uygulama ve oyunlarda da kullanılacak. Yeri ve sınırları taslak ADR-283'teki gibi:
   yalnız biten antrenmanın ekranının en altında tek banner; kayıt, dinlenme, yemek, onboarding ve teklif ekranında yok; abonede ve denemede yok.
   Hesap, uygulama kaydı ve reklam birimi açıldı; kimlikler depoya yazılmaz.
2. **Reklam şu şartlar tamamlanmadan açılmaz:** gizlilik metni, App Privacy ve yaş derecelendirmesi (Levent onayı) · izleme sorusunun cevabı (ADR-283 açık
   risk) · Avrupa onay mesajı · Ayarlar'da tercihi değiştirme satırı · reklam kütüphanesinin yaklaşık konum toplaması kapalı ve testli (konum izni olan
   uygulamada kendiliğinden topluyor).
3. **18+:** herkes sorulardan ve veri gönderiminden önce 18 yaşından büyük olduğunu kendisi onaylar. Doğum yılı 18 altı çıkarsa bugünkü kural geçerlidir.

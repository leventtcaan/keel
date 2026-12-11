# ADR-279 · Ücretsiz koç kural tabanlı: abone olmayan hiç modele ulaşmaz, koç motorun verisinden cümle kurar

- **Durum:** KABUL. Ürün kısmı (#1, #2, #5'in ilkesi) **ürün sahibi kararı**: Levent, 11 Ara 2026 ("pazarlamaya giriyoruz, sıfır para riski;
  ücretsiz kullanıcı hiç LLM'e ulaşmaz; koç motorun kendi çıktılarından iyi cümlelerle cevaplar, veriye dayalı, aptal değil; yeri gelince
  aboneliğe akıllıca götürür, dırdır ve karanlık kalıp yok; LLM sohbeti ve taslak kartlar yalnız abonede"). Teknik kısımlar (eşleştirici,
  sözleşme şekli, eski telefon, sayaç) agent (ADR-019).
- **Tarih:** 2026-12-11 · **Kartlar:** K-1504 (karar + sözleşme), K-1505 (sunucu), K-1506 (telefon)
- **Yerini aldığı:** ADR-092 #7'nin ve ADR-096 haritasının "ilk karara 3 model cevabı" kısmı, ADR-096 #3 ve Ek 2 (deneme sorusunun sayımı),
  ADR-277 #2'nin "+ 3 deneme sorusu" kısmı. ADR-092 Ek 2 #4'ün "haplar yalnız yazı kutusu kullanılırken, en çok 3" kuralı ücretsiz koçta
  geçerli değil (#4).
- **İlgili:** ADR-091 (kayıt bedava, karar ücretli), ADR-092 + Ek 1-2, ADR-096, ADR-254 #3 (satılan liste), ADR-277 + Ek 10 (sürüme bağlı
  açılış), ADR-094 (Sıcak defter), ADR-230 (olaylar)

## Bağlam
Koç 1.0.2 derleme 34'ten beri üretimde OpenAI ile açık (ADR-277 Ek 10). Abone olmayan hesap bugün AI onayıyla ilk tam kararı hakkında
ömür boyu 3 model sorusu sorabiliyor (`coach_free_trial_questions`, `TrialQuestions`, `subscription.coach_trial_use`), sonra 403
ENTITLEMENT_REQUIRED. Pazarlama başlıyor: ücretsiz kullanıcı sayısı abone sayısını çok aşacak, her ücretsiz model çağrısı para ve
OpenAI'ye giden sağlık türevi veri demek. Öte yandan model kapalıyken koç bugün yalnız üç hap ("Bu karar neden?", "Neden her sabah
tartılmalı?", "Bu nasıl işliyor?") ve haftanın notunu biliyor: ücretsiz kullanıcıya koç "boş" görünüyor.

Motorun zaten hesapladığı ve koçun açık okuyucularla okuduğu veriler (ADR-277 #4): kararın kendisi ve kuralları (`CallReader`), haftanın
sayımları (antrenman, protein günü, adım günü, tartı; yapılan / planlanan / kalan), bugünün yemek bütçesi (`FoodDay`: hedef, yenen, kalan
kcal ve protein), trend kilo ve haftalık farkı (`WeeklyWeight`), güçlenen kaldırış sayısı ve bugünün seansı (`TrainingReads`). Bunlar
modelsiz, kişiye özel, sayısı doğru cevaplar için yeterli.

## Karar
1. **Abone olmayan hiçbir koç mesajı modele gitmez (ürün sahibi).** `POST /v1/coach/messages` aboneliği her şeyden önce okur: yoksa
   cevap sunucunun kural tabanlı koçundan (`FreeCoach`) gelir; dil modeli, araç döngüsü, rıza kapısı ve harcama defteri hiç çağrılmaz,
   konuşma saklanmaz, OpenAI'ye hiçbir şey gitmez. Deneme soruları kalkar (`TrialQuestions`, `coach_free_trial_questions`; tablo eski
   satırların dışa aktarma/silme hakkı için kalır). LLM sohbeti, taslak kartlar, koç hafızası yalnız abonede (aynen).
2. **Konu eşleştirici (teknik, K2):** soru kapalı bir listeye yönlendirilir: `WHY_CALL` (bu karar neden), `THIS_WEEK` (bu hafta ne
   yapmalıyım), `WHAT_IF` (ya şunu yaparsam), `PROTEIN`, `STEPS`, `TRAINING` (antrenman yükü), `WEIGHT` (kilo eğilimi), `FOOD_LOGGING`
   (yemek kaydı yardımı), `PUSHBACK` (kararı değiştir/düşür isteği), `HEALTH`, `LOG` (yazıyla kayıt: "2 yumurta yedim") ve `UNKNOWN`.
   Kalıplar EN + TR veri dosyasında (`data/coach/free-topics.json`, `PatternList` biçimi: her kalıp örnekleri ve yakın kaçaklarıyla,
   sunucu kendi kendini sınar); dosyadaki sıra önceliktir. Önce bugünkü sağlık ve talimat sinyalleri (ADR-092 #2: sağlık → `HEALTH`,
   talimat → `PUSHBACK`). `LOG` yalnız soru işareti yokken (ADR-277 Ek 5'in kuralı). Hazır soru hapı konusunu istekle gönderir
   (`CoachQuestion.topic`): eşleştirici atlanır.
3. **Cevap motorun olgularından (U1, teknik):** her konu uygulamanın kendi cümleleri (`coach.free.*`, `decision.rule.*`,
   `coach.answer.*`, `lockedCall.line`), sayıları yalnız okuyuculardan; cümle sunucuda kurulmaz, anahtar + sayı gider, telefon kendi
   dilinde söyler (`CoachFreeAnswer.lines`). Sunucu her sayıyı aynı okumanın olgularıyla karşılaştırır (`CoachFacts`,
   `ReplyNumbers.Fact`): olgu olmayan sayı taşıyan satır düşer. Kilo satırı kg taşır, telefon kişinin birimiyle söyler. Veri yoksa
   uydurma yok: o satır yok, yerine ne zaman geleceği (U3). Kilitli karar: "hazır, abonelikle gelir" (ADR-091 Ek 1); güvenlik ve döngü
   kararları yalnız motorun cümlesiyle (`tellable`, U6, V4).
4. **Telefon (teknik + ürün sahibinin tarifi):** abonesiz koç ekranı yazı kutusunu ve konuların haplarını gösterir (hap sırası
   `free-topics.json` değil telefonun listesi, ilk sekiz konu); haplar açılışta görünür, yazı yazılırken çekilir (ADR-092 Ek 2 #4
   ücretsiz koçta değişti: konuları görmeyen kişi koçun ne bildiğini bilemez). Cevap bugünkü koç balonu gibi çizilir; "Bunu hatırla" yok.
5. **Abonelik teklifi (ürün sahibinin ilkesi, ayrıntı agent):** teklif kartı (`CoachFreeAnswer.offer`) yalnız şu anlarda: kural tabanlı
   koçun cevaplayamadığı soruda (`UNKNOWN`), modelin işi olan istekte (`LOG`, `WHAT_IF`), günün `coach_free_offer_after_answers`'ıncı
   (3) cevabında bir kez, günlük tavana gelince ve kilitli karar sorulunca. Kart ne kazanılacağını somut söyler ("'2 yumurta yedim'
   yaz, tek dokunuşla kaydet"), "Planları gör" paywall'u `source: COACH` ile açar (yalnız dokununca, ADR-057 D5). Sağlık cevabında ve
   kendiliğinden açılan teklif yok (ADR-096 #1). Sayaç gösterilmez.
6. **Günlük tavan (parametre):** `coach_free_answers_per_day` (20, `quota.yaml`), kişinin gününde (`Quota.Use.COACH_FREE_ANSWER`,
   V79 göçü). Tavanda cevap "bugünlük bu kadar, yarın" + teklif; hata değil.
7. **Eski telefon (teknik):** kural tabanlı cevabı yalnız `X-Keel-Features` içinde `free-coach` diyen telefon alır (`quota.yaml`
   `free_coach_feature_token`); diyemeyen (derleme ≤ bu sürüm) abonesiz hesap 403 ENTITLEMENT_REQUIRED alır ve kendi "abonelikle gelir"
   balonunu gösterir. Eski telefona da model yolu kapalı.
8. **Ayarlar › Koç:** AI onayı, hafıza ve konuşma yalnız aboneye. Abone olmayan, koçun abonelikle ne yaptığını görür ve planlara gider.
   Onay metni sürümlü olduğu için sözcükleri değişmez (3); okunurluğu değişir (paragraflar, gövde rengi, "İzin verildi" durumu).
9. **Ölçüm:** olay `PAYWALL_VIEWED` yeni kaynak `COACH` (ADR-230, `EventSource`); başka ölçüm yok.

## Neden
- Sıfır para riski ve sıfır veri dışa çıkışı ücretsiz katmanda mekanik olur: kod yolu modele hiç değmez, test bunu bütün konularda sınar.
- Kişiye özel ve sayısı doğru cevap motorun zaten bildiğinden gelir; model yalnız "kendi sözlerinle" ve "kaydı üstlenme" katmanını ekler.
  Satılan fark net: anlatan ve kaydeden koç (ADR-277) aboneye.
- Teklif yalnız kural tabanlı koçun yetmediği ya da kişinin koçu çok kullandığı anda: bağlamlı, seyrek, kapatılabilir; dırdır değil.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| 3 deneme sorusu kalsın | Ürün sahibi reddetti: pazarlama ölçeğinde para ve veri riski; deneme 3 soruda biter, koçu yine boş bırakır |
| Ücretsizde ucuz model (yalnız sınıflama) | Yine OpenAI'ye veri ve para; "hiç LLM" kararına aykırı |
| Cümleyi sunucu kursun | Sunucu metin dosyasını okumuyor (koç bugün anahtar döner); iki dil iki yerde olur |
| Haplar telefonda cevaplansın (bugünkü gibi) | Yazılan soru yine sunucuya gider; sayılar ve kilitli karar sunucuda; iki eşleştirici olur |
| Eski telefona da kural tabanlı cevap | Eski telefon `free` alanını bilmez, her soruya aynı cümleyi gösterir; 403 kendi metniyle dürüst |

## Sonuçlar
Olumlu: ücretsiz katmanda model maliyeti 0, OpenAI'ye giden yok; koç herkes için konuşur. Olumsuz (kabul edilen bedel): eşleştirici
serbest metni kaçırabilir (`UNKNOWN` + teklif); kalıplar dil başına bakım ister. Eski telefondaki abonesiz kişi koçta yalnız
"abonelikle gelir" görür (yeni sürüme dek).

## Geri dönmenin maliyeti
Düşük: ücretsiz model sorusu bir pazarlama kararıyla yeniden açılabilir (ayrı ADR); kural tabanlı koç abone dışı yol olarak kalır.

## Etkilenen
`contracts/openapi.yaml` (`CoachQuestion.topic`, `CoachAnswer.free`, `CoachFreeAnswer`, `CoachLine`, `CoachOffer`, `CoachFreeTopic`,
`EventSource.COACH`), `backend/.../coach/` (`FreeCoach`, `FreeTopics`, `CoachController`, `Explanation`, `TrialQuestions` kalkar),
`subscription/Quota` (yeni kullanım), `decision/CallReader` (kilitli haftanın tarihi, adım hedefi), `data/coach/free-topics.json`,
`data/parameters/{coach,quota}.yaml`, `apps/mobile/src/app/coach.tsx`, `src/coach/*`, `src/settings/CoachSettings.tsx`,
`src/app/paywall.tsx`, `data/copy/{en,tr}.json`.

## Doğrulama
- Sunucu: abonesiz hesapta bütün konular ve yazılan sorular için `LanguageModel` hiç çağrılmaz, `CoachSpend`/`model_spend` 0 kalır,
  konuşma satırı yazılmaz (test); her satırın sayısı bir olgu (test); kalıpların örnek/yakın kaçak öz-denetimi; tavan ve 3. cevap teklifi.
- Telefon: abonesiz ekranda haplar, kutu, teklif kartı anları, paywall `COACH` kaynağı; abonede bugünkü koç (jest).
- Simülatör: abonesiz ve abone hesapla koç ve Ayarlar › Koç kareleri.

# ADR-171 · "How to" ekranı videosuz da işe yarar: adımlar, sık hatalar, hedef kas

- **Durum:** KABUL (agent, Levent'in 30 Kas 1.0.2 tam yetkisiyle; koçluk metni TASLAK, katalog ipuçlarıyla aynı kural)
- **Kart:** K-1372 · **Sürüm:** 1.0.2
- **İlgili:** ADR-017 (hareket gösterimi), ADR-091 #4 ve Ek 6 (AI form görseli ve döngüsü insan denetimiyle), K-418, K-1065, K-1066
  (Evre 6 G: katalog hareketinin üç ipucu), L1 (`arastirma/ham/L1-egzersiz-gosterimi.md`), G1 K-30, K-45, K-46, K-47, K-50, K-55, K-56, K-60,
  K-64, K-65

## Sorun
Levent seansta "More › How to" ekranında video da harekete özel ayrıntı da görmedi.

**Neden video yok (ölçüldü):** uygulama paketinde 40 hareketin 40'ının çizilmiş form görseli (`assets/exercises/<id>/form.webp`) ve döngü
videosu (`loop.mp4`) var; ama `data/exercises/*.yaml` dosyalarının **40'ında da** `image_review: pending` ve `loop_review: pending`.
Sunucu (`ExerciseCatalog`) incelemesi geçmemiş görseli ve döngüyü `Exercise.image` / `Exercise.loop` olarak hiç vermez (ADR-091 #4,
Ek 6: AI görseli insan denetiminden geçmeden gösterilmez), uygulama da sunucunun vermediğini göstermez. TestFlight'a özgü değil: üretimde
ve simülatörde de aynı. Çekilmiş klip (ADR-017 `clips`) de 40'ında `review: pending`. Kapı doğru çalışıyor; açmak bir insanın
`docs/hareket-cekim-kontrol-listesi.md` ile her görseli tek tek geçirip `image_review` / `loop_review` alanına `{date, by, checklist: pass}`
yazmasıdır. Bunu agent yapmaz (ADR-091: insan denetimi), Levent'e bırakılır.

**Neden ayrıntı yok:** ekran hareket adı, ekipman ve tür hapları, üç kısa ipucu ("Brace your core, chest up.") ve kas haritasından ibaretti.
Nasıl kurulur, tekrar nasıl yapılır, en sık nerede bozulur, söylenmiyordu. L1'deki üst segment (Alpha Progression: kurulum · uygulama ·
sık hatalar; Hevy, Strong, StrengthLog: adım adım metin) bunu metinle de veriyor.

**Kapsam (1 Ara ölçümü):** katalog 138 hareket (hareket ekleme oturumu 98 yeni hareket ekledi). 40'ının görseli ve döngüsü var, hepsi
inceleme bekliyor; 98'inin hiç görseli yok. İnceleme geçen hareket sıfır. Adım ve hata bu kararla 138'in 138'inde.

## Karar
1. **Her katalog hareketine dört adım ve iki sık hata** (`exercises.<id>.step1..step4`, `mistake1..mistake2`, `en` ve `tr`). Adım 1-2
   kurulum (koltuk, ped, tutuş, duruş), 3-4 tekrarın kendisi. Hatalar en çok görülen iki bozulma; ikiden fazla yok (G1 K-30: kitaptaki mükemmel
   form değil, her seferinde aynı standart). Üç kısa ipucu (`cue1..cue3`) hareket seçicinin önizlemesinde ve görsel isteminde
   (`tools/media_prompt.py`) kalır; "How to" ekranında adımlar onların yerini alır (aynı şeyi iki kez söylememek için).
2. **Ekran sırası:** ad, ekipman ve tür hapları, (inceleme geçince) form görseli ya da döngü, **How to do it** (numaralı adımlar),
   **Common mistakes**, **Works** (ilk kas hedef kas olarak vurgulu, haritada), Your setup. Video ya da görsel yokken ekran yer tutucu ya da
   "yakında" demez (ADR-017: söz verilmez).
3. **Kaynak:** adımlar ve hatalar koçluk metnidir, motor kuralı değil (U14 motor kuralı içindir); yine de Güray'la çelişmez ve geçtiği yerde ona
   bağlanır: tam hareket açıklığı (K-50), kontrollü iniş ve kasıtlı yavaş negatif yok (K-45), stres kasta (K-46), sallamak ve gövdeyle itmek
   hata (K-47: cheat yalnız set sonunda, en zor noktada değil), pulldown tutuşu omuz genişliği ya da biraz geniş (K-55, Ç-4'ün iki ucu),
   seated row'da hafif geriye yaslanıp kilitlen, öne uzanma yok (K-60), barbell curl'de avuç yukarı (K-64), pushdown'da makineye yakın dur,
   dirsek sabit (K-65). Kalan ayrıntı (koltuk ve ped ayarı, ayak yeri) standart makine kullanımıdır. **TASLAK:** koç ya da Levent onaylayana
   kadar, katalog ipuçları gibi (`data/exercises/*.yaml` başlık notu).
4. **Kendi hareketi** (kullanıcının eklediği): adım ve hata yazılmaz, türüne göre genel ipuçları aynen (`demo.tip.*`).
5. **Kapsam ölçüsü testte:** katalogdaki her hareketin dört adımı ve iki hatası her dilde dolu, hiçbiri boş ya da aynı değil.

## Sonuçlar
- Video ve görsel, inceleme Levent'te kaldıkça gelmez. İnceleme geçen hareket ekranın en üstünde görselini ya da döngüsünü kendiliğinden
  gösterir (kod hazır, değişiklik gerekmez).
- Yeni katalog hareketi eklenirken adım ve hata yazmak zorunlu (kapsam testi kırmızı yanar).

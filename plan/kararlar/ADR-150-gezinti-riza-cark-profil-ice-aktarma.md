# ADR-150 · Tam gezinti kararları: rıza sözü, cevaplanmamış çark, profil Ayarlar'dan düzeltilir, Strong/Hevy Düzenle'de

- **Durum:** KABUL (ürün kararları üst oturum, Levent'in 30 Kas gece verdiği tam yetkiyle; tasarım ve mantık agent; #1 ADR-083 yüzünden uygulanmadı, Levent'e)
- **Kart:** K-1350 (onboarding), K-1353 (profil), K-1356 (tartı geçmişi), K-1354 (antrenman) · **Sürüm:** 1.0.1
- **İlgili:** ADR-007 (rıza), ADR-083 (izin penceresinden önce "Allow" yok), ADR-072 #2 (çarklar), ADR-030 #25 (kilo yalnız rızayla),
  ADR-140 (hedef değişince yeni evre; boy ve doğum yılı her hafta okunur), ADR-073 (kendi programın), ADR-099 (belgeden program)

## Sorun
30 Kas gece tam gezinti denetimi (dış göz, `dis-goz-sonnet.md` #2, #3, #16, #22) dört yerde ürün kararı gerektiren boşluk buldu:
1. **Sağlık verisi rızası** (GDPR m.9 açık rıza) "Continue" düğmesiyle veriliyor. Reddedince ekranda "Continue" (rıza) ve "Continue without"
   (ret) yan yana: dış göz hangisinin rıza verdiği etiketten anlaşılmıyor dedi ve rızanın kendi sözünü ("I agree") önerdi.
2. **Boy ve doğum yılı çarkı** öneriyle (`about_wheel_start`) dolu başlıyor ve dokunulmadan cevap sayılıyordu. Hiç dokunmadan Devam diyen,
   varsayılan boy ve yaşla başlangıç kalorisini alıyordu (U1: sayıyı motor üretir, ama girdisi sessiz bir varsayımdı). Aynı ekranda kilo çarkı
   dokunulmadan cevap sayılmıyordu: tek ekranda iki kural.
3. **Cinsiyet** onboarding'de soruluyor ve enerji hesabına giriyor, ama Ayarlar'dan düzeltilemiyordu. **Başlangıç tartısı** da: yanlış girilen ilk
   tartı yalnız kayıt anındaki "Undo" ile geri alınabiliyordu; sonra hiçbir yerden.
4. **Strong/Hevy'den program** yalnız onboarding'de vardı. "Build it for me" deyip sonra programını getirmek isteyenin yolu yoktu; Ayarlar'daki
   "Import workouts" geçmiş antrenman içindir, program değil.

## Karar
1. **Rıza düğmesi "Continue" kalır (üst oturumun "I agree" kararından gerekçeli sapma):** üst oturum "I agree / Kabul ediyorum" dedi; uygularken
   ADR-083 okundu: 1.0 App Review'dan tam bu ekran yüzünden döndü (5.1.1(iv)). Apple bu rıza ekranını HealthKit'in ön mesajı olarak okuyor ve
   düğmede "Continue" ya da "Next" istiyor; ADR-083 #4 GDPR açık rızasının düğmenin adından değil, ekranın ne için onay istediğini söylemesinden
   ve olumlu eylemden geldiğini kayda geçirmişti. "I agree" yönlendiren bir söz sayılıp 1.0.1'i ikinci kez reddettirebilir; mağaza riski
   Levent'in alanı (CLAUDE.md: mağaza yayını). Düğme aynı kalır, `permission-buttons.test.ts` onu sınamaya devam eder. Ekranın kelime bütçesi
   (ob-consent 25/25) ek bir açıklama satırına da yer bırakmıyor. Tam metin artık aynı bağlantıyla kapanır ("Hide the full text",
   `accessibilityState.expanded`). **Levent'e:** "I agree" istenirse önce App Review'a sorulur (Contact Us), sonra değişir.
2. **Dokunulmamış çark cevap değildir:** boy ve doğum yılı çarkı da kilo gibi "ayarlanmadı" görünümünde başlar (öneri satırı soluk, VoiceOver
   "ayarlanmadı" der). Çark kaydırılınca, üzerinde durulunca ya da bir satırına dokunulunca cevaplanır (dokunma yeni: öneri doğruysa kişinin tek
   dokunuşla onaylayabilmesi için). Taslak boy ve doğum yılını boş başlatır; adım ancak cevaplanınca tamamlanır; başlangıç kalorisi yalnız verilen
   cevaptan hesaplanır. Devam gri iken ne eksikse ekranda söylenir (cinsiyet, boy, doğum yılı, kilo). Birim değişince cevaplanmış boy öteki birime
   çevrilir; kilo bugünkü gibi silinir (84 kg sessizce 84 lb olmasın).
3. **Profil Ayarlar › You'dan düzeltilir:** cinsiyet satırı eklenir (iki seçenek, aynı `PUT /v1/profile`; sunucu cinsiyeti zaten yazıyor ve motor
   profili her hafta `Profiles` üzerinden okuyor, sözleşme ya da backend değişikliği gerekmez). Boy ve doğum yılı zaten bu sayfadan düzeltiliyor
   (ADR-140: her hafta okunur). Cinsiyet değişince önizleme yoktur: ADR-140'taki gibi evre değişmez; motor bir sonraki hesabında yeni cinsiyeti okur.
   Sayfa bunu tek cümleyle söyler.
4. **Tartı geçmişi:** Ayarlar › You'dan ve Gelişim'in kilo kartından açılan "Your weigh-ins" sayfası (yeni önce; son 400 gün, sözleşmenin bir
   istekteki tavanı; "Earlier" bir önceki 400 günü ekler). Her satır düzeltilir ya da silinir. Düzeltme yeni değeri **aynı ana** yazar (`POST /v1/weigh-ins`, yeni clientId), sonra eskisini
   siler (`sync/takeBack`, sunucuda silinir ve telefondan unutulur): arada tartısız an yok, sözleşme değişmez. Eskisi silinemezse yenisi de
   geri alınır ve söylenir. Başlangıç tartısı bu listenin en eskisidir, aynı yoldan düzeltilir.
   İçe aktarılmış (IMPORT) ve Apple Health'ten gelen tartı silinebilir, düzeltilmez (kaynağı orada). Satırda tarih ve kilo; fark ya da yorum yok (U8).
5. **Strong/Hevy Düzenle'de:** Antrenman › Düzenle'nin "PDF ya da fotoğraf" satırının yanına "Import from Strong or Hevy" satırı. Onboarding'deki içe
   aktarma ekranı tek bileşene (`ProgramImport`, `mode: onboarding | replace`) taşınır; Düzenle'de programın yerine geçtiğini söyler ve kaydedince
   Antrenman'a döner (belgeden programın `replace` yolu gibi, ADR-099).

## Seçilmeyen
- Çark öneride kalsın, ekran üstüne "başlangıç değerleri öneridir" notu: not okunmadan geçilir; sessiz varsayım sürer.
- Çark hiç öneri göstermesin (boş): kaydırmaya nereden başlanacağı belirsiz; soluk öneri satırı bir başlangıç noktası verir, cevap sayılmaz.
- "I agree" ya da "Allow health data": ADR-083'ün App Review reddiyle çelişir (yukarıda #1).
- Tartıyı yerinde güncellemek için `PATCH /v1/weigh-ins/{id}`: sözleşme ve sunucu değişikliği ister; ekle-sonra-sil aynı sonucu bugünkü uçlarla verir.
- Cinsiyet değişikliğinde ADR-140 gibi önizleme: evre ve hedef değişmez; bakım tahmini kayıtlardan zaten düzeltilir.

# ADR-140 · Hedef değişince plan hemen yeni evreye geçer, önce ne değişeceği gösterilir

- **Durum:** KABUL (ürün davranışı Levent, 30 Kas 2026; tasarım ve mantık agent)
- **Kart:** K-1340 (#910) · **Sürüm:** 1.0.1
- **İlgili:** ADR-094 Ek 9 ("Kararın bunlara bakar"), ADR-074 (kardiyo evreden), ADR-077 #3 (değişen hedefler eski → yeni), K-114 (yeni yön bakımdan, izlenerek), K-222 (yön değişikliği), ADR-020 L-1 (sert durdurma)

## Sorun
Levent (TestFlight 1.0.1, derleme 13, gerçek sunucu) Ayarlar › Sen'de hedefi "Build muscle"dan "Lose fat"a çevirdi; hiçbir şey değişmedi.
Kod: sunucu `profile.goal()`'ü yalnız ilk planı kurarken okuyor (`DecisionService.startingPhase`, ilk kontrol). Plan kurulduktan sonra evreyi
yalnız motor döndürüyordu (`Action.ChangePhase`: evre kapısı, sert durdurma, mini kesim). Ekran ise hedefi "Kararın bunlara bakar" grubunda
gösteriyordu: söz verdiği şeyi yapmayan bir ayar. Önbellek ya da kayıt hatası değil; istemci kaydediyor ve yeniden okuyordu.

## Karar (Levent)
Hedef değişince plan **hemen** yeni evreye geçer ve etkilediği her yer güncellenir; kullanıcı **o an**, ne değişeceğini görerek onaylar.

## Tasarım (agent)
1. **Tek hesap (U1):** kullanıcının yön değişikliği motorun kendi yön değişikliğiyle aynıdır: `PlanChange.after(plan, ChangePhase(yeni), bugün, …,
   bakım tahmini)`. Plan bugünden başlar, kalori hedefi bugünkü bakım tahmini, izlenerek (K-114); adım hedefi kalır; mini kesim biter.
   "Decide for me" yeni evreyi `PhaseGate.startingPhase` ile (yağ tahmini; yoksa kesim) seçer. İkinci formül yok.
2. **Aynı evre değişiklik değildir:** yeni hedefin evresi plandakiyle aynıysa (ör. kesimdeyken "Decide for me" kesim seçer) plan dokunulmaz,
   yalnız hedef yazılır; mini kesim ya da merdiven sıfırlanmaz.
3. **Plan yokken** (ilk kontrol yapılmadı, ya da sağlık verisi izni yok) yalnız hedef yazılır; ilk kontrol planı bundan kurar (bugünkü gibi).
4. **Önizleme → onay:** `GET /v1/plan/direction?goal=…` hiçbir şey yazmadan söyler: evre, kalori, protein, karbonhidrat, yağ (g), haftalık kardiyo
   (dakika × seans; kullanıcının kendi kardiyosu evreyle değişmez, ADR-074 #4) önce → sonra; kalorinin ilk adımından önce tartının kaç gün
   izleneceği (`maintenance_observation_days`); bu haftanın kararı eski yön için yapıldıysa artık uygulanamayacağı; bugünkü veride evre kapısının
   yeni yönü bir haftalık kararda geri çevireceği (kural adıyla; yağ yüzdesi sayısı yok, U4). `PUT /v1/plan/direction` aynı hesabı tek işlemde
   uygular: hedef + plan. Önizleme ile uygulama arasında plan değiştiyse (bir karar uygulandı) uygulama bugünkü planla yeniden hesaplar; kullanıcı
   onayladığı yönü alır.
5. **Eski kararlar:** evre değiştikten sonra eski evrede yapılmış bekleyen ya da reddedilmiş karar uygulanamaz, uygulanmış karar geri alınamaz
   ya da reddedilemez (409; telefon zaten "karar geçti" der). Aksi hâlde geri alma eski evreyi geri getirirdi.
6. **Ekran:** Ayarlar › Sen › Hedef'te Kaydet, plan varken ve evre değişiyorsa önizlemeyi açar (karar ekranının eski → yeni satırları, petrol;
   uyarı rengi yok, bu yıkıcı değil). "Switch to …" onaylar, "Keep …" vazgeçer. Evre değişmiyorsa ya da plan yoksa doğrudan kaydeder ve bunu söyler.
   Hedef sayfası planın bugünkü yönünü de yazar (motor çevirdiyse hedef ile plan ayrışabilir; kullanıcı bunu görür).
7. **Kendi sayın (ADR-110 ile):** yön değişikliği yeni bir başlangıçtır: kalori, kişinin kendi koyduğu sayı dahil, bugünkü bakım tahminine kurulur
   ve önizleme bunu eski → yeni gösterir. Kişinin kendi protein ve adım sayıları (`decision.own_target`) evreye bağlı değildir, dokunulmaz.
   ADR-110 Ek 1 #5'in "elle değişiklikten sonra karar geri alınmaz" koruması ile bu ADR'nin #5'i aynı ilkedir: kişinin sonraki eylemi eski kararla ezilmez.
8. **Eski istemci:** `PUT /v1/profile` hedefi bugünkü gibi yalnız yazar, planı döndürmez: 1.0'da onay ekranı yoktur ve onaysız dönüş kalori
   hedefini kullanıcı görmeden değiştirirdi (Levent: "o an onayını alarak"). 1.0.1 hedefi yalnız `PUT /v1/plan/direction` ile yazar.
9. **Sert durdurma:** kesime dönüş de bakımdan başlar, açık yok; açığı yine motorun güvenlik kuralları açar ya da açmaz (ADR-020 L-1 korunur).

## Diğer karar ayarları (taramada)
Antrenman günleri, kontrol günü, boy (bel/boy yağ tahmini, dinlenme enerjisi), doğum yılı (yaş) her hafta okunur: canlı. **Aktivite** yalnız
bakım tahmininde (ilk hedef, yön değişikliği) ve projeksiyonda okunur; plan sürerken hedefi zaten kalori merdiveni yönetir (K-216), aktivite
değişikliği bir sonraki yön değişikliğinde ve projeksiyonda etkir. Aktivite sayfası bunu yazar (ekranda söz ile davranış aynı).

## Seçilmeyen
- Sonraki kontrolde yön kararı olarak getirmek: Levent "hemen" dedi.
- Sessiz uygulama (önizlemesiz): kalori bir anda değişir, kullanıcı nedenini bilmez.
- Yağ kapısının üstündeyken "Build muscle"ı engellemek: karar kullanıcının; motorun kendi kuralı yine işler ve önizleme bunu önceden söyler.

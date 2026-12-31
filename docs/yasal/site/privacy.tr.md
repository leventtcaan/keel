---
title: Gizlilik Politikası
permalink: /tr/privacy/
lang: tr
---
# Gizlilik Politikası

{% assign notice_seconds = site.notice_days | times: 86400 %}{% assign applies_from = site.last_updated | date: "%s" | plus: notice_seconds | date: "%d.%m.%Y" %}{% assign published = site.last_updated | date: "%d.%m.%Y" %}

*Son güncelleme: {{ published }}* · [English]({{ site.baseurl }}/privacy/)

**Hangi dil esas.** Bu metin İngilizce aslının çevirisidir. İkisi arasında fark varsa İngilizce metin esas alınır; bu, yaşadığın ülkenin
yasalarının sana tanıdığı hakları azaltmaz.

**Ne zamandan itibaren geçerli.** Hesabını {{ published }} tarihinde ya da daha sonra açarsan bu sürüm senin için baştan geçerlidir. Zaten
hesabın varsa senin için {{ applies_from }} gününden itibaren geçerlidir; o güne kadar [bir önceki
sürüm](https://github.com/leventtcaan/keel/blob/89ac4ed2d721113100dfcac64de377c8b080a3e1/docs/yasal/site/privacy.md) (İngilizce)
geçerlidir. Bu sayfanın 1.0.4'ten sonraki sürümler hakkında söyledikleri, sen birini kullanmaya başladığın günden itibaren doğrudur.

Bu uygulama bir antrenman kaydı ve kalori takibi uygulamasıdır. Kaydettiklerinden haftalık bir güncelleme çıkarır: sabit kurallarla
planını aynı bırakır ya da değiştirir. 1.0.4'e kadarki sürümler buna haftalık karar der; bu sürümlerde ayrıca bir yapay zekâ koçu, 1.0.3
ve 1.0.4'te de üyelerin satır bıraktığı bir duvar vardır. Daha yeni sürümlerde ikisi de yoktur. Bu politika hepsini kapsar ve nerede
ayrıldıklarını söyler. Uygulamanın hangi verileri tuttuğunu, neden tuttuğunu, nereye gittiklerini, ne kadar kaldıklarını ve bu konuda ne
yapabileceğini sade sözlerle anlatır. Uygulamanın kodundan yazılmıştır: sunucumuzun tuttuğu her tablo, her değişiklikte koda karşı
denetlenen bir veri envanterinde listelenir.

**Kısaca.** Yalnız uygulamanın ihtiyaç duyduğunu tutarız. Gelişim fotoğrafların telefonundan hiç çıkmaz. Apple'dan adını ya da e-postanı
istemeyiz. Verini asla satmayız ve kaydettiklerini asla reklam için kullanmayız. Aboneliğin yoksa antrenmanı bitirince ekranın en altında
bir reklam çıkabilir: sana özel seçilmez ve kaydettiğin hiçbir şey reklam şirketine gitmez. Seni başka uygulamalar ya da web siteleri
arasında takip etmeyiz. Verini istediğin zaman Ayarlar'dan dışa aktarabilir ya da hesabını silebilirsin.

## Kim sorumlu {#controller}

Veri sorumlusu, bu uygulamanın geliştiricisi {{ site.controller_name }}. İletişim: {{ site.contact_email }}. Bir veri koruma
görevlisi atanmadı.

## Sunucumuzda ne tutuyoruz ve neden {#what-we-keep}

### Hesabın {#data-account}

- **Bu uygulama için Apple kullanıcı kimliğin.** Apple ile giriş bize yalnız bu uygulamanın gördüğü, kalıcı bir kimlik verir. Apple'dan ad
  ve e-posta istemeyiz. Kimliği ve hesabın ne zaman açıldığını tutarız.
- **Oturumların.** Giriş yaptığında oturum anahtarları (token) veririz; sunucu her yenileme anahtarının yalnız tek yönlü bir parmak izini
  (SHA-256) tutar, böylece veritabanımızın bir kopyasıyla giriş yapılamaz. Giriş anahtarları 15 dakika geçerlidir ve yenileme anahtarıyla
  yenilenir; oturum, 60 gün kullanılmayınca, çıkış yapınca ya da hesabını silince biter. Bir oturumun yenileme anahtarları, değiştirilmiş
  ya da çıkış yapılmış olanlar da dahil, sonuncusunun süresi dolana kadar (oturumun son yenilenmesinden 60 gün sonra) tutulur; böylece
  çalınmış bir kopya geri gelirse oturum biter. Ertesi gece silinirler.

*Neden:* hesabını işletmek ve güvende tutmak için (sözleşme). *Ne kadar:* Apple kullanıcı kimliğin hesabını silene kadar; yenileme
anahtarları yukarıdaki gibi; hesabını silersen hepsi o zaman silinir.

### Hesabın olmadan önce planın {#data-plan-preview}

Hesap açmadan önce planını görebilmen için uygulama antrenman günlerini, neyle çalıştığını ve saat dilimini sunucumuza gönderir. Sağlık
verisi iznini verirsen boyunu, kilonu, doğum yılını, cinsiyetini ve cevapladıysan aktivite düzeyini de gönderir. Bunlar yalnız planı
hesaplamakta kullanılır ve saklanmaz. Hesap açarsan uygulama cevaplarını yeniden gönderir ve hesabına kaydedilirler; sağlık cevapların
yalnız iznin varsa.

### İzinlerin {#data-consents}

Bu metinde "izin", verinin işlenmesine verdiğin rızadır; iOS'in sorduğu erişim izinlerini ayrıca belirtiriz. Verdiğin ya da geri çektiğin
her izin kaydedilir: hangi izin, metninin hangi sürümü ve ne zaman. *Neden:* neye onay verdiğini kanıtlamak için (GDPR md. 7(1)). *Ne
kadar:* hesabını silene kadar.

### Profilin {#data-profile}

Hedefin, cinsiyetin, boyun, doğum yılın, aktivite düzeyin, antrenman deneyimin, program seçimin, birimlerin, antrenman günlerin ve her
zamanki saatin, haftalık güncellemenin günü, saat dilimin ve eski bir sürümden kalan bir bütçe notu. Planın ve haftalık güncellemeler
bunlardan hesaplanır. 1.0.4'ten sonraki sürümler cinsiyetini, boyunu, doğum yılını ve aktivite düzeyini yalnız sağlık verisi iznini
verirsen sorar; kurulumda ya da sonra. O sürümlerden birinde bu izni geri çekersen bu dördü hemen, kalıcı olarak silinir ve profilinin
geri kalanı kalır. İzni 1.0.4 ya da daha eski bir sürümde geri çekersen ya da daha önce çektiysen, hesabın daha yeni bir sürümde ilk kez
açılana kadar profilinde kalırlar ve o zaman silinirler; izni yeniden verdiysen silinmezler. Uygulama artık uzak durduğun yiyecekleri
sormaz; önceden tutulan listeler silindi.

*Neden:* planını hesaplamak için (sözleşme). *Ne kadar:* hesabını silene kadar; cinsiyet, boy, doğum yılı ve aktivite düzeyi için yukarıda
yazdığı gibi, sağlık verisi iznini geri çekersen daha kısa.

### Sağlık verin {#data-health}

Sağlık verisi, GDPR'a göre özel nitelikli bir veridir (md. 9). Uygulama onu yalnız **açık rızanla** tutar (kurulumdaki ve Ayarlar'daki
"sağlık verisi" izni):

- tartıların, yani kilo ölçümlerin (senin yazdığın, Apple Health'ten gelen ya da başka bir uygulamadan aktarılan), bel ölçülerin;
- eski bir sürüm gönderdiyse: gelişim fotoğraflarını karşılaştırınca vardığın sonuç (daha iyi, aynı ya da daha kötü), fotoğrafın kendisi
  asla değil, ve kendine en yakın diye seçtiğin örnek görünüm (bir düzey, asla bir yüzde değil). Uygulama artık ikisini de göndermiyor;
- bir günün adımları, bağlarsan Apple Health'ten; 1.0.4'e kadarki sürümler, Hareket ve Fitness'a izin verirsen, bunları telefonun kendi
  hareket sensöründen de alabilir (uygulama artık uyku ya da aktif enerji okumuyor, biz de tutmuyoruz: eski bir sürümün bir günün
  adımlarıyla ya da bir kardiyo seansıyla gönderdiği uyku dakikaları ve aktif enerji 3 Aralık 2026'da kalıcı olarak silindi);
- öğünlerin ve kayıtlı tariflerin, kaydettiğin andaki tahmini kalori ve makro aralıklarıyla;
- planın (dönem, günlük kalori ve adım hedefleri) ve her haftalık güncelleme, hangi verilerden çıkarıldığıyla birlikte; böylece neden
  yapıldığını görebilir ve planına geri dönebilirsin. Her güncelleme ayrıca, kuralların senin bel ölçünden ve eski sürümlerde seçtiğin
  görünümden hesapladığı bir iç tahmini tutar: bu bir ölçüm değil, kuralların bir girdisidir. Uygulama onu asla sayı olarak göstermez;
  dışa aktardığın veride, her güncellemenin tuttuğu haliyle yer alır;
- uygulamaya hasta olduğunu ya da ağrın olduğunu söylediğin zamanlar, tarihleriyle;
- uygulamanın haftan hakkında sorduğu sorulara verdiğin cevaplar (örneğin antrenman, iştah ya da kaçırılan antrenmanlar);
- birkaç gün kayıt tutmayıp döndüğünde ekleyebildiğin kısa özet: yemek, adım ve antrenman her zamankine göre nasıldı ve o günler her
  zamanki planına uydu mu. Cevapların asla bir yapay zekâ sağlayıcısına gönderilmez ve asla sayılmaz (Teknik kayıtlar'a bak).

Alınan enerji çok düşük göründüğünde uygulama adetinin kesilip kesilmediğini sorabilir. Cevap yalnız o haftanın güncellemesinde kullanılır
ve **asla saklanmaz**.

*Neden:* haftalık güncellemelerini hazırlamak ve gelişimini göstermek için; bir de haftalık güncellemelerin işe yarayıp yaramadığını,
bütün kullanıcıların toplamı olarak, asla kişi kişi ya da değer değer değil, saymak için (Teknik kayıtlar'a bak). Başka hiçbir şey için
değil. *Ne kadar:* izni geri çekene ya da hesabını silene kadar, hangisi önce olursa. Geri çekmek yukarıdakilerin hepsini kalıcı olarak
siler (birkaç dakika sonraki ikinci bir geçiş, tam o anda kaydedilmekte olanı da yakalar); yeniden izin verene kadar haftalık
güncellemeler durur.

### Koçla konuşman {#data-coach}

Yalnız 1.0.4'e kadarki sürümlerde koç vardır. Daha yeni sürümlerden ona yazılamaz, ama ona verdiklerin bu bölümün anlattığı gibi
sunucumuzda kalır; her sürümde bunları silebilir ve yapay zekâ iznini geri çekebilirsin (yeni sürümlerde Ayarlar › Sağlık ve veri › Yapay
zekâ izni ve sohbet).

Koça yazdıkların ve onun cevapları (söylediği sözler ya da uygulamanın kendi cümlelerinden hangisi olduğu) ile kendin hakkında
hatırlamasını istediğin kısa cümleler, senin sözlerinle. Sen hatırlamasını istemedikçe koç hiçbir şeyi hatırlamaz: ne model ne biz bir şey
ekleriz.

*Neden:* koç konuşmanın akışını takip edebilsin ve ona ne söylediğini bilsin diye (açık rıza, GDPR md. 9(2)(a): konuşma uygulamanın sana
verdiği haftalık kararlar hakkındadır, bu yüzden sağlık verisi iznini gerektirir). *Ne kadar:* konuşma 30 gün, sonra her gece çalışan bir
temizlik onu siler; istediğin zaman kendin de silebilirsin. Hatırlamasını istediklerin, sen silene kadar. Sağlık verisi iznini ya da yapay
zekâ iznini geri çekersen veya hesabını silersen ikisi de hemen silinir; ikisi de dışa aktardığın veride yer alır.

### Antrenman kaydın {#data-training}

Antrenmanların ve setlerin (hareket, set türü, yük, tekrar, yedek tekrar, taraf, süpersetler, notların), programın ve geçmişi, bir
haftalık güncellemenin uyguladığı daha hafif haftalar ve antrenmana ara verilen haftalar, salonların ve ekipmanları, kendi eklediğin
hareketler, varsayılanı değiştirdiysen kendi kardiyon (günler, dakikalar, ağırlıklardan sonra ya da boş günde) ve yaptığın kardiyo
seansları (gün, ne kadar sürdüğü, elle yazılmış ya da Apple Health'ten). Hayatın hakkında uygulamaya söylediğin ve sağlığınla ilgili
olmayan şeyleri de tarihleriyle tutar (seyahat, yoğun bir hafta, yeni bir salon); bir aradan dönünce ne seçtiğini de (yavaşça dön,
kaldığın yerden devam et ya da yeniden kur), seçimin hangi son kayıt gününe ait olduğuyla birlikte. Sağlık verisi iznini geri çekersen
bunlar kalır; hesabınla birlikte gider.

*Neden:* antrenman kaydını tutmak ve sıradaki antrenmanlarını hesaplamak için (sözleşme). Antrenman kaydı sağlık verisi sayılmaz ve sağlık
verisi iznini gerektirmez; bu yüzden o izni geri çekmek onu yerinde bırakır. Başka bir uygulamadan geçmiş antrenmanları aktarmak ise bu
izni gerektirir, çünkü aktarılan dosya vücut ağırlığı taşıyabilir; aktarılan antrenmanlar sonra diğerleri gibi antrenman kaydında kalır.
*Ne kadar:* hesabını silene kadar.

### Aboneliğin {#data-subscription}

- **Abonelik durumu:** durum (deneme, aktif, iptal edilmiş…), erişiminin ne zamana kadar olduğu, en son ne zaman değiştiği ve hangi
  RevenueCat olaylarının işlendiği (kimlik, tür, zaman), böylece hiçbiri iki kez işlenmez; bir olayın kaydı, olaydan 30 gün sonra her gece
  çalışan temizlikle silinir (en çok yaklaşık 31 gün). Fiyat, ülke ya da ödeme verisi yok.
- **Ücretsiz haftalık güncellemeler:** ücretsiz haftalık güncellemelerinden kaçını kullandığın ve abonelik bekleyen bir güncellemeyi
  gösterebilen bir uygulama sürümünü ne zamandan beri kullandığın (bir sayı ve bir tarih, içerik yok); böylece ücretsiz olan, sağlık
  verini sildikten sonra bile iki kez kullanılamaz. Hesabını silene kadar tutulur.
- **Ücretsiz koç soruları:** eski bir sürümde koça sorduğun birkaç ücretsiz tanıtım sorusunun sayısı (bir sayı, içerik yok). Artık üstüne
  eklenmiyor; hesabını silene kadar tutulur.
- **Yapay zekâ koçunun maliyeti** (1.0.4'e kadarki sürümler): yapay zekâ koçunun modelinin hesabın için bu ay ve geçen ay neye mal olduğu
  (yalnız para, metin yok); böylece tek bir hesap bütün ayın bütçesini kullanamaz. Yeni ay başladıkça eski aylar kaldırılır, hesabınla
  birlikte de hepsi.
- **Günlük kullanım** (1.0.4'e kadarki sürümler): her gün kaç koç mesajı ve öğün fotoğrafı analizi kullandığın; bir sayı, içerik yok. Bir
  günün sayısı ertesi gün boyunca tutulur, sonra her gece çalışan bir temizlikle silinir (en çok yaklaşık üç gün).

*Neden:* parasını ödediğin hizmeti sana sunmak ve günlük sınırları adil tutmak için (sözleşme). *Ne kadar:* durum hesabını silene kadar;
olay kayıtları ve günlük sayılar yukarıdaki gibi.

### Teknik kayıtlar {#data-technical}

- Hesabını sildiğinde ya da sağlık verisi iznini geri çektiğinde kısa ömürlü bir kayıt (yalnız rastgele bir hesap numarası, hangi izin ve
  ne zaman) ikinci bir silme geçişini çalıştırır; o geçişten sonra, yaklaşık 10 dakika içinde kaldırılır.
- Sunucumuz, bir silme yeniden başlatmada kaybolmasın diye "hesap silindi" mesajlarını kendi parçaları arasında bir iç olay günlüğüyle
  taşır. Her kayıt yalnız rastgele hesap numarasını tutar ve her parça onu işler işlemez kaldırılır (genellikle saniyeler içinde; aksayan
  bir kayıt yeniden denenir, sonra kaldırılır).
- Bütün kullanıcılar için birlikte, ayda bir satır yapay zekâ koçunun bize neye mal olduğunu sayar (çağrı, token, para); böylece aylık bir
  sınırın içinde kalabiliriz. Bir kişi hakkında hiçbir şey tutmaz.
- Sunucumuzun günlükleri her isteğin yolunu, durumunu ve zamanlamasını kaydeder. Hesabını, ne gönderdiğini ya da herhangi bir sağlık
  verisini asla kaydetmezler. Önündeki web sunucusu erişim günlüğü tutmaz; hata mesajları bir IP adresi içerebilir. Günlükler 14 gün sonra
  silinir.
- Veri sorumlusu zaman zaman, bütün kullanıcılar için birlikte, kaç kişinin başladığını, ilk haftalık güncellemelerini ne kadar sürede
  aldıklarını, kaçının ikinci haftada hâlâ uygulamayı kullandığını ve kaçının planının değiştiğini sayar. Sayılar kendi sunucumuzda,
  yukarıdaki kayıtlardan çıkarılır: bir şeyin ne zaman kaydedildiği ve nasıl geldiği ile bir haftalık güncellemenin planını değiştirip
  değiştirmediği; ne kaydettiğin asla. Asla kişi kişi listelenmez, beş kişiden küçük bir grup için sayı gösterilmez ve sayılar hiçbir
  yerde saklanmaz. Uygulamada analiz hizmeti yoktur: uygulamanın saydıkları, sonraki iki maddenin anlattığı gibi, yalnız kendi
  sunucumuza gider. Tek reklam Veriyi kim alır bölümünde anlatılır.
- **Uygulamada ne yaptığın** (1.0.2 sürümünden itibaren). Uygulama, kendi sunucumuzda, sabit bir listeden ne yaptığını sayar: bir kurulum
  ekranının açılması, planların gösterilmesi ve oraya nereden gelindiği, bir satın almanın başlaması ya da bitmesi, bir antrenmanın
  başlaması ya da bitmesi, bir tartının ya da öğünün kaydedilmesi ve nasıl (örneğin arama ya da barkodla), bir yiyecek aramasının
  cevaplanması (bulundu, sonuç yok, tamamlanamadı) ve ne kadar sürdüğü, bir barkodun bulunup bulunmadığı, bir belgeden program okunması,
  geri bildirim gönderilmesi ve bir haftalık güncellemenin görülmesi. 1.0.4'e kadarki sürümler ayrıca bir koç mesajının gönderilmesini ve
  "Bu karar işe yaradı mı?" altında bir cevaba dokunursan cevabını sayar. Her sayım yalnız sayılan olayın adını, sabit bir listeden bir
  seçimi, "evet" ya da "hayır" bilgisini, bir süreyi ve uygulama ile iOS sürümünü taşır. Asla bir ağırlık, kalori, yiyecek, hareket, ne
  aradığını ya da yazdığın bir şeyi taşımaz. Sayımlar hesabınla birlikte 90 gün tutulur ve onunla silinir.
- **Bizi nereden duyduğun ve girişten önceki adımlar** (1.0.3 sürümünden itibaren). Uygulama, bizi nereden duyduğunu sabit seçeneklerle
  sorabilir (TikTok, Instagram, YouTube, Reddit, X, App Store araması, bir arkadaş, başka); cevaplamak sana kalmış ve seçimin yukarıdaki
  gibi, hesabınla, 90 gün sayılır. Uygulama ayrıca bir paylaşım kartını paylaşım sayfasına verdiğinde (hangi kart olduğu, nereye gittiği
  değil) ve uzak kaldığın günlerden sonra özeti gönderdiğinde (cevapların asla) sayar. 1.0.3 ve 1.0.4 sürümleri ayrıca duvarın sana bir
  satır gösterdiğini, selam verdiğini ya da bir satır bıraktığını, salonu açtığını ya da bir bitiş notu paylaştığını sayar (hangisi olduğu
  asla). Giriş yapmadan önce hesap yoktur: karşılama ekranının görülmesi, Apple ile giriş düğmesine ilk dokunuş, her girişin sonucu ve
  1.0.4'e kadarki sürümlerde örnek kararın açılması yalnız bütün kullanıcıların günlük toplamına, uygulama sürümüyle eklenir. Bunlarla
  birlikte hesap, cihaz kimliği, IP adresi ya da sana ait bir zaman bilgisi tutulmaz, bu yüzden bir toplam kimseye bağlanamaz; toplamlar
  90 gün sonra silinir.
- **Uygulamanın yakaladığı hatalar** (1.0.2 sürümünden itibaren). Uygulamada bir şey ters gittiğinde uygulama hatanın türünü, mesajını ve
  uygulamanın kodunda nerede olduğunu gösteren birkaç satırı, hangi ekranda olduğunu, uygulamanın kapanmak zorunda kalıp kalmadığını ve
  uygulama ile iOS sürümünü gönderir. Gönderilmeden önce ve sunucumuzda bir kez daha, sayılar, tırnak içindeki her şey ve her e-posta ya
  da web adresi mesajdan çıkarılır; böylece yazdıkların içinde kalmaz. iOS'in kendisi uygulamanın çöktüğünü ya da donduğunu bildirirse
  (Apple'ın MetricKit'i, sonraki bir açılışta) uygulama aynı tür bir rapor gönderir: çökme ya da donma, ne zaman, hatanın türü ve
  uygulamanın kodundaki yerler; kaydettiğin hiçbir şey asla. Hesabınla birlikte 90 gün tutulur ve onunla silinir.
- İkisini de Ayarlar › Hakkında › Kullanım ve hata raporlarını paylaş'tan kapatabilirsin; telefonda bekleyenler o zaman silinir ve başka
  bir şey gönderilmez. Sayımlar ve hatalar asla satılmaz, asla reklam için kullanılmaz ve asla başka birine gönderilmez.

*Neden:* silmeleri güvenilir kılmak, hizmeti çalışır tutmak ve insanların işine yarayıp yaramadığını öğrenmek için (meşru menfaat, GDPR
md. 6(1)(f)). Uygulamanın sayımlarına ve hata raporlarına yukarıdaki düğmeyle istediğin zaman itiraz edebilirsin (md. 21).

### Gönderdiğin geri bildirim {#data-feedback}

1.0.2 sürümünden itibaren, Ayarlar › Hakkında › Geri bildirim gönder'den bize yazdığında yazdıklarını uygulama sürümü, iOS sürümü ve
iPhone'unun modeliyle birlikte tutarız; ekran bunları göndermeden önce sana gösterir. Hesabınla birlikte tutulur ve onunla silinir; her
durumda 365 gün sonra silinir. Uygulamayı geliştirmek için okuruz; e-postanı istemediğimiz için cevap yoktur. Sağlıkla ilgili ayrıntılar
gibi gizli kalmasını istediğin şeyleri lütfen yazma.

*Neden:* uygulama hakkında bize anlattığını okumak için (meşru menfaat, GDPR md. 6(1)(f)); yalnız sen gönderince gönderilir.

### Duvar {#data-wall}

Duvar yalnız 1.0.3 ve 1.0.4 sürümlerinde vardır. Daha yeni sürümler sana kimsenin satırını göstermez, bu sürümlerde satır bırakamaz ya da
selam veremezsin. Bıraktıkların bu bölümün anlattığı gibi kalır ve o iki sürümdeki üyeler onları görmeye devam eder; daha yeni sürümlerde
de Ayarlar › Haftan › Dinlenme'den kaldırabilirsin.

O iki sürümde, setler arasında dinlenirken uygulama sana başka bir üyenin bıraktığı bir satırı gösterebilir, sen de kendi satırını
bırakabilirsin. Bir satır, uygulamanın kendi listesinden seçilen bir cümle ve bir kelimedir: kimse bir şey yazmaz. Bir antrenmandan sonra
bir bitiş notu da paylaşabilirsin; uygulamanın listesinden bir cümle. Yalnız Paylaş'a dokunursan çıkar, asla kendiliğinden değil. Salon
adlı bir ekran her üyenin satırını ve bitiş notlarını listeler.

**Diğer üyeler ne görür.** Cümleyi ve kaç gün önce bırakıldığını. Adını, hesabını, antrenmanını (hareket, gün, set, süre ya da ağırlık
yok) ya da kaydettiğin bir şeyi asla görmezler; bir ad da istemeyiz. Onlara gösterdiğimiz hiçbir şey iki cümlenin aynı kişiye ait olduğunu
söylemez.

**Selamları kim görür.** Bir haftada en çok selam alan üç satır ya da not salonun üstünde durur ve her üye bunların her birine kaç kişinin
selam verdiğini görür, kimlerin verdiğini asla. Bunlar yalnız salonda en az beş kişinin bir şeyi varken gösterilir. Diğer her şeyde kaç
kişinin selam verdiği yalnız sahibine söylenir. Duvarda kaç kişinin satırı olduğu da yalnız beş kişiden itibaren söylenir.

**"Bu kişiyi gösterme".** Bunu herhangi bir satırda ya da notta seçersen onu bırakan üyenin hiçbir şeyi sana bir daha gösterilmez. Bunun
için o hesabı gizlediğini ve ne zaman gizlediğini tutarız. Sana onun kim olduğunu söylemeyiz, ona da gizlendiğini söylemeyiz. Onun her
şeyi ekranından bir anda kalkar; bu yüzden küçük bir grupta seni gizleyen biri hangi cümlelerin senin olduğunu çıkarabilir. Bu aynı
zamanda bir şikâyettir: üç ayrı kişinin gizlediği bir satır ya da not kimseye gösterilmez. Uygulamada geri alınamaz; geri alınması
gerekirse {{ site.contact_email }} adresine yaz.

Bıraktığın satırı ve bitiş notlarını ve ne zaman bıraktığını, neye ne zaman selam verdiğini, neyi ve kimi ne zaman gizlediğini tutarız.
Satırını ya da bir notu istediğin zaman kaldırabilir, o iki sürümde hepsini Ayarlar'dan kapatabilirsin; kapalıyken uygulama sunucumuzdan
bunların hiçbirini istemez ve bıraktıkların, sen kaldırana ya da süreleri dolana kadar kalır.

*Neden:* duvar kullandığın uygulamanın bir parçasıdır ve bir satır ya da not yalnız sen bıraktığın için durur (sözleşme). *Ne kadar:* bir
satır, sen değiştirene ya da kaldırana kadar. Bir bitiş notu 7 gün: sonra kimseye gösterilmez ve o gece silinir. Selamlar ve gizlenen
satırlar, ait oldukları satır ya da notla birlikte gider. Kimi gizlediğin, ikinizden biri hesabını silene kadar. Hepsi hesabınla birlikte
gider ve dışa aktardığın veride yer alır; orada gizlediğin kişi yalnız bir tarihtir.

### Yedekler {#data-backups}

Günde bir kez bütün veritabanının bir kopyası alınır ve saklanmadan önce sunucumuzda şifrelenir; sunucunun kendisi onu okuyamaz. Şifreli
kopyalar sunucuda 7 gün, veri sorumlusunun Türkiye'deki kendi bilgisayarında 14 gün tutulur, sonra silinir. Yani sildiğin şey ya da bütün
hesabın 14 gün içinde yedeklerden de gitmiş olur.

Bir yedek yalnız bir arızadan sonra hizmeti geri getirmek için kullanılır. Geri yükleme, veritabanını yedeğin alındığı andaki haline
döndürür: sonrasında yapılan her şey kaybolur ve sonrasında silinmiş bir hesap geri gelir. Böyle bir şey olursa onu Ayarlar'dan yeniden
sil ya da {{ site.contact_email }} adresine yaz.

*Neden:* bir arızadan sonra hizmeti geri getirmek ve verini güvende tutmak için (meşru menfaat, GDPR md. 6(1)(f); işlemenin güvenliği, md.
32). *Ne kadar:* sunucuda 7 gün, veri sorumlusunun bilgisayarında 14 gün.

### Seninle ilgili olmayan veri {#data-reference}

Yiyecek veritabanı USDA FoodData Central'dan (kamu malı) ve Open Food Facts'ten (Open Database License) gelir. Kendi sunucumuzdaki bir
kopyadır: aradığın ya da taradığın şey ikisine de gönderilmez. Senin hakkında veri tutmaz.

## Telefonunda {#on-your-phone}

### Apple Health {#data-apple-health}

Apple Health'i bağlarsan (sağlık verisi iznine ek, ayrı bir izin) uygulama adımları ve vücut ağırlığını okur. Uygulamada süresini tuttuğun
bir kardiyonun sonunda, bir saatin ya da başka bir uygulamanın kaydettiği süreyi önermek için kardiyo antrenmanlarını da okuyabilir (ne
zaman başlayıp bittikleri ve türleri); iOS bunun için o anda ayrıca izin ister. O antrenmanlar yalnız telefonunda okunur: kaydettiğin
(dakika ve tür), kaydettiğin her kardiyo gibi gönderilir. Uygulama Apple Health'ten kalp verisi, döngü verisi, ilaçlar, sağlık kayıtları
ya da konum okumaz. Ayarlar'dan açarsan kaydettiğin antrenmanları ve tartıları Apple Health'e yazar. Apple Health iznini geri çekmek
okumayı durdurur; sunucumuza zaten gönderilmiş olan yukarıdaki sağlık verisi izni altında kalır, Apple Health'e yazılmış olan da Apple
Health'te kalır (Sağlık uygulamasından silebilirsin).

1.0.4'ten sonraki sürümler adımları yalnız Apple Health'ten alır. 1.0.4'e kadar, Apple Health olmadan, uygulama adımlarını telefonun kendi
hareket sensörüyle sayabilir (iOS senden Hareket ve Fitness izni ister). Yalnız her günün toplam adımını okur, hareketlerini, rotalarını
ya da konumunu asla; son 7 günün toplamları, diğer sağlık verilerinle birlikte, yukarıdaki sağlık verisi izni altında sunucumuza gider.
Bunu iOS Ayarlar › Gizlilik ve Güvenlik › Hareket ve Fitness'tan kapatabilirsin.

### Fotoğraflar ve kamera {#data-photos}

- **Gelişim fotoğrafların telefonunda kalır.** Uygulamanın kendi klasöründe saklanır, asla yüklenmez ve haklarında bize hiçbir şey
  gönderilmez. Telefonunun iCloud ve bilgisayar yedeklerinin de dışında tutulurlar, bu yüzden yeni bir telefon onlarsız başlar. Çıkış
  yapmak ya da hesabını silmek onları telefondan siler; istediklerini önce kaydet. Kime ait olduklarını bilmek için telefon, bu uygulama
  için Apple kullanıcı kimliğinin tek yönlü bir parmak izini (SHA-256) tutar.
- Kamera barkodlar, gelişim fotoğrafları ve bir paylaşım çıkartmasının arkasındaki fotoğraf için; fotoğraf arşivi ise bir gelişim
  fotoğrafı, antrenman programının bir ekran görüntüsü ya da bir paylaşım çıkartmasının arkasındaki fotoğraf veya videoyu seçmek için
  kullanılır. Mikrofon asla kullanılmaz.
- Yapay zekâ sağlayıcısına asla fotoğraf gönderilmez: uygulama artık öğün fotoğraflarını analiz etmiyor ve yapay zekâ izni fotoğrafları
  kapsamıyor. Eski bir sürümün öğün fotoğrafı okumak için yazdığı dosyalar, çıkış yaptığında ya da hesabını sildiğinde silinir.
- **Gelişimini paylaşmak.** Bir paylaşım çıkartması telefonunda çizilir ve telefondan yalnız sen paylaşınca çıkar: iPhone paylaşım
  sayfasından seçtiğin uygulamaya ya da Instagram Hikâye ile; bu, çıkartmayı ve seçtiğin fotoğraf ya da videoyu bu telefondaki Instagram
  uygulamasına verir. Bu aktarım iPhone panosu üzerinden olur ve 5 dakika sonra geçersizleşir; Handoff açıksa diğer Apple cihazların o
  süre içinde yapıştırabilir. Instagram'a ya da Meta'ya kendimiz hiçbir şey göndermeyiz.

### Telefonda başka ne kalır {#data-on-phone}

1.0.4'ten sonraki sürümler ilk sorudan önce 18 yaşında ya da daha büyük olduğunu söylemeni ister. Bu ve kurulum sorularına verdiğin
cevaplar, hesabın yokken telefonda bekler; sağlık cevapların yalnız sağlık verisi iznini verdiysen. Hesabına kaydedildiklerinde oradan
kaldırılırlar; çıkış yaparsan da kaldırılırlar. 18 yaşında ya da daha büyük olduğunu söylediğin asla gönderilmez.

Uygulama çevrimdışı çalışabilmek için kaydettiklerinin bir kopyasını gönderilene kadar tutar ve ayarlarını ve hatırlatıcılarını telefonda
saklar: birimler, izinler, hatırlatıcılar (onlar için yazdığın cümle dahil), bildirdiğin durum, ad verdiğin yürüyüşler (yazdığın bir ad ve
mesafe, asla gönderilmez), uygulamanın araç takımlarının gösterdikleri, istediysen bir deneme hatırlatıcısı ve eski bir sürümden kalan
gelişim öngörüleri ile yeme düzeni kontrolünün sonucu (cevapların hiç saklanmadı). Ayrıca çevrimdışı antrenman için programının,
hareketlerin, kendi hareketlerinin ve ayarlarının, salonunun ve antrenman geçmişinin bir kopyasını; Apple Health düğmelerini ve gönderdiği
son günlerin adımlarını (en çok 28 gün), böylece bir gün iki kez gönderilmez; kurulumu bitirip bitirmediğini ve hesabının abonelik
ekranıyla karşılaşıp karşılaşmadığını; kas haritasını çizmek için profilindeki cinsiyeti; uzun bir arayı fark etmek ve hatırlatıcıların
zamanını seçmek için uygulamayı açtığın son günleri (asla gönderilmez) tutar. Oturumun iPhone Anahtar Zinciri'nde, yalnız bu cihazda
tutulur. Bildirimler yereldir: uygulama uzaktan bildirim (push) hizmeti kullanmaz. Çıkış yapmak ya da hesabını silmek bunların hepsini
telefondan temizler; tek istisna: yeme düzeni kontrolü öngörülerin kullanılamayacağını söylediyse o sonuç telefonda kalır, böylece çıkış
yapmak onları yeniden açmaz.

Google reklam için iznini sorduysa cevabını Google'ın yazılımı telefonda tutar. Çıkış yapmak onu silmez; uygulamayı silmek siler.

## Veriyi kim alır {#recipients}

- **Apple**: Apple ile giriş için (Apple bize uygulamaya özel kimliğini söyler) ve App Store üzerinden alınan abonelikler için, Apple'ın
  kendi gizlilik politikası altında. Uygulamada harita yoktur, Apple Haritalar'a hiçbir şey gönderilmez ve uygulama telefonunun nerede
  olduğunu asla okumaz.
- **RevenueCat** (RevenueCat, Inc., Amerika Birleşik Devletleri): abonelikleri bizim için yürütür. Hesabının rastgele kimliğini (ad yok,
  e-posta yok, sağlık verisi yok) ve uygulamadaki yazılımından App Store satın alma kaydını, mağaza ülkesini ve para birimini, cihaz ve
  iOS sürümünü ve IP adresini alır. Planlar gösterildiğinde (sağlık verisi iznini verdiysen kurulumdan sonra; izinden bağımsız olarak,
  planları kendin açtığında; 1.0.4'e kadarki sürümlerde her yeni hesap onları kurulumdan sonra görür), bir haftalık güncelleme abonelik
  beklediğinde ve bir aboneliği geri yüklediğinde, yönettiğinde ya da bir kod kullandığında devreye girer. AB'den yapılan aktarımlar
  RevenueCat'in veri işleme koşullarındaki AB Standart Sözleşme Maddeleri'ne dayanır.
- **Contabo** (Contabo GmbH, Almanya): barındırma sağlayıcımız; sunucu ve veritabanı onun donanımında çalışır. Sunucunun yeri: {{
  site.server_region_tr }}.
- **OpenAI** (Avrupa Ekonomik Alanı ve İsviçre için OpenAI Ireland Limited; OpenAI, Amerika Birleşik Devletleri): yapay zekâ koçunun dil
  modeli, yalnız 1.0.4'e kadarki sürümlerde ve yalnız ayrı yapay zekâ izninle; aşağıdaki Yapay zekâ koçu'na bak. Daha yeni sürümler ona
  hiçbir şey göndermez.
- **Google** (Avrupa Ekonomik Alanı ve İsviçre için Google Ireland Limited; başka yerlerde Google LLC): bu tek reklamı AdMob
  yazılımıyla gösterir; yalnız aboneliğin ya da denemen yoksa ve yalnız antrenmanı bitirince. O zaman Google'ın yazılımı IP adresini
  (yaklaşık konum verir), telefonundaki bu uygulamaya ait bir kimliği, cihazını ve iOS sürümünü, hangi reklamların gösterildiğini, hangilerine
  dokunulduğunu, çökme ve performans verisini alır. Yalnız kişiselleştirilmemiş reklam isteriz, seni izlemek için asla izin istemeyiz ve
  telefonunun konumunu toplamasını kapattık. Google'a hesabını, kilonu, yemeğini, antrenmanlarını ya da Apple Health'ten herhangi bir
  şeyi vermeyiz. Avrupa Ekonomik Alanı, Birleşik Krallık ve İsviçre'de Google önce iznini sorar; hayır dersen reklam gösterilmez.
  Cevabını istediğin zaman Ayarlar › Hakkında › Reklam tercihleri'nden değiştirebilirsin.

Verini başka kimse almaz. Analiz ya da çökme raporu hizmeti kullanmayız: uygulamanın kendi sayımları ve hata raporları yalnız
sunucumuza gider (Teknik kayıtlar'a bak).

## Yapay zekâ koçu {#ai}

Haftalık güncellemeleri yapay zekâ değil, sabit kurallar yapar. Yapay zekâ koçu yalnız 1.0.4'e kadarki sürümlerde vardır; daha yenilerinde
yoktur ve bir yapay zekâ sağlayıcısına hiçbir şey gönderilmez. Bu bölümün geri kalanı o eski sürümler hakkındadır. Yapay zekâ koçu, ona
yazdıklarına yazılı cevap vermek ve kaydedebileceğin girdileri hazırlamak için **OpenAI**'nin bir dil modelini kullanır.

**Ne işe yarar.** Haftalık kararların, planın, antrenmanın ve yemeğin hakkındaki sorularını cevaplamak ve ona söylediğini (bir öğün, bir
tartı, setler, kardiyo, bugün bir hareketin yerine başkasını koymak, hatırlanacak bir şey) bir karta dönüştürmek. Koç anlatır; asla bir
karar vermez ya da kararı değiştirmez: söylediği her sayı, sunucumuzda kuralların ve kayıtlarının verdiği sayılarla karşılaştırılır ve
denetimden geçmeyen sözler gösterilmez (yerine uygulamanın kendi cümlesi gösterilir). Hiçbir şeyi kendisi kaydetmez: bir girdi yalnız sen
kartında Kaydet'e dokununca, elle kaydettiğinde olduğu gibi kaydedilir.

**OpenAI ne alır**; yalnız bir mesajın gerektirdiğini ve yalnız yapay zekâ izninin adını verdiği veri türlerini:

- koça yazdıkların ve konuşmanın son birkaç mesajı;
- bu haftanın kararı, arkasındaki kurallar ve o kuralların okuduğu sayılarla; bu haftanın planının nasıl gittiği (planlanandan yapılan),
  hedefin, antrenman deneyimin ve antrenman günlerin;
- koçtan hatırlamasını istediklerin;
- bir soru gerektirdiğinde: gelişimin (haftalık eğilim kilon ve son haftadaki değişimi, izlenen hareketlerden kaçında güçlendiğin),
  bugünkü antrenman planı (hareketler, setler, tekrarlar, yedek tekrar ve değiştirme seçenekleri), öğün kaydından bugünkü yemeğin (kalori
  ve protein hedefleri, ne yendiği ve ne kaldığı) ve antrenman kaydından bir hareketin son setleri;
- yiyecek veritabanımızda aradığı yiyeceklerin adları (besin değerleri asla);
- yazarak anlattığın bir öğün ve ona ne yediğin, kaç kilo geldiğin, ne kaldırdığın ya da ne kadar koştuğun hakkında söylediklerin; böylece
  öğün, kilo ya da antrenman kaydın için bir girdi hazırlayabilir.

Fotoğrafların (gelişim ya da öğün), adın ya da e-postan, hesabın ya da Apple kullanıcı kimliğin veya doğrudan Apple Health'ten gelen bir
şey asla. İstekler hesap numarası taşımaz ve OpenAI'den onları sonra kullanmak üzere saklamamasını isteriz (API'nin "store" ayarı kapalı).
Bir öğün kartındaki kalori ve makrolar yiyecek veritabanımızdan gelir, asla modelden değil.

*Neden:* sana cevap vermek ve kaydedebileceğin girdileri hazırlamak için (**açık rızan**, GDPR md. 9(2)(a) ve md. 6(1)(a); bu, sağlık
verisi iznine ek ayrı yapay zekâ iznidir ve sağlayıcıyı ve yukarıdaki her veri türünü adıyla söyler). Bu izin olmadan ya da onu geri
çektikten sonra hiçbir şey gönderilmez ve koç, kurallardan, uygulamanın kendi sözleriyle cevap verir.

**Kim işler ve nerede.** OpenAI bu veriyi bizim adımıza, veri işleyenimiz olarak, API koşullarının parçası olan Veri İşleme Eki altında
işler. Avrupa Ekonomik Alanı'ndaki ya da İsviçre'deki kişilerin verisini OpenAI Ireland Limited işler; OpenAI bu veriyi o ülkelerin dışına
(örneğin Amerika Birleşik Devletleri'ndeki OpenAI'ye) aktardığında bunu AB Standart Sözleşme Maddeleri ya da Avrupa Komisyonu'nun bir
yeterlilik kararı altında yapar. Birleşik Krallık'taki kişilerin verisini OpenAI OpCo, LLC (Amerika Birleşik Devletleri), Birleşik Krallık
Eki ile birlikte aynı maddeler altında işler.

**Ne kadar.** OpenAI'nin API koşullarına göre OpenAI, API üzerinden aldığıyla modellerini eğitmez ve kötüye kullanım izleme günlüklerini
en çok 30 gün tutar; yasa daha uzununu gerektiriyorsa ya da hizmetlerini veya başkalarını zarardan korumak için daha uzunu gerekiyorsa bu
süre uzar. Sıfır veri saklama talep etmedik. Sunucumuzda konuşma 30 gün, koçtan hatırlamasını istediklerin sen silene kadar tutulur (Koçla
konuşman'a bak).

**Geri çekmek.** Yapay zekâ iznini istediğin zaman Ayarlar'dan geri çekebilirsin. OpenAI'ye başka bir şey gönderilmez; konuşman ve koçtan
hatırlamasını istediklerin silinir. Sağlayıcının değişmesi ya da yeni bir veri türü, iznini yeniden gerektirir.

## Haftalık güncelleme nasıl yapılır {#automated-calls}

Haftada bir uygulama kayıtlarından, sabit kurallarla bir haftalık güncelleme yapar: planını koru, kaloriyi ya da adımı değiştir,
antrenmanı hafiflet ve benzeri. Bir güncelleme nedenini söyler: gerekçeyi ve haftandan ne okuduğunu (1.0.4'e kadarki sürümler bunu "Bu
karar neden" altında gösterir). Sonraki güncellemeye kadar yeni planı kullanabilir ya da şimdiki planında kalabilirsin; güvenliğin için
yapılan bir değişikliği reddedemezsin. Uygulama, veri yetmediğinde henüz bir güncellemesi olmadığını da söyleyebilir.

## Hakların {#rights}

- **Erişim ve taşınabilirlik:** Ayarlar › Verilerimi dışa aktar, verini tek bir dosya olarak verir.
- **Silme:** Ayarlar › Hesabı sil, hesabını ve bütün verisini sunucumuzdan siler ve uygulamanın telefondaki verisini temizler. Ayrıca
  Apple'dan bu uygulama için Apple ile girişi sonlandırmasını ister (Apple'a bir kez daha onay verirsin); bu adım yapılamazsa kendin
  sonlandırabilirsin: Ayarlar › adın › Apple ile Giriş Yap › bu uygulama › Sil (support.apple.com/102571). Hesabı silmek bir App Store
  aboneliğini iptal etmez: onu iPhone'unda Ayarlar › Abonelikler'den iptal et.
- **İzni geri çekmek:** istediğin zaman Ayarlar'dan; öncesinde yapılanları etkilemez.
- **Düzeltme, kısıtlama, itiraz:** verinin çoğunu uygulamada düzenleyebilirsin; başka her şey için {{ site.contact_email }} adresine yaz.
- **Şikâyet:** yaşadığın yerdeki veri koruma kurumuna şikâyette bulunabilirsin.

## Yaş {#age}

Uygulama yetişkinler içindir: kullanmak için 18 yaşında ya da daha büyük olmalısın. 1.0.4'ten sonraki sürümler ilk sorudan önce bunu
söylemeni ister ve her sürümde girdiğin doğum yılına göre 18 yaşından küçük olabilirsen kurulum ilerlemez.

## Güvenlik {#security}

Veri şifreli taşınır (HTTPS) ve yedekler saklanmadan önce şifrelenir. Telefondaki anahtarlar Anahtar Zinciri'nde, sunucudaki yenileme
anahtarları yalnız parmak izi olarak tutulur. Sağlık verisi asla günlüklerde ya da hata raporlarında yer almaz.

## Değişiklikler {#changes}

Bu politika değişirse yeni sürüm burada yeni bir tarihle yayımlanır. Bir değişiklik yeni bir izin gerektirirse uygulama onu ister.

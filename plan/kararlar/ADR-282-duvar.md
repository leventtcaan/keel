# ADR-282 · Duvar: dinlenirken başka birinin bıraktığı tek satır, bir baş selamı

- **Durum:** KABUL (Levent 23 Ara 2026: topluluk özelliğini bulma ve ekleme yetkisi verdi, "ne gerekiyorsa yap"). **Görünüş ve gizlilik
  politikası eklemesi Levent'in incelemesine işaretli;** mağaza yayını onun.
- **Tarih:** 2026-12-23 · **Kartlar:** K-1550 (sözcükler, sözleşme, sunucu), K-1551 (telefon: dinlenme), K-1552 (telefon: kendi satırın)
- **Dayanak:** U7, U10, V3, V6, K2, ADR-015, ADR-082 (hız sınırı), ADR-230 (olaylar), Apple 1.2.

## Bağlam
Uygulama tek kişilik: kayıt, karar, ilerleme. Ağırlık çalışan kişi salonda da çoğu zaman tek. İstenen: bu kitlenin birbirinin arasında olduğunu
hissetmesi. Kısıt: kullanıcı sayısı çok az, moderasyon ekibi yok, akış ve takipçi istenmiyor. Set arasındaki 2-3 dakika uygulamanın içinde
geçen, kişinin telefonuna zaten baktığı tek boş zaman.

## Karar maddeleri
1. **Dinlenme sayacının altında bir satır.** Başka bir üyenin bıraktığı tek cümle ve yanında tek düğme: baş selamı. Dinlenme bitince satır gider.
   Akış yok, kaydırma yok, profil, takip, yorum, sayı yarışı yok. Aynı satır bir antrenmanda bir kez görünür; gösterecek satır yoksa dinlenme
   bugünkü gibidir (boş oda gösterilmez).
2. **Kimse yazı yazmaz.** Satır iki kimliktir: kalıp + sözcük (`data/wall/lines.json`). Sunucu okuyanın dilinde yazar, yani İngilizce bırakılan
   satır Türkçe okunur. Bütün birleşimler sayılıdır ve hepsi testte okunur (`WallWordsTests`: U4, U6, U7 yasaklı ifadeleri, uzunluk, teklik).
3. **Eşlik var, tezahürat yok.** Satırlar itiraf ve mizahtır ("Kaçıncı setteydim, ben de unuttum."), "yaparsın" değildir. Kanıt karışık: bir deneyde partnerin
   cesaretlendirmesi plank süresindeki kazancı azalttı (Irwin, Feltz, Kerr 2013, jmir.org/2013/6/e104), 240 kişilik sonraki tezde böyle bir etki
   yok (Max, d.lib.msu.edu); karşılaştırmasız sosyal destek kolu kontrolden az derse geldi (Zhang 2016, 16,8'e 20,3; PMC5008041). Yani
   tezahüratın işe yaradığına dair dayanak yok, zarar verebildiğine dair var. Bu yüzden özellik performans vaat etmez, metin öyle demez.
4. **Kişi başına tek satır.** Yenisi eskisinin yerine geçer; satır değişene kadar durur. Böylece spam yok, satır sayısı insan sayısıdır. Sayı
   yalnız 5 ve üstünde söylenir (ADR-081'in küçük grup kuralı).
5. **Selamı yalnız satırın sahibi görür.** Okuyana "kaç selam aldı" denmez (kıyas yok). Sahibi bir sonraki antrenmanında "3 kişi selam verdi"
   görür; bildirim yok, hatırlatma yok.
6. **Gizleme ve kaldırma (Apple 1.2).** Her satırda "Bunu gösterme"; gizleyen bir daha görmez. `keel.wall.hidden-at` (3) ayrı kişi gizlerse satır
   kimseye gösterilmez. İletişim adresi Ayarlar › Geri bildirim ve destek sayfası.
7. **Sahte kalabalık yok.** Uydurma satır, bot, "şu an 12 kişi antrenmanda" yok. Boşsa ilk satırı bırakma çağrısı görünür.
8. **Veri:** hesap kimliği (silme ve selam için), kalıp ve sözcük kimliği, an; hareket, kilo, seans yok. Başkasına giden: cümle ve kaç gün
   önce bırakıldığı. Hesapla silinir, dışa aktarımda görünür. Ayarlardan kapanır; kapalıyken istek yok, satırın varsa kaldırılabilir.
9. **Yeni sözcük uygulama sürümü istemez:** sözcükler sunucudan gelir. Yeni sözcükleri sosyal hesapların yorumları önerir, kuraldan (#3) geçen
   eklenir. Uygulama ile hesaplar arasındaki bağ budur: yorum uygulamayı değiştirir.

## Dış göz ve ayrışma
Codex (gpt-6.2-sol) dört adayı sıraladı: günlük vaka, davetli eş, duvar, 8 kişilik kohort. Duvara itirazları: harekete bölünürse boş kalır; birleşimler
kötü cümle üretir; kurma sebebi belirsiz. İlk ikisi #1, #2 ve #4 ile kapandı. Üçüncüsü açık risktir. Vaka seçilmedi: bilgi oyunu, birliktelik
değil; içerik biçimi olarak pazarlamada denenebilir. Bu mekanizmayı doğrudan sınayan çalışma bulunamadı.

## Tutmazsa
Yayından 4 hafta sonra, en az 10 kişi satır görmüşse: görenlerin %25'inden azı selam verdiyse ya da %15'inden azı satır bıraktıysa kaldırılır
(eşikler öneridir, ölçülmüş kıyas yok). Ölçüm: `WALL_LINE_SHOWN`, `WALL_NODDED`, `WALL_LINE_LEFT` olayları.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Akış, takip, beğeni (Hevy, Strava) | Kıyas ve boş oda; moderasyon; rakipte zaten var |
| Serbest metin | Moderasyon ekibi yok; tek dilde kalır |
| Canlı "şu an dinlenen" sayısı | Bu ölçekte hep sıfır |
| Harekete göre duvar | Bugünkü sayıyla boş; ayrıca antrenman verisi paylaşılır |
| Tamamen hazır cümleler | Kişinin kendi seçimi kalmaz; birleşimler sayılı olduğundan denetim aynı |

## Sonuçlar
Olumlu: ilk günden zararsız, düşük trafikte çalışır, iki dil tek duvar. Olumsuz: yeni modül ve üç tablo; değeri kanıtlanmamış.
Geri dönmenin maliyeti: düşük (ekran parçası ve modül kalkar, bir göç tabloları siler).

## Doğrulama
`WallWordsTests`, `WallApiTests` (CI, veritabanı), `ModularityTests`, `EndToEndDeletionTests`, `test_veri_envanteri.py`; telefonda jest.

## Ek 1 (24 Ara 2026, ADR-284)
Levent üyeler arası bir akış ve sıralama istedi. Değişenler: **#1** "akış yok" artık yalnız dinlenme kartı için geçerli, bütün satırlar "Salon" ekranında listelenir; **#5**
haftanın en çok selam alan üç satırında sayıyı herkes görür, öbürlerinde yine yalnız sahibi; **#6** gizlenen artık satır değil, onu bırakan kişidir. Dinlenme kartı bitiş notu
da gösterebilir. Diğer maddeler aynen.

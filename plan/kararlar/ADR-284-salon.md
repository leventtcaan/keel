# ADR-284 · Salon: herkesin satırları tek ekranda, haftanın üç satırı, antrenman sonunda bir bitiş notu

- **Durum:** KABUL (Levent 24 Ara 2026, sohbet; sözü aşağıda). **Görünüş ve gizlilik politikası metni Levent'in incelemesine işaretli;**
  mağaza yayını onun.
- **Tarih:** 2026-12-24 · **Kartlar:** K-1562 (sözcükler, sözleşme, sunucu), K-1563 (telefon) · **Sürüm:** 1.0.3
- **Dayanak:** U7, U10, V3, V6, K2, ADR-081 (küçük grup), ADR-094 (görünüş), ADR-230 (olaylar), ADR-282 (duvar; #1 ve #5'i değiştirir, Ek 1'i),
  Apple 1.2.

## Levent'in sözü
"sıralama bazlı ya da akışta bir şeyler paylaşabilme bazlı bir komün içi aksiyonlar ve interaksiyonun söz konusu olabileceği bir sekans
düşünmüştüm tüm kullanıcılar bazında. bunu da araştır ekle"

## Karar maddeleri
1. **Tek ekran: "Salon" / "The floor".** Antrenman sekmesinin üstündeki karttan ve antrenmanın sonundan açılır. Yeni sekme yok.
2. **Sıralanan satırdır; kişi ya da antrenman değil.** "Haftanın satırları": bu hafta (pazartesi 00:00 UTC'den) en çok selam alan üç satır ya da not.
   Salonda en az beş ayrı kişinin bir şeyi yoksa ve bir satır en az iki selam almadıysa bölüm yoktur. Sayı yalnız bu üçünde yazar. Kişinin
   kendisininkiyse "Senin" der; altındaki yeri kimseye söylenmez. Eşitlikte eski olan önce.
3. **Akış.** Herkesin satırı ve bitiş notları, yeniden eskiye, en çok 50, sonra düz bir son. Sayfalama, rozet, bildirim, "az önce" yok; yalnız gün.
4. **Bitiş notu.** Antrenmanın sonunda kapalı listeden bir cümle, tek dokunuşla paylaşılır; kendiliğinden hiç gitmez. Hareket, gün, set, süre, ağırlık
   taşımaz: bunlar kişiyi ele verir (`WallWordsTests`). Hesap başına UTC gününde bir tane, yedi gün durur, sahibi istediği an kaldırır.
5. **Her şeye bir kez selam.**
6. **"Bu kişiyi gösterme"** tek satırı gizlemenin yerine geçer: o hesabın bugünkü ve sonraki hiçbir şeyi bu okuyana gelmez. Üç ayrı kişide o satır
   herkesten kalkar. Apple 1.2'nin engelleme ve bildirme yolu budur.
7. **Dinlenme kartı kalır,** bitiş notu da gösterebilir. Ayarlardaki anahtar hepsini kapatır.
8. **Yok:** takma ad, resim, profil, yorum, takip, üye ya da antrenman toplamı, seri.
9. **Olaylar:** `FLOOR_VIEWED`, `NOTE_SHARED`.

## Uygularken alınan kararlar
- **Üçünün her biri en az iki selam ister.** Tek selamla "haftanın satırı" olmaz. Üç satır aşağıdaki akışta tekrarlanmaz.
- **Beş kişi eşiği okuyana göre değişmez;** okuyanın gizledikleri de sayılır, yalnız ona gösterilmez.
- **50'yi aşınca "Hepimiz bu kadarız" denmez,** çünkü doğru olmaz: sunucu `whole` ile söyler, ekran başka bir cümleyle biter.
- **Kendi satırının selamı** akışta yazmaz; satırına dokununca yalnız sahibine söylenir (ADR-282 #5'in kalan hâli). Bitiş notunun selamı bir sonraki
  antrenmanda ayrıca duyurulmaz.
- **Gizlenen satır o arada gitmişse** sunucu NOT_FOUND der ve ekran söyler: olmamış bir engelleme olmuş gibi gösterilmez.
- **Derleme 38'in "Bu satırı gösterme"si olduğu gibi kalır** (yalnız satır): o ekrandaki cümle öyle diyor.
- **Geri alma yok:** gizlenen kişilerin listesi gösterilemez, çünkü kim oldukları okuyana söylenmiyor.
- **Gizlenen kişi bir dinlenmede de gizlense** telefon, okuduğu satırları sunucudan yeniden almadan göstermez: hangisinin onun olduğunu yalnız sunucu bilir.
- **Anahtar kapalıyken** bırakılan not yedi gününü doldurur; kaldırmak için anahtar açılır.
- **Antrenman sekmesindeki kart** satır gelmeden de aynı yükseklikte durur, altındaki günün antrenmanı yerinden oynamaz; satırı en çok 10 dakikada bir yeniler.
- **Satır bırakma düğmesi listenin üstünde** (K-1564): elli satırın altında kimse bulmaz. Başkasının üç noktası yalnız o kişiyle ilgilidir.
- **Dağıtılan cümle salonda duranlardan biri olmaz** (K-1564), boşta cümle varken: kapalı listede aynı cümle iki kez görünce insan değil makine sanılır.
  Elle seçen istediğini seçer.
- **Sıfır selam yazılmaz** (K-1564): kendi cümlesinin yanında sıfır, puan gibi okunur.
- Hız sınırı WALL 30'dan 60'a: 50 satırın hepsine selam veren biri takılmasın.
- Yeni tablolar eklenir, eskisi değişmez: bir önceki sunucu imajına dönülebilir.

## Bilinen sınır
Hiçbir cevap iki satırın aynı kişiden olduğunu söylemez. Ama "Bu kişiyi gösterme"den sonra o kişinin satırı ve notu birlikte kaybolur; az kişili
salonda önceki listeyi hatırlayan biri bunu çıkarabilir. Engellemenin doğasında var; politika bunu açıkça yazar.

## Dış göz ve ayrışma
Codex (gpt-6.2-sol) kamusal sıraya karşı çıktı: hafta başında `1/2`, `2/5`'i geçer; kişiye kendi yerini göstermek geride kaldığını söylemeye yeter; takma ad ve
seans özeti salon arkadaşına ipucu verir; 5-30 kişilik salon boş kalır. **Kabul edilen:** kişi ve antrenman sıralaması, ortak hedef, takma ad, seans özeti yok.
**Ayrıştığımız:** Codex sırayı, bitiş notunu ve 50'lik akışı da kesip üç satırlık bir ekran öneriyordu. Levent'in istediği sıralama ya da akış olduğu için satırın
sıralaması ve akış kaldı; karşılığı beş kişi ve iki selam eşiği ile aşağıdaki kaldırma ölçütü.

## Tutmazsa
Yayından dört hafta sonra, en az 10 kişi salonu açmışsa: ikinci bir haftada geri gelen %30'dan azsa **ya da** bir şey paylaşan %15'ten azsa sıralama ve akış kalkar;
dinlenme kartı ADR-282'nin ölçütüyle ayrıca değerlendirilir. Eşikler öneridir, ölçülmüş kıyas yok. Olayları kapatan kişiler sayılmaz.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Plan tamamlama ya da set sıralaması | Kıyas ve borç hissi (U7); planı küçülten öne geçer |
| Takma ad, profil | Tanınma; iki satırı birbirine bağlar |
| Antrenman özeti paylaşımı | Hareket, gün ve süre kişiyi ele verir |
| Üç satırlık ekran (Codex) | Levent'in istediği akış değil |
| Tek satırı gizleme | Apple 1.2 kullanıcıyı engellemeyi ister |

## Sonuçlar
Olumlu: antrenman dışında da birbirini gören bir yer; yazı yazılmadığı için moderasyon yükü aynı. Olumsuz: uygulamada ilk kez bir akış var; Apple'ın yaş anketinde
"Social Media" tanımına giriyor (`docs/yasal/app-store-beyanlari.md`). Geri dönmenin maliyeti düşük: ekran ve uçlar kalkar, bir göç tabloları siler.

## Doğrulama
`WallWordsTests`, `FloorApiTests` (bir kişinin satırı ve notu, iki ayrı kişininkinden harfi harfine ayırt edilemez), `WallApiTests`, `EndToEndDeletionTests`,
`test_veri_envanteri.py`; telefonda jest.

## Ek 1 (24 Ara 2026, K-1565, K-1566): Codex ve güvenlik incelemesinin bulguları
- **Bir kimlik tek şeydir.** Aynı kimlik aynı anda satıra ve nota verilebiliyor, sahibi gizlenemiyordu. Kimlik artık iki tabloda birlikte kilitlenerek alınır; eskiden ikilenmiş
  bir kimlik de gizlemeyi durdurmaz.
- **Kişinin kendi bıraktıkları her zaman gelir** (`own`): 50'nin dışında kalan, hatta başkalarınca kaldırılan satır ya da not da sahibince silinebilir.
- **Satır kimliğiyle kaldırılır:** eski bir ekran, başka telefondan bırakılan yeni satırı silemez. Kimliksiz silme derleme 38 için durur.
- **Aynı anda paylaşılan iki nottan yerini alamayan** CONFLICT alır; paylaşılmış gibi cevaplanmaz.
- **Gizleme onaylanınca** telefon salonun eski hâlini hemen bırakır ve yalnız gizlemeden sonra başlayan bir okumayla yeniden doldurur.

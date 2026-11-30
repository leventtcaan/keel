# ADR-220 · Başlangıç fotoğrafı ilk gün; sonrakiler kişinin seçtiği aralıkla, sabah hatırlatıcısıyla, hep ilk günle karşılaştırma

- **Durum:** KABUL (agent, Levent'in 30 Kas spor günü bulgusu ve 1.0.2 tam yetkisiyle)
- **Kart:** K-1420 · **Sürüm:** 1.0.2
- **İlgili:** ADR-160 #3 (fotoğraf düğmesi pencereyle; bu ADR ilk fotoğraf kısmının YERİNİ ALIR), K-614 (pencere), K-602 (karşılaştırma
  çıpası), ADR-120 (bildirimler, her bildirim kendi yerini açar), ADR-096 (fotoğraf çekimi sınırsız, Day 1 karşılaştırması ücretsiz),
  H1 §2.4 ve §2.5, "Kullanıcıdan istenecekler" ve "Fotoğraf" (arastirma/ham/H1-olcum.md)

## Sorun
Levent ilk gün Gelişim'de "First photo: week 4." gördü, fotoğraf çekemedi ve kurala anlam veremedi: ilk günün fotoğrafı en kıymetli
olandır, çünkü her sonraki fotoğraf ona karşı okunur. Kuralın kaynağı okundu (H1 §2.5): araştırma **fotoğraflar arası** sıklığı söylüyor
(LSC 1,2-1,5 kg yağ, haftada ~0,4 kg → 3-4 hafta; koçluk pratiği 2-4 hafta; haftalık fotoğraf değişimi göstermez). İlk fotoğrafın
4. haftaya ertelenmesini söyleyen bir satır yok; tersine H1 "Fotoğraf" bölümü "İlk çekimde referans çekim ritüeli: yer, ışık, kıyafet;
uygulama kaydetsin ve her seferinde hatırlatsın" diyor. `window.ts` aralığı yanlışlıkla ilk fotoğrafa da uygulamıştı (onboarding'in
"4. haftada kamerayı isteriz" sözü de bu okumadan). Ayrıca hatırlatıcı yoktu (kart tek hatırlatıcıydı, ADR-036'nın üç türü döneminden).

## Karar
1. **Başlangıç fotoğrafı ilk günden teklif edilir.** Telefonda hiç fotoğraf yokken pencere `start`: kart "Take your starting photo"
   der ve "Take photos" düğmesi oradadır; ilk sekiz haftanın kaçıncı haftası olduğu artık sorulmaz (`flowWeek` kalkar). Çekmemek serbest,
   kart suçlamaz, bildirim gelmez (U7: ilk fotoğraf için hatırlatıcı yok, teklif kartta durur).
2. **Sonrakiler aralıkla:** son fotoğraftan `aralık × 7` gün sonra pencere açılır ve bir sonraki çekilene kadar açık kalır (aynen, K-614).
   **Aralığı kişi seçer:** 2, 3 ya da 4 hafta (`photo_interval_choices_weeks`, H1 §2.5'in kaynaklı bandı: koçluk pratiği 2-4, LSC 3-4);
   varsayılan 4 (`photo_interval_weeks`, aynen). Haftalık seçenek yok: kaynak haftalık değişimin fotoğrafta görünmediğini söylüyor.
   Seçim Ayarlar › Reminders › Progress photos sayfasında ve Gelişim'deki kartın "Every N weeks" bağlantısıyla oraya; telefonda tutulur,
   çıkışta silinir.
3. **Hatırlatıcı:** pencerenin açıldığı sabah tek bildirim, "Photo day" + aynı yer/ışık/poz satırı, dokununca Gelişim açılır
   (ADR-120 #1). Saat tartının öğrenilen saati, yoksa `weigh_in_reminder_time` (H1: fotoğraf sabah, aç karnına, tartıyla aynı sabah).
   Pencere başına bir kez; çekilmezse ertesi gün tekrar çalmaz (U7). Reminders açık ve iOS izin verdiyken; kendi anahtarıyla kapatılır
   (yemek hatırlatıcısı gibi). Bir durum bildirildiyse (K-518) o günler susar.
4. **Aynı ışık/poz rehberiyle:** hatırlatıcının gövdesi ve pencere açıkken kartın satırı rehberi taşır: "Same spot, same light, before
   training. Your first photo is faded behind the outline." İlk setin girişi (ışık, kıyafet, telefon; H1 "referans çekim ritüeli") aynen;
   sonraki setlerde kamera soluk önceki fotoğraf ve eğim göstergesiyle açılır (H1 §2.4, Wong 2021: poz standardı kesinlik hatasını ~%50
   azaltır). Girişi her sette tekrar göstermek bir dokunuş daha ekler; rehber zaten bildirimde ve kartta.
5. **Karşılaştırma ilk günle:** Compare zaten Day 1'i ilk çıpa yapıyor (K-602, ücretsiz); aynen kalır. Çekim sonu ekranı "Compare opens
   with your second set, side by side with this one" der (aynen) ve sonraki seti kişinin aralığıyla hesaplar.
6. **Onboarding fotoğraf adımı** sözünü düzeltir: "Your first photo is your starting point. Take it on day one from Progress; the camera is
   asked for then." Aralık maddesi "every 4 weeks, or 2 or 3 if you like" der.

## Neden
Karşılaştırmanın değeri başlangıç noktasıyla gelir (K-602: insanlar dünü hatırlar, başlangıcı değil). Başlangıcı dördüncü haftaya ertelemek
ilk dört haftanın değişimini kaybettirir; araştırmanın aralık argümanı (LSC) iki fotoğraf arasındaki gürültüyle ilgilidir, ilkinin zamanıyla
değil. Aralığı seçtirmek kaynağın bandı içinde kalır; varsayılan bandın değişimi en güvenle gösteren ucu.

## Seçilmeyenler
| Seçenek | Neden değil |
|---|---|
| İlk fotoğraf 4. haftada (eski) | Kaynakta yok; başlangıcı kaybettirir; Levent'in bulgusu |
| Haftalık seçenek | H1 §2.5: haftalık değişim görünmez, cesaret kırar |
| 6 ya da 8 hafta seçeneği | Kaynağın bandı dışında; ilk yıl için az nokta. Sonra eklenebilir |
| İlk fotoğraf için de bildirim | Kart teklif ediyor; ilk günlerde bildirim bütçesi antrenman ve tartıda (ADR-120) |
| Pencere açıkken her gün bildirim | Telafi/ısrar mekaniği (U7) |

## Sonuçlar
`photoWindow(last, today, weeks)`; `first`, `firstDue`, `anytime` türleri ve `photos.first/firstDue/anytime` metinleri kalkar, yerine
`start`. Yeni bildirim türü `photo` (planReminders), yeni yer `/progress` (openOnTap); son fotoğraf günü çekimde ve Gelişim okununca
telefonda tutulur, çalmış pencere `reminders.photoPlanned` ile bir daha kurulmaz (tartı saati sonradan değişse de). Test beklentisi değişen yerler (K1, bu ADR'den,
gevşetmeyen): photo-window (ilk fotoğraf haftası yerine `start`), progress-screen fotoğraf kartı (haftaya göre üç metin yerine başlangıç
teklifi).

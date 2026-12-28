# ADR-287 · Hesaptan önce plan: saklamayan, kimliksiz hesaplama ucu
- **Durum:** KABUL (teknik; agent, ADR-019 ve ADR-286 kapsamında). **Uygulamanın bu ucu kullanması** gizlilik politikasında Levent'in onaylayacağı bir
  cümle bekler (#7).
- **Tarih:** 2026-12-28 · **Kart:** K-1582 · **Karar veren:** agent

## Bağlam
ADR-286 ile hesap, plan gösterildikten sonra isteniyor. Motor sunucuda ve tek (ADR-003); bugün her hesaplama ucu oturum istiyor. Planı oturumsuz
hesaplamak gerekiyor. Gelen cevapların bir kısmı sağlık verisi (V3).

## Karar sürücüleri
Hesap açılınca sayı değişmemeli (U1) · hiçbir iz kalmamalı (V3) · mağazadaki sürümler etkilenmemeli · kötüye kullanım ucuz kalmalı.

## Karar
1. **`POST /v1/auth/plan-preview`**, oturumsuz (girişten önceki yollar `/v1/auth/` altında durur, ADR-280 #3). Antrenman günlerinden ilk antrenmanı; boy, kilo, doğum yılı ve cinsiyetten başlangıç kalorisi, protein ve adım
   hedefini verir. İki parça ayrı istenebilir: "Just log" yolu program istemez, sağlık iznini vermeyen yalnız antrenmanı görür.
2. **Aynı hesap, ikinci formül yok.** Antrenman `ProgramGenerator`'dan, sayılar `InitialTarget` ve `PlanTargets`'tan gelir: hesap açıldıktan sonra
   `/v1/program/generate` ve `/v1/targets/starting`'in çağırdıkları. Test iki yolu üç kişiyle yan yana koşar.
3. **Rıza istekte taşınır.** Sağlık cevapları tek nesnede durur ve kişinin evet dediği metnin sürümünü söyler. Sürüm bugün geçerli değilse istek bütünüyle
   reddedilir (`CONSENT_REQUIRED`), hiçbir şey hesaplanmaz. Rıza burada **kaydedilmez**, çünkü kaydın sahibi olacak hesap yok; uygulama girişten hemen sonra
   `PUT /v1/consents/HEALTH_DATA` ile kaydeder.
4. **Saklanmaz, loglanmaz.** Ucun deposu yok. İstek günlüğü yalnız yol, durum ve süre yazar; hata günlüğü istisnanın türünü ve yerini yazar. Sağlık nesnesinin
   metni boştur. Test bütün tabloların satır sayısını ve günlüğün tamamını denetler.
5. **Sınır:** adres başına, girişten önceki sayaçla (`/v1/auth/steps`) ortak grup; 120 istek birden, sonra saniyede 2. Aynı operatör adresinden gelen
   çok sayıda telefon (CGNAT) geçer, döngü durur. Çağrı veritabanına ve modele gitmez. Girdi sınırları profil ve tartıyla aynı kuraldan okunur
   (`BodyRules`, `Measurements.couldWeigh`); yetişkin şartı aynen.
6. **Güvenli taban:** başlangıç bakım kalorisidir, açık yoktur; bu yüzden kalori merdiveninin tabanları devreye girmez. İlk düşüşü yine haftalık karar ve
   bütün güvenlik ağı verir. Hedef (yağ, kas) sorulmaz, çünkü bu sayıları değiştirmez.
7. **Yayın şartı:** gizlilik politikası girişten önce yalnız günlük sayaç gittiğini söylüyor. Bu ucu çağıran uygulama sürümü çıkmadan cümle güncellenmeli.
   Yayındaki sürümler ucu çağırmıyor, politika bugün doğru.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Motoru telefona taşımak | İki uygulama, sapma riski (ADR-003) |
| Geçici hesap açıp girişte birleştirmek | Vazgeçen kişinin sağlık verisi saklanır; silme ve dışa aktarma yolu ister |
| Rızayı da kimliksiz saklamak | Kime ait olduğu bilinmeyen kayıt bir şey kanıtlamaz, yeni veri toplar |
| Sayıları telefonda yaklaşık göstermek | Hesaptan sonra sayı değişir, güven kırılır (U1) |
| Kendine ait sınır grubu | Daha temiz; ama var olan bir testin sabit grup listesini değiştirmek gerekiyordu (K1). Yük görülürse ayrılır |

ADR-281 "oturumsuz uç motoru herkese açar" diye elemişti: orada örnekler sabitti ve uca gerek yoktu. Burada cevap kişiye özel; bedel #5 ile sınırlı.

## Sonuçlar
- Olumlu: plan hesaptan önce görünür, sonra değişmez; vazgeçenden iz kalmaz.
- Olumsuz: motorun başlangıç hesabı herkese açık. Ortak sınır grubunda yoğun saatte giriş öncesi sayaç da reddedilebilir.

## Geri dönmenin maliyeti
Düşük: şema yok; uygulama kullanmıyorsa uç silinir.

## Etkilenen
`decision`, `training`, `profile`, `measurement`, `consent` (modül sınırları değişmedi), `contracts/openapi.yaml`.

## Doğrulama
`PlanPreviewApiTests` (CI), `PlanPreviewFailureTests`, `ProgramPreviewsTests`, `BodyRulesTests`, `ContractTests`, `RateLimitConfigTests`.

# Görsel görevi: App Store ekran görüntüleri, 6. tur (5. turun düzeltmesi)

5. tur (`render5.py`, `tur5.jpg`) iyi; düzen, başlıklar, telefon, büyütülmüş kartlar aynen kalır. Tek bir kusur düzeltilecek ve ham ekranlar yenilendi:

1. **Germe yasak.** 5. turda 3. ve 5. karelerde ham ekranın aralıkları dikey olarak gerildi. Bu uygulamanın düzenini değiştirir (Apple 2.3.3): ham ekran yalnız
   **tek tip ölçek ve kırpma** ile kullanılır, hiçbir bölge ayrı ölçeklenmez, yer değiştirmez, boşluk eklenmez/çıkarılmaz. Bir ekran telefonu doldurmuyorsa
   telefon ekranı ham ekranın daha uzun bir kısmını gösterir (ham ekranlar artık tam boy kullanılabilir, aşağıya bakın).
2. **Ham ekranlar yenilendi** (`raw/<yerel>/01-call-detail.png`, `03-food.png`, `05-nochange.png`, `07-this-week.png`): uygulama artık model kapalıyken
   "Message the coach / Koça mesaj yaz" kutusunu hiç göstermiyor. Bu dört karede kesim satırı sınırı **kalktı**: telefon ekranı ham ekranın tamamını ya da
   telefonun alttan taşan kısmına sığan üst bölümünü gösterir. 01'de "Ask about this call / Bu kararı sor" görünebilir (artık serbest).
3. Diğer kareler (02, 04, 06) ve tüm kurallar `BRIEF5.md` ve `BRIEF-tur4.md`'deki gibi.

Çıktı: `out6/en-us`, `out6/en-gb`, `out6/tr` (7'şer, 1320×2868), `onizleme6.jpg`. Betik `render6.py` (render5'ten). Gözle kontrol et: her telefon ekranı
ham ekranın orantılı bir kopyası mı (aralıklar uygulamadaki gibi mi)?

## Son mesaj
Dosya listesi; her kare için ham ekranın hangi satır aralığı ve hangi tek ölçekle gösterildi; kalan kusur.

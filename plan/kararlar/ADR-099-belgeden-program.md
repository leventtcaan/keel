# ADR-099 · Programı belgeden içe aktarma: PDF ve fotoğraf, telefonda, LLM'siz
- **Durum:** KABUL (Levent, 29 Kas 2026: "bu sürümde istiyorum, kritik geçiş ve ikna için kaliteli bir modül"; kapsam "PDF + fotoğraf/ekran görüntüsü",
  giriş "Onboarding + Antrenman")
- **Tarih:** 2026-11-29 · **Karar veren:** Levent (öneren: agent)

## Bağlam
Salonda insanlar programlarını bir PDF'ten ya da ekran görüntüsünden okuyor (Levent'in kendi programı Canva PDF'i: gün kartları, her satırda hareket +
"2x6-8 / Rir1-2 / Failure / (Super Set)"). Uygulamada kendi programını kurmak elle hareket hareket ilerliyor; Strong/Hevy içe aktarması yalnız geçmişi
getiriyor. Belgeyi okuyup uygulamanın programına çevirmek, başka bir yerden gelen kişinin ilk dakikasındaki en büyük engeli kaldırır.

## Karar
1. **Girdi:** metinli PDF (konumlu sözcükler), fotoğraf / ekran görüntüsü / taranmış PDF (Apple Vision, telefonda metin tanıma, Türkçe dahil). Dosya
   telefondan çıkmaz; ne sunucuya ne üçüncü tarafa gider (V1/V2 ruhu). LLM yok (U1): ayrıştırma deterministik kurallarla.
2. **Ayrıştırma (deterministik):** sözcükler konumlarıyla → gün başlıkları (TR/EN gün adları, "Gün 1", "Day A" …) → her başlığın kartı/sütunu → satırlar →
   satırda hareket adı + kalıp: `NxA-B` / `NxA` (set × tekrar aralığı), `Rir n`, `Rir a-b`, `Failure` (RIR 0), `Rir n-Failure`, `(Super Set)` (iki satır
   süperset), dinlenme ve not gibi tanınmayan parçalar nota. Kurallar ve sözlükler veri dosyasında (K2).
3. **Hareket eşleme:** katalog adları ve eş anlamlıları (veri dosyası) ile bulanık eşleşme; güven eşiğin altındaysa öneri + seçim; eşleşmeyen kendi hareket.
4. **Önizleme her zaman:** gün gün, satır satır; okunamayan satırlar "okuyamadım" diye işaretli, tahmin yazılmaz (U3). Kullanıcı düzeltir, sonra kaydeder;
   kayıt mevcut "kendi programın" yoluyla (motor kendi programı aynen gözden geçirir).
5. **Giriş:** onboarding'in "kendi programım var" adımında "Belgeden al", ve Antrenman › Düzenle.
6. **Test verisi:** repoya kişi adı ya da başkasının programı girmez (repo herkese açık); sentetik örnekler aynı düzenlerde üretilir. Levent'in PDF'i yalnız yerel elle deneme.

## Neden
LLM'siz, telefonda: maliyet sıfır, gizlilik tam, sonuç tekrarlanabilir ve test edilebilir. Önizleme belirsizliği kullanıcıya açık eder; motor kararı yine kendi verir.

## Sonuçlar
Yeni yerel modül (Swift: PDFKit sözcük konumları + Vision metin tanıma) ve belge seçici; yeni derleme (1.0.1 zaten yeni derleme). Kart K-1283.

## Ek 1 · Okuma kuralları, eşikler ve sözleşmenin taşımadığı (agent, 29 Kas 2026, teknik, ADR-019)
- **Girdi tek biçim:** yerel modül her sayfanın sözcüklerini kutularıyla verir (sol üst köşe başlangıç; PDFKit'te satır seçimi sözcüklere bölünür ve her
  sözcüğün kutusu kendi seçiminden okunur, çünkü `characterBounds(at:)` gölge katmanlı Canva PDF'inde metin sırasıyla kayıyor; Vision'da her satırın
  sözcükleri `boundingBox(for:)` ile). Ayrıştırıcı yalnız bunu görür: PDF ve görüntü aynı kuralla okunur.
- **Sıra:** aynı sözcüğün gölge kopyası tek sözcük → satırlar ve parçalar (sütun arası boşlukla) → gün başlıkları → her parça üstündeki en yakın,
  solundaki başlığın kartına → kartın son satırından sonra büyük boşluk kartı bitirir (dipnot okunmadı listesine) → set kalıbı olan parça satırın
  çapası; adı yanında yazılı değilse solundaki ad satırları (iki satıra kırılmış ad tek ad) ona bağlanır; süperset işaretli çapanın her ad satırı ayrı
  harekettir, aynı süperset grubunda.
- **Eşikler** `data/parameters/import.json` (`document_*`), sözcükler ve kalıplar `data/import/document-rules.json` (K2). Bulanık eşleme eşiği 0,8 ve
  0,15 fark: önizleme okunan adı ve alınan hareketi yan yana gösterir, kullanıcı kaydetmeden değiştirir.
- **Sözleşme RIR ve süpersetini taşımaz:** `OwnProgram` hareket başına yalnız set ve tekrar aralığı alır; hedef RIR'i motor verir (G1), süperset seansta
  kurulur (K-424). Okunan RIR / Failure / Super Set önizlemede okundu diye gösterilir, programa yazılmaz; ekranda bunu tek satır söyler. Sözleşmeye
  RIR eklemek motorun hedef kuralını değiştirir: ürün kararı, ayrı kart gerekirse Levent'te.

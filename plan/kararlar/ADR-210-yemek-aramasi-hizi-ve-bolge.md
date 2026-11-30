# ADR-210 · Yemek araması hızı ve bölgesi: eşleşmeler ucuz okumayla kesilir, kısa kelime genel gıdada, saat dilimi dil tahmininden önce
- **Durum:** KABUL (teknik, agent, ADR-019)
- **Tarih:** 2026-11-30 · **Karar veren:** agent · **Öneren:** agent (sahibin spor günü bulguları, 1.0.2)

## Bağlam
Sahip gerçek kullanımda (Türkiye) iki şey gördü: arama bazen çok bekletti; ABD ürünleri hâlâ öne çıkıyor.

**Ölçüm 1, üretimin istek günlüğü** (`SafeLog.request`: yalnız yol, durum, süre; hesap ve sorgu yok; 24-30 Kas, toplu):
`POST /v1/foods/search` n=46, **p50 2.442 ms, p95 10.449 ms, en çok 30.914 ms**, 28'i 1 sn'nin üstünde. Ağ (Türkiye → VPS) bağlantı başına ~100 ms.

**Ölçüm 2, değerlendirme seti** (`./gradlew foodSearchEval`, üretim tablosu, salt okuma; araç artık sorgu başına veritabanı süresini de yazar):
veritabanı p50 500 ms, p95 7.940 ms, en çok 17.772 ms ("cheddar"). İki harfli sorgular sette yok ama yazarken gider: "et" 31,8 sn, "ba" 24,3 sn.

**Kök neden (EXPLAIN ANALYZE, üretim):** "cheddar" 43.639 satırla eşleşiyor; sorgu hepsinin adını katlıyor (`fold_text`: NFC + translate +
lower) ve her `spaced_name` kullanımında düzenli ifadeyi yeniden çalıştırıyor (satır içi CTE), sonra 43 bin satırı diske taşan bir sıralamayla
kesiyordu: 12,5 sn, sıcak önbellekte de 14 sn (CPU, disk değil). İki harf için trigram dizini hiçbir şey eleyemiyor, tablonun yarısı okunuyor.
Ek olarak PostgreSQL varsayılan ayarda: `shared_buffers` 128 MB (tablo + dizin ~930 MB), `random_page_cost` 4 (dönen disk; VPS SSD),
planlayıcı "potato" için bütün tabloyu paralel taradı (808 ms; dizinle 426 ms).

**Bölge:** uygulama `Accept-Language`'ı yalnız dil olarak gönderiyor (`en`, `tr`; `copy/locales.ts` `activeLocale`). Sunucu ülkesiz dili tahminle
bölgeye çeviriyordu (`en` → US) ve profilin saat dilimine hiç bakmıyordu (dil bir bölge verdiği için). İngilizce arayüzlü Türkiye'deki kullanıcı ABD'li
sayılıyordu: ABD ürünleri +15, Türk ürünleri −150 (K-1325 "başka ülkenin ürünü"). Bulgunun ("ABD ürünleri öne çıkıyor") kodda doğrulanan nedeni.

## Karar
1. **Ucuz kesim (K-1410):** eşleşmeler önce yalnız saklı arama metniyle sıralanıp `prefilter` (1.500 = havuzun 15 katı) satıra kesilir: genel gıdalar
   önce, sonra kullanıcının bölgesinin ürünleri, sonra metni kelimeyle başlayan, sonra bir kelimesi onunla başlayan, sonra en kısa. Pahalı puan
   (katlama, düzenli ifade, 6 basamak) yalnız bu satırlarda ve bir kez (`materialized`) hesaplanır. Sıralamanın kendisi (havuzun puanı, FoodScoring,
   FoodRanking) değişmez.
2. **Kısa kelime:** her kelimesi 3 harften kısa sorgu ("et", "su", "un") yalnız genel gıdalarda aranır (yeni küçük dizin `food_generic`, V71); iki
   harf bir yiyeceği adlandırır, ürünü değil. Üçüncü harfte ürünler gelir.
3. **Süre sınırı:** eşleşme okuması `timeout-millis` (1.500 ms) içinde biter; geçerse veritabanı durdurur ve genel gıdalar cevap verir (yazım hatası
   okuması atlanır). Hiçbir sorgu kullanıcıyı ya da arkasındaki aramaları bekletmez.
4. **PostgreSQL ayarı** (`deploy/compose.yaml`): `shared_buffers=1536MB`, `effective_cache_size=5GB`, `random_page_cost=1.1`, `work_mem=16MB`,
   `shm_size: 256m`. VPS 8 GB, ~6 GB boş.
5. **Bölge sırası:** dilin ülkesi (veritabanında ürünü varsa: "tr-TR") → profilin saat dilimi → ülkesiz dilin tahmini. Bugünkü 1.0.1 derlemeleri için de
   sunucuda düzelir (istemci değişikliği gerekmez).
6. **İstemci (ayrı PR):** sorgu başına önbellek, yeni kelime eski listenin süzülmüş haliyle hemen görünür, eski istek iptal edilir.

## Ölçüm (değerlendirme seti, üretim tablosu, salt okuma)
| | isabet@1 tr / en | Türkçe ad @1 | genel @1 tr / en | veritabanı p50 | p95 | en çok |
|---|---|---|---|---|---|---|
| önce (main 23799d00) | 50 / 51 | 50 | 47 / 45 | 500 ms | 7.940 ms | 17.772 ms |
| kesimle (#1, ayar önce) | 50 / 51 | 50 | 47 / 45 | 82 ms | 506 ms | 955 ms |

Kalite tavanda kaldı, gecikme p95'te 16 kat düştü. 300 ms hedefinin kalanı (cheddar/potato ~250-500 ms: 25 bin sayfanın çekirdekten okunması)
PostgreSQL ayarıyla (#4) kapanır; dağıtımdan sonra aynı araçla ve istek günlüğüyle ölçülüp ADR-100'e Ek olarak yazılır.

## Ek 1 · Bağımsız inceleme (Codex, #1072; Opus doğruladı)
Altı bulgu: (1) süre sınırına takılan kısa sorgu aynı okumayı sınırsız tekrarlıyordu → kısa sorgu tekrarlanmaz, genel gıda okuması da kendi
sınırında; (2) ucuz kesim adı tam kelimeyle başlayanı ("Oat …") önekten ("Oatmeal") ayırmıyordu → ayrı basamak; (3) `America/` önekinin hepsi ABD
sayılıyordu (Toronto, Meksiko), saat dilimi öne geçince bu yanlış olurdu → yalnız ABD'nin kendi dilimleri (IANA zone1970.tab); (4) araçta yazım
hatası süresi yanlış satıra yazılıyordu → düzeldi; (5) kesim yinelenen ad-marka satırlarını da sayıyor → kabul: "cheddar"da 1.500 satırdan 781 tekil
kaldı, havuzun 7 katı; (6) araç süre sınırını uygulamıyor → raporda sınırı geçen sorgu sayısı yazılır. Tekrar ölçüm (ayar önce, aynı gün iki koşu):
kalite aynı (50/51), p50 101-166 ms, p95 630-903 ms; dalgalanma işletim sisteminin önbelleğinden ve planlayıcının tablo taramasından (#4 bunu kapatır).

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| Katlanmış adı ve boşluklu adı saklı sütun yapmak | 2,1 milyon satırlık tablonun yeniden yazımı (kilit) ya da yeni dolgu; kesimle pahalı kısım zaten 1.500 satıra indi |
| Dar arama tablosu (id + metin) | Aynı sayfa sayısına yakın (eşleşmeler tabloya dağınık); paylaşılan bellek ayarı aynı kazancı göç olmadan verir |
| Sunucuda sonuç önbelleği | Hesaba bağlı kısımlar (kendi kayıtları, yıldızlılar) ayrı; ilk sorguyu hızlandırmaz; önce ölçülecek |
| En az 3 harf | Türkçede iki harfli yiyecekler var (et, su, un); genel gıdada aramak onları bulur |

## Sonuçlar
- Olumlu: arama yazarken hızlı; iki harf saniyeler yerine milisaniyeler; Türkiye'deki İngilizce kullanıcı Türk ürünlerini önce görür.
- Olumsuz: 15.000'den fazla eşleşen bir kelimede havuzun dışında kalan çok uzun adlı ürünler aday olmaz (puanı zaten havuza girmezdi); iki harfte ürün yok.
- PostgreSQL yeniden başlar (dağıtımda bir kez, saniyeler).

## Geri dönmenin maliyeti
Düşük: `prefilter`, `short-word-letters`, `timeout-millis` ayar; V71 yalnız dizin; compose satırları geri alınır.

## Etkilenen
`FoodStore` (statement, candidates, typos), `FoodRanking.Weights`, `FoodRegion`, `application.yml`, `V71__nutrition_food_generic_index.sql`,
`deploy/compose.yaml`, `SearchEvaluation` (süre), mobil `FoodPicker`.

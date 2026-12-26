# ADR-285 · Ortamlar: geliştirme → hazırlık (staging) → canlı, aynı imaj terfi eder
- **Durum:** KABUL (teknik — agent, ADR-019)
- **Tarih:** 2026-12-25 · **Karar veren:** agent (soruyu açan: Levent, "dev, qa, prod var mı, yoksa neden yok?")

## Bağlam
25 Aralık'a kadar iki ortam vardı: geliştiricinin Mac'i (`local` profili, `backend/compose.yaml`) ve canlı. Arada hiçbir şey yoktu: `main`'e
giren her backend/data/deploy değişikliği CI yeşilse dakikalar içinde canlıya gidiyordu (3-24 Aralık arası son 100 Deploy koşusunun 91'i başarılı).
Neden böyleydi: ADR-013 "sıfır ek maliyet, tek VPS" dedi, ADR-066 en kısa yolu kurdu; kullanıcı yokken doğruydu. Hiçbir ADR hazırlık
ortamını tartışıp reddetmedi, yani bu bir karar değil, eksik kalmış bir soruydu. Uygulama mağazada ve sağlık verisi tutuyor; koşul değişti.

CI'ın göremediği, ilk kez canlıda denenen şeyler: gerçek `prod` profili ve Compose dosyası, konteynerin bellek ve yetki sınırları, göçün
**dolu ve eski şemalı** bir veritabanında koşması (Testcontainers her seferinde boş başlar), Caddy, ağlar. `release.sh` bozuk imajı geri alır ama
uygulanmış göçü geri almaz.

## Karar sürücüleri
1. Sıfır ek maliyet (ADR-013). 2. Canlı, hazırlık yüzünden asla bozulmaz. 3. Sağlık verisi canlıdan çıkmaz (V3). 4. Tek kişilik ekip: elle adım yok.

## Karar
| Ortam | Nerede | Veri | Kim koşturur |
|---|---|---|---|
| Geliştirme | Mac, `local` profili | sentetik | elle |
| CI | GitHub koşucusu, Testcontainers | her koşuda boş | her PR |
| **Hazırlık** `staging.keel-beta.duckdns.org` | aynı VPS, Compose projesi `keel-staging` | yalnız sentetik; **canlının kopyası asla** | `main`'e her birleşme |
| Canlı `api.getlure.xyz` | VPS, Compose projesi `keel` | gerçek | hazırlıktan terfi |

- **Bir kez derlenir, terfi eder:** CI imajı `stage <commit>` ile gönderir; sunucu onu hazırlıkta çalıştırır; `deploy/smoke.sh` dışarıdan sorar;
  `promote <commit>` **aynı** imajı canlıya alır. Sunucu, hazırlıkta hazır olmamış bir commit'in terfisini reddeder. Terfi otomatiktir.
- **Aynı tanım:** `compose.staging.yaml`, canlının servislerini `extends` ile alır; fark yalnız dosyada gerekçesiyle yazılı olanlardır.
- **Yalıtım:** ayrı proje, veritabanı, ağ, sır. Servisin adı `staging-backend`: Caddy iki ön ağda da olduğundan ikinci bir `backend` adı canlı
  isteklerin yarısını hazırlığa gönderirdi. Bellek ve işlemci sınırı var. Koç kapalı; Apple, OpenAI, RevenueCat anahtarı yok.
  Apple istemci kimliği de ayrı (`….keel.staging`): aynı olsaydı hazırlıkta görülen bir giriş jetonu canlıda da geçerdi.
- **Veritabanı kalıcı:** göç, bir önceki sürümün bıraktığı şemada koşar. Yeniden yazılan göç için `staging.sh --reset`.
- **Ayrı bir QA ortamı yok:** tek geliştirici var; QA'nın işini CI (otomatik) ve hazırlık (gerçek ortam) görür. İkinci kişi gelince yeniden bakılır.

Aynı işte, aynı dosyalarda kapanan iki açık:
- **Ortak ağ:** `clarifin` ve `dilmac` canlı backend'in ağındaydı (`edge`). Backend o alt ağdan gelen `X-Forwarded-For`'a güvendiği için, ele
  geçirilmiş bir komşu site istemci adresini uydurup istek sınırını aşabilirdi (ADR-082 #7 "ağda yalnız Caddy ve backend var" diyordu; K-1010'dan
  beri doğru değildi). Backend artık `front` ağında (172.30.252.0/24), orada yalnız Caddy var.
- **Konteyner yetkileri:** hepsinde `cap_drop: ALL` + `no-new-privileges`, yalnız gereken yetki geri verilir; backend'in dosya sistemi salt okunur;
  her servisin bellek sınırı var.

## Alternatifler ve neden o değil
| Alternatif | Neden değil |
|---|---|
| İkinci VPS | Gerçek yalıtım (çekirdek, disk ortak olmazdı) ama aylık para; Levent'in kararı. Compose projesi aynen taşınır |
| Canlının anonimleştirilmiş kopyası | Sağlık verisi (GDPR Md. 9); az kullanıcıda anonimleştirme güvenilir değil |
| Terfide elle onay | Her birleşme Levent'i bekler (ADR-019'un kaldırdığı kapı); kapı insan değil, hazırlık ve duman testi |
| PR başına geçici ortam | Tek VPS'in belleği; CI zaten PR'ı sınıyor |
| Kubernetes, Dokploy | ADR-064 #6; üç servis için fazla |

## Sonuçlar
- Olumlu: bozuk göç, bozuk Compose, eksik ayar canlıdan önce görülür; geri alma dosyaları da geri alır (`ci-deploy.sh`).
- Olumsuz (kabul): dağıtım birkaç dakika uzar. Hazırlık aynı makinede: çekirdek, disk ve Caddy ortak, makine düşerse ikisi birden düşer.
  **Caddy'nin kendisi hazırlıkta denenmez** (tek Caddy var); bu yüzden terfiden sonra canlı dışarıdan sorulur, cevap yanlışsa imaj ve dosyalar
  kendiliğinden geri döner. Duman testi giriş yapmış bir kullanıcının yolculuğunu yürümez; onu CI'ın API testleri yürür.
  Hazırlıkta elle gezmek için o kimlikle ayrı bir uygulama derlemesi gerekir (Apple hesabında kayıt, Levent).
- `deploy/deploy.sh` (Mac'ten elle) hazırlığı atlar: yalnız CI çalışmadığında.

## Geri dönmenin maliyeti
Düşük: `compose.staging.yaml` durdurulur, iş akışı eski komuta döner.

## Etkilenen
`deploy/`, `.github/workflows/deploy.yml`, `application.yml` (güvenilen alt ağ), `tools/test_deploy.py`; ADR-066 (dağıtım yolu), ADR-082 #7 (alt ağ ve
üyelik) bu kayıtla güncellenir. Kartlar K-1570 … K-1574.

## Doğrulama
`tools/test_deploy.py` (`Staging`, `StagingScript`, `CiDeployCommand`, `TheServices`); 25 Aralık'ta birleşmeden önce VPS'te deneme: canlının imajı
hazırlıkta 60 saniyede hazır oldu, 82 göç uygulandı, iki konteyner toplam ~340 MB; canlı `/health` 200 kaldı.

## Ek 1 (25 Ara, ilk gerçek koşu)
- **Ad:** `staging.getlure.xyz` için DNS kaydı hiç yoktu; agent iki adı birlikte sorup `api`'nin cevabını onun sanmıştı. İlk Deploy koşusu
  hazırlık duman testinde durdu, terfi atlandı, canlı etkilenmedi. Yeni ad `staging.keel-beta.duckdns.org`: DuckDNS alt adları kayıt
  istemeden çözer.
- **Tavuk-yumurta:** hazırlığın dış adresi canlının Caddy'sinde durur. O adres değişirse ilk geçiş elle terfi ister (README › Staging).
- **Kendi kuralımızı çiğnedik:** `staging/passed` dosyasının biçimi tek sürümde değişti; sunucuda kurulu olan eski `ci-deploy` yenisini
  okuyamazdı. Biçim değişikliği iki sürüm ister (önce ikisini de okuyan). Kural dosyanın başında.

## Ek 2 (25 Ara) — dağıtımda kesinti yerine bekleme (K-1578)
Her backend dağıtımı kullanıcıya ~35 saniye 502 gösteriyordu (ölçüldü). Caddy artık bağlantı kuramadığı isteği 45 saniyeye kadar bekletip yeniden
dener (`lb_try_duration`; VPS'te geçici konteynerlerle denendi: ayarlı istek 9 sn sonra 200, ayarsız anında 502; GET ve POST). İki kopyalı
(mavi-yeşil) dağıtım seçilmedi: iki sürüm aynı anda aynı şemada ve zamanlayıcılarla çalışırdı, bu ölçekte karşılığı yok.

## Ek 3 (26 Ara) — GitHub'ın zamanlayıcısı izleme için yetmiyor
`watch.yml` 15 dakikada bire kurulu; ilk 13 saatte ~52 yerine **2** kez koştu (25 Ara 23:04, 26 Ara 02:55 UTC). GitHub zamanlanmış koşuları geciktirir ve
atlar. İş akışı kalır (sertifika ve doğru cevap denetimi için yeterli), ama kesintiyi dakikalar içinde haber vermez. Runner'ı sürekli açık tutan
bir döngü seçilmedi: GitHub Actions'ın amacı değil. Doğru araç ücretsiz bir dış izleme servisi; hesap açmak Levent'te.

# K-1283 devamı: belgeden program, tek ekran (ADR-099 Ek 2)

İlk iş skill `oturum-baslat`. Karar: `plan/kararlar/ADR-099-belgeden-program.md` › Ek 1 ve **Ek 2 (Levent KABUL, 29 Kas)**. Kart K-1283 #884.

## Birleşenler / açıklar
- #885 okuyucu (konumlu sözcük → gün/satır), #886 yerel Swift modülü (PDFKit + Vision) + seçici servisi: BİRLEŞTİ.
- #888 biçim genişletmesi (tablolar, çok hafta, Türkçe sözlü, A1/A2, RPE→RIR, notlar, ret ve kalıntı kuralları) + Ek 2: otomatik birleşmede.
- #887 iki adımlı eski ekran: **birleştirilmez**; tek ekranla değiştirilir (aynı dalda yeniden yaz ya da kapat + yeni PR). İçindeki iyi parçalar:
  `useSaveOwnProgram`, rota `/program-document` + `/onboarding/program-document`, own-program 3. kart, edit-program satırı, copy, kelime bütçesi çözümü.

## Yapılacak (sırayla, TDD)
1. **Taslak modeli** (saf TS, `src/import/`): `ReadDocument` → `DocumentProgram` = gün kartları, her satırın alanları (`name/match`, `sets`, `reps`,
   gün, haftanın günü) için durum `read | inferred | missing` + kaynak metin; hareket olmayan satırlar konumunda `unused` notu. Kaydedilebilirlik:
   yalnız `missing` ve sözleşme engelleri. Aynı adın değişikliği tüm satırlara.
2. **Kendi hareket çıkarımı:** eşleşmeyen ad → `NewCustomExercise` (kind, load, equipment, unilateral) addan sözlükle (`data/import/document-rules.json`
   ya da yeni `own-move-words.json`); çıkarılamayan alan `missing`. Sözleşme: `contracts/openapi.yaml` › NewCustomExercise.
3. **Tek ekran tasarımı:** önce 2-3 yön, simülatörde gerçek veriyle (bkz. `prototip/gorsel-yon/` ve 9c turları), Levent seçer. Dikkat: sürükleme
   (gün içi ve günler arası) + erişilebilir "başka güne taşı"; üst şerit "N okundu · n bak · n eksik"; durum işaretleri; Sıcak defter (ADR-094).
   Eski 3 yön karesi not klasöründe `k1283/k1283-yonler.jpg` (Levent: iki adım yerine tek ekran istedi).
4. Ekranı kodla (ProgramEditor'dan ne alınır, ne yenilenir: gerekçe), `mobile-ui-audit`, bağımsız inceleme (`codex exec review`, kota yoksa Sonnet).
5. Simülatör: **kendi simülatörün `keel-884`** (UDID B7CDC206-6314-47B7-8930-8CB205713DBA; iPhone 16 Pro Max'i NutriScan oturumu da kullanıyor).
   Dev build kurulu (modül içinde). Örnek PDF kabın `Documents/program.pdf`'inde; `.env`'de `EXPO_PUBLIC_DOCUMENT_PREVIEW=file://<kap>/Documents/program.pdf`
   (seçici açılmaz; Levent'in gerçek dosyaları görünmesin). keel-sim'de atılacak `src/app/dev-variants.tsx` var (repoya girmez, sil).
6. Bitti: Ek 2 maddeleri test + simülatörde Levent'in PDF'iyle program kuruldu, PR'lar birleşti, DURUM + `oturumlar/levent.md`. Sonra 1.0.1 için yeni
   production derlemesi (onu üst oturum alır: haber ver).

## Kurallar
Levent'in PDF'i ve içeriği repoya girmez (kişi adı, başkasının programı). Kod gövdesi Codex (`delege.py kota`), yoksa Sonnet; diff'i Opus okur.
K1: test beklentisi değişikliği yok (onboarding-flow ikon listesi 3 kart: Levent onayına sunulacak). Araştırma: not klasörü `k1283/formats-research.md`.

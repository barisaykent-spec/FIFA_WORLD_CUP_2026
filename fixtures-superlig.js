// ============================================================
//  SÜPER LİG 2026-2027 — SADECE 4 BÜYÜK TAKIM
// ============================================================
//
//  Galatasaray, Fenerbahçe, Beşiktaş, Trabzonspor'un ilk 6 haftalık
//  fikstürü (rakipler doğrulanmış kaynaklardan alındı).
//
//  "confirmed: true" olan maçların saati resmi (TFF/yayıncı) olarak kesinleşmiştir,
//  uygulamada "(tahmini)" etiketi görünmez.
//
//  ⚠️ DİĞER SAATLER TAHMİNİDİR. TFF/yayıncı, maçların kesin gün ve saatini
//  genelde o haftaya ~10 gün kala açıklıyor (sezon 14 Ağustos 2026'da
//  başlıyor). Şimdilik her haftanın Pazar günü 19:00'ı yer tutucu
//  olarak kullanıldı. Kesin saatler açıklandıkça bu dosya güncellenip
//  yönetici panelindeki "Süper Lig Fikstürünü Yükle" butonuyla
//  yeniden senkronlanacak (girilen skorlara dokunmaz).
//
//  Yönetici panelinden "Süper Lig Fikstürünü Yükle" butonuna basınca
//  bu maçlar Süper Lig sekmesine eklenir/güncellenir.
// ============================================================

export const SUPER_LIG_FIXTURES = [
  // --- 1. Hafta (14-17 Ağustos 2026 aralığında, kesin gün belli değil) ---
  { home: "Galatasaray",     away: "Çorum FK",       stage: "1. Hafta", kickoff: "2026-08-16T19:00" },
  { home: "Gençlerbirliği",  away: "Fenerbahçe",     stage: "1. Hafta", kickoff: "2026-08-16T19:00" },
  { home: "Beşiktaş",        away: "Eyüpspor",       stage: "1. Hafta", kickoff: "2026-08-16T19:00" },
  { home: "Kasımpaşa",       away: "Trabzonspor",    stage: "1. Hafta", kickoff: "2026-08-16T19:00" },

  // --- 2. Hafta ---
  { home: "Erzurumspor FK",  away: "Galatasaray",    stage: "2. Hafta", kickoff: "2026-08-23T19:00" },
  { home: "Fenerbahçe",      away: "Konyaspor",      stage: "2. Hafta", kickoff: "2026-08-23T19:00" },
  { home: "Alanyaspor",      away: "Beşiktaş",       stage: "2. Hafta", kickoff: "2026-08-23T19:00" },
  { home: "Trabzonspor",     away: "Başakşehir",     stage: "2. Hafta", kickoff: "2026-08-23T19:00" },

  // --- 3. Hafta ---
  { home: "Galatasaray",     away: "Göztepe",        stage: "3. Hafta", kickoff: "2026-08-30T19:00" },
  { home: "Samsunspor",      away: "Fenerbahçe",     stage: "3. Hafta", kickoff: "2026-08-30T19:00" },
  { home: "Beşiktaş",        away: "Çorum FK",       stage: "3. Hafta", kickoff: "2026-08-30T19:00" },
  { home: "Amedspor",        away: "Trabzonspor",    stage: "3. Hafta", kickoff: "2026-08-30T19:00" },

  // --- 4. Hafta (Fenerbahçe - Beşiktaş derbisi) ---
  { home: "Başakşehir",      away: "Galatasaray",    stage: "4. Hafta", kickoff: "2026-09-06T19:00" },
  { home: "Fenerbahçe",      away: "Beşiktaş",       stage: "4. Hafta", kickoff: "2026-09-06T19:00" },
  { home: "Trabzonspor",     away: "Gençlerbirliği", stage: "4. Hafta", kickoff: "2026-09-06T19:00" },

  // --- 5. Hafta ---
  { home: "Galatasaray",     away: "Kocaelispor",    stage: "5. Hafta", kickoff: "2026-09-13T19:00" },
  { home: "Gaziantep FK",    away: "Fenerbahçe",     stage: "5. Hafta", kickoff: "2026-09-13T19:00" },
  { home: "Beşiktaş",        away: "Erzurumspor FK", stage: "5. Hafta", kickoff: "2026-09-13T19:00" },
  { home: "Konyaspor",       away: "Trabzonspor",    stage: "5. Hafta", kickoff: "2026-09-13T19:00" },

  // --- 6. Hafta (Trabzonspor - Galatasaray derbisi) ---
  { home: "Trabzonspor",     away: "Galatasaray",    stage: "6. Hafta", kickoff: "2026-09-20T19:00" },
  { home: "Fenerbahçe",      away: "Eyüpspor",       stage: "6. Hafta", kickoff: "2026-09-20T19:00" },
  { home: "Amedspor",        away: "Beşiktaş",       stage: "6. Hafta", kickoff: "2026-09-20T19:00" },

  // ============================================================
  // 7-13. haftalar: rakipler gerçek/doğrulanmış (kura sırasına göre),
  // ama tam tarih/saat henüz TFF/yayıncı tarafından açıklanmadığı için
  // kickoff boş bırakıldı ("Tarih belirlenecek" olarak gösterilir).
  // Bazı takımların bu aralıktaki 1-2 haftası kaynaklarda bulunamadığı
  // için sahte veri uydurulmadı, o hafta için maç eklenmedi.
  // ============================================================

  // --- 7. Hafta ---
  { home: "Galatasaray",  away: "Kasımpaşa",     stage: "7. Hafta", kickoff: "2026-10-09T20:00" },
  { home: "Rizespor",     away: "Fenerbahçe",    stage: "7. Hafta", kickoff: "" },
  { home: "Beşiktaş",     away: "Kocaelispor",   stage: "7. Hafta", kickoff: "" },

  // --- 8. Hafta ---
  { home: "Gençlerbirliği", away: "Galatasaray",  stage: "8. Hafta", kickoff: "" },
  { home: "Fenerbahçe",     away: "Alanyaspor",   stage: "8. Hafta", kickoff: "" },
  { home: "Trabzonspor",    away: "Beşiktaş",     stage: "8. Hafta", kickoff: "" },

  // --- 9. Hafta (Galatasaray - Fenerbahçe derbisi) ---
  { home: "Galatasaray", away: "Fenerbahçe",   stage: "9. Hafta", kickoff: "" },
  { home: "Rizespor",    away: "Trabzonspor",  stage: "9. Hafta", kickoff: "" },

  // --- 10. Hafta ---
  { home: "Konyaspor",  away: "Galatasaray", stage: "10. Hafta", kickoff: "" },
  { home: "Fenerbahçe", away: "Göztepe",     stage: "10. Hafta", kickoff: "" },
  { home: "Kasımpaşa",  away: "Beşiktaş",    stage: "10. Hafta", kickoff: "" },

  // --- 11. Hafta ---
  { home: "Galatasaray", away: "Amedspor",       stage: "11. Hafta", kickoff: "" },
  { home: "Çorum FK",    away: "Fenerbahçe",     stage: "11. Hafta", kickoff: "" },
  { home: "Beşiktaş",    away: "Gençlerbirliği", stage: "11. Hafta", kickoff: "" },
  { home: "Alanyaspor",  away: "Trabzonspor",    stage: "11. Hafta", kickoff: "" },

  // --- 12. Hafta ---
  { home: "Galatasaray",  away: "Samsunspor",  stage: "12. Hafta", kickoff: "" },
  { home: "Kocaelispor",  away: "Fenerbahçe",  stage: "12. Hafta", kickoff: "" },
  { home: "Konyaspor",    away: "Beşiktaş",    stage: "12. Hafta", kickoff: "" },

  // 13-34. haftalar: rakipler TFF fikstürü (ilk yarı = ikinci yarının tersi
  // olarak doğrulandı). 13-16. hafta saatleri açıklanmış; 17. haftadan sonrakiler
  // TAHMİNİ (Pazar 18:00 yer tutucu) — TFF kesinleştirdikçe güncellenecek.

  // --- 13. Hafta ---
  { home: "Fenerbahçe", away: "Erzurumspor FK", stage: "13. Hafta", kickoff: "2026-11-29T19:00" },
  { home: "Göztepe", away: "Trabzonspor", stage: "13. Hafta", kickoff: "2026-11-30T19:00" },
  { home: "Beşiktaş", away: "Galatasaray", stage: "13. Hafta", kickoff: "2026-11-30T21:00" },

  // --- 14. Hafta ---
  { home: "Galatasaray", away: "Rizespor", stage: "14. Hafta", kickoff: "2026-12-04T20:00", confirmed: true },
  { home: "Başakşehir", away: "Fenerbahçe", stage: "14. Hafta", kickoff: "2026-12-05T19:00", confirmed: true },
  { home: "Trabzonspor", away: "Çorum FK", stage: "14. Hafta", kickoff: "2026-12-06T19:00", confirmed: true },
  { home: "Beşiktaş", away: "Samsunspor", stage: "14. Hafta", kickoff: "2026-12-06T16:00", confirmed: true },

  // --- 15. Hafta ---
  { home: "Eyüpspor", away: "Galatasaray", stage: "15. Hafta", kickoff: "2026-12-12T19:00", confirmed: true },
  { home: "Fenerbahçe", away: "Trabzonspor", stage: "15. Hafta", kickoff: "2026-12-13T19:00", confirmed: true },
  { home: "Gaziantep FK", away: "Beşiktaş", stage: "15. Hafta", kickoff: "2026-12-14T20:00", confirmed: true },

  // --- 16. Hafta ---
  { home: "Galatasaray", away: "Alanyaspor", stage: "16. Hafta", kickoff: "2026-12-19T19:00", confirmed: true },
  { home: "Kasımpaşa", away: "Fenerbahçe", stage: "16. Hafta", kickoff: "2026-12-18T20:00", confirmed: true },
  { home: "Beşiktaş", away: "Rizespor", stage: "16. Hafta", kickoff: "2026-12-20T19:00", confirmed: true },
  { home: "Trabzonspor", away: "Kocaelispor", stage: "16. Hafta", kickoff: "2026-12-21T20:00", confirmed: true },

  // --- 17. Hafta ---
  { home: "Gaziantep FK", away: "Galatasaray", stage: "17. Hafta", kickoff: "2027-01-17T18:00" },
  { home: "Fenerbahçe", away: "Amedspor", stage: "17. Hafta", kickoff: "2027-01-17T18:00" },
  { home: "Erzurumspor FK", away: "Trabzonspor", stage: "17. Hafta", kickoff: "2027-01-17T18:00" },
  { home: "Göztepe", away: "Beşiktaş", stage: "17. Hafta", kickoff: "2027-01-17T18:00" },

  // --- 18. Hafta ---
  { home: "Çorum FK", away: "Galatasaray", stage: "18. Hafta", kickoff: "2027-01-24T18:00" },
  { home: "Fenerbahçe", away: "Gençlerbirliği", stage: "18. Hafta", kickoff: "2027-01-24T18:00" },
  { home: "Trabzonspor", away: "Kasımpaşa", stage: "18. Hafta", kickoff: "2027-01-24T18:00" },
  { home: "Eyüpspor", away: "Beşiktaş", stage: "18. Hafta", kickoff: "2027-01-24T18:00" },

  // --- 19. Hafta ---
  { home: "Galatasaray", away: "Erzurumspor FK", stage: "19. Hafta", kickoff: "2027-01-31T18:00" },
  { home: "Konyaspor", away: "Fenerbahçe", stage: "19. Hafta", kickoff: "2027-01-31T18:00" },
  { home: "Başakşehir", away: "Trabzonspor", stage: "19. Hafta", kickoff: "2027-01-31T18:00" },
  { home: "Beşiktaş", away: "Alanyaspor", stage: "19. Hafta", kickoff: "2027-01-31T18:00" },

  // --- 20. Hafta ---
  { home: "Göztepe", away: "Galatasaray", stage: "20. Hafta", kickoff: "2027-02-07T18:00" },
  { home: "Fenerbahçe", away: "Samsunspor", stage: "20. Hafta", kickoff: "2027-02-07T18:00" },
  { home: "Trabzonspor", away: "Amedspor", stage: "20. Hafta", kickoff: "2027-02-07T18:00" },
  { home: "Çorum FK", away: "Beşiktaş", stage: "20. Hafta", kickoff: "2027-02-07T18:00" },

  // --- 21. Hafta ---
  { home: "Galatasaray", away: "Başakşehir", stage: "21. Hafta", kickoff: "2027-02-14T18:00" },
  { home: "Beşiktaş", away: "Fenerbahçe", stage: "21. Hafta", kickoff: "2027-02-14T18:00" },
  { home: "Gençlerbirliği", away: "Trabzonspor", stage: "21. Hafta", kickoff: "2027-02-14T18:00" },

  // --- 22. Hafta ---
  { home: "Kocaelispor", away: "Galatasaray", stage: "22. Hafta", kickoff: "2027-02-21T18:00" },
  { home: "Fenerbahçe", away: "Gaziantep FK", stage: "22. Hafta", kickoff: "2027-02-21T18:00" },
  { home: "Trabzonspor", away: "Konyaspor", stage: "22. Hafta", kickoff: "2027-02-21T18:00" },
  { home: "Erzurumspor FK", away: "Beşiktaş", stage: "22. Hafta", kickoff: "2027-02-21T18:00" },

  // --- 23. Hafta ---
  { home: "Galatasaray", away: "Trabzonspor", stage: "23. Hafta", kickoff: "2027-02-28T18:00" },
  { home: "Eyüpspor", away: "Fenerbahçe", stage: "23. Hafta", kickoff: "2027-02-28T18:00" },
  { home: "Beşiktaş", away: "Amedspor", stage: "23. Hafta", kickoff: "2027-02-28T18:00" },

  // --- 24. Hafta ---
  { home: "Kasımpaşa", away: "Galatasaray", stage: "24. Hafta", kickoff: "2027-03-07T18:00" },
  { home: "Fenerbahçe", away: "Rizespor", stage: "24. Hafta", kickoff: "2027-03-07T18:00" },
  { home: "Trabzonspor", away: "Samsunspor", stage: "24. Hafta", kickoff: "2027-03-07T18:00" },
  { home: "Kocaelispor", away: "Beşiktaş", stage: "24. Hafta", kickoff: "2027-03-07T18:00" },

  // --- 25. Hafta ---
  { home: "Galatasaray", away: "Gençlerbirliği", stage: "25. Hafta", kickoff: "2027-03-14T18:00" },
  { home: "Alanyaspor", away: "Fenerbahçe", stage: "25. Hafta", kickoff: "2027-03-14T18:00" },
  { home: "Beşiktaş", away: "Trabzonspor", stage: "25. Hafta", kickoff: "2027-03-14T18:00" },

  // --- 26. Hafta ---
  { home: "Fenerbahçe", away: "Galatasaray", stage: "26. Hafta", kickoff: "2027-03-21T18:00" },
  { home: "Trabzonspor", away: "Rizespor", stage: "26. Hafta", kickoff: "2027-03-21T18:00" },
  { home: "Başakşehir", away: "Beşiktaş", stage: "26. Hafta", kickoff: "2027-03-21T18:00" },

  // --- 27. Hafta ---
  { home: "Galatasaray", away: "Konyaspor", stage: "27. Hafta", kickoff: "2027-04-04T18:00" },
  { home: "Göztepe", away: "Fenerbahçe", stage: "27. Hafta", kickoff: "2027-04-04T18:00" },
  { home: "Gaziantep FK", away: "Trabzonspor", stage: "27. Hafta", kickoff: "2027-04-04T18:00" },
  { home: "Beşiktaş", away: "Kasımpaşa", stage: "27. Hafta", kickoff: "2027-04-04T18:00" },

  // --- 28. Hafta ---
  { home: "Amedspor", away: "Galatasaray", stage: "28. Hafta", kickoff: "2027-04-11T18:00" },
  { home: "Fenerbahçe", away: "Çorum FK", stage: "28. Hafta", kickoff: "2027-04-11T18:00" },
  { home: "Trabzonspor", away: "Alanyaspor", stage: "28. Hafta", kickoff: "2027-04-11T18:00" },
  { home: "Gençlerbirliği", away: "Beşiktaş", stage: "28. Hafta", kickoff: "2027-04-11T18:00" },

  // --- 29. Hafta ---
  { home: "Samsunspor", away: "Galatasaray", stage: "29. Hafta", kickoff: "2027-04-18T18:00" },
  { home: "Fenerbahçe", away: "Kocaelispor", stage: "29. Hafta", kickoff: "2027-04-18T18:00" },
  { home: "Eyüpspor", away: "Trabzonspor", stage: "29. Hafta", kickoff: "2027-04-18T18:00" },
  { home: "Beşiktaş", away: "Konyaspor", stage: "29. Hafta", kickoff: "2027-04-18T18:00" },

  // --- 30. Hafta ---
  { home: "Galatasaray", away: "Beşiktaş", stage: "30. Hafta", kickoff: "2027-04-25T18:00" },
  { home: "Erzurumspor FK", away: "Fenerbahçe", stage: "30. Hafta", kickoff: "2027-04-25T18:00" },
  { home: "Trabzonspor", away: "Göztepe", stage: "30. Hafta", kickoff: "2027-04-25T18:00" },

  // --- 31. Hafta ---
  { home: "Rizespor", away: "Galatasaray", stage: "31. Hafta", kickoff: "2027-05-02T18:00" },
  { home: "Fenerbahçe", away: "Başakşehir", stage: "31. Hafta", kickoff: "2027-05-02T18:00" },
  { home: "Çorum FK", away: "Trabzonspor", stage: "31. Hafta", kickoff: "2027-05-02T18:00" },
  { home: "Samsunspor", away: "Beşiktaş", stage: "31. Hafta", kickoff: "2027-05-02T18:00" },

  // --- 32. Hafta ---
  { home: "Galatasaray", away: "Eyüpspor", stage: "32. Hafta", kickoff: "2027-05-09T18:00" },
  { home: "Trabzonspor", away: "Fenerbahçe", stage: "32. Hafta", kickoff: "2027-05-09T18:00" },
  { home: "Beşiktaş", away: "Gaziantep FK", stage: "32. Hafta", kickoff: "2027-05-09T18:00" },

  // --- 33. Hafta ---
  { home: "Alanyaspor", away: "Galatasaray", stage: "33. Hafta", kickoff: "2027-05-16T18:00" },
  { home: "Fenerbahçe", away: "Kasımpaşa", stage: "33. Hafta", kickoff: "2027-05-16T18:00" },
  { home: "Kocaelispor", away: "Trabzonspor", stage: "33. Hafta", kickoff: "2027-05-16T18:00" },
  { home: "Rizespor", away: "Beşiktaş", stage: "33. Hafta", kickoff: "2027-05-16T18:00" },

  // --- 34. Hafta ---
  { home: "Galatasaray", away: "Gaziantep FK", stage: "34. Hafta", kickoff: "2027-05-23T18:00" },
  { home: "Amedspor", away: "Fenerbahçe", stage: "34. Hafta", kickoff: "2027-05-23T18:00" },
  { home: "Trabzonspor", away: "Erzurumspor FK", stage: "34. Hafta", kickoff: "2027-05-23T18:00" },
  { home: "Beşiktaş", away: "Göztepe", stage: "34. Hafta", kickoff: "2027-05-23T18:00" }
];

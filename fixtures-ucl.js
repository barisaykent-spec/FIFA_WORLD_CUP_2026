// ============================================================
//  UEFA ŞAMPİYONLAR LİGİ 2026-2027 — SADECE GALATASARAY & FENERBAHÇE
// ============================================================
//
//  Lig aşaması kurası çekildi, rakipler KESİN. Ama UEFA henüz
//  hangi rakibin hangi tarihte oynanacağını (maç takvimini)
//  açıklamadı — sadece genel pencere biliniyor (1. hafta 8-10
//  Eylül 2026, son hafta 27 Ocak 2027).
//
//  Bu yüzden kickoff alanları BOŞ bırakıldı ("Tarih belirlenecek"
//  olarak gösterilir) — sahte bir tarih uydurmuyoruz. UEFA takvimi
//  açıklayınca bu dosya güncellenip "Şampiyonlar Ligi Fikstürünü
//  Yükle" butonuyla yeniden senkronlanacak (girilen skorlara
//  dokunmadan).
//
//  Beşiktaş'ın Avrupa kupası (Avrupa Ligi mi Konferans Ligi mi)
//  ve rakipleri, play-off sonucu netleşince ayrıca eklenecek.
// ============================================================

export const UCL_FIXTURES = [
  // --- Galatasaray (4 iç saha, 4 deplasman) ---
  { home: "Galatasaray", away: "Barcelona",     stage: "Lig Aşaması", kickoff: "" },
  { home: "PSG",         away: "Galatasaray",   stage: "Lig Aşaması", kickoff: "" },
  { home: "Galatasaray", away: "Aston Villa",   stage: "Lig Aşaması", kickoff: "" },
  { home: "Sporting",    away: "Galatasaray",   stage: "Lig Aşaması", kickoff: "" },
  { home: "Galatasaray", away: "Feyenoord",     stage: "Lig Aşaması", kickoff: "" },
  { home: "Lille",       away: "Galatasaray",   stage: "Lig Aşaması", kickoff: "" },
  { home: "Galatasaray", away: "Stuttgart",     stage: "Lig Aşaması", kickoff: "" },
  { home: "AEK Atina",   away: "Galatasaray",   stage: "Lig Aşaması", kickoff: "" },

  // --- Fenerbahçe (4 iç saha, 4 deplasman) ---
  { home: "Atletico Madrid", away: "Fenerbahçe", stage: "Lig Aşaması", kickoff: "" },
  { home: "Fenerbahçe",      away: "Liverpool",  stage: "Lig Aşaması", kickoff: "" },
  { home: "Aston Villa",     away: "Fenerbahçe", stage: "Lig Aşaması", kickoff: "" },
  { home: "Fenerbahçe",      away: "Roma",       stage: "Lig Aşaması", kickoff: "" },
  { home: "Shakhtar",        away: "Fenerbahçe", stage: "Lig Aşaması", kickoff: "" },
  { home: "Fenerbahçe",      away: "Villarreal", stage: "Lig Aşaması", kickoff: "" },
  { home: "Fenerbahçe",      away: "Slavia Prag",stage: "Lig Aşaması", kickoff: "" },
  { home: "LASK Linz",       away: "Fenerbahçe", stage: "Lig Aşaması", kickoff: "" }
];

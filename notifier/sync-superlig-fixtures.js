/* ============================================================
 *  Süper Lig fikstür (maç + saat) otomatik senkronu
 * ------------------------------------------------------------
 *  TheSportsDB'nin ücretsiz, kayıtsız "test" anahtarı ile
 *  Süper Lig'in (idLeague=4339) 4 büyük takımının (Galatasaray,
 *  Fenerbahçe, Beşiktaş, Trabzonspor) maçlarını çeker ve
 *  Firestore'daki Süper Lig maçlarının SAATİNİ günceller.
 *
 *  ⚠️ SADECE FİKSTÜR (maç + saat). Sonuçlar hâlâ yönetici
 *  panelinden elle giriliyor — bu betik skor yazmaz.
 *
 *  GÜVENLİ TASARIM: Bu betik HİÇBİR ZAMAN maç SİLMEZ. TheSportsDB
 *  verisi kademeli dolduğu için (gelecek haftalar maça birkaç
 *  gün kala eklenir), "API'de yok" demek "maç iptal" anlamına
 *  gelmez — sadece "henüz onaylanmadı" demektir. O yüzden:
 *    - API'de bir maç varsa ve Firestore'da (hafta + takım
 *      isimlerine göre bulanık eşleşmeyle) karşılığı bulunursa,
 *      SADECE o maçın kickoff saatini günceller (merge).
 *    - Karşılığı yoksa (yeni bir hafta, önceden hiç eklenmemiş),
 *      yeni bir maç dokümanı oluşturur.
 *    - Var olan hiçbir maç veya tahmin asla silinmez.
 * ============================================================ */
const admin = require("firebase-admin");

const LEAGUE_ID = "4339"; // TheSportsDB: Turkish Super Lig
const BIG4 = ["Galatasaray", "Fenerbahçe", "Beşiktaş", "Trabzonspor"];
const TSDB_BASE = "https://www.thesportsdb.com/api/v1/json/3"; // ücretsiz, kayıtsız test anahtarı

const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
if (!sa.project_id) {
  console.error("HATA: FIREBASE_SERVICE_ACCOUNT secret'ı eksik veya geçersiz.");
  process.exit(1);
}
admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore();

// Türkçe karakterleri sadeleştirip küçük harfe çevirir
function norm(s) {
  return String(s || "")
    .toLocaleLowerCase("tr")
    .replace(/i̇/g, "i")
    .replace(/[şŞ]/g, "s").replace(/[ğĞ]/g, "g").replace(/[üÜ]/g, "u")
    .replace(/[öÖ]/g, "o").replace(/[çÇ]/g, "c").replace(/[ıİ]/g, "i")
    .replace(/[^a-z0-9]/g, "");
}
function namesMatch(a, b) {
  const x = norm(a), y = norm(b);
  return x === y || x.includes(y) || y.includes(x);
}

// Türkiye futbol sezonu Ağustos'ta başlar (örn. bugün 2026 Nisan ise sezon "2025-2026")
function currentSeason(d = new Date()) {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  return m >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`İstek başarısız (${res.status}): ${url}`);
  return res.json();
}

// TheSportsDB saatleri UTC'dir; Türkiye saati için +3 saat eklenir (DST yok)
function toTsi(dateEvent, strTime) {
  const utc = new Date(`${dateEvent}T${strTime}Z`);
  const tsi = new Date(utc.getTime() + 3 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${tsi.getUTCFullYear()}-${pad(tsi.getUTCMonth() + 1)}-${pad(tsi.getUTCDate())}T${pad(tsi.getUTCHours())}:${pad(tsi.getUTCMinutes())}`;
}

(async () => {
  const season = currentSeason();
  console.log(`Sezon: ${season}, lig: ${LEAGUE_ID}`);

  const [seasonData, nextData] = await Promise.all([
    fetchJson(`${TSDB_BASE}/eventsseason.php?id=${LEAGUE_ID}&s=${season}`),
    fetchJson(`${TSDB_BASE}/eventsnextleague.php?id=${LEAGUE_ID}`)
  ]);
  const rawEvents = [...(seasonData.events || []), ...(nextData.events || [])];

  // Büyük 4 takımın maçlarını, tekilleştirerek filtrele
  const byId = new Map();
  for (const e of rawEvents) {
    if (!BIG4.includes(e.strHomeTeam) && !BIG4.includes(e.strAwayTeam)) continue;
    if (!e.dateEvent || !e.strTime) continue; // saat henüz açıklanmamışsa atla
    byId.set(e.idEvent, e);
  }
  const events = [...byId.values()];
  console.log(`API'de büyük-4 maçı: ${events.length}`);
  if (!events.length) { console.log("Yeni/güncellenecek veri yok, çıkılıyor."); return; }

  const snap = await db.collection("matches").where("tournament", "==", "sl").get();
  const existing = snap.docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() }));

  let updated = 0, created = 0, skipped = 0;
  for (const e of events) {
    const round = parseInt(e.intRound || "0", 10);
    const kickoff = toTsi(e.dateEvent, e.strTime);
    const stage = round ? `${round}. Hafta` : (e.strEvent || "Süper Lig");

    const match = existing.find((m) => {
      const mRound = parseInt((m.stage || "").match(/\d+/)?.[0] || "-1", 10);
      return mRound === round && namesMatch(m.home, e.strHomeTeam) && namesMatch(m.away, e.strAwayTeam);
    });

    if (match) {
      if (match.kickoff !== kickoff || !match.kickoffConfirmed) {
        await match.ref.set({ kickoff, kickoffConfirmed: true }, { merge: true });
        console.log(`↻ Güncellendi (doğrulandı): ${match.home}-${match.away} → ${kickoff}`);
        updated++;
      } else {
        skipped++;
      }
    } else {
      const id = ("fxsl_" + stage + "_" + e.strHomeTeam + "_" + e.strAwayTeam).replace(/[^a-zA-Z0-9_]/g, "-");
      await db.collection("matches").doc(id).set(
        { home: e.strHomeTeam, away: e.strAwayTeam, stage, kickoff, kickoffConfirmed: true, tournament: "sl", finished: false, realHome: null, realAway: null },
        { merge: true }
      );
      console.log(`+ Yeni maç: ${e.strHomeTeam}-${e.strAwayTeam} (${stage}, ${kickoff})`);
      created++;
    }
  }

  console.log(`Bitti. ${created} yeni maç, ${updated} saat güncellendi, ${skipped} zaten güncel.`);
  process.exit(0);
})().catch((e) => { console.error("Beklenmeyen hata:", e); process.exit(1); });

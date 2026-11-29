// Tek seferlik kural testi: boş bir deneme hesabıyla kuralların davranışını dener, sonra temizler.
const fs = require("fs");
const crypto = require("crypto");
const admin = require("firebase-admin");
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore();
const cfg = fs.readFileSync("../firebase-config.js", "utf8");
const API_KEY = /apiKey:\s*"([^"]+)"/.exec(cfg)[1];
const PID = sa.project_id;
const BASE = `https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)/documents`;
let token, uid, pass = 0, fail = 0;
const S = (v) => ({ stringValue: v }), I = (v) => ({ integerValue: String(v) }), B = (v) => ({ booleanValue: v });
const T = (d) => ({ timestampValue: d.toISOString() });

async function call(method, path, body) {
  const r = await fetch(path.startsWith("http") ? path : BASE + path, {
    method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });
  return r.status;
}
const query = (col, league) => call("POST", `${BASE}:runQuery`.replace(BASE, "https://firestore.googleapis.com/v1/projects/" + PID + "/databases/(default)/documents"), {
  structuredQuery: { from: [{ collectionId: col }], ...(league ? { where: { fieldFilter: { field: { fieldPath: "league" }, op: "EQUAL", value: S(league) } } } : {}), limit: 5 }
});
function expect(name, got, want) {
  const ok = Array.isArray(want) ? want.includes(got) : got === want;
  console.log((ok ? "GEÇTİ " : "KALDI ") + name + " → " + got + " (beklenen " + want + ")");
  ok ? pass++ : fail++;
}

(async () => {
  // 1) Yayındaki kural metni depodakiyle aynı mı?
  try {
    const rs = await admin.securityRules().getFirestoreRuleset();
    const live = rs.source[0].content.replace(/\s+/g, "");
    const repo = fs.readFileSync("../firestore.rules", "utf8").replace(/\s+/g, "");
    console.log((live === repo ? "GEÇTİ " : "UYARI ") + "Yayındaki kural metni depodakiyle " + (live === repo ? "aynı" : "FARKLI"));
  } catch (e) { console.log("Kural metni okunamadı:", e.message); }

  // Test maçları: gelecekte biri, geçmişte (bitmemiş) biri
  const ms = await db.collection("matches").get();
  const now = Date.now();
  const future = ms.docs.find(d => d.data().kickoffTs && d.data().kickoffTs.toMillis() > now + 3600e3 && !d.data().finished);
  const past = ms.docs.find(d => d.data().kickoffTs && d.data().kickoffTs.toMillis() < now - 600e3 && !d.data().finished);
  const pastFin = ms.docs.find(d => d.data().kickoffTs && d.data().finished);
  console.log("Test maçları → gelecek:", future ? "var" : "yok", "| geçmiş (bitmemiş):", past ? "var" : "yok", "| bitmiş:", pastFin ? "var" : "yok");

  // Deneme hesabı (anonim)
  const su = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnSecureToken: true })
  }).then(r => r.json());
  token = su.idToken; uid = su.localId;
  if (!token) { console.log("Deneme hesabı açılamadı:", JSON.stringify(su).slice(0, 200)); process.exit(1); }

  try {
    // 2) Giriş yapmış ama profilsiz kişi
    expect("maç okuma (girişli)", await call("GET", "/matches/" + ms.docs[0].id), 200);
    expect("davet kodu belgesini okuma", await call("GET", "/config/aile"), 403);
    expect("yönetici listesini okuma", await call("GET", "/admins"), 403);
    expect("maç değiştirme (yönetici değil)", await call("PATCH", "/matches/" + ms.docs[0].id + "?updateMask.fieldPaths=home", { fields: { home: S("HACK") } }), 403);
    expect("filtresiz kullanıcı listesi", await query("users", null), 403);
    expect("Aile Ligi kullanıcı listesi (profilsiz)", await query("users", "aile"), 403);

    // 3) Aile Ligi'ne yanlış kodla katılma
    const prof = (league, extra = {}) => ({ fields: { name: S("kural-testi"), league: S(league), updatedAt: T(new Date()), ...extra } });
    expect("Aile Ligi'ne YANLIŞ kodla katılma", await call("PATCH", "/users/" + uid, prof("aile", { joinCode: S("yanlis-kod-123") })), 403);
    expect("Aile Ligi'ne kodsuz katılma", await call("PATCH", "/users/" + uid, prof("aile")), 403);

    // 4) Genel Lig'e katılma ve ayrım
    expect("Genel Lig'e katılma", await call("PATCH", "/users/" + uid, prof("genel")), 200);
    expect("Genel Lig listesi (kendi ligi)", await query("users", "genel"), 200);
    expect("Aile Ligi listesi (Genel Lig üyesi)", await query("users", "aile"), 403);
    expect("Aile Ligi tahminleri (Genel Lig üyesi)", await query("predictions", "aile"), 403);
    expect("Genel Lig tahminleri", await query("predictions", "genel"), 200);
    expect("lig değiştirme (genel→aile)", await call("PATCH", "/users/" + uid + "?updateMask.fieldPaths=league", { fields: { league: S("aile") } }), 403);

    // 5) Tahmin kuralları
    const pred = (mid, u, league = "genel", h = 1, a = 0) => ({ fields: { matchId: S(mid), uid: S(u), name: S("kural-testi"), league: S(league), home: I(h), away: I(a), penalty: B(false), ts: T(new Date()) } });
    if (future) {
      const id = future.id + "_" + uid;
      expect("açık maça tahmin yazma", await call("PATCH", "/predictions/" + id, pred(future.id, uid)), 200);
      expect("başkası adına tahmin", await call("PATCH", "/predictions/" + future.id + "_baskasi", pred(future.id, "baskasi")), 403);
      expect("saçma skor (99)", await call("PATCH", "/predictions/" + id, pred(future.id, uid, "genel", 99, 0)), 403);
      expect("yanlış lig alanıyla tahmin", await call("PATCH", "/predictions/" + id, pred(future.id, uid, "aile")), 403);
    }
    if (past) expect("süresi geçmiş maça tahmin (5 dk sonrası)", await call("PATCH", "/predictions/" + past.id + "_" + uid, pred(past.id, uid)), 403);
    else if (pastFin) expect("bitmiş maça tahmin", await call("PATCH", "/predictions/" + pastFin.id + "_" + uid, pred(pastFin.id, uid)), 403);
  } finally {
    // Temizlik
    const preds = await db.collection("predictions").where("uid", "==", uid).get();
    for (const d of preds.docs) await d.ref.delete();
    await db.doc("users/" + uid).delete().catch(() => {});
    await admin.auth().deleteUser(uid).catch(() => {});
    console.log(`\nSonuç: ${pass} geçti, ${fail} kaldı. Deneme hesabı ve kayıtları silindi.`);
  }
  process.exit(fail ? 2 : 0);
})().catch(e => { console.error("Hata:", e.message); process.exit(1); });

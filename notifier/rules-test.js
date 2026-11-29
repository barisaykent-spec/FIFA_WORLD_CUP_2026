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

  // Mevcut bir Aile Ligi üyesi (yönetici hesabı) gibi giriş yap — sadece OKUMA denemeleri
  const ADMIN_UID = (await db.collection("admins").get()).docs[0].id;
  const ct = await admin.auth().createCustomToken(ADMIN_UID);
  const si = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: ct, returnSecureToken: true })
  }).then(r => r.json());
  token = si.idToken;
  if (!token) { console.log("Giriş başarısız"); process.exit(1); }
  expect("üye: kendi profilini okuma", await call("GET", "/users/" + ADMIN_UID), 200);
  expect("üye: Aile Ligi kullanıcıları", await query("users", "aile"), 200);
  expect("üye: Aile Ligi tahminleri", await query("predictions", "aile"), 200);
  expect("üye: maçları okuma", await call("GET", "/matches/" + ms.docs[0].id), 200);
  expect("üye: Genel Lig kullanıcıları (kendi ligi değil)", await query("users", "genel"), 403);
  expect("üye: davet kodu okuma", await call("GET", "/config/aile"), 403);
  expect("yönetici: kendi admin belgesini okuma", await call("GET", "/admins/" + ADMIN_UID), 200);
  expect("yönetici: filtresiz kullanıcı listesi", await query("users", null), 200);
  console.log(`\nSonuç: ${pass} geçti, ${fail} kaldı.`);
  process.exit(fail ? 2 : 0);
})().catch(e => { console.error("Hata:", e.message); process.exit(1); });

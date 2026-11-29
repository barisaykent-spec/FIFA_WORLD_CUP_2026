// Tek seferlik: lig alanı olmayan kullanıcı ve tahminlere lig ekler (yalnızca eksik alanı ekler, silmez).
// Alanı olmayan herkes Aile Ligi'ndedir; tahminin ligi, sahibinin ligidir.
const admin = require("firebase-admin");
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore();
(async () => {
  const us = await db.collection("users").get();
  const lg = {};
  let nu = 0;
  for (const d of us.docs) {
    lg[d.id] = d.data().league || "aile";
    if (!d.data().league) { await d.ref.set({ league: "aile" }, { merge: true }); nu++; }
  }
  const ps = await db.collection("predictions").get();
  let np = 0, orphan = 0;
  let batch = db.batch(), n = 0;
  for (const d of ps.docs) {
    const x = d.data();
    if (x.league) continue;
    if (!lg[x.uid]) orphan++;           // profili olmayan sahibin tahmini: yine de aile
    batch.set(d.ref, { league: lg[x.uid] || "aile" }, { merge: true });
    np++; n++;
    if (n === 400) { await batch.commit(); batch = db.batch(); n = 0; }
  }
  if (n) await batch.commit();
  const after = (await db.collection("predictions").get()).docs.filter(d => !d.data().league).length;
  console.log(`Eklendi: ${nu} oyuncu, ${np} tahmin (sahibi profilsiz: ${orphan}). Kalan eksik tahmin: ${after}`);
  // Maçlar: saati olup damgası olmayanlar, turnuvaya göre
  const ms = await db.collection("matches").get();
  const miss = {};
  ms.docs.forEach(d => { const x = d.data(); if (x.kickoff && !x.kickoffTs) { const t = x.tournament || "wc"; miss[t] = (miss[t] || 0) + 1; } });
  console.log("Zaman damgası eksik maçlar (turnuvaya göre):", JSON.stringify(miss));
  process.exit(0);
})().catch(e => { console.error("Hata:", e.message); process.exit(1); });

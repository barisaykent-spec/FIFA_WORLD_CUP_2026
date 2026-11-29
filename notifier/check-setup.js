// Tek seferlik kurulum kontrolü: sadece varlık bilgisi yazar (davet kodu ve e-posta yazdırılmaz)
const admin = require("firebase-admin");
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore();
(async () => {
  const cfg = await db.doc("config/aile").get();
  const code = cfg.exists ? cfg.data().code : undefined;
  console.log("config/aile var mı:", cfg.exists, "| code alanı:", typeof code, "| uzunluk:", typeof code === "string" ? code.length : "-",
    "| boşluk içeriyor mu:", typeof code === "string" ? /\s/.test(code) : "-");
  const ad = await db.collection("admins").get();
  console.log("admins belgeleri:", ad.docs.map(d => d.id));
  const list = await admin.auth().listUsers(1000);
  const byId = Object.fromEntries(list.users.map(u => [u.uid, u]));
  for (const d of ad.docs) {
    const u = byId[d.id];
    console.log(`admin ${d.id}: Auth kaydı ${u ? "VAR" : "YOK"}, sağlayıcılar: ${u ? u.providerData.map(p => p.providerId).join(",") || "anonim" : "-"}`);
  }
  console.log("Toplam Auth kullanıcısı:", list.users.length,
    "| Google bağlı:", list.users.filter(u => u.providerData.some(p => p.providerId === "google.com")).length);
  const us = await db.collection("users").get();
  const nameOf = Object.fromEntries(us.docs.map(d => [d.id, d.data().name + " (" + (d.data().league || "-") + ")"]));
  for (const u of list.users.filter(u => u.providerData.some(p => p.providerId === "google.com"))) {
    console.log("Google bağlı hesap UID:", u.uid, "| profil:", nameOf[u.uid] || "profil belgesi yok");
  }
  for (const d of ad.docs) console.log("admins UID profili:", nameOf[d.id] || "profil belgesi yok");
  console.log("Profilli kullanıcılar:", Object.entries(nameOf).map(([k, v]) => k.slice(0, 6) + "…=" + v).join("; "));
  console.log("users belgeleri:", us.size, "| lig alanı olmayan:", us.docs.filter(d => !d.data().league).length);
  const ps = await db.collection("predictions").get();
  console.log("tahminler:", ps.size, "| lig alanı olmayan:", ps.docs.filter(d => !d.data().league).length,
    "| lig dağılımı:", JSON.stringify(ps.docs.reduce((a, d) => { const l = d.data().league || "-"; a[l] = (a[l] || 0) + 1; return a; }, {})));
  const ms = await db.collection("matches").get();
  const withK = ms.docs.filter(d => d.data().kickoff);
  console.log("maçlar:", ms.size, "| saati olan:", withK.length, "| zaman damgası (kickoffTs) olan:", withK.filter(d => d.data().kickoffTs).length);
  const noTs = withK.filter(d => !d.data().kickoffTs).map(d => d.id + "(" + (d.data().tournament || "wc") + ")");
  console.log("damgası eksik örnekler:", noTs.slice(0, 8).join(", "));
  process.exit(0);
})().catch(e => { console.error("Hata:", e.message); process.exit(1); });

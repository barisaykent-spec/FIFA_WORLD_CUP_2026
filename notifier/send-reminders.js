/* ============================================================
 *  Maç hatırlatma göndericisi (GitHub Actions cron ile çalışır)
 * ------------------------------------------------------------
 *  Önümüzdeki 24 saatte başlayacak ve kullanıcının tahmin
 *  yapmadığı maçlar için telefona bildirim gönderir.
 *  Aynı maç için aynı kişiye yalnızca bir kez bildirim gider.
 * ============================================================ */
const admin = require("firebase-admin");

const SITE_URL = "https://barisaykent-spec.github.io/FIFA_WORLD_CUP_2026/";
const WINDOW_MS = 24 * 60 * 60 * 1000;

const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
if (!sa.project_id) {
  console.error("HATA: FIREBASE_SERVICE_ACCOUNT secret'ı eksik veya geçersiz.");
  process.exit(1);
}
admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore();
const messaging = admin.messaging();

(async () => {
  const now = Date.now();
  const DRY = process.env.DRY_RUN === "1";
  const chunks = (arr, n) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; };

  // Okuma kotasını korumak için tüm koleksiyonları değil, sadece gereken belgeleri oku.
  const tokensSnap = await db.collection("fcmTokens").get();

  // --- TEST MODU: tüm kayıtlı jetonlara koşulsuz bildirim ---
  if (process.env.TEST_NOTIFY === "1" || process.env.TEST_NOTIFY === "true") {
    const all = [];
    tokensSnap.forEach((d) => { const x = d.data(); if (x.token) all.push(x.token); });
    console.log("Kayıtlı jeton sayısı:", all.length);
    if (!all.length) {
      console.log("Jeton yok — önce uygulamada '🔔 Maç hatırlatmalarını aç' ile izin verilmeli.");
      return;
    }
    const res = await messaging.sendEachForMulticast({
      tokens: all,
      notification: { title: "🔔 Test bildirimi", body: "Dünya Kupası Tahmin Ligi bildirimleri çalışıyor! ⚽" },
      webpush: { fcmOptions: { link: SITE_URL } }
    });
    console.log(`Test: ${res.successCount}/${all.length} bildirim gönderildi.`);
    res.responses.forEach((r, i) => { if (!r.success) console.log("  hata:", r.error && r.error.code); });
    return;
  }

  // Önümüzdeki 24 saatte başlayacak, bitmemiş maçlar (sadece o aralık sorgulanır)
  const matchesSnap = await db.collection("matches")
    .where("kickoffTs", ">=", admin.firestore.Timestamp.fromMillis(now))
    .where("kickoffTs", "<=", admin.firestore.Timestamp.fromMillis(now + WINDOW_MS))
    .get();
  const soon = [];
  matchesSnap.forEach((d) => {
    const m = d.data();
    if (!m.finished) soon.push({ id: d.id, ...m });
  });
  if (!soon.length) { console.log("Yaklaşan maç yok, çıkılıyor."); process.exit(0); }

  // Bu maçlara yapılmış tahminler (matchId_uid) ve daha önce gönderilen hatırlatmalar (uid_matchId)
  const soonIds = soon.map((m) => m.id);
  const predicted = new Set();
  const reminded = new Set();
  for (const ch of chunks(soonIds, 30)) {
    const [ps, rs] = await Promise.all([
      db.collection("predictions").where("matchId", "in", ch).get(),
      db.collection("reminders").where("matchId", "in", ch).get()
    ]);
    ps.forEach((d) => { const p = d.data(); predicted.add(`${p.matchId}_${p.uid}`); });
    rs.forEach((d) => reminded.add(d.id));
  }

  // Kullanıcı başına jetonlar
  const byUid = {}; // uid -> [{ token, ref }]
  tokensSnap.forEach((d) => {
    const x = d.data();
    if (!x.uid || !x.token) return;
    (byUid[x.uid] ||= []).push({ token: x.token, ref: d.ref });
  });

  let totalSent = 0;
  for (const uid of Object.keys(byUid)) {
    const pending = soon.filter(
      (m) => !predicted.has(`${m.id}_${uid}`) && !reminded.has(`${uid}_${m.id}`)
    );
    if (!pending.length) continue;

    const first = pending[0];
    const extra = pending.length - 1;
    const body = extra > 0
      ? `${first.home} - ${first.away} ve ${extra} maç daha. Tahminini yapmayı unutma!`
      : `${first.home} - ${first.away} 24 saat içinde başlıyor. Tahminini yap!`;

    const entries = byUid[uid];
    const tokens = entries.map((e) => e.token);

    if (DRY) { console.log(`[DRY] ${uid}: ${pending.length} maç için bildirim gönderilecekti: ${body}`); continue; }
    let res;
    try {
      res = await messaging.sendEachForMulticast({
        tokens,
        notification: { title: "⚽ Tahmin zamanı!", body },
        webpush: { fcmOptions: { link: SITE_URL } }
      });
    } catch (e) {
      console.error(`Gönderim hatası (${uid}):`, e.message);
      continue;
    }

    totalSent += res.successCount;

    // Geçersiz jetonları temizle
    const cleanup = [];
    res.responses.forEach((r, i) => {
      if (!r.success) {
        const code = (r.error && r.error.code) || "";
        if (code.includes("registration-token-not-registered") || code.includes("invalid-argument")) {
          cleanup.push(entries[i].ref.delete());
        }
      }
    });

    // En az bir bildirim gittiyse bu maçları "hatırlatıldı" işaretle
    if (res.successCount > 0) {
      const batch = db.batch();
      for (const m of pending) {
        batch.set(db.collection("reminders").doc(`${uid}_${m.id}`), {
          uid, matchId: m.id, ts: admin.firestore.FieldValue.serverTimestamp()
        });
      }
      await batch.commit();
    }
    await Promise.allSettled(cleanup);
    console.log(`${uid}: ${res.successCount}/${tokens.length} bildirim, ${pending.length} maç işaretlendi.`);
  }

  console.log(`Bitti. Toplam ${totalSent} bildirim gönderildi.`);
  process.exit(0);
})().catch((e) => { console.error("Beklenmeyen hata:", e); process.exit(1); });

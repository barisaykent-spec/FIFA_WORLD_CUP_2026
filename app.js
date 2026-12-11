// ============================================================
//  Dünya Kupası Aile Tahmin Ligi
// ============================================================
import { firebaseConfig, LIG_ADI, VAPID_KEY, AI_WORKER_URL } from "./firebase-config.js?v=49";
import { FIXTURES } from "./fixtures.js?v=49";
import { SUPER_LIG_FIXTURES } from "./fixtures-superlig.js?v=49";
import { UCL_FIXTURES } from "./fixtures-ucl.js?v=49";
import { UEL_FIXTURES } from "./fixtures-uel.js?v=49";

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, linkWithPopup, signInWithCredential
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, setDoc, getDoc, getDocs, deleteDoc,
  onSnapshot, serverTimestamp, query, deleteField, where, Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getMessaging, getToken, onMessage, isSupported
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";

// ---------- Kurulum kontrolü ----------
if (firebaseConfig.apiKey.startsWith("BURAYA")) {
  document.getElementById("loaderText").innerHTML =
    "⚠️ Kurulum eksik.<br>firebase-config.js dosyasını doldurman gerekiyor.<br>Detay için README.md";
  throw new Error("Firebase ayarlanmamış. firebase-config.js dosyasını doldurun.");
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Kalıcı yerel önbellek: uygulama her açıldığında tüm veriyi baştan indirmez, sadece değişenleri
// çeker (Firestore okuma kotasını ve veri kullanımını çok azaltır). Desteklenmiyorsa normal moda düşer.
let db;
try {
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch (e) {
  db = getFirestore(app);
}

// ---------- Durum ----------
let uid = null;
let myName = localStorage.getItem("wc_name") || "";
let isAdmin = false;   // yönetici yetkisi: Firestore admins/<uid> belgesi (şifre yok)
try { localStorage.removeItem("wc_admin"); } catch (e) {}
let matches = [];          // {id, ...}
let predictions = [];      // {id, matchId, uid, name, home, away}
let users = [];            // {id(uid), name}  (sadece benim ligimdekiler)
let allUsers = [];         // tüm kullanıcılar (lig ayrımı istemcide uygulanır)
let allPredictions = [];   // tüm tahminler
let myLeague = "aile";     // "aile" (özel) ya da "genel"; alanı olmayan eski kullanıcılar Aile Ligi'ndedir
let isAnon = false;
// Güvenlik kuralları yayınlanıp eski kayıtlara "league" alanı eklenince true yapılır:
// o zaman sadece kendi liginin verisi indirilir (Aile Ligi gerçekten özel olur).
const STRICT_QUERIES = true;
const LEAGUE_NAMES = { aile: "🏠 Aile Ligi", genel: "🌍 Genel Lig" };
const leagueOf = (u) => (u && u.league) || "aile";
let activeFilter = "all";
let searchText = "";
let currentMatchId = null;

// Turnuvalar: aktif sezon turnuvaları ayrı izlenir.
// Not: Dünya Kupası bittiği için üst menüden arşive alındı — verisi
// (maçlar, tahminler, puanlar) Firestore'da olduğu gibi duruyor,
// sadece geçiş menüsünde yer kaplamasın diye kaldırıldı.
const TOURNAMENTS = [
  { id: "sl", name: "Süper Lig", icon: "⚽" },
  { id: "ucl", name: "Şampiyonlar Ligi", icon: "⭐" },
  { id: "uel", name: "Avrupa Ligi", icon: "🟠" }
];
let activeTour = localStorage.getItem("wc_tour") || TOURNAMENTS[0].id;
if (!TOURNAMENTS.some(t => t.id === activeTour)) activeTour = TOURNAMENTS[0].id;
// Bir maçın turnuvası (eski kayıtlarda alan yoksa Dünya Kupası sayılır)
const tourOf = (m) => (m && m.tournament) || "wc";

// Yapay zeka analizi yapılandırılmış mı? (Cloudflare Worker adresi girilmişse)
const AI_ENABLED = !!AI_WORKER_URL && !AI_WORKER_URL.startsWith("BURAYA");

// ---------- Kısa yardımcılar ----------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

// Maç saatleri Türkiye saati (TSİ) olarak saklanır ("2026-12-12T19:00"). Saat dilimi yazılı
// değilse +03:00 kabul edilir; böylece yurt dışındaki oyuncular için de doğru hesaplanır.
function kickoffMs(iso) {
  if (!iso) return NaN;
  const s = String(iso);
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : (s.length === 16 ? s + ":00+03:00" : s + "+03:00")).getTime();
}
// Sunucu kuralları için gerçek zaman damgası (boşsa null)
function tsOf(iso) { const t = kickoffMs(iso); return isNaN(t) ? null : Timestamp.fromMillis(t); }

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(kickoffMs(iso));
  if (isNaN(d)) return iso;
  return d.toLocaleString("tr-TR", { day:"2-digit", month:"short", hour:"2-digit", minute:"2-digit" });
}
// Tahminler maç başladıktan 5 dakika sonrasına kadar girilebilir
const PREDICT_GRACE_MS = 5 * 60 * 1000;
function isLocked(m) {
  if (m.finished) return true;
  if (!m.kickoff) return false;
  return kickoffMs(m.kickoff) + PREDICT_GRACE_MS <= Date.now();
}
// Maç başladı mı? (tahmin süresinden bağımsız, "CANLI" göstermek için)
function isStarted(m) {
  if (m.finished) return true;
  if (!m.kickoff) return false;
  return kickoffMs(m.kickoff) <= Date.now();
}
// Maç önümüzdeki 24 saat içinde mi başlıyor? (gece maçlarını kaçırmamak için)
function isSoon(iso) {
  if (!iso) return false;
  const t = kickoffMs(iso);
  if (isNaN(t)) return false;
  const diff = t - Date.now();
  return diff >= 0 && diff <= 24 * 60 * 60 * 1000;
}

// 1 = ev sahibi kazanır, 0 = beraberlik, -1 = deplasman kazanır
const sign = (h, a) => (h > a ? 1 : h < a ? -1 : 0);

// Ülke adı -> bayrak emojisi (Türkçe ve İngilizce isimler)
const FLAGS = {
  "türkiye":"🇹🇷","turkey":"🇹🇷","brezilya":"🇧🇷","brazil":"🇧🇷","almanya":"🇩🇪","germany":"🇩🇪",
  "arjantin":"🇦🇷","argentina":"🇦🇷","fransa":"🇫🇷","france":"🇫🇷","ispanya":"🇪🇸","i̇spanya":"🇪🇸","spain":"🇪🇸",
  "ingiltere":"🏴󠁧󠁢󠁥󠁮󠁧󠁿","i̇ngiltere":"🏴󠁧󠁢󠁥󠁮󠁧󠁿","england":"🏴󠁧󠁢󠁥󠁮󠁧󠁿","hollanda":"🇳🇱","netherlands":"🇳🇱",
  "portekiz":"🇵🇹","portugal":"🇵🇹","hırvatistan":"🇭🇷","croatia":"🇭🇷","italya":"🇮🇹","i̇talya":"🇮🇹","italy":"🇮🇹",
  "belçika":"🇧🇪","belgium":"🇧🇪","abd":"🇺🇸","amerika":"🇺🇸","usa":"🇺🇸","meksika":"🇲🇽","mexico":"🇲🇽",
  "kanada":"🇨🇦","canada":"🇨🇦","japonya":"🇯🇵","japan":"🇯🇵","güney kore":"🇰🇷","south korea":"🇰🇷",
  "avustralya":"🇦🇺","australia":"🇦🇺","fas":"🇲🇦","morocco":"🇲🇦","senegal":"🇸🇳","gana":"🇬🇭","ghana":"🇬🇭",
  "nijerya":"🇳🇬","nigeria":"🇳🇬","kamerun":"🇨🇲","cameroon":"🇨🇲","mısır":"🇪🇬","egypt":"🇪🇬",
  "cezayir":"🇩🇿","algeria":"🇩🇿","tunus":"🇹🇳","tunisia":"🇹🇳","uruguay":"🇺🇾","kolombiya":"🇨🇴","colombia":"🇨🇴",
  "şili":"🇨🇱","chile":"🇨🇱","peru":"🇵🇪","ekvador":"🇪🇨","ecuador":"🇪🇨","paraguay":"🇵🇾","polonya":"🇵🇱","poland":"🇵🇱",
  "isviçre":"🇨🇭","i̇sviçre":"🇨🇭","switzerland":"🇨🇭","danimarka":"🇩🇰","denmark":"🇩🇰","isveç":"🇸🇪","i̇sveç":"🇸🇪","sweden":"🇸🇪",
  "norveç":"🇳🇴","norway":"🇳🇴","sırbistan":"🇷🇸","serbia":"🇷🇸","galler":"🏴󠁧󠁢󠁷󠁬󠁳󠁿","wales":"🏴󠁧󠁢󠁷󠁬󠁳󠁿",
  "iskoçya":"🏴󠁧󠁢󠁳󠁣󠁴󠁿","i̇skoçya":"🏴󠁧󠁢󠁳󠁣󠁴󠁿","scotland":"🏴󠁧󠁢󠁳󠁣󠁴󠁿","irlanda":"🇮🇪","i̇rlanda":"🇮🇪","ireland":"🇮🇪",
  "avusturya":"🇦🇹","austria":"🇦🇹","çekya":"🇨🇿","czechia":"🇨🇿","yunanistan":"🇬🇷","greece":"🇬🇷",
  "ukrayna":"🇺🇦","ukraine":"🇺🇦","katar":"🇶🇦","qatar":"🇶🇦","suudi arabistan":"🇸🇦","saudi arabia":"🇸🇦",
  "iran":"🇮🇷","i̇ran":"🇮🇷","irak":"🇮🇶","i̇rak":"🇮🇶","iraq":"🇮🇶","bae":"🇦🇪","çin":"🇨🇳","china":"🇨🇳",
  "yeni zelanda":"🇳🇿","new zealand":"🇳🇿","kosta rika":"🇨🇷","costa rica":"🇨🇷","panama":"🇵🇦",
  "jamaika":"🇯🇲","jamaica":"🇯🇲","honduras":"🇭🇳","bolivya":"🇧🇴","bolivia":"🇧🇴","venezuela":"🇻🇪",
  "güney afrika":"🇿🇦","south africa":"🇿🇦","bosna hersek":"🇧🇦","bosnia and herzegovina":"🇧🇦",
  "haiti":"🇭🇹","curaçao":"🇨🇼","curacao":"🇨🇼","fildişi sahili":"🇨🇮","ivory coast":"🇨🇮",
  "cabo verde":"🇨🇻","yeşil burun":"🇨🇻","cape verde":"🇨🇻","ürdün":"🇯🇴","jordan":"🇯🇴",
  "demokratik kongo":"🇨🇩","dr kongo":"🇨🇩","dr congo":"🇨🇩","özbekistan":"🇺🇿","uzbekistan":"🇺🇿"
};
const flagOf = (name) => FLAGS[String(name||"").trim().toLowerCase()] || "🏳️";
const teamCell = (name, side) =>
  `<div class="team ${side}"><span class="flag">${flagOf(name)}</span><span class="tname">${esc(name)}</span></div>`;

// Bir tahmin için puan: kazananı +1, kesin skor +1, penaltıya gideceğini bildiyse +1
function scorePred(p, m) {
  if (!m.finished || m.realHome == null || m.realAway == null) return { pts:0, outcome:false, exact:false, penaltyHit:false };
  if (p == null || p.home == null || p.away == null) return { pts:0, outcome:false, exact:false, penaltyHit:false };
  const outcome = sign(p.home, p.away) === sign(m.realHome, m.realAway);
  const exact = p.home === m.realHome && p.away === m.realAway;
  const penaltyHit = !!p.penalty && !!m.penalty;
  return { pts: (outcome ? 1 : 0) + (exact ? 1 : 0) + (penaltyHit ? 1 : 0), outcome, exact, penaltyHit };
}

// Maç eleme turu mu? (grup maçları penaltıya gitmez)
// Penaltı seçeneği sadece Dünya Kupası'nın eleme turlarında (grup değil)
const isKnockout = (m) => !!m && tourOf(m) === "wc" && !/grubu/i.test(m.stage || "");

// ============================================================
//  Başlangıç
// ============================================================
onAuthStateChanged(auth, async (user) => {
  if (!user) { showLoginGate(); return; }   // yeni ziyaretçi: Google ile girmeli
  uid = user.uid;
  isAnon = user.isAnonymous;

  // Kayıtlı profil var mı? (eski anonim kullanıcılar da buradan devam eder)
  let udata = null;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (snap.exists()) udata = snap.data();
  } catch (e) { console.warn("Profil okunamadı:", e); }

  if (udata && udata.name) {
    myName = udata.name;
    myLeague = leagueOf(udata);
    localStorage.setItem("wc_name", myName);
  } else if (isAnon && localStorage.getItem("wc_name")) {
    // Eski anonim kullanıcı (profil belgesi yoksa bile): olduğu gibi Aile Ligi'nde devam
    myName = localStorage.getItem("wc_name");
    myLeague = "aile";
  } else {
    myName = "";
  }

  $("loginGate").classList.add("hidden");
  if (!myName) {
    $("loader").classList.add("hidden");
    // Google adından öneri
    const first = (user.displayName || localStorage.getItem("wc_name") || "").split(" ")[0].slice(0, 20);
    if (first && !$("nameInput").value) $("nameInput").value = first;
    $("nameGate").classList.remove("hidden");
  } else {
    startApp();
  }
});

// ---------- Google ile giriş ----------
const googleProvider = new GoogleAuthProvider();
// LinkedIn / Instagram / Facebook uygulama içi tarayıcıları Google girişini engeller
const IN_APP_BROWSER = /LinkedInApp|FBAN|FBAV|Instagram|Line\/|MicroMessenger/i.test(navigator.userAgent);

function showLoginGate() {
  $("loader").classList.add("hidden");
  $("loginTitle").textContent = LIG_ADI;
  if (IN_APP_BROWSER) {
    const h = $("loginHint");
    h.textContent = "Google girişi bu uygulama içi tarayıcıda çalışmaz. Sağ üstteki ⋮ menüsünden “Tarayıcıda aç” (Chrome/Safari) seçip tekrar dene.";
    h.classList.remove("hidden");
  }
  $("loginGate").classList.remove("hidden");
}
$("googleBtn").addEventListener("click", async () => {
  $("loginError").textContent = "";
  try {
    await signInWithPopup(auth, googleProvider);   // başarılı olunca onAuthStateChanged devam eder
  } catch (e) {
    $("loginError").textContent = authErrFull(e).replace(/\n+/g, " ");
  }
});
function authErrorText(e) {
  const c = (e && e.code) || "";
  if (c.includes("popup-closed") || c.includes("cancelled")) return "Giriş iptal edildi.";
  if (c.includes("popup-blocked")) return "Açılır pencere engellendi. Tarayıcı ayarından izin ver.";
  if (c.includes("unauthorized-domain")) return "Bu adres Firebase'de yetkili değil (yönetici ayarı gerekli).";
  if (c.includes("operation-not-allowed")) return "Google girişi henüz etkinleştirilmemiş (yönetici ayarı gerekli).";
  if (c.includes("network")) return "Bağlantı sorunu. İnternetini kontrol et.";
  return "Giriş yapılamadı. Biraz sonra tekrar dene.";
}
// Hata kodunu da göster (teşhis için)
const authErrFull = (e) => `${authErrorText(e)}\n\n(Hata kodu: ${(e && e.code) || "bilinmiyor"})`;

// Eski anonim kullanıcıyı Google hesabına bağla (kimlik değişmez, puanlar korunur)
async function linkGoogle() {
  const b = $("linkBanner");
  try {
    await linkWithPopup(auth.currentUser, googleProvider);
    isAnon = false;
    b.classList.add("hidden");
    alert("Hesabın Google'a bağlandı. Artık başka cihazdan da aynı hesapla girebilirsin. ✅");
  } catch (e) {
    if ((e.code || "").includes("credential-already-in-use")) {
      if (confirm("Bu Google hesabı daha önce kayıtlı. O hesaba geçilsin mi?\n\nNot: Şu anki hesabındaki puan ve tahminler o hesaba taşınmaz.")) {
        try {
          const cred = GoogleAuthProvider.credentialFromError(e);
          await signInWithCredential(auth, cred);
          location.reload();
        } catch (e2) { alert(authErrFull(e2)); }
      }
    } else if (!(e.code || "").includes("popup-closed")) {
      alert(authErrFull(e));
    }
  }
}

// ---------- İsim + lig kaydı (yeni kullanıcılar) ----------
$("gateTitle").textContent = LIG_ADI;
$("nameSaveBtn").addEventListener("click", saveName);
$("nameInput").addEventListener("keydown", e => { if (e.key === "Enter") saveName(); });
document.querySelectorAll('input[name="leagueSel"]').forEach(r => r.addEventListener("change", () => {
  const aile = document.querySelector('input[name="leagueSel"]:checked').value === "aile";
  $("leagueCode").classList.toggle("hidden", !aile);
}));

async function saveName() {
  const name = $("nameInput").value.trim();
  if (name.length < 2) { $("nameError").textContent = "Lütfen en az 2 harfli bir isim yaz."; return; }
  const league = document.querySelector('input[name="leagueSel"]:checked').value;
  const code = $("leagueCode").value.trim();
  if (league === "aile" && !code) { $("nameError").textContent = "Aile Ligi için davet kodunu yaz."; return; }
  $("nameError").textContent = "";
  try {
    const data = { name, league, updatedAt: serverTimestamp() };
    if (league === "aile") data.joinCode = code;   // sunucu kuralı doğrular, sonra silinir
    await setDoc(doc(db, "users", uid), data, { merge: true });
    if (league === "aile") await setDoc(doc(db, "users", uid), { joinCode: deleteField() }, { merge: true });
  } catch (e) {
    $("nameError").textContent = league === "aile"
      ? "Davet kodu yanlış ya da bağlantı sorunu var."
      : "Kaydedilemedi. Biraz sonra tekrar dene.";
    return;
  }
  myName = name;
  myLeague = league;
  localStorage.setItem("wc_name", name);
  $("nameGate").classList.add("hidden");
  startApp();
}

// ============================================================
//  Yenilikler ekranı: her kullanıcıya, yeni sürümde bir kez gösterilir.
//  Yeni özellik eklenince NEWS_ID'yi değiştirip listeyi güncelle.
// ============================================================
const NEWS_ID = "2026-11-29-son-guncellemeler";
const NEWS_ITEMS = [
  ["🔐", "Google ile güvenli giriş", "Üstteki “Hesabını Google ile güvene al” düğmesiyle hesabını bağla; telefon değiştirsen de puanların kaybolmasın. Şifreni biz görmüyoruz: Google'ın kendi penceresinde giriyorsun. Bizde sadece adın ve tahminlerin saklanır, e-postan kimseye gösterilmez."],
  ["🏠", "Aile Ligi ve 🌍 Genel Lig", "Mevcut oyuncular Aile Ligi'nde kalıyor, puanların ve tahminlerin aynen duruyor. Aile Ligi özel, sadece davet koduyla girilir. Yeni gelenler Genel Lig'de yarışır."],
  ["🎯", "Geçmişimize göre tahmin", "Maç kartındaki 🎯 düğmesi, senin ve ailenin geçmiş tahminlerine bakıp bir skor önerir. ℹ️ düğmesi takımları tanıtmaya devam ediyor."],
  ["⏱️", "Tahmin süresi uzadı", "Maç başladıktan 5 dakika sonrasına kadar tahmin girebilirsin. Süre bitince “Tahmin için verilen süre bitmiştir.” yazar."],
  ["🏆", "Güncel fikstür", "Süper Lig 34. haftaya kadar, Şampiyonlar Ligi ve Avrupa Ligi tarih ve saatleriyle güncel. Liste aktif haftadan başlıyor, geçmiş haftalar en sonda. Saatler Türkiye saatidir."],
  ["🔔", "Hatırlatma bildirimleri", "Tahmin yapmadığın maçlardan önce telefonuna bildirim gelir. Üstteki “Maç hatırlatmalarını aç” düğmesinden açabilirsin."]
];
function showNewsOnce() {
  let seen = null;
  try { seen = localStorage.getItem("wc_news_seen"); } catch (e) {}
  if (seen === NEWS_ID) return;
  $("newsList").innerHTML = NEWS_ITEMS.map(([ic, t, d]) =>
    `<li><span class="ni">${ic}</span><div><b>${esc(t)}</b><span class="nt">${esc(d)}</span></div></li>`).join("");
  $("newsModal").classList.remove("hidden");
  const close = () => {
    $("newsModal").classList.add("hidden");
    try { localStorage.setItem("wc_news_seen", NEWS_ID); } catch (e) {}
  };
  $("newsOkBtn").onclick = close;
  $("newsClose").onclick = close;
  $("newsModal").onclick = (e) => { if (e.target.id === "newsModal") close(); };
}

// ============================================================
//  Uygulamayı başlat + canlı dinleyiciler
// ============================================================
function startApp() {
  $("loader").classList.add("hidden");
  $("app").classList.remove("hidden");
  $("ligName").textContent = LIG_ADI;
  $("meName").textContent = `${myName} ${myLeague === "aile" ? "🏠" : "🌍"}`;
  $("meName").title = LEAGUE_NAMES[myLeague] || "";
  showNewsOnce();

  // Anonim (eski) hesap: Google'a bağlama daveti
  if (isAnon) {
    $("linkBanner").classList.remove("hidden");
    $("linkBanner").addEventListener("click", linkGoogle);
  }

  // İsmimi ve ligimi her ihtimale karşı kaydet (eski kullanıcılara lig alanı böyle eklenir)
  setDoc(doc(db, "users", uid), { name: myName, league: myLeague, updatedAt: serverTimestamp() }, { merge:true })
    .catch(e => console.warn("Profil kaydedilemedi:", e));

  onSnapshot(query(collection(db, "matches")), (snap) => {
    matches = snap.docs.map(d => ({ id:d.id, ...d.data() }));
    matches.sort((a,b) => {
      // "7. Hafta" gibi aşamalar varsa saat bilinmese bile hafta numarasına göre sırala
      const wa = weekNum(a.stage), wb = weekNum(b.stage);
      if (wa != null && wb != null && wa !== wb) return wa - wb;
      return (a.kickoff||"").localeCompare(b.kickoff||"");
    });
    renderMatches(); renderLeaderboard(); renderAdminMatches();
    if (currentMatchId) refreshModal();
  });

  onSnapshot(leagueQ("predictions"), (snap) => {
    allPredictions = snap.docs.map(d => ({ id:d.id, ...d.data() }));
    applyLeagueFilter();
    selfBackfillLeague();
    renderMatches(); renderLeaderboard(); renderAdminUsers();
    if (currentMatchId) refreshModal();
  });

  onSnapshot(leagueQ("users"), (snap) => {
    allUsers = snap.docs.map(d => ({ id:d.id, ...d.data() }));
    applyLeagueFilter();
    renderMatches(); renderLeaderboard(); renderAdminUsers();
    if (currentMatchId) refreshModal();
  });

  setupTabs();
  setupTourSwitch();
  setupSearch();
  setupAdmin();
  setupModal();
  setupAiModal();
  setupNotifications();
  if (isAdmin) showAdminPanel();
  // Yönetici hesabı mı? (admins/{uid} belgesi varsa — şifresiz, hesaba bağlı yetki)
  getDoc(doc(db, "admins", uid)).then(s => {
    if (s.exists() && !isAdmin) { isAdmin = true; showAdminPanel(); }
  }).catch(() => {});
}

const leagueQ = (col) => STRICT_QUERIES
  ? query(collection(db, col), where("league", "==", myLeague))
  : query(collection(db, col));

// Sadece kendi ligimdeki oyuncuları ve onların tahminlerini göster
function applyLeagueFilter() {
  users = allUsers.filter(u => leagueOf(u) === myLeague);
  const ids = new Set(users.map(u => u.id));
  predictions = allPredictions.filter(p => ids.has(p.uid));
}

// Benim eski tahminlerime lig alanını ekle (bir kez; sunucu kurallarına hazırlık)
let backfilled = false;
function selfBackfillLeague() {
  if (backfilled || !uid) return;
  backfilled = true;
  for (const p of allPredictions) {
    if (p.uid === uid && !p.league) {
      setDoc(doc(db, "predictions", p.id), { league: myLeague }, { merge: true }).catch(() => {});
    }
  }
}

// Turnuva geçiş anahtarı (Dünya Kupası / Süper Lig)
function setupTourSwitch() {
  const box = $("tourSwitch");
  if (!box) return;
  box.innerHTML = TOURNAMENTS.map(t =>
    `<button class="tour-btn ${activeTour === t.id ? "active" : ""}" data-tour="${t.id}">${t.icon} ${esc(t.name)}</button>`
  ).join("");
  box.querySelectorAll(".tour-btn").forEach(b => {
    b.addEventListener("click", () => {
      if (activeTour === b.dataset.tour) return;
      activeTour = b.dataset.tour;
      localStorage.setItem("wc_tour", activeTour);
      activeFilter = "all";
      box.querySelectorAll(".tour-btn").forEach(x => x.classList.toggle("active", x.dataset.tour === activeTour));
      if ($("newTour")) $("newTour").value = activeTour;
      renderMatches(); renderLeaderboard(); renderAdminMatches();
    });
  });
}

// ============================================================
//  Bildirimler (Firebase Cloud Messaging)
// ============================================================
let swReg = null;

async function setupNotifications() {
  const btn = $("notifBtn");
  if (!btn) return;

  // Tarayıcı desteklemiyorsa butonu hiç gösterme
  let supported = false;
  try { supported = await isSupported(); } catch { supported = false; }
  if (!supported || !("serviceWorker" in navigator) || !VAPID_KEY || VAPID_KEY.startsWith("BURAYA")) {
    btn.classList.add("hidden");
    return;
  }

  try {
    swReg = await navigator.serviceWorker.register("firebase-messaging-sw.js");
  } catch (e) {
    console.warn("Service worker kaydı başarısız:", e);
    btn.classList.add("hidden");
    return;
  }

  // İzin durumu
  if (Notification.permission === "granted") {
    btn.classList.add("hidden");
    registerFcmToken();
  } else if (Notification.permission === "denied") {
    btn.classList.add("hidden"); // kullanıcı reddetmiş, zorlamayalım
  } else {
    btn.classList.remove("hidden");
  }

  btn.addEventListener("click", async () => {
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      btn.classList.add("hidden");
      registerFcmToken();
    } else {
      btn.textContent = "Bildirim izni verilmedi";
      setTimeout(() => btn.classList.add("hidden"), 2500);
    }
  });

  // Uygulama açıkken bildirim gelirse göster
  try {
    const messaging = getMessaging();
    onMessage(messaging, (payload) => {
      const n = payload.notification || payload.data || {};
      if (swReg) swReg.showNotification(n.title || "⚽ Tahmin zamanı!", {
        body: n.body || "Yaklaşan maçlara tahmin yapmayı unutma.",
        icon: "assets/icon-192.png"
      });
    });
  } catch {}
}

async function registerFcmToken() {
  try {
    const messaging = getMessaging();
    const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: swReg });
    if (!token) return;
    const id = token.replace(/[\/#?]/g, "_").slice(0, 300);
    await setDoc(doc(db, "fcmTokens", id), {
      uid, token, name: myName, updatedAt: serverTimestamp()
    });
  } catch (e) {
    console.warn("Bildirim jetonu alınamadı:", e);
  }
}

function setupSearch() {
  const input = $("matchSearch");
  const clear = $("matchSearchClear");
  if (!input) return;
  input.addEventListener("input", () => {
    searchText = input.value;
    clear.classList.toggle("hidden", !input.value);
    renderMatches();
  });
  clear.addEventListener("click", () => {
    input.value = "";
    searchText = "";
    clear.classList.add("hidden");
    renderMatches();
    input.focus();
  });
}

// ============================================================
//  Sekmeler
// ============================================================
function setupTabs() {
  document.querySelectorAll(".tab").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const page = btn.dataset.page;
      document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
      $("page-" + page).classList.add("active");
      if (page === "league" && activeTour === "wc" && getWcChampion()) {
        launchFireworks($("championFx"));
      }
    });
  });
}

// ============================================================
//  MAÇLAR sayfası
// ============================================================
function myPred(matchId) {
  return predictions.find(p => p.matchId === matchId && p.uid === uid);
}

// Grup maçlarının hepsini tek "Grup Aşaması" başlığı altında göster (veri değişmez)
function displayStage(stage) {
  return /grubu/i.test(stage || "") ? "Grup Aşaması" : (stage || "");
}

// "7. Hafta" -> 7 (Süper Lig gibi hafta bazlı aşamalarda saat belirsiz olsa da doğru sırada gösterir)
function weekNum(stage) {
  const m = /^(\d+)\s*\./.exec(stage || "");
  return m ? parseInt(m[1], 10) : null;
}

// Aktif hafta: henüz oynanmamış / devam eden, tarihi belli en yakın maçın haftası.
// Tarihi hiç belli olmayan haftalar için yedek: oynanmamış en küçük hafta.
function activeWeekOf(list) {
  const now = Date.now() - 3 * 3600 * 1000;
  let best = null;
  for (const m of list) {
    const w = weekNum(m.stage);
    if (w == null || m.finished || !m.kickoff) continue;
    const t = kickoffMs(m.kickoff);
    if (!isNaN(t) && t >= now && (best == null || w < best)) best = w;
  }
  if (best != null) return best;
  for (const m of list) {
    const w = weekNum(m.stage);
    if (w != null && !m.finished && (best == null || w < best)) best = w;
  }
  return best;
}

// Aktif haftadan itibaren sırala; geçmiş haftalar en sona gider
function weekRank(stage, active) {
  const w = weekNum(stage);
  if (w == null || active == null) return 0;
  return w >= active ? w : w + 1000;
}

// Tek bir maç kartının HTML'ini üretir
function matchCardHTML(m) {
  const mp = myPred(m.id);
  const locked = isLocked(m);
  const live = isStarted(m) && !m.finished;
  const soon = isSoon(m.kickoff);

  let scoreHtml;
  if (m.finished && m.realHome != null) {
    scoreHtml = `<div class="score-box">${m.realHome} <span class="sep">-</span> ${m.realAway}</div>`;
  } else if (live) {
    scoreHtml = `<div class="score-box pending live">CANLI</div>`;
  } else {
    scoreHtml = `<div class="score-box pending">VS</div>`;
  }

  // Dünya Kupası dışında, API/yayıncı henüz doğrulamadıysa saat tahminidir
  // (Süper Lig) ya da hiç belli değildir (rakip kesin ama takvim yoksa, örn. UCL)
  const noKickoff = !m.kickoff;
  const isProvisional = !noKickoff && tourOf(m) !== "wc" && !m.kickoffConfirmed && !m.finished && !live;
  const timeHtml = live
    ? `<span class="match-time live-tag"><span class="live-dot"></span>CANLI</span>`
    : m.finished
      ? `<span class="match-time done-tag">Bitti</span>`
      : noKickoff
        ? `<span class="match-time provisional">Tarih belirlenecek</span>`
        : isProvisional
          ? `<span class="match-time provisional">${fmtDate(m.kickoff)} <i>(tahmini)</i></span>`
          : `<span class="match-time">${fmtDate(m.kickoff)}</span>`;

  // Alt bilgi: benim tahminim + sonuç rozeti
  let foot = "";
  if (mp) {
    const sc = scorePred(mp, m);
    let badge = "";
    if (m.finished) {
      if (sc.pts > 0) {
        const parts = [];
        if (sc.exact) parts.push("Tam skor");
        else if (sc.outcome) parts.push("Kazananı bildin");
        if (sc.penaltyHit) parts.push("Penaltı");
        badge = `<span class="badge ${sc.exact ? "exact" : "win"}">✓ ${parts.join(" + ")} +${sc.pts}</span>`;
      } else {
        badge = `<span class="badge lose">✗ Tutmadı</span>`;
      }
    } else {
      badge = `<span class="badge ${locked?"locked":"open"}">${locked?"Kilitli":"Tahmin yapıldı"}</span>`;
    }
    foot = `<span class="mypred">Tahminin: <b>${mp.home} - ${mp.away}</b></span>${badge}`;
  } else {
    const badge = locked
      ? `<span class="badge locked">Kapandı</span>`
      : `<span class="badge open">Tahmin yap →</span>`;
    foot = `<span class="mypred">Henüz tahmin yok</span>${badge}`;
  }

  const infoBtn = AI_ENABLED
    ? `<div class="ai-btns">` +
      (locked ? "" : `<button class="ai-pred-btn" data-aid="${m.id}" title="Geçmişimize göre tahmin önerisi" aria-label="Tahmin önerisi">🎯</button>`) +
      `<button class="ai-info-btn" data-aid="${m.id}" title="Yapay zeka analizi" aria-label="Takım analizi">ℹ️</button></div>`
    : "";

  return `
    <div class="match${soon ? " soon" : ""}" data-id="${m.id}">
      ${infoBtn}
      <div class="match-top">
        <span class="match-stage">${esc(displayStage(m.stage))}${soon ? ` <span class="soon-tag">SON 24 SAAT</span>` : ""}</span>
        ${timeHtml}
      </div>
      <div class="match-row">
        ${teamCell(m.home, "home")}
        ${scoreHtml}
        ${teamCell(m.away, "away")}
      </div>
      <div class="match-foot">${foot}</div>
    </div>`;
}

function renderMatches() {
  // Sadece aktif turnuvanın maçları
  const tourMatches = matches.filter(m => tourOf(m) === activeTour);

  // Filtre butonları (aşamalara göre)
  const activeWeek = activeWeekOf(tourMatches);
  const stages = [...new Set(tourMatches.map(m => displayStage(m.stage)).filter(Boolean))]
    .sort((a, b) => weekRank(a, activeWeek) - weekRank(b, activeWeek));
  const filterBox = $("matchFilters");
  const filters = [["all","Tümü"], ...stages.map(s => [s, s])];
  filterBox.innerHTML = filters.map(([k,label]) =>
    `<button data-f="${esc(k)}" class="${activeFilter===k?"active":""}">${esc(label)}</button>`).join("");
  filterBox.querySelectorAll("button").forEach(b =>
    b.addEventListener("click", () => { activeFilter = b.dataset.f; renderMatches(); }));

  let list = activeFilter === "all" ? tourMatches : tourMatches.filter(m => displayStage(m.stage) === activeFilter);

  // Takım ismine göre arama (Türkçe büyük/küçük harf duyarsız)
  const q = searchText.trim().toLocaleLowerCase("tr");
  if (q) list = list.filter(m => `${m.home} ${m.away}`.toLocaleLowerCase("tr").includes(q));
  list = [...list].sort((a, b) => weekRank(a.stage, activeWeek) - weekRank(b.stage, activeWeek));

  const box = $("matchList");

  if (!list.length) {
    if (q) {
      box.innerHTML = `<div class="empty">"${esc(searchText.trim())}" için maç bulunamadı.</div>`;
      $("matchEmpty").classList.add("hidden");
    } else {
      box.innerHTML = "";
      $("matchEmpty").classList.toggle("hidden", tourMatches.length > 0);
    }
    return;
  }
  $("matchEmpty").classList.add("hidden");

  // Son 24 saatte başlayacak maçlar en üste sabitlenir (çerçeveli kalır)
  const soonList = list.filter(m => isSoon(m.kickoff));
  const restList = list.filter(m => !isSoon(m.kickoff));

  let html = "";
  if (soonList.length) {
    html += `<div class="stage-head soon-head">⏰ SON 24 SAAT</div>`;
    for (const m of soonList) html += matchCardHTML(m);
  }

  let lastStage = null;
  for (const m of restList) {
    const ds = displayStage(m.stage);
    if (ds && ds !== lastStage && activeFilter === "all") {
      html += `<div class="stage-head">${esc(ds)}</div>`;
      lastStage = ds;
    }
    html += matchCardHTML(m);
  }
  box.innerHTML = html;
  box.querySelectorAll(".match").forEach(el =>
    el.addEventListener("click", () => openPredict(el.dataset.id)));
  box.querySelectorAll(".ai-info-btn").forEach(el =>
    el.addEventListener("click", (e) => { e.stopPropagation(); openAiInfo(el.dataset.aid); }));
  box.querySelectorAll(".ai-pred-btn").forEach(el =>
    el.addEventListener("click", (e) => { e.stopPropagation(); openAiPredict(el.dataset.aid); }));
}

// ============================================================
//  LİG sayfası
// ============================================================
// Belirli bir turnuva için sıralama listesini hesaplar
function computeLeaderboardRows(tour) {
  // uid -> { name, pts, exact, outcome, played }
  const table = {};
  // Tüm kullanıcıları (ismi olanları) ekle
  for (const u of users) if (u.name) table[u.id] = { name:u.name, pts:0, exact:0, outcome:0, played:0 };

  for (const p of predictions) {
    const m = matches.find(x => x.id === p.matchId);
    if (!m) continue;
    if (tourOf(m) !== tour) continue;   // sadece istenen turnuva
    if (!table[p.uid]) table[p.uid] = { name:p.name || "?", pts:0, exact:0, outcome:0, played:0 };
    if (m.finished) {
      const sc = scorePred(p, m);
      table[p.uid].pts += sc.pts;
      table[p.uid].played += 1;
      if (sc.exact) table[p.uid].exact += 1;
      if (sc.outcome) table[p.uid].outcome += 1;
    }
  }

  const rows = Object.entries(table).map(([id,v]) => ({ id, ...v }));
  rows.sort((a,b) => b.pts - a.pts || b.exact - a.exact || a.name.localeCompare(b.name));
  return rows;
}

// Final maçı bittiyse Dünya Kupası ligimizin şampiyonunu döner
function getWcChampion() {
  const finalMatch = matches.find(m => tourOf(m) === "wc" && m.stage === "Final" && m.finished);
  if (!finalMatch) return null;
  const rows = computeLeaderboardRows("wc");
  return rows[0] || null;
}

function renderChampionBanner(champion) {
  const box = $("championBanner");
  if (!box) return;
  if (!champion) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  box.classList.remove("hidden");
  box.innerHTML = `
    <div class="champion-fx" id="championFx"></div>
    <div class="champion-trophy">🏆</div>
    <div class="champion-title">DÜNYA KUPASI ŞAMPİYONU</div>
    <div class="champion-name">${esc(champion.name)}</div>
    <div class="champion-sub">${champion.pts} puanla ligimizi kazandı — tebrikler! 🎉</div>
  `;
}

// Şampiyon banner'ının üzerinde havai fişek patlamaları oluşturur
function launchFireworks(container) {
  if (!container) return;
  const colors = ["#ffd83d", "#39ff14", "#4d8dff", "#ff4d6d", "#ffffff", "#ff9d00"];
  const burst = (originX, originY) => {
    for (let i = 0; i < 24; i++) {
      const p = document.createElement("div");
      p.className = "fw-particle";
      const angle = Math.random() * Math.PI * 2;
      const dist = 40 + Math.random() * 90;
      p.style.setProperty("--dx", Math.cos(angle) * dist + "px");
      p.style.setProperty("--dy", Math.sin(angle) * dist + "px");
      p.style.background = colors[Math.floor(Math.random() * colors.length)];
      p.style.left = originX + "%";
      p.style.top = originY + "%";
      p.style.animationDelay = (Math.random() * 0.15) + "s";
      container.appendChild(p);
      setTimeout(() => p.remove(), 1600);
    }
  };
  burst(28, 45);
  setTimeout(() => burst(72, 35), 300);
  setTimeout(() => burst(50, 55), 600);
}

function renderLeaderboard() {
  const rows = computeLeaderboardRows(activeTour);
  const champion = activeTour === "wc" ? getWcChampion() : null;
  renderChampionBanner(champion);

  const box = $("leaderboard");
  if (!rows.length) {
    box.innerHTML = "";
    $("leagueEmpty").classList.remove("hidden");
    return;
  }
  $("leagueEmpty").classList.add("hidden");

  let rank = 0, lastPts = null, lastExact = null, shown = 0;
  box.innerHTML = rows.map(r => {
    shown++;
    if (r.pts !== lastPts || r.exact !== lastExact) { rank = shown; lastPts = r.pts; lastExact = r.exact; }
    const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : rank;
    const topCls = rank <= 3 ? ` top${rank}` : "";
    const meCls = r.id === uid ? " me" : "";
    const initial = (r.name||"?").trim().charAt(0).toUpperCase();
    const hue = [...(r.name||"?")].reduce((s,c)=>s+c.charCodeAt(0),0) % 360;
    return `
      <div class="lb-row${topCls}${meCls}">
        <div class="lb-rank">${medal}</div>
        <div class="lb-avatar" style="background:linear-gradient(135deg,hsl(${hue} 70% 55%),hsl(${(hue+40)%360} 70% 45%))">${esc(initial)}</div>
        <div>
          <div class="lb-name">${esc(r.name)}${r.id===uid?" (sen)":""}</div>
          <div class="lb-sub">${r.outcome} kazanan • ${r.exact} tam • ${r.played} maç</div>
        </div>
        <div class="lb-pts">${r.pts}<span> puan</span></div>
      </div>`;
  }).join("");
}

// ============================================================
//  Tahmin penceresi
// ============================================================
function setupModal() {
  $("predictClose").addEventListener("click", closePredict);
  $("predictModal").addEventListener("click", e => { if (e.target.id === "predictModal") closePredict(); });
  $("predSaveBtn").addEventListener("click", savePrediction);
}

function openPredict(matchId) {
  currentMatchId = matchId;
  $("predMsg").textContent = "";
  $("predictModal").classList.remove("hidden");
  refreshModal();
}
function closePredict() {
  currentMatchId = null;
  $("predictModal").classList.add("hidden");
}

// ============================================================
//  Yapay Zeka Maç Analizi
// ============================================================
function setupAiModal() {
  if (!AI_ENABLED) return;
  $("aiClose").addEventListener("click", closeAiInfo);
  $("aiModal").addEventListener("click", e => { if (e.target.id === "aiModal") closeAiInfo(); });
}

function closeAiInfo() {
  $("aiModal").classList.add("hidden");
}

async function openAiInfo(matchId) {
  const m = matches.find(x => x.id === matchId);
  if (!m) return;

  $("aiModal").classList.remove("hidden");
  $("aiTitle").textContent = "🤖 Yapay Zeka Analizi";
  $("aiTeams").textContent = `${m.home} — ${m.away}`;
  $("aiTeams").dataset.mid = matchId;
  $("aiBody").innerHTML = `<div class="ai-loading"><div class="spinner"></div><p>Analiz hazırlanıyor…</p></div>`;

  if (m.aiComment) { $("aiBody").innerHTML = `<p class="ai-comment">${esc(m.aiComment)}</p>`; return; }

  try {
    const res = await fetch(AI_WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ home: m.home, away: m.away, stage: displayStage(m.stage) })
    });
    if (!res.ok) throw new Error("İstek başarısız");
    const data = await res.json();
    if (!data.comment) throw new Error("Boş cevap");

    // Yorum herkes için ortak kaydedilir; başkası önce yazdıysa (kural: bir kez) sorun değil
    try { await setDoc(doc(db, "matches", m.id), { aiComment: data.comment }, { merge: true }); } catch (e) {}
    if (currentAiMatchId() === matchId) $("aiBody").innerHTML = `<p class="ai-comment">${esc(data.comment)}</p>`;
  } catch (e) {
    $("aiBody").innerHTML = `<p class="ai-error">Analiz alınamadı, birazdan tekrar dene. 😕</p>`;
  }
}

// Bu iki takımın bitmiş maçları + senin ve ailenin tahminleri (isimsiz, kısa özet)
function buildPredictHistory(m) {
  const tour = tourOf(m);
  const teams = new Set([m.home, m.away]);
  const past = matches
    .filter(x => x.finished && x.realHome != null && tourOf(x) === tour && (teams.has(x.home) || teams.has(x.away)))
    .sort((a, b) => (b.kickoff || "").localeCompare(a.kickoff || ""))
    .slice(0, 10);
  const results = past.map(x => {
    const preds = predictions.filter(p => p.matchId === x.id);
    const mine = preds.find(p => p.uid === uid);
    const fam = preds.length
      ? `${(preds.reduce((s, p) => s + p.home, 0) / preds.length).toFixed(1)}-${(preds.reduce((s, p) => s + p.away, 0) / preds.length).toFixed(1)}`
      : null;
    return { home: x.home, away: x.away, real: `${x.realHome}-${x.realAway}`,
             mine: mine ? `${mine.home}-${mine.away}` : null, family: fam };
  });
  // Genel isabet istatistiğim
  let n = 0, exact = 0, outcome = 0;
  for (const p of predictions.filter(p => p.uid === uid)) {
    const x = matches.find(mm => mm.id === p.matchId);
    if (!x || !x.finished || x.realHome == null) continue;
    n++;
    const sc = scorePred(p, x);
    if (sc.exact) exact++;
    if (sc.outcome) outcome++;
  }
  return { results, my: { n, exact, outcome } };
}

async function openAiPredict(matchId) {
  const m = matches.find(x => x.id === matchId);
  if (!m) return;
  $("aiModal").classList.remove("hidden");
  $("aiTitle").textContent = "🎯 Geçmişimize Göre Tahmin";
  $("aiTeams").textContent = `${m.home} — ${m.away}`;
  $("aiTeams").dataset.mid = matchId;
  $("aiBody").innerHTML = `<div class="ai-loading"><div class="spinner"></div><p>Geçmiş tahminlerin inceleniyor…</p></div>`;

  const key = `aip_${matchId}_${uid}`;
  let cached = null;
  try { cached = JSON.parse(sessionStorage.getItem(key) || "null"); } catch (e) {}
  const show = (d) => {
    if (currentAiMatchId() !== matchId) return;
    const sc = d.score ? `<div class="ai-score">Önerilen skor: <b>${esc(d.score)}</b></div>` : "";
    $("aiBody").innerHTML = sc + `<p class="ai-comment">${esc(d.comment)}</p>` +
      `<p class="ai-note">Sadece bir fikir, karar senin. 😉</p>`;
  };
  if (cached && cached.comment) { show(cached); return; }

  try {
    const res = await fetch(AI_WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "predict", home: m.home, away: m.away,
                             stage: displayStage(m.stage), history: buildPredictHistory(m) })
    });
    if (!res.ok) throw new Error("İstek başarısız");
    const data = await res.json();
    if (!data.comment) throw new Error("Boş cevap");
    try { sessionStorage.setItem(key, JSON.stringify(data)); } catch (e) {}
    show(data);
  } catch (e) {
    if (currentAiMatchId() === matchId)
      $("aiBody").innerHTML = `<p class="ai-error">Öneri alınamadı, birazdan tekrar dene. 😕</p>`;
  }
}

function currentAiMatchId() {
  return $("aiModal").classList.contains("hidden") ? null : $("aiTeams").dataset.mid;
}

function refreshModal() {
  const m = matches.find(x => x.id === currentMatchId);
  if (!m) { closePredict(); return; }
  const locked = isLocked(m);
  const mp = myPred(m.id);

  $("predStage").textContent = (m.stage ? m.stage + " • " : "") + fmtDate(m.kickoff);
  $("predHomeName").innerHTML = `<span class="flag-lg">${flagOf(m.home)}</span><span>${esc(m.home)}</span>`;
  $("predAwayName").innerHTML = `<span class="flag-lg">${flagOf(m.away)}</span><span>${esc(m.away)}</span>`;
  $("predHomeScore").value = mp ? mp.home : "";
  $("predAwayScore").value = mp ? mp.away : "";
  $("predHomeScore").disabled = locked;
  $("predAwayScore").disabled = locked;

  // Penaltı tahmini (sadece eleme turu maçlarında)
  const penRow = $("predPenaltyRow");
  const penBox = $("predPenalty");
  if (isKnockout(m)) {
    penRow.classList.remove("hidden");
    penBox.checked = !!(mp && mp.penalty);
    penBox.disabled = locked;
  } else {
    penRow.classList.add("hidden");
    penBox.checked = false;
  }

  if (m.finished && m.realHome != null) {
    $("predKickoff").innerHTML = `Gerçek skor: <b>${m.realHome} - ${m.realAway}</b>` + (m.penalty ? ` 🥅 <b>(Penaltılar)</b>` : "");
  } else if (locked) {
    $("predKickoff").textContent = "Tahmin için verilen süre bitmiştir.";
  } else {
    $("predKickoff").textContent = "Tahminler maç başladıktan 5 dakika sonra kapanır.";
  }

  $("predSaveBtn").style.display = locked ? "none" : "block";

  // Diğerlerinin tahminleri — sadece kilitlendiyse göster (önceden görmek adil değil)
  const others = $("predOthers");
  if (locked) {
    const preds = predictions.filter(p => p.matchId === m.id);
    if (preds.length) {
      preds.sort((a,b) => (a.name||"").localeCompare(b.name||""));
      others.innerHTML = `<h4>Herkesin tahmini</h4>` + preds.map(p => {
        const sc = scorePred(p, m);
        let tag = "";
        if (m.finished) tag = sc.pts > 0 ? (sc.exact ? " 🎯" : " ✓") : " ✗";
        const pen = p.penalty ? " 🥅" : "";
        return `<div class="po-row"><span class="po-name">${esc(p.name)}${p.uid===uid?" (sen)":""}</span>
          <span class="po-score">${p.home} - ${p.away}${pen}${tag}</span></div>`;
      }).join("");
    } else {
      others.innerHTML = `<h4>Herkesin tahmini</h4><div class="po-row"><span class="po-name muted">Kimse tahmin yapmamış.</span></div>`;
    }
  } else {
    others.innerHTML = "";
  }
}

async function savePrediction() {
  const m = matches.find(x => x.id === currentMatchId);
  if (!m) return;
  if (isLocked(m)) {
    $("predMsg").style.color = "var(--red)";
    $("predMsg").textContent = "Tahmin için verilen süre bitmiştir.";
    refreshModal();
    return;
  }
  const h = parseInt($("predHomeScore").value, 10);
  const a = parseInt($("predAwayScore").value, 10);
  if (isNaN(h) || isNaN(a) || h < 0 || a < 0) {
    $("predMsg").style.color = "var(--red)";
    $("predMsg").textContent = "Lütfen iki takım için de skor gir.";
    return;
  }
  const penalty = isKnockout(m) && $("predPenalty").checked;
  await setDoc(doc(db, "predictions", `${m.id}_${uid}`), {
    matchId: m.id, uid, name: myName, league: myLeague, home: h, away: a, penalty, ts: serverTimestamp()
  });
  $("predMsg").style.color = "var(--green)";
  $("predMsg").textContent = "Tahminin kaydedildi! ✓";
  setTimeout(closePredict, 700);
}

// ============================================================
//  YÖNETİCİ
// ============================================================
function setupAdmin() {
  $("adminLogoutBtn").addEventListener("click", () => {
    isAdmin = false;
    $("adminPanel").classList.add("hidden");
    $("adminLogin").classList.remove("hidden");
  });
  $("addMatchBtn").addEventListener("click", addMatch);
  $("loadFixturesBtn").addEventListener("click", loadFixtures);
  $("loadFixturesSLBtn").addEventListener("click", loadFixturesSL);
  if ($("loadFixturesUCLBtn")) $("loadFixturesUCLBtn").addEventListener("click", loadFixturesUCL);
  if ($("loadFixturesUELBtn")) $("loadFixturesUELBtn").addEventListener("click", loadFixturesUEL);
  if ($("backfillLeagueBtn")) $("backfillLeagueBtn").addEventListener("click", backfillLeagues);
}

function showAdminPanel() {
  $("adminLogin").classList.add("hidden");
  $("adminPanel").classList.remove("hidden");
  if ($("newTour")) $("newTour").value = activeTour;
  renderAdminMatches();
  renderAdminUsers();
}

async function addMatch() {
  const home = $("newHome").value.trim();
  const away = $("newAway").value.trim();
  const stage = $("newStage").value.trim();
  const kickoff = $("newKickoff").value;
  const tournament = $("newTour") ? $("newTour").value : activeTour;
  if (!home || !away) { adminMsg("Ev sahibi ve deplasman gerekli.", true); return; }
  const id = "m_" + Date.now() + "_" + Math.random().toString(36).slice(2,7);
  await setDoc(doc(db, "matches", id), {
    home, away, stage, kickoff, kickoffTs: tsOf(kickoff), tournament, finished:false, realHome:null, realAway:null
  });
  $("newHome").value = ""; $("newAway").value = ""; $("newStage").value = ""; $("newKickoff").value = "";
  const tName = (TOURNAMENTS.find(t => t.id === tournament) || {}).name || "";
  adminMsg(`Maç eklendi (${tName}) ✓`, false);
}

async function loadFixtures() {
  if (!FIXTURES.length) { adminMsg("fixtures.js boş.", true); return; }
  const fxId = (f) => ("fx_" + f.stage + "_" + f.home + "_" + f.away).replace(/[^a-zA-Z0-9_]/g, "-");
  const wanted = new Map(FIXTURES.map(f => [fxId(f), f]));

  // Artık listede olmayan eski Dünya Kupası fikstür maçlarını temizle (Süper Lig'e dokunma)
  let removed = 0;
  const snap = await getDocs(collection(db, "matches"));
  for (const d of snap.docs) {
    if (d.id.startsWith("fx") && !wanted.has(d.id) && tourOf(d.data()) === "wc") {
      const preds = allPredictions.filter(p => p.matchId === d.id);
      for (const p of preds) await deleteDoc(doc(db, "predictions", p.id));
      await deleteDoc(doc(db, "matches", d.id));
      removed++;
    }
  }

  // Maçları ekle / güncelle — girilen gerçek skorlara dokunmaz (merge). Bu fikstür Dünya Kupası'dır.
  for (const [id, f] of wanted) {
    await setDoc(doc(db, "matches", id),
      { home: f.home, away: f.away, stage: f.stage || "", kickoff: f.kickoff || "", kickoffTs: tsOf(f.kickoff), tournament: "wc" },
      { merge: true });
  }
  adminMsg(`${wanted.size} maç güncellendi${removed ? `, ${removed} eski temizlendi` : ""} ✓`, false);
}

// Eski kayıtlara lig alanı ekle (alanı olmayan herkes Aile Ligi'ndendir)
async function backfillLeagues() {
  adminMsg("Taranıyor…", false);
  const lg = {};
  let nu = 0, np = 0;
  const us = await getDocs(collection(db, "users"));
  for (const d of us.docs) {
    const x = d.data();
    lg[d.id] = x.league || "aile";
    if (!x.league) { await setDoc(d.ref, { league: "aile" }, { merge: true }); nu++; }
  }
  const ps = await getDocs(collection(db, "predictions"));
  for (const d of ps.docs) {
    const x = d.data();
    if (!x.league) { await setDoc(d.ref, { league: lg[x.uid] || "aile" }, { merge: true }); np++; }
  }
  adminMsg(`Lig alanı eklendi: ${nu} oyuncu, ${np} tahmin ✓`, false);
}

async function loadFixturesSL() {
  if (!SUPER_LIG_FIXTURES.length) { adminMsg("fixtures-superlig.js boş.", true); return; }
  const fxId = (f) => ("fxsl_" + f.stage + "_" + f.home + "_" + f.away).replace(/[^a-zA-Z0-9_]/g, "-");
  const wanted = new Map(SUPER_LIG_FIXTURES.map(f => [fxId(f), f]));

  // Artık listede olmayan eski Süper Lig fikstür maçlarını temizle (Dünya Kupası'na dokunma)
  let removed = 0;
  const snap = await getDocs(collection(db, "matches"));
  for (const d of snap.docs) {
    if (d.id.startsWith("fxsl_") && !wanted.has(d.id) && tourOf(d.data()) === "sl") {
      const preds = allPredictions.filter(p => p.matchId === d.id);
      for (const p of preds) await deleteDoc(doc(db, "predictions", p.id));
      await deleteDoc(doc(db, "matches", d.id));
      removed++;
    }
  }

  // Maçları ekle / güncelle — girilen gerçek skorlara dokunmaz (merge). Bu fikstür Süper Lig'dir.
  for (const [id, f] of wanted) {
    await setDoc(doc(db, "matches", id),
      { home: f.home, away: f.away, stage: f.stage || "", kickoff: f.kickoff || "", kickoffTs: tsOf(f.kickoff), tournament: "sl", ...(f.confirmed ? { kickoffConfirmed: true } : {}) },
      { merge: true });
  }
  adminMsg(`${wanted.size} Süper Lig maçı güncellendi${removed ? `, ${removed} eski temizlendi` : ""} ✓`, false);
}

async function loadFixturesUCL() {
  if (!UCL_FIXTURES.length) { adminMsg("fixtures-ucl.js boş.", true); return; }
  const fxId = (f) => ("fxucl_" + f.stage + "_" + f.home + "_" + f.away).replace(/[^a-zA-Z0-9_]/g, "-");
  const wanted = new Map(UCL_FIXTURES.map(f => [fxId(f), f]));

  // Artık listede olmayan eski Şampiyonlar Ligi fikstür maçlarını temizle
  let removed = 0;
  const snap = await getDocs(collection(db, "matches"));
  for (const d of snap.docs) {
    if (d.id.startsWith("fxucl_") && !wanted.has(d.id) && tourOf(d.data()) === "ucl") {
      const preds = allPredictions.filter(p => p.matchId === d.id);
      for (const p of preds) await deleteDoc(doc(db, "predictions", p.id));
      await deleteDoc(doc(db, "matches", d.id));
      removed++;
    }
  }

  // Maçları ekle / güncelle — girilen gerçek skorlara dokunmaz (merge). Bu fikstür Şampiyonlar Ligi'dir.
  for (const [id, f] of wanted) {
    await setDoc(doc(db, "matches", id),
      { home: f.home, away: f.away, stage: f.stage || "", kickoff: f.kickoff || "", kickoffTs: tsOf(f.kickoff), tournament: "ucl" },
      { merge: true });
  }
  adminMsg(`${wanted.size} Şampiyonlar Ligi maçı güncellendi${removed ? `, ${removed} eski temizlendi` : ""} ✓`, false);
}

async function loadFixturesUEL() {
  if (!UEL_FIXTURES.length) { adminMsg("fixtures-uel.js boş.", true); return; }
  const fxId = (f) => ("fxuel_" + f.stage + "_" + f.home + "_" + f.away).replace(/[^a-zA-Z0-9_]/g, "-");
  const wanted = new Map(UEL_FIXTURES.map(f => [fxId(f), f]));

  // Artık listede olmayan eski Avrupa Ligi fikstür maçlarını temizle
  let removed = 0;
  const snap = await getDocs(collection(db, "matches"));
  for (const d of snap.docs) {
    if (d.id.startsWith("fxuel_") && !wanted.has(d.id) && tourOf(d.data()) === "uel") {
      const preds = allPredictions.filter(p => p.matchId === d.id);
      for (const p of preds) await deleteDoc(doc(db, "predictions", p.id));
      await deleteDoc(doc(db, "matches", d.id));
      removed++;
    }
  }

  // Maçları ekle / güncelle — girilen gerçek skorlara dokunmaz (merge). Bu fikstür Avrupa Ligi'dir.
  for (const [id, f] of wanted) {
    await setDoc(doc(db, "matches", id),
      { home: f.home, away: f.away, stage: f.stage || "", kickoff: f.kickoff || "", kickoffTs: tsOf(f.kickoff), tournament: "uel" },
      { merge: true });
  }
  adminMsg(`${wanted.size} Avrupa Ligi maçı güncellendi${removed ? `, ${removed} eski temizlendi` : ""} ✓`, false);
}

function adminMsg(text, isError) {
  const el = $("adminMsg");
  el.style.color = isError ? "var(--red)" : "var(--green)";
  el.textContent = text;
  setTimeout(() => { el.textContent = ""; }, 3000);
}

function renderAdminMatches() {
  if (!isAdmin) return;
  const box = $("adminMatchList");
  if (!box) return;
  const tourMatches = matches.filter(m => tourOf(m) === activeTour);
  if (!tourMatches.length) { box.innerHTML = `<p class="muted">Bu turnuvada henüz maç yok. Yukarıdan ekleyebilirsin.</p>`; return; }

  box.innerHTML = tourMatches.map(m => `
    <div class="amatch" data-id="${m.id}">
      <div class="amatch-top">${esc(m.home)} - ${esc(m.away)}</div>
      <div class="amatch-sub">${esc(m.stage||"")} • ${fmtDate(m.kickoff)} ${m.finished?"• ✅ bitti":""}</div>
      <div class="amatch-row">
        <input type="number" min="0" class="ah" value="${m.realHome ?? ""}" placeholder="0" />
        <span>-</span>
        <input type="number" min="0" class="aa" value="${m.realAway ?? ""}" placeholder="0" />
        <button class="amatch-save">Kaydet</button>
      </div>
      ${isKnockout(m) ? `<label class="amatch-pen"><input type="checkbox" class="apen" ${m.penalty ? "checked" : ""}/> 🥅 Maç penaltılara gitti</label>` : ""}
      <button class="amatch-del">Maçı sil</button>
    </div>`).join("");

  box.querySelectorAll(".amatch").forEach(el => {
    const id = el.dataset.id;
    el.querySelector(".amatch-save").addEventListener("click", async () => {
      const h = parseInt(el.querySelector(".ah").value, 10);
      const a = parseInt(el.querySelector(".aa").value, 10);
      if (isNaN(h) || isNaN(a)) { adminMsg("İki skoru da gir.", true); return; }
      const penBox = el.querySelector(".apen");
      const penalty = penBox ? penBox.checked : false;
      await setDoc(doc(db, "matches", id), { realHome:h, realAway:a, finished:true, penalty }, { merge:true });
      adminMsg("Skor kaydedildi, tahminler değerlendirildi ✓", false);
    });
    el.querySelector(".amatch-del").addEventListener("click", async () => {
      if (!confirm("Bu maç ve tüm tahminleri silinsin mi?")) return;
      await deleteDoc(doc(db, "matches", id));
      // İlgili tahminleri de sil
      const preds = allPredictions.filter(p => p.matchId === id);
      for (const p of preds) await deleteDoc(doc(db, "predictions", p.id));
      adminMsg("Maç silindi.", false);
    });
  });
}

function renderAdminUsers() {
  if (!isAdmin) return;
  const box = $("adminUserList");
  if (!box) return;
  const list = users.filter(u => u.name);
  if (!list.length) { box.innerHTML = `<p class="muted">Henüz oyuncu yok.</p>`; return; }
  list.sort((a,b) => (a.name||"").localeCompare(b.name||""));

  box.innerHTML = list.map(u => {
    const cnt = predictions.filter(p => p.uid === u.id).length;
    return `
      <div class="amatch urow" data-id="${u.id}">
        <div>
          <div class="amatch-top">${esc(u.name)}${u.id===uid?" (sen)":""}</div>
          <div class="amatch-sub">${cnt} tahmin</div>
        </div>
        <button class="urow-del">🗑️ Sil</button>
      </div>`;
  }).join("");

  box.querySelectorAll(".urow").forEach(el => {
    el.querySelector(".urow-del").addEventListener("click", async () => {
      const id = el.dataset.id;
      const u = users.find(x => x.id === id);
      if (!confirm(`"${u?.name || "?"}" oyuncusu ve tüm tahminleri silinsin mi?`)) return;
      const preds = allPredictions.filter(p => p.uid === id);
      for (const p of preds) await deleteDoc(doc(db, "predictions", p.id));
      await deleteDoc(doc(db, "users", id));
      adminMsg("Oyuncu silindi.", false);
    });
  });
}

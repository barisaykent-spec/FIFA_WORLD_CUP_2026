/* ============================================================
 *  YAPAY ZEKA MAÇ ANALİZİ — Cloudflare Worker
 * ------------------------------------------------------------
 *  Bu dosya bir Cloudflare Worker'dır. Uygulamanın (GitHub Pages)
 *  içine Groq API anahtarını doğrudan yazamayız (herkes görür ve
 *  kötüye kullanabilir) — bu yüzden anahtar burada, gizli bir
 *  ortam değişkeni (secret) olarak saklanır. Uygulama sadece bu
 *  Worker'ın adresine istek atar, Worker da Groq'a bağlanıp
 *  cevabı geri döner.
 *
 *  ⚙️ KURULUM (tek seferlik, ~5 dakika):
 *  1) https://console.groq.com adresinden ücretsiz kayıt ol
 *     (kart istemez) → sol menü "API Keys" → "Create API Key"
 *     → oluşan anahtarı kopyala.
 *  2) https://dash.cloudflare.com adresinden ücretsiz kayıt ol
 *     (kart istemez) → sol menü "Workers & Pages" → "Create"
 *     → "Create Worker" (Hello World şablonu) → bir isim ver
 *     (örn. "wc-ai-analiz") → Deploy.
 *  3) Deploy olan Worker'ı aç → "Edit code" → içindeki örnek kodu
 *     SİL, bu dosyanın TAMAMINI yapıştır → sağ üstten "Deploy".
 *  4) Worker sayfasında "Settings" → "Variables and Secrets" →
 *     "Add" → İsim: GROQ_API_KEY, Değer: (1. adımda aldığın anahtar)
 *     → tipini "Secret" seç → Save & Deploy.
 *  5) Worker'ın adresi (örn. https://wc-ai-analiz.SENIN-ADIN.workers.dev)
 *     sayfanın üstünde görünür. Bu adresi kopyala ve bana gönder —
 *     ben firebase-config.js dosyasına ekleyip yayınlayacağım.
 * ============================================================ */

const ALLOWED_ORIGIN = "https://barisaykent-spec.github.io";
const MODEL = "openai/gpt-oss-120b";

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") {
      return new Response("Sadece POST kabul edilir.", { status: 405, headers: cors });
    }

    let body;
    try { body = await request.json(); } catch {
      return new Response(JSON.stringify({ error: "Geçersiz istek gövdesi." }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const home = String(body.home || "").slice(0, 60).trim();
    const away = String(body.away || "").slice(0, 60).trim();
    const stage = String(body.stage || "").slice(0, 60).trim();
    if (!home || !away) {
      return new Response(JSON.stringify({ error: "home/away gerekli." }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const mode = body.mode === "predict" ? "predict" : "intro";
    // Tahmin modunda istemciden gelen kısa geçmiş özeti (sınırlandırılmış ve temizlenmiş)
    let historyText = "";
    if (mode === "predict" && body.history && typeof body.history === "object") {
      const clip = (v, n) => String(v == null ? "-" : v).slice(0, n);
      const rs = Array.isArray(body.history.results) ? body.history.results.slice(0, 10) : [];
      historyText = rs.map(r =>
        `${clip(r.home, 40)} - ${clip(r.away, 40)}: gerçek ${clip(r.real, 8)}, benim tahminim ${clip(r.mine, 8)}, ailenin ortalaması ${clip(r.family, 8)}`
      ).join("\n");
      const my = body.history.my || {};
      historyText += `\nBenim genel isabetim: ${Number(my.n) || 0} bitmiş maçta ${Number(my.outcome) || 0} kez kazananı, ${Number(my.exact) || 0} kez tam skoru bildim.`;
    }

    const prompt = mode === "predict"
      ? `${stage ? stage + " maçı: " : ""}${home} - ${away}.\n` +
        `Aile içi eğlenceli bir tahmin ligi oynuyoruz. Aşağıda bu takımların uygulamada kayıtlı geçmiş maçları, benim ve ailenin bu maçlara yaptığı tahminler var:\n` +
        `${historyText || "(henüz geçmiş veri yok)"}\n\n` +
        `Bu verilere ve takımların genel durumuna bakarak, tahmin alışkanlıklarımdan (hangi skorları yazıyorum, ev sahibini mi seviyorum, çok gol mü yazıyorum) ` +
        `kısa bir yorum yap ve bu maç için bir skor öner. Veri azsa bunu söyle, uydurma. 60-90 kelime, samimi Türkçe, bahis/oran dili yok. ` +
        `Cevabın EN SON satırı sadece şu biçimde olsun: SKOR: 2-1 (ev sahibi-deplasman)`
      : `${stage ? stage + " maçı: " : ""}${home} - ${away}.\n` +
      `Bu iki futbol takımını karşılaştıran, samimi ve eğlenceli bir yorum yaz. ` +
      `Oyun tarzları, güçlü/zayıf yönleri ve varsa aralarındaki rekabeti kısaca değerlendir. ` +
      `80-110 kelime, akıcı Türkçe. Kesin skor tahmini verme, bahis/oran dili kullanma — ` +
      `sadece futbolseverlere yönelik keyifli bir ön analiz olsun.`;

    let groqRes;
    try {
      groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.GROQ_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: "system", content: "Sen samimi, esprili ve bilgili bir futbol yorumcususun. Kısa, akıcı Türkçe yazarsın." },
            { role: "user", content: prompt }
          ],
          temperature: 0.8,
          max_tokens: 450,
          reasoning_effort: "low"
        })
      });
    } catch (e) {
      return new Response(JSON.stringify({ error: "Groq bağlantı hatası." }), { status: 502, headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (!groqRes.ok) {
      const detail = await groqRes.text();
      return new Response(JSON.stringify({ error: "Groq isteği başarısız.", detail: detail.slice(0, 300) }),
        { status: 502, headers: { ...cors, "Content-Type": "application/json" } });
    }

    const data = await groqRes.json();
    let comment = data.choices?.[0]?.message?.content?.trim() || "Yorum alınamadı, tekrar dene.";
    let score = null;
    if (mode === "predict") {
      const sm = /SKOR:\s*(\d{1,2})\s*[-–]\s*(\d{1,2})\s*$/im.exec(comment);
      if (sm) { score = `${sm[1]}-${sm[2]}`; comment = comment.replace(sm[0], "").trim(); }
    }

    return new Response(JSON.stringify({ comment, score }), { headers: { ...cors, "Content-Type": "application/json" } });
  }
};

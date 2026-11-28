// Портфолио — сервер. Node.js 18+ керек, басқа пакет қажет емес.
// Іске қосу:  ADMIN_PIN=1234 node server.js
// Render-де: Environment → ADMIN_PIN қос. Деректер сақталып тұруы үшін Disk қосып,
// DATA_DIR айнымалысына сол дисктің жолын жаз (мысалы /var/data).
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || __dirname;
const DATA_FILE = path.join(DATA_DIR, "data.json");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const PUBLIC_DIR = path.join(__dirname, "public");
const ADMIN_PIN = process.env.ADMIN_PIN || crypto.randomBytes(3).toString("hex");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
console.log("Admin PIN:", process.env.ADMIN_PIN ? "(ADMIN_PIN айнымалысынан)" : ADMIN_PIN + " (кездейсоқ — ADMIN_PIN орнатыңыз)");

/* ---------------- бастапқы деректер ---------------- */
const TEXT_KEYS = ["brand","heroKicker","name","role","intro","ctaPrimary","ctaSecondary",
  "worksTitle","worksLead","allLabel","aboutTitle","about","skillsTitle","skills",
  "contactTitle","contactLead","email","telegram","instagram","tiktok","phone","location","footer"];
function seed() {
  return {
    texts: {
      brand: "ibutux", heroKicker: "Портфолио · 2026", name: "Аян Игілік",
      role: "Веб-дизайнер",
      intro: "Мен 16 жастағы жас дизайнермін. Кез келген сайт дизайнын мінсіз етеміз.",
      ctaPrimary: "Жұмыстарды көру", ctaSecondary: "Байланысу",
      worksTitle: "Жұмыстар", worksLead: "Таңдаулы жобалар. Әрқайсысын ашып толық көруге болады.", allLabel: "Барлығы",
      aboutTitle: "Мен туралы",
      about: "Мен 16 жастағы жас веб-дизайнермін, Ақтаудан. Сайттардың дизайнын жасап, оларды HTML, CSS және JavaScript арқылы өзім іске қосамын. Әр жобада әдемілік пен ыңғайлылықты бірінші орынға қоямын.",
      skillsTitle: "Дағдылар", skills: "HTML, CSS, JavaScript, Веб-дизайн",
      contactTitle: "Байланыс", contactLead: "Жоба туралы жазыңыз — жауап беремін.",
      email: "kolank2010@gmail.com", telegram: "@ibutux", instagram: "", tiktok: "", phone: "", location: "Ақтау, Қазақстан",
      footer: "© 2026 Аян Игілік · ibutux"
    },
    settings: { theme: "paper", accent: "#1b1b1a", font: "sans", radius: "soft", columns: 3, motion: true },
    works: [{
      id: "a782digital1", title: "A782 DIGITAL", category: "Веб-сайт", year: "2026",
      summary: "Ойындағы чаттарды табуды оңайлататын сайт. Сайтқа кірген ойыншылар приз ұтып ала алады.",
      description: "A782 DIGITAL сайтын ойыншыларға ойын чаттарын тез әрі оңай табу үшін жасадым: Minecraft, Standoff 2, Clash of Clans чаттары бір жерде жиналған. Сайтқа кіріп, тіркелген ойыншылар ұтыс ойындарына қатысып, приз ала алады (мысалы, Robux немесе Free Fire алмастары). Сонымен қатар стримдер, Minecraft Hub және модпактар бөлімдері бар. Сайт қазақ, орыс және ағылшын тілдерінде, қараңғы және жарық тақырыпта жұмыс істейді. Дизайнын да, кодын да (HTML, CSS, JavaScript) өзім жасадым.",
      link: "https://a782.onrender.com", linkLabel: "Сайтты ашу",
      images: ["/uploads/a782a0000001.webp","/uploads/a782a0000002.webp","/uploads/a782a0000003.webp","/uploads/a782a0000004.webp"],
      featured: true, createdAt: "2026-11-29T00:00:00.000Z"
    }]
  };
}
let db;
try { db = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch { db = seed(); }
db.texts = { ...seed().texts, ...(db.texts || {}) };
db.settings = { ...seed().settings, ...(db.settings || {}) };
db.works = Array.isArray(db.works) ? db.works : [];
function save() {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}
if (!fs.existsSync(DATA_FILE)) save();

/* ---------------- көмекшілер ---------------- */
const str = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const uid = () => crypto.randomBytes(6).toString("hex");
const fail = (status, code) => { throw Object.assign(new Error(code), { status, code }); };
const safeUrl = v => { const s = str(v, 500); return /^https?:\/\/\S+$/i.test(s) ? s : ""; };
const THEMES = ["paper","snow","sand","sage","graphite","night"];
const FONTS = ["sans","serif","mono"];
const isColor = v => /^#[0-9a-f]{6}$/i.test(String(v || ""));
const isUpload = v => /^\/uploads\/[a-f0-9]{12}\.(webp|jpg|png)$/.test(String(v || ""));

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error("too_large"), { status: 413, code: "too_large" })); req.destroy(); }
      else chunks.push(c);
    });
    req.on("end", () => {
      if (!size) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch { reject(Object.assign(new Error("invalid"), { status: 400, code: "invalid" })); }
    });
    req.on("error", reject);
  });
}
const send = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};

/* ---------------- админ сессиясы ---------------- */
const tokens = new Map();
const hits = new Map();
const isAdmin = req => {
  const t = req.headers["x-admin-token"];
  const exp = t && tokens.get(t);
  if (exp && exp > Date.now()) return true;
  if (t) tokens.delete(t);
  return false;
};

function cleanWork(b, old = {}) {
  const title = str(b.title, 120);
  if (!title) fail(400, "title_required");
  const images = (Array.isArray(b.images) ? b.images : []).filter(isUpload).slice(0, 12);
  return {
    id: old.id || uid(), title,
    category: str(b.category, 40), year: str(b.year, 12),
    summary: str(b.summary, 240), description: str(b.description, 4000),
    link: safeUrl(b.link), linkLabel: str(b.linkLabel, 40),
    images, featured: !!b.featured,
    createdAt: old.createdAt || new Date().toISOString()
  };
}
function removeUnused(before) {
  const used = new Set(db.works.flatMap(w => w.images));
  for (const img of before) if (!used.has(img)) fs.rm(path.join(DATA_DIR, img), () => {});
}

async function route(req, url) {
  const p = url.pathname, m = req.method;
  if (m === "GET" && p === "/api/site") return [200, { texts: db.texts, settings: db.settings, works: db.works }];

  if (m === "POST" && p === "/api/admin/login") {
    const ip = req.socket.remoteAddress;
    const h = hits.get(ip) || { n: 0, t: Date.now() };
    if (Date.now() - h.t > 15 * 60e3) { h.n = 0; h.t = Date.now(); }
    if (h.n >= 10) fail(429, "too_many");
    const pin = String((await readBody(req)).pin || "");
    const ok = pin.length === ADMIN_PIN.length && crypto.timingSafeEqual(Buffer.from(pin), Buffer.from(ADMIN_PIN));
    if (!ok) { h.n++; hits.set(ip, h); fail(403, "bad_pin"); }
    const t = crypto.randomBytes(24).toString("hex");
    tokens.set(t, Date.now() + 12 * 3600e3);
    return [200, { token: t }];
  }
  if (!p.startsWith("/api/admin/")) return [404, { error: "not_found" }];
  if (!isAdmin(req)) fail(401, "admin_required");

  if (m === "PUT" && p === "/api/admin/texts") {
    const b = await readBody(req, 128 * 1024);
    for (const k of TEXT_KEYS) if (k in b) db.texts[k] = str(b[k], ["about","intro","description"].includes(k) ? 4000 : 400);
    save(); return [200, { texts: db.texts }];
  }
  if (m === "PUT" && p === "/api/admin/settings") {
    const b = await readBody(req);
    const s = db.settings;
    if (THEMES.includes(b.theme)) s.theme = b.theme;
    if (isColor(b.accent)) s.accent = b.accent;
    if (FONTS.includes(b.font)) s.font = b.font;
    if (["sharp","soft","round"].includes(b.radius)) s.radius = b.radius;
    if ([2,3].includes(Number(b.columns))) s.columns = Number(b.columns);
    if (typeof b.motion === "boolean") s.motion = b.motion;
    save(); return [200, { settings: s }];
  }
  if (m === "POST" && p === "/api/admin/upload") {
    const b = await readBody(req, 8 * 1024 * 1024);
    const mt = String(b.data || "").match(/^data:image\/(webp|jpeg|png);base64,([a-z0-9+/=]+)$/i);
    if (!mt) fail(400, "bad_image");
    const buf = Buffer.from(mt[2], "base64");
    if (buf.length > 6 * 1024 * 1024) fail(413, "too_large");
    const ext = mt[1].toLowerCase() === "jpeg" ? "jpg" : mt[1].toLowerCase();
    const name = crypto.randomBytes(6).toString("hex") + "." + ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
    return [200, { url: "/uploads/" + name }];
  }
  if (m === "POST" && p === "/api/admin/works") {
    const b = await readBody(req, 64 * 1024);
    const i = db.works.findIndex(w => w.id === b.id);
    const before = i >= 0 ? db.works[i].images : [];
    const w = cleanWork(b, i >= 0 ? db.works[i] : {});
    if (i >= 0) db.works[i] = w; else db.works.unshift(w);
    save(); removeUnused(before);
    return [200, { works: db.works }];
  }
  if (m === "PUT" && p === "/api/admin/works/order") {
    const ids = (await readBody(req)).ids;
    if (!Array.isArray(ids)) fail(400, "invalid");
    const pos = new Map(ids.map((id, n) => [id, n]));
    db.works.sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9));
    save(); return [200, { works: db.works }];
  }
  const del = p.match(/^\/api\/admin\/works\/([a-f0-9]{12})$/);
  if (m === "DELETE" && del) {
    const w = db.works.find(x => x.id === del[1]) || fail(404, "not_found");
    db.works = db.works.filter(x => x !== w);
    save(); removeUnused(w.images);
    return [200, { works: db.works }];
  }
  return [404, { error: "not_found" }];
}

/* ---------------- статикалық файлдар ---------------- */
const MIME = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8",
  ".png":"image/png", ".jpg":"image/jpeg", ".webp":"image/webp", ".svg":"image/svg+xml", ".ico":"image/x-icon" };
function serveFile(file, res, cache) {
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": cache });
    res.end(buf);
  });
}

http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  const url = new URL(req.url, "http://localhost");
  const p = decodeURIComponent(url.pathname);
  if (p.startsWith("/api/")) {
    try { const [s, out] = await route(req, url); send(res, s, out); }
    catch (e) { const s = e.status || 500; if (s === 500) console.error(e); send(res, s, { error: s === 500 ? "generic" : e.code }); }
    return;
  }
  if (p.startsWith("/uploads/")) {
    const f = path.normalize(path.join(DATA_DIR, p));
    if (!f.startsWith(UPLOAD_DIR)) { res.writeHead(403); return res.end(); }
    const seedImg = [path.join(__dirname, "uploads", path.basename(p)), path.join(__dirname, path.basename(p))].find(x => fs.existsSync(x));
    const file = !fs.existsSync(f) && isUpload(p) && seedImg ? seedImg : f;
    return serveFile(file, res, "public, max-age=31536000, immutable");
  }
  // index.html public/ ішінде болмаса, server.js-пен қатар тұрған index.html беріледі
  if (p === "/" || p === "/index.html") {
    const inPublic = path.join(PUBLIC_DIR, "index.html");
    return serveFile(fs.existsSync(inPublic) ? inPublic : path.join(__dirname, "index.html"), res, "no-cache");
  }
  const f = path.normalize(path.join(PUBLIC_DIR, p));
  if (!f.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  serveFile(f, res, "no-cache");
}).listen(PORT, () => console.log("Портфолио: http://localhost:" + PORT));

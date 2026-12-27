const express = require("express"), crypto = require("crypto"), fs = require("fs");
const { BOT_TOKEN, ADMIN_ID, BLOCK_ID, REWARD_SECRET, DATA_FILE = "data.json", PORT = 3000 } = process.env;
if (!BOT_TOKEN || !ADMIN_ID || !BLOCK_ID || !REWARD_SECRET) throw new Error("BOT_TOKEN, ADMIN_ID, BLOCK_ID, REWARD_SECRET লাগবে");
let db = { videos: [], unlocked: {}, pending: {} };
if (fs.existsSync(DATA_FILE)) db = JSON.parse(fs.readFileSync(DATA_FILE));
const save = () => fs.writeFileSync(DATA_FILE, JSON.stringify(db));
const app = express();
app.use(express.json(), express.static("public"));

// টেলিগ্রামের initData যাচাই
function auth(req, res, next) {
  const p = new URLSearchParams(req.get("x-init-data") || "");
  const hash = p.get("hash"); p.delete("hash");
  const text = [...p].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const key = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const good = crypto.createHmac("sha256", key).update(text).digest("hex");
  if (hash !== good || Date.now() / 1000 - p.get("auth_date") > 86400) return res.sendStatus(401);
  req.uid = String(JSON.parse(p.get("user")).id);
  next();
}
const admin = (req, res, next) => req.uid === ADMIN_ID ? next() : res.sendStatus(403);

app.get("/api/videos", auth, (req, res) => {
  const mine = db.unlocked[req.uid] || [], isAdmin = req.uid === ADMIN_ID;
  res.json({ isAdmin, blockId: BLOCK_ID, videos: db.videos.map(v => {
    const open = isAdmin || mine.includes(v.id);
    return { id: v.id, title: v.title, cat: v.cat, poster: v.poster, open, url: open ? v.url : null };
  }) });
});
app.post("/api/pending", auth, (req, res) => { db.pending[req.uid] = req.body.id; save(); res.sendStatus(204); });
// AdsGram Reward URL
app.get("/reward", (req, res) => {
  if (req.query.key !== REWARD_SECRET) return res.sendStatus(403);
  const uid = String(req.query.userid), id = db.pending[uid];
  if (id) { (db.unlocked[uid] ||= []).push(id); delete db.pending[uid]; save(); }
  res.sendStatus(200);
});
app.post("/api/videos", auth, admin, (req, res) => {
  const { title, url, cat, poster } = req.body;
  if (!title || !/^https:\/\//.test(url)) return res.sendStatus(400);
  db.videos.unshift({ id: crypto.randomUUID(), title, url, cat, poster: /^https:\/\//.test(poster) ? poster : "" }); save(); res.sendStatus(201);
});
app.delete("/api/videos/:id", auth, admin, (req, res) => {
  db.videos = db.videos.filter(v => v.id !== req.params.id); save(); res.sendStatus(204);
});
app.listen(PORT, () => console.log("চলছে: " + PORT));

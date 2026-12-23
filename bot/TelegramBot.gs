/**
 * 🤖 Telegram bot សម្រាប់កម្មវិធី «សៀវភៅចំណូលចំណាយ»
 * ─────────────────────────────────────────────
 * Project Apps Script ដាច់ដោយឡែក (មិនប៉ះ Code.gs ចាស់ទេ)។
 *  • ផ្ញើ «កាហ្វេ 6000» ឬ «+ប្រាក់ខែ 500» ទៅ bot → វាទុកក្នុងជួរ → កម្មវិធីទាញយកចូលពេលបើក
 *  • ម៉ោង ៩ យប់ រំលឹកឲ្យកត់ចំណាយ
 *
 * របៀបដំឡើង (ម្តងប៉ុណ្ណោះ):
 *  1. Telegram → @BotFather → /newbot → យក token មកដាក់ក្នុង TOKEN ខាងក្រោម
 *  2. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone → Deploy
 *  3. ជ្រើស function «setup» ខាងលើ → ចុច ▶ Run (អនុញ្ញាត Allow)
 *  4. បើក bot ក្នុង Telegram → ផ្ញើ /start → bot ផ្ញើ «តំណ» និង «លេខកូដ» មក
 *  5. កម្មវិធី → ⚙️ ការកំណត់ → 🤖 Telegram → ដាក់តំណ និងលេខកូដ → ភ្ជាប់
 */
const TOKEN = "PASTE_YOUR_BOT_TOKEN_HERE";
const TZ = "Asia/Phnom_Penh";
const REMIND_HOUR = 21;   // ម៉ោងរំលឹក (២១ = ៩ យប់)

/* ---------- ឧបករណ៍ ---------- */
const P = () => PropertiesService.getScriptProperties();
function getBig(k){ const n = +(P().getProperty(k + "#n") || 0); let s = ""; for(let i = 0; i < n; i++) s += P().getProperty(k + "#" + i) || ""; return s; }
function setBig(k, s){ const parts = s.match(/[\s\S]{1,8000}/g) || [""]; const old = +(P().getProperty(k + "#n") || 0); const o = {}; parts.forEach((x, i) => o[k + "#" + i] = x); o[k + "#n"] = String(parts.length); P().setProperties(o); for(let i = parts.length; i < old; i++) P().deleteProperty(k + "#" + i); }
function getJSON(k, d){ try{ const s = getBig(k); return s ? JSON.parse(s) : d; }catch(e){ return d; } }
function setJSON(k, v){ setBig(k, JSON.stringify(v)); }
function json(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function today(){ return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd"); }
function send(chat, text){
  if(!chat) return;
  UrlFetchApp.fetch("https://api.telegram.org/bot" + TOKEN + "/sendMessage", {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    payload: JSON.stringify({ chat_id: chat, text: text, disable_web_page_preview: true })
  });
}
function webAppUrl(){ return (P().getProperty("URL") || ScriptApp.getService().getUrl() || "").replace(/\/dev$/, "/exec"); }
const money = (a, cur) => cur === "KHR" ? Math.round(a).toLocaleString("en-US") + "៛"
  : "$" + (Math.round(a * 100) / 100).toLocaleString("en-US", Number.isInteger(Math.round(a * 100) / 100) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ---------- ដំឡើង ---------- */
function setup(){
  if(TOKEN.indexOf("PASTE") === 0) throw new Error("សូមដាក់ TOKEN ពី @BotFather សិន");
  const url = webAppUrl();
  if(!/\/exec$/.test(url)) throw new Error("សូម Deploy ជា Web app សិន (Deploy → New deployment → Web app)");
  P().setProperty("URL", url);
  if(!P().getProperty("KEY")) P().setProperty("KEY", String(Math.floor(100000 + Math.random() * 900000)));
  const r = UrlFetchApp.fetch("https://api.telegram.org/bot" + TOKEN + "/setWebhook?drop_pending_updates=true&url=" + encodeURIComponent(url), { muteHttpExceptions: true });
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("nightly").timeBased().atHour(REMIND_HOUR).nearMinute(0).everyDays(1).inTimezone(TZ).create();
  Logger.log("Webhook: " + r.getContentText());
  Logger.log("✅ រួចរាល់! បើក bot ក្នុង Telegram ហើយផ្ញើ /start");
}

/* ---------- Web app ---------- */
function doGet(){ return ContentService.createTextOutput("🤖 Telegram bot កំពុងដំណើរការ"); }

function doPost(e){
  let body = {};
  try{ body = JSON.parse(e.postData.contents); }catch(err){ return json({ ok: false }); }
  if(body.update_id !== undefined){ handleUpdate(body); return ContentService.createTextOutput("ok"); }
  // ពីកម្មវិធី
  if(String(body.key || "") !== P().getProperty("KEY")) return json({ ok: false, code: "BAD_KEY" });
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try{
    if(body.action === "pull"){
      return json({ ok: true, items: getJSON("QUEUE", []), owner: !!P().getProperty("OWNER") });
    }
    if(body.action === "ack"){
      const ids = new Set(body.ids || []);
      setJSON("QUEUE", getJSON("QUEUE", []).filter(q => !ids.has(q.id)));
      return json({ ok: true });
    }
    if(body.action === "sync"){
      if(body.cfg) setJSON("CFG", body.cfg);
      if(body.sum) setJSON("SUM", body.sum);
      return json({ ok: true, owner: !!P().getProperty("OWNER") });
    }
    return json({ ok: false, code: "UNKNOWN" });
  } finally { lock.releaseLock(); }
}

/* ---------- សារពី Telegram ---------- */
function handleUpdate(u){
  const c = CacheService.getScriptCache();
  if(c.get("u" + u.update_id)) return;            // Telegram អាចផ្ញើស្ទួន
  c.put("u" + u.update_id, "1", 21600);
  const m = u.message || u.edited_message;
  if(!m || !m.text) return;
  const chat = String(m.chat.id), text = m.text.trim();
  let owner = P().getProperty("OWNER");
  if(/^\/start/.test(text)){
    if(!owner){ P().setProperty("OWNER", chat); owner = chat; }
    if(owner !== chat){ send(chat, "🔒 bot នេះជារបស់ឯកជន"); return; }
    send(chat, "👋 សួស្តី! bot ភ្ជាប់ជាមួយអ្នករួចហើយ។\n\nនៅក្នុងកម្មវិធី → ⚙️ ការកំណត់ → 🤖 Telegram ដាក់៖\n\n🔗 តំណ:\n" + webAppUrl() + "\n\n🔑 លេខកូដ: " + P().getProperty("KEY") + "\n\n" + helpText());
    return;
  }
  if(owner !== chat){ send(chat, "🔒 bot នេះជារបស់ឯកជន"); return; }
  if(/^\/(help|ជំនួយ)/.test(text)){ send(chat, helpText()); return; }
  if(/^\/(today|ថ្ងៃនេះ)/.test(text)){ send(chat, todayText()); return; }
  if(/^\/(undo|លុប)/.test(text)){
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try{
      const q = getJSON("QUEUE", []);
      if(!q.length){ send(chat, "គ្មានអ្វីត្រូវលុបទេ (ប្រតិបត្តិការដែលចូលកម្មវិធីរួច សូមលុបក្នុងកម្មវិធី)"); return; }
      const x = q.pop(); setJSON("QUEUE", q);
      send(chat, "↶ បានលុប: " + x.category + (x.note ? " · " + x.note : "") + " " + money(x.amount, x.currency));
    } finally { lock.releaseLock(); }
    return;
  }
  // កត់ចំណាយ/ចំណូល — មួយបន្ទាត់ = មួយប្រតិបត្តិការ
  const cfg = getJSON("CFG", {});
  const lines = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
  const got = [], bad = [];
  lines.forEach(l => { const r = parseLine(l, cfg); r ? got.push(r) : bad.push(l); });
  if(got.length){
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try{ const q = getJSON("QUEUE", []); got.forEach(g => q.push(g)); setJSON("QUEUE", q); } finally { lock.releaseLock(); }
  }
  let msg = got.map(g => (g.type === "income" ? "✅ ចំណូល · " : "✅ ចំណាយ · ") + g.category + (g.note ? " · " + g.note : "") + " · " + money(g.amount, g.currency)).join("\n");
  if(bad.length) msg += (msg ? "\n\n" : "") + "❓ មិនយល់: " + bad.join(", ") + "\nឧ. «កាហ្វេ 6000» ឬ «+ប្រាក់ខែ 500»";
  if(got.length) msg += "\n\n" + todayText(true) + "\n(ចូលកម្មវិធីពេលបើក · ខុស? ផ្ញើ /undo)";
  send(chat, msg);
}

function parseLine(line, cfg){
  const KH = "០១២៣៤៥៦៧៨៩";
  let t = line.replace(/[០-៩]/g, d => String(KH.indexOf(d)));
  let type = "expense";
  if(/^\s*\+/.test(t) || /ចំណូល|ប្រាក់ខែ|លុយចូល/.test(t)) type = "income";
  t = t.replace(/^\s*[+\-]\s*/, "");
  const m = t.match(/(\$\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k|K|ពាន់|ម៉ឺន)?\s*(\$|usd|USD|ដុល្លារ|៛|r\b|R\b|riel|រៀល)?/);
  if(!m) return null;
  let amount = parseFloat(m[2].replace(/,/g, ""));
  if(m[3] === "k" || m[3] === "K" || m[3] === "ពាន់") amount *= 1000;
  if(m[3] === "ម៉ឺន") amount *= 10000;
  if(!(amount > 0)) return null;
  let cur;
  if(m[1] || /\$|usd|ដុល្លារ/i.test(m[4] || "")) cur = "USD";
  else if(/៛|^r$|riel|រៀល/i.test(m[4] || "")) cur = "KHR";
  else cur = (/[.]/.test(m[2]) || amount < 1000) ? "USD" : "KHR";
  const note = (t.slice(0, m.index) + " " + t.slice(m.index + m[0].length)).replace(/\s+/g, " ").replace(/^[\s,.:-]+|[\s,.:-]+$/g, "").trim();
  const category = guessCategory(type, note, cfg);
  return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: today(), type: type,
           category: category, note: note === category ? "" : note, amount: amount, currency: cur, tg: true };
}

function guessCategory(type, note, cfg){
  const cats = (cfg[type] || {});
  const names = Object.keys(cats);
  const n = note.toLowerCase();
  if(n){
    // ១) ធ្លាប់កត់ចំណាំនេះក្នុងប្រភេទណា
    const learn = (cfg.learn || {})[type] || {};
    if(learn[n] && (!names.length || names.indexOf(learn[n]) >= 0)) return learn[n];
    // ២) ចំណាំរហ័ស ឬ ឈ្មោះប្រភេទ មាននៅក្នុងសារ
    for(const c of names){
      if(n.indexOf(c.toLowerCase()) >= 0) return c;
      if((cats[c] || []).some(x => x && (n.indexOf(String(x).toLowerCase()) >= 0 || String(x).toLowerCase().indexOf(n) >= 0))) return c;
    }
    for(const k in learn){ if(k && (n.indexOf(k) >= 0 || k.indexOf(n) >= 0)) return learn[k]; }
  }
  if(type === "income") return names.find(c => /ប្រាក់ខែ/.test(c)) || names[0] || "ចំណូលផ្សេងៗ";
  return names.find(c => /ផ្សេង/.test(c)) || names[names.length - 1] || "ផ្សេងៗ";
}

function todayText(short){
  const d = today(), s = getJSON("SUM", {});
  const q = getJSON("QUEUE", []).filter(x => x.date === d);
  const rate = (getJSON("CFG", {}).rate) || 4000;
  const usd = x => x.currency === "KHR" ? x.amount / rate : x.amount;
  let exp = q.filter(x => x.type === "expense").reduce((t, x) => t + usd(x), 0);
  let inc = q.filter(x => x.type === "income").reduce((t, x) => t + usd(x), 0);
  if(s.date === d){ exp += s.exp || 0; inc += s.inc || 0; }
  let t = "📊 ថ្ងៃនេះ ចាយ " + money(exp, "USD") + (inc ? " · ចំណូល " + money(inc, "USD") : "");
  if(!short && s.month) t += "\n🗓️ ខែនេះ ចាយ " + money(s.month.exp + exp - (s.date === d ? s.exp || 0 : 0), "USD") + " · សល់ " + money(s.month.net, "USD");
  return t;
}

function helpText(){
  return "✍️ របៀបកត់:\n• កាហ្វេ 6000 → ចំណាយ 6,000៛\n• បាយ 2.5 → ចំណាយ $2.50\n• +ប្រាក់ខែ 500 → ចំណូល $500\n• ផ្ញើច្រើនបន្ទាត់ = ច្រើនប្រតិបត្តិការ\n\n/today — សរុបថ្ងៃនេះ\n/undo — លុបអ្វីដែលទើបផ្ញើ\n/help — ជំនួយ";
}

/* ---------- រំលឹកពេលយប់ ---------- */
function nightly(){
  const owner = P().getProperty("OWNER");
  if(!owner) return;
  send(owner, "🌙 " + todayText(true) + "\nមានអ្វីភ្លេចកត់ទេ? ផ្ញើមកខ្ញុំបាន ឧ. «បាយ 10000»");
}

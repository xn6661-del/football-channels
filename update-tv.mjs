// يعبّي رقم القناة لكل مباراة في tv.json ويشغّله GitHub تلقائيًا:  node update-tv.mjs
// المصادر: جدول beIN الرسمي (3-4 أيام قدام) ويلاكورة (اليوم وبكرة). لا يحذف قناة موجودة إذا لم يجد جديدًا.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("./", import.meta.url), R = f => readFileSync(new URL(f, root), "utf8");
const UA = {headers:{"User-Agent":"Mozilla/5.0"}}, DAYS = 5, H = 3600000;
const {leagues, AR, AR_DB} = JSON.parse(R("names.json"));
const ids = new Set(leagues);
const day = n => new Date(Date.now() + n * 24 * H + 3 * H).toISOString().slice(0, 10);   // بتوقيت السعودية
const text = async u => { for (let i = 0; i < 3; i++){ try{ const r = await fetch(u, UA); if (r.ok) return await r.text(); }catch{} await new Promise(r => setTimeout(r, 3000)); } console.log("تعذّر:", u); return ""; };
const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ًͯ-ْـ]/g, "").replace(/ø/g,"o").replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/[^a-z0-9ء-ي]+/g, " ").trim();
const STOP = new Set("fc sc cf ac as afc cd fk sk the of de al el club sporting real united city نادي ريال اف سي سبورت اتحاد مدينه مانشستر manchester athletic".split(" "));
const words = s => norm(s).split(" ").flatMap(w => [w, w.replace(/^ال/, "")]).filter(w => w.length > 2 && !STOP.has(w));
const same = (a, b) => { if (norm(a) === norm(b)) return true; const B = words(b); return words(a).some(w => B.some(x => x === w || (w.length > 4 && x.length > 4 && (x.startsWith(w) || w.startsWith(x))))); };
const score = (m, p, k) => (same(m.home[k], p.home) ? 1 : 0) + (same(m.away[k], p.away) ? 1 : 0);

// المباريات
const matches = [];
for (let n = -1; n <= DAYS; n++){
  const j = JSON.parse(await text(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?limit=900&dates=${day(n).replaceAll("-","")}`) || "{}");
  for (const e of j.events ?? []){
    const lg = (e.uid.match(/l:(\d+)/) || [])[1]; if (!ids.has(lg)) continue;
    const t = s => { const c = e.competitions[0].competitors.find(c => c.homeAway === s), en = c.team.displayName; return {en, ar:AR[en] || AR[c.team.shortDisplayName] || en}; };
    matches.push({id:e.id, lg, date:new Date(e.date), home:t("home"), away:t("away")});
  }
}
for (const e of JSON.parse(R("arab.json")).events){
  const date = new Date(e.strTimestamp + "Z"), t = en => ({en, ar:AR_DB[e.idLeague]?.[en] || en});
  if (Math.abs(date - Date.now()) < (DAYS + 1) * 24 * H) matches.push({id:"db" + e.idEvent, lg:"db" + e.idLeague, date, home:t(e.strHomeTeam), away:t(e.strAwayTeam)});
}

// beIN: القنوات العربية فقط، والبث المباشر فقط
const bein = [];
for (let n = 0; n < DAYS; n++){
  const h = await text(`https://www.bein.com/en/epg-ajax-template/?action=epg_fetch&offset=0&category=sports&serviceidentity=bein.net&mins=00&cdate=${day(n)}&language=EN&postid=25356&loadindex=0`);
  for (const s of h.split(/id=channels_\d+/).slice(1)){
    const logo = ((s.match(/<img[^>]*src='([^']+)'/) || [])[1] || "").split("/").pop();
    if (/ENGLISH|FRENCH|4k|NEWS|FTA/i.test(logo)) continue;
    let ch = "", m;
    if (m = logo.match(/XTRA\D*?_?0?(\d)/i)) ch = "beIN Sports Xtra " + m[1];
    else if (m = logo.match(/MAX_?(\d)/i)) ch = "beIN Sports Max " + m[1];
    else if (m = logo.match(/beIN_?SPORTS(\d)/i)) ch = "beIN Sports " + m[1];
    else if (m = logo.match(/Alkass_(\d)/i)) ch = "الكأس " + m[1];
    if (!ch) continue;
    for (const li of s.split("<li ").slice(1)){
      if (!/^live='1/.test(li)) continue;
      const title = ((li.match(/class=title>([^<]*)/) || [])[1] || "").replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;/g, "'"), st = (li.match(/class='progress' data-start='([^']+)'/) || [])[1];
      const p = title.split(/ - /)[0].split(/ vs /i); if (p.length !== 2 || !st || /women|u1\d|u2\d/i.test(title)) continue;
      bein.push({ch, start:new Date(st.replace(" ", "T") + "+03:00"), home:p[0], away:p[1], title});
    }
  }
}
// يلاكورة: الوقت بتوقيت مصر
const yk = [];
for (let n = 0; n < 2; n++){
  const d = day(n), [y, mo, dd] = d.split("-"), h = await text(`https://www.yallakora.com/match-center/?date=${mo}/${dd}/${y}`);
  const off = new Intl.DateTimeFormat("en", {timeZone:"Africa/Cairo", timeZoneName:"longOffset"}).formatToParts(new Date(d + "T12:00Z")).find(p => p.type === "timeZoneName").value.slice(3);
  for (const c of h.split(/liveScoreMatchId=/i).slice(1)){
    const ch = (c.match(/class="channel[^"]*">([^<]+)</) || [])[1], tm = (c.match(/class="time">\s*(\d+:\d+)/) || [])[1], teams = [...c.matchAll(/teams team[AB][\s\S]*?<p>([^<]+)<\/p>/g)].map(m => m[1].trim());
    if (ch && tm && teams.length === 2) yk.push({ch:ch.replace(/[‎‏]/g, "").trim(), start:new Date(`${d}T${tm.padStart(5, "0")}:00${off}`), home:teams[0], away:teams[1]});
  }
}
console.log("مباريات", matches.length, "| beIN", bein.length, "| يلاكورة", yk.length);

const label = c => /^beIN SPORTS/i.test(c) ? c.replace(/^beIN SPORTS/i, "beIN Sports").replace(/HD/i, "").trim() : /^MBC Action/i.test(c) ? "شاهد رياضة / MBC Action" : /^shahid/i.test(c) ? "" : c.replace(/MAX$/, "Max");
const tv = JSON.parse(R("tv.json")), conflicts = [];
for (const m of matches){
  const best = (list, k, ok) => list.filter(ok).map(p => [score(m, p, k), p]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0] || a[1].ch.length - b[1].ch.length || a[1].ch.localeCompare(b[1].ch))[0];
  const b = best(bein, "en", p => m.date - p.start >= -5 * 60000 && m.date - p.start <= 2.5 * H), y = best(yk, "ar", p => Math.abs(m.date - p.start) <= 30 * 60000);
  const bc = b?.[1].ch, yc = y && label(y[1].ch);
  if (bc && yc && bc !== yc) conflicts.push(`${m.home.en}-${m.away.en}: beIN=${bc} YK=${yc}`);
  const ch = bc || yc;
  if (ch) tv[m.id] = {...tv[m.id], ch};
  if (m.date > Date.now() - 3 * H) console.log(m.id, m.lg, m.date.toISOString().slice(5, 16), m.home.ar, "-", m.away.ar, "=>", tv[m.id]?.ch || "—", b ? `[beIN ${b[0]}]` : "", y ? `[YK ${y[0]} ${y[1].home}-${y[1].away}]` : "");
}
console.log("اختلافات:", conflicts.length ? conflicts.join("\n") : "لا يوجد");
if (!bein.length && !yk.length){ console.log("::error::no channel source reachable"); process.exit(1); }
const old = new Set(matches.filter(m => m.date < Date.now() - 24 * H).map(m => m.id)), live = new Set(matches.map(m => m.id));
for (const id of Object.keys(tv)) if (old.has(id) || (matches.length > 20 && !live.has(id))) delete tv[id];   // حذف المباريات المنتهية
writeFileSync(new URL("tv.json", root), JSON.stringify(tv, null, 1));

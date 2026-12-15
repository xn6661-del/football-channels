// يجلب جدول الدوريات العربية من TheSportsDB إلى arab.json:  node update-arab.mjs playflix
// يحتاج حوالي 5 دقائق لأن المصدر المجاني يحدّ عدد الطلبات. أعد تشغيله كل بضعة أسابيع.
import { writeFileSync } from "node:fs";
const out = new URL((process.argv[2] || ".") + "/arab.json", import.meta.url);
const K = "https://www.thesportsdb.com/api/v1/json/123/";
const wait = ms => new Promise(r => setTimeout(r, ms));
async function get(u){
  for (let i = 0; i < 6; i++){
    await wait(6000);
    const r = await fetch(K + u);
    if (r.ok) return await r.json();
    console.log("retry", r.status, u); await wait(45000);
  }
  throw new Error("failed " + u);
}
const now = new Date(), y = now.getFullYear() - (now.getMonth() < 6 ? 1 : 0), season = `${y}-${y+1}`;
const all = [];
for (const id of [4829, 4663, 4823, 4678]){
  const past = (await get(`eventspastleague.php?id=${id}`)).events?.[0], next = (await get(`eventsnextleague.php?id=${id}`)).events?.[0];
  const last = Number(past?.intRound || 0), rounds = new Set();
  for (let r = Math.max(1, last); r <= last + 6; r++) rounds.add(r);
  if (next) rounds.add(Number(next.intRound));
  for (const r of rounds){
    const ev = (await get(`eventsround.php?id=${id}&r=${r}&s=${season}`)).events ?? [];
    for (const e of ev) all.push({idEvent:e.idEvent, idLeague:e.idLeague, intRound:e.intRound, strTimestamp:e.strTimestamp, strStatus:e.strStatus,
      strHomeTeam:e.strHomeTeam, strAwayTeam:e.strAwayTeam, strHomeTeamBadge:e.strHomeTeamBadge, strAwayTeamBadge:e.strAwayTeamBadge, intHomeScore:e.intHomeScore, intAwayScore:e.intAwayScore});
    console.log(id, "round", r, ev.length);
  }
}
writeFileSync(out, JSON.stringify({season, events:all}));
console.log("DONE", all.length, "teams:", [...new Set(all.flatMap(e => [e.idLeague+":"+e.strHomeTeam, e.idLeague+":"+e.strAwayTeam]))].sort().join(", "));

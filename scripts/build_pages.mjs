// Writes Fortillion's plain HTML pages into dist/ after `vite build`:
// How to play, About/FAQ, Privacy, and an archive of every finished day
// (prompts plus their most-picked and rarest answers, from db/prompts/NNN.txt).
// Only days before today (UTC, at build time) are published, so the live
// day's answers never leak. The archive grows with each deploy.
// Also rewrites dist/sitemap.xml to list every page.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SITE = "https://fortillion.vercel.app";
const OUT = "dist";
const AD_CLIENT = process.env.VITE_ADSENSE_CLIENT?.trim() || "ca-pub-7867852228962200";
const AD_SLOT = process.env.VITE_ADSENSE_SLOT?.trim() || "9294448697";
const today = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const titleCase = (s) => s.replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
const longDate = (iso) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// Score floor for an answer with seed share p (same curve the game uses).
const blocks = (p) => Math.max(5, Math.round(5 + 2.9 * Math.log2(0.2 / p)));
const tier = (b) => (b >= 26 ? "Mythic" : b >= 20 ? "Legendary" : b >= 16 ? "Epic" : b >= 12 ? "Rare" : b >= 8 ? "Uncommon" : "Common");

const CATEGORY = {
  island: "Fortnite", screen: "Collabs & pop culture", food: "Food", place: "Places",
  science: "Science", music: "Music", sport: "Sport", animal: "Animals",
};

// ---------- Parse db/prompts ----------
function parseDay(file) {
  const text = readFileSync(join("db/prompts", file), "utf8");
  const head = text.match(/^# day (\d+) · (\d{4}-\d{2}-\d{2})/m);
  if (!head) throw new Error(`${file}: missing "# day N · YYYY-MM-DD" header`);  const day = { n: Number(head[1]), date: head[2], prompts: [] };
  let cur = null;
  for (const line of text.split("\n")) {
    const p = line.match(/^## ([^|]+)\|([^|]+)\|(.+)$/);
    if (p) {
      cur = { cat: p[1].trim(), level: p[2].trim(), text: p[3].trim(), answers: [] };
      day.prompts.push(cur);
      continue;
    }
    if (!cur || !line.trim() || line.startsWith("#") || line.startsWith("+")) continue;
    for (const entry of line.split(";")) {
      const m = entry.trim().match(/^(.+?)=\s*([\d.]+)$/);
      if (!m) continue;
      const names = m[1].split("|").map((s) => s.trim()).filter(Boolean);
      const p = Number(m[2]);
      if (names.length && p > 0) cur.answers.push({ name: titleCase(names[0]), alts: names.length - 1, p });
    }
  }
  return day;
}

const days = readdirSync("db/prompts")
  .filter((f) => /^\d+\.txt$/.test(f))
  .map(parseDay)
  .filter((d) => d && d.date < today && d.prompts.length)
  .sort((a, b) => b.n - a.n);

// ---------- Layout ----------
const NAV = [
  ["/", "Play today"],
  ["/how-to-play/", "How to play"],
  ["/archive/", "Past answers"],
  ["/about/", "About & FAQ"],
  ["/privacy/", "Privacy"],
];

function adBlock() {
  return `<aside class="pg-ad" aria-label="Advertisement"><span>Advertisement</span>
<ins class="adsbygoogle" style="display:block" data-ad-client="${AD_CLIENT}" data-ad-slot="${AD_SLOT}" data-ad-format="auto" data-full-width-responsive="true"></ins>
<script>(window.adsbygoogle = window.adsbygoogle || []).push({});</script></aside>`;
}

function page({ path, title, description, body, ad = false }) {
  const nav = NAV.map(([href, label]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="#1b1030" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${SITE}${path}" />
<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow:wght@400;600;700&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="/pages.css" />
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}" crossorigin="anonymous"></script>
</head>
<body>
<header class="pg-top"><a class="pg-logo" href="/">Fortillion</a><nav>${nav}</nav></header>
<main class="pg">
${body}
${ad ? adBlock() : ""}
</main>
<footer class="pg-foot">
<p><a class="pg-play" href="/">Play today's 7 prompts</a></p>
<p>Fortillion is a free fan-made game. It is not affiliated with, endorsed, sponsored or approved by Epic Games. Fortnite is a trademark of Epic Games, Inc.</p>
<p>${NAV.slice(1).map(([h, l]) => `<a href="${h}">${l}</a>`).join(" · ")}</p>
</footer>
</body>
</html>
`;
}

function write(path, html) {
  const dir = join(OUT, path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html);
}

const TIERS = [
  ["Common", "5 to 7 blocks", "The answers most people think of first."],
  ["Uncommon", "8 to 11 blocks", "Well known, but a step past the obvious."],
  ["Rare", "12 to 15 blocks", "Picked by roughly 1 in 50 players."],
  ["Epic", "16 to 19 blocks", "Picked by roughly 1 in 100 players."],
  ["Legendary", "20 to 25 blocks", "Deep knowledge. Around 1 in 250 players."],
  ["Mythic", "26+ blocks", "Almost nobody else said it."],
];

// ---------- How to play ----------
write("how-to-play", page({
  path: "/how-to-play/",
  title: "How to play Fortillion: rules, scoring and rarity tiers",
  description: "Fortillion rules: 7 Fortnite trivia prompts a day, 25 seconds each. Rarer correct answers build Jonesy's tower higher. Scoring and rarity tiers explained.",
  ad: true,
  body: `<h1>How to play Fortillion</h1>
<p class="lede">Fortillion is a daily Fortnite trivia game. Every day there are 7 new prompts, the same for every player in the world. For each one you have 25 seconds to name a correct answer. The twist: you are not rewarded for being right, you are rewarded for being <em>rare</em>. The fewer players who give the same answer as you, the higher Jonesy builds.</p>

<h2>A round, step by step</h2>
<ol>
<li><strong>Read the prompt.</strong> A card drops in after a 3, 2, 1 countdown, for example "Name a Fortnite emote" or "Name a healing item".</li>
<li><strong>Type an answer.</strong> You have 25 seconds and unlimited guesses. A wrong or unknown answer just shakes the box, and you can try again straight away.</li>
<li><strong>Build.</strong> The moment you give a correct answer the clock stops and Jonesy builds 90s (a ramp and a wall per floor) up from the grass. One block per point.</li>
<li><strong>See how rare you were.</strong> A result card shows your answer's rarity tier, what share of players picked it, and the answer most people said.</li>
</ol>
<p>After all 7 prompts you get your total height, a bell curve of everyone's scores for the day, and your rank ("Top 12% of today's players"). You can copy or share your result without spoiling the answers.</p>

<h2>Scoring and rarity tiers</h2>
<p>Every correct answer is worth at least 5 blocks. Rarer answers are worth more, on a curve: halving how many players pick an answer adds about 3 blocks. Rarity is measured from real players' answers through the day, so the same answer can be worth a little more in the morning than at night, or the other way round. Tiers use Fortnite's familiar colours:</p>
<table>
<thead><tr><th>Tier</th><th>Blocks</th><th>What it means</th></tr></thead>
<tbody>${TIERS.map(([t, b, d]) => `<tr><td class="t-${t.toLowerCase()}">${t}</td><td>${b}</td><td>${d}</td></tr>`).join("")}</tbody>
</table>
<p>The materials change as the tower climbs: wood at the bottom, then brick, metal, sky and finally the storm.</p>

<h2>What counts as a correct answer</h2>
<p>Answer lists are built from the Fortnite wiki and hand-written alias lists, and matching is generous:</p>
<ul>
<li>Spelling slips are forgiven: one typo in short words, two in medium words, three in long ones.</li>
<li>Spaces, hyphens and capital letters don't matter ("Orange Justice", "orangejustice").</li>
<li>Common nicknames work: "big pot" for Shield Potion, "minis" for Small Shield Potion, "pump" for Pump Shotgun.</li>
<li>Extra words like "emote" or "skin" are ignored, and plurals count.</li>
</ul>

<h2>Tips for building higher</h2>
<ul>
<li><strong>Skip the first answer that comes to mind.</strong> If it came to you instantly, it probably came to thousands of other players too. Floss and the Default Dance score Common every time.</li>
<li><strong>Think by season.</strong> Older or short-lived content (a Chapter 1 vault, a one-week event item, a limited collab) is where the Legendary and Mythic answers live.</li>
<li><strong>Use the whole 25 seconds.</strong> There is no bonus for speed, only for rarity. A slower, rarer answer beats a fast obvious one.</li>
<li><strong>Read the past answers.</strong> The <a href="/archive/">archive</a> shows which answers were common and which were deep cuts on earlier days.</li>
</ul>

<h2>When does it reset?</h2>
<p>A new set of 7 prompts goes live every day at 00:00 UTC. The start screen shows the exact time in your own time zone.</p>`,
}));

// ---------- About & FAQ ----------
const faq = [
  ["Is Fortillion free?", "Yes. It is free to play in any modern browser on desktop or mobile, with nothing to install. It is supported by ads."],
  ["Do I need an account?", "No. You can play straight away. Your progress is linked to an anonymous player ID saved in your browser, not to your name or email."],
  ["Is it made by Epic Games?", "No. Fortillion is an independent fan game. It is not affiliated with or endorsed by Epic Games. Fortnite is a trademark of Epic Games, Inc."],
  ["Who writes the prompts?", "Every prompt is written by hand and is about Fortnite: skins, emotes, weapons, locations, items, collabs, live events, bosses, wildlife and more, from Chapter 1 to today."],
  ["Why wasn't my answer accepted?", "It may be missing from the list, or spelled too far from the real name. Answer lists keep growing, and plenty of nicknames are already accepted."],
  ["How is rarity worked out?", "Each day starts from an estimate of how often each answer will come up. As real players answer, their picks take over, so the rarity you see reflects what other players actually said."],
  ["Can I play past days?", "Each day's game is only playable on that day, but you can read every past day's prompts and answers in the archive."],
];
write("about", page({
  path: "/about/",
  title: "About Fortillion: a daily Fortnite trivia game",
  description: "What Fortillion is, who makes it, and answers to common questions about the daily Fortnite trivia climb.",
  body: `<h1>About Fortillion</h1>
<p class="lede">Fortillion is a free daily word game for Fortnite fans. Seven prompts a day, 25 seconds each, and the rarest correct answers score the most. Each answer adds floors to a tower of 90s that Jonesy builds up from a little grass island, and at the end of the day you can see how your tower compares with everyone else's.</p>
<p>It is built for people who know their Fortnite: the skins nobody bought, the guns that were vaulted after a week, the POIs from Chapter 1 that only veterans remember. Knowing the obvious answer gets you on the board. Knowing the obscure one gets you to the storm.</p>
<p>The game is made by a small independent developer. The pixel art backdrop and characters are the game's own artwork.</p>
<h2>Frequently asked questions</h2>
${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("\n")}
<h2>Contact</h2>
<p>Found a wrong answer, a missing answer or a bug? Open an issue on the game's <a href="https://github.com/joelkevak-sudo/fortillion/issues">GitHub page</a>.</p>`,
}));

// ---------- Privacy ----------
write("privacy", page({
  path: "/privacy/",
  title: "Privacy policy | Fortillion",
  description: "What data Fortillion collects, how cookies and Google ads are used, and your choices.",
  body: `<h1>Privacy policy</h1>
<p>Last updated 16 December 2026.</p>
<p>This page explains what information Fortillion ("the game", fortillion.vercel.app) collects and how it is used.</p>
<h2>What the game stores</h2>
<ul>
<li><strong>An anonymous player ID.</strong> A random ID is saved in your browser's local storage so the game can remember today's progress and count your answers towards the daily rarity. It is not linked to your name or email.</li>
<li><strong>Your answers and scores.</strong> Correct answers and scores are stored on our server against that anonymous ID to work out how rare each answer is and to draw the daily score curve. Wrong guesses are not stored.</li>
<li><strong>Your sound setting</strong>, saved in local storage.</li>
</ul>
<h2>Analytics</h2>
<p>We use Vercel Web Analytics and Google Analytics to count page visits and a few game events (such as starting and finishing a day). These services may collect your IP address, browser type and device information.</p>
<h2>Advertising and cookies</h2>
<p>We use Google AdSense to show ads. Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this website or other websites. Google's use of advertising cookies enables it and its partners to serve ads to you based on your visits to this and other sites on the Internet.</p>
<p>You may opt out of personalised advertising by visiting Google's <a href="https://www.google.com/settings/ads">Ads Settings</a>, or opt out of some third-party vendors' use of cookies for personalised advertising at <a href="https://www.aboutads.info/choices/">www.aboutads.info</a>. Learn more about <a href="https://policies.google.com/technologies/partner-sites">how Google uses information from sites that use its services</a>.</p>
<h2>Children</h2>
<p>The game does not ask for names, emails or any other personal details, and does not knowingly collect personal information from children.</p>
<h2>Your choices</h2>
<p>You can clear the game's data at any time by clearing this site's data in your browser. To ask a question about this policy, open an issue on the game's <a href="https://github.com/joelkevak-sudo/fortillion/issues">GitHub page</a>.</p>`,
}));

// ---------- Archive ----------
const dayPath = (d) => `/archive/day-${d.n}/`;
const cat = (c) => CATEGORY[c] ?? titleCase(c);

function promptSection(p, i) {
  const sorted = [...p.answers].sort((a, b) => b.p - a.p);
  const top = sorted.slice(0, 8);
  const deep = sorted.slice(8).reverse().slice(0, 8).reverse(); // rarest written answers, common-to-rare
  const row = (a) => {
    const t = tier(blocks(a.p));
    return `<li><span class="ans">${esc(a.name)}</span> <span class="tier t-${t.toLowerCase()}">${t}</span></li>`;
  };
  return `<section class="pr">
<h2><span class="pr-n">Prompt ${i + 1}</span> ${esc(p.text)}</h2>
<p class="pr-meta">${esc(cat(p.cat))} · ${p.level === "broad" ? "easy" : p.level === "mid" ? "medium" : esc(p.level)} · ${sorted.length} answers on the list</p>
<div class="cols">
<div><h3>Most picked</h3><ol>${top.map(row).join("")}</ol></div>
${deep.length ? `<div><h3>Deep cuts</h3><ul>${deep.map(row).join("")}</ul></div>` : ""}
</div>
</section>`;
}

days.forEach((d, idx) => {
  const newer = days[idx - 1], older = days[idx + 1];
  const pager = `<nav class="pager">${older ? `<a href="${dayPath(older)}">← Day ${older.n}</a>` : "<span></span>"}<a href="/archive/">All days</a>${newer ? `<a href="${dayPath(newer)}">Day ${newer.n} →</a>` : "<span></span>"}</nav>`;
  write(dayPath(d).slice(1, -1), page({
    path: dayPath(d),
    title: `Fortillion day ${d.n} answers (${longDate(d.date)})`,
    description: `All 7 Fortillion prompts for ${longDate(d.date)}, with the most picked answers and the rare deep cuts: ${d.prompts.map((p) => p.text).join("; ")}.`.slice(0, 300),
    ad: true,
    body: `<h1>Day ${d.n} answers</h1>
<p class="lede">${longDate(d.date)}. Here are the 7 prompts from day ${d.n}, with the answers we expected most players to give and some of the rarer ones that scored high. Tiers show the expected rarity before the day started; the live game adjusts them from real players' answers.</p>
${d.prompts.map(promptSection).join("\n")}
${pager}`,
  }));
});

write("archive", page({
  path: "/archive/",
  title: "Fortillion past answers: every daily prompt",
  description: "Every past Fortillion daily prompt with its most picked and rarest answers.",
  body: `<h1>Past answers</h1>
<p class="lede">Every finished Fortillion day, newest first. Each day lists its 7 prompts with the most picked answers and the deep cuts that built the tallest towers. Today's prompts are added here once the day ends at 00:00 UTC.</p>
${days.length ? `<ul class="days">${days.map((d) => `<li><a href="${dayPath(d)}"><b>Day ${d.n}</b> · ${longDate(d.date)}</a><span>${d.prompts.map((p) => esc(p.text.replace(/^Name (a|an|the) /i, ""))).join(" · ")}</span></li>`).join("\n")}</ul>` : "<p>No finished days yet.</p>"}`,
}));

// ---------- Sitemap ----------
const urls = ["/", "/how-to-play/", "/about/", "/archive/", "/privacy/", ...days.map(dayPath)];
writeFileSync(join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join("\n")}
</urlset>
`);

console.log(`pages: wrote how-to-play, about, privacy, archive + ${days.length} day pages, sitemap (${urls.length} urls)`);

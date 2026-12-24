// Draws every visual on the profile as a self-contained animated SVG in dist/.
// No dependencies, no third-party image services. Nothing runs on a schedule: to refresh the
// numbers, run GITHUB_TOKEN=$(gh auth token) node scripts/build.mjs and commit dist/.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const LOGIN = "AbhayDixitDev";
const TOKEN = process.env.GITHUB_TOKEN;
const FONT = `font-family="'Segoe UI',system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif"`;
const INK = "#f2f7ff", SOFT = "#b4c6e4", CYAN = "#38d6ff", BLUE = "#3b6dff", CORAL = "#ff7a5c";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const f = (n) => String(+n.toFixed(1));

/* ---------- data ---------- */
async function gql(query) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  return json.data.user;
}
async function load() {
  const { contributionsCollection: c } = await gql(`{user(login:"${LOGIN}"){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount}}}}}}`);
  let stars = 0, repos = 0, after = null;
  do {
    const { repositories: r } = await gql(`{user(login:"${LOGIN}"){repositories(first:100,after:${JSON.stringify(after)},ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC){totalCount pageInfo{hasNextPage endCursor} nodes{stargazerCount}}}}`);
    repos = r.totalCount;
    stars += r.nodes.reduce((a, n) => a + n.stargazerCount, 0);
    after = r.pageInfo.hasNextPage ? r.pageInfo.endCursor : null;
  } while (after);
  // Leave out the daily "Update snake" commits an old workflow made in this repo.
  const cal = c.contributionCalendar, bot = {};
  for (const d of execFileSync("git", ["log", "--grep=^Update snake$", "--format=%as"], { encoding: "utf8" }).split("\n")) bot[d] = (bot[d] || 0) + 1;
  for (const d of cal.weeks.flatMap((w) => w.contributionDays)) {
    const auto = Math.min(bot[d.date] || 0, d.contributionCount);
    d.contributionCount -= auto;
    cal.totalContributions -= auto;
  }
  return { cal, stars, repos };
}

/* ---------- 3D ---------- */
const P = (1 + Math.sqrt(5)) / 2;
const SOLIDS = {
  ico: [[-1,P,0],[1,P,0],[-1,-P,0],[1,-P,0],[0,-1,P],[0,1,P],[0,-1,-P],[0,1,-P],[P,0,-1],[P,0,1],[-P,0,-1],[-P,0,1]],
  octa: [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],
};
const FACES = {
  ico: [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]],
  octa: [[0,2,4],[2,1,4],[1,3,4],[3,0,4],[2,0,5],[1,2,5],[3,1,5],[0,3,5]],
};
const rot = ([x, y, z], a, tilt) => {
  const X = x * Math.cos(a) + z * Math.sin(a), Z = -x * Math.sin(a) + z * Math.cos(a);
  return [X, y * Math.cos(tilt) - Z * Math.sin(tilt), y * Math.sin(tilt) + Z * Math.cos(tilt)];
};
// Real rotation, projected with perspective and baked into keyframes.
function solid(kind, { cx, cy, r, dur, tilt = 0.4, dir = 1, frames = 48, near = CYAN, far = BLUE, edge = "#d9f6ff", op = 0.5 }) {
  const verts = SOLIDS[kind].map((v) => { const l = Math.hypot(...v); return v.map((n) => n / l); });
  const light = [-0.45, -0.65, 0.61];
  return FACES[kind].map((face) => {
    const pts = [], ops = [], strokes = [];
    for (let i = 0; i <= frames; i++) {
      const p = face.map((k) => rot(verts[k], (dir * i * 2 * Math.PI) / frames, tilt));
      pts.push(p.map(([x, y, z]) => { const s = 3.6 / (3.6 - z); return `${f(cx + x * r * s)},${f(cy + y * r * s)}`; }).join(" "));
      const n = [0, 1, 2].map((a) => p.reduce((t, v) => t + v[a], 0) / p.length);
      const l = Math.hypot(...n), lit = Math.max(0, n.reduce((t, v, a) => t + (v / l) * light[a], 0));
      const front = n[2] > 0;
      ops.push((front ? 0.1 + op * lit : 0.07).toFixed(2));
      strokes.push(front ? "0.9" : "0.22");
    }
    const an = (name, v) => `<animate attributeName="${name}" dur="${dur}s" repeatCount="indefinite" values="${v.join(";")}"/>`;
    return `<polygon points="${pts[0]}" fill="${face[0] % 2 ? near : far}" fill-opacity="${ops[0]}" stroke="${edge}" stroke-opacity="${strokes[0]}" stroke-width="1.3" stroke-linejoin="round">${an("points", pts)}${an("fill-opacity", ops)}${an("stroke-opacity", strokes)}</polygon>`;
  }).join("");
}

/* ---------- shared look ---------- */
const DEFS = `
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#060a17"/><stop offset=".55" stop-color="#0a1430"/><stop offset="1" stop-color="#0b1026"/></linearGradient>
<linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".28" stop-color="#fff" stop-opacity=".22"/><stop offset=".62" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity=".85"/><animateTransform attributeName="gradientTransform" type="rotate" dur="12s" repeatCount="indefinite" values="-14 .5 .5;26 .5 .5;-14 .5 .5" calcMode="spline" keySplines=".4 0 .6 1;.4 0 .6 1" keyTimes="0;.5;1"/></linearGradient>
<linearGradient id="pane" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".3" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient>
<linearGradient id="shine"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="gCyan"><stop offset="0" stop-color="${CYAN}" stop-opacity=".5"/><stop offset="1" stop-color="${CYAN}" stop-opacity="0"/></radialGradient>
<radialGradient id="gBlue"><stop offset="0" stop-color="${BLUE}" stop-opacity=".6"/><stop offset="1" stop-color="${BLUE}" stop-opacity="0"/></radialGradient>
<radialGradient id="gCoral"><stop offset="0" stop-color="${CORAL}" stop-opacity=".45"/><stop offset="1" stop-color="${CORAL}" stop-opacity="0"/></radialGradient>
<radialGradient id="bCyan" cx=".32" cy=".28" r=".8"><stop offset="0" stop-color="#d8f8ff"/><stop offset=".35" stop-color="${CYAN}"/><stop offset="1" stop-color="#0b3f8f"/></radialGradient>
<radialGradient id="bCoral" cx=".32" cy=".28" r=".8"><stop offset="0" stop-color="#ffe3d8"/><stop offset=".4" stop-color="${CORAL}"/><stop offset="1" stop-color="#7d1f3a"/></radialGradient>
<radialGradient id="shade"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<filter id="lens" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="5"/><feColorMatrix type="saturate" values="1.5"/></filter><filter id="soft" x="-15%" y="-25%" width="130%" height="150%"><feGaussianBlur stdDeviation="16"/></filter><filter id="bloom2" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="2"/></filter><filter id="soft2" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="8"/></filter><filter id="bloom" x="-5%" y="-10%" width="110%" height="120%"><feGaussianBlur stdDeviation="4"/></filter>`;
const BASE_CSS = `
.a{animation:drift 14s ease-in-out infinite alternate}.b{animation:drift 19s ease-in-out -6s infinite alternate-reverse}
@keyframes drift{from{transform:translate(-26px,14px)}to{transform:translate(34px,-20px)}}
.sweep{animation:sweep 9s ease-in-out infinite}@keyframes sweep{0%,55%{transform:translateX(-60%)}100%{transform:translateX(130%)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.sweep{opacity:0}}`;
const svg = (w, h, label, defs, css, body, rx = 40) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}" ${FONT}><title>${esc(label)}</title><defs>${DEFS}<clipPath id="frame"><rect width="${w}" height="${h}" rx="${rx}"/></clipPath>${defs}</defs><style>${BASE_CSS}${css}</style><g clip-path="url(#frame)">${body}</g><rect x=".75" y=".75" width="${w - 1.5}" height="${h - 1.5}" rx="${rx}" fill="none" stroke="#7fb4ff" stroke-opacity=".2" stroke-width="1.5"/></svg>\n`;
// Liquid glass, as on iOS 26: the scene shows through clearly and bends at the edge like a lens.
// Each ring towards the rim shows the scene squeezed a little more, then light is added on top.
const RINGS = 7;
function glass(id, x, y, w, h, rx = 44) {
  const mx = x + w / 2, my = y + h / 2;
  let def = `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/></clipPath>`, lens = "";
  for (let i = 0; i <= RINGS; i++) {
    const inset = i * 3.5, bend = 46 * (1 - i / RINGS) ** 2 - 5;
    if (i) def += `<clipPath id="${id}${i}"><rect x="${x + inset}" y="${y + inset}" width="${w - 2 * inset}" height="${h - 2 * inset}" rx="${Math.max(4, rx - inset)}"/></clipPath>`;
    const sx = (1 - bend / (w / 2)).toFixed(4), sy = (1 - bend / (h / 2)).toFixed(4);
    lens += `<g${i ? ` clip-path="url(#${id}${i})"` : ""}><use href="#scene" transform="translate(${mx} ${my}) scale(${sx} ${sy}) translate(${-mx} ${-my})"/></g>`;
  }
  const rect = (o, extra) => `<rect x="${x + o}" y="${y + o}" width="${w - 2 * o}" height="${h - 2 * o}" rx="${rx - o}" ${extra}/>`;
  return {
    def,
    el: `${rect(0, 'fill="#000" fill-opacity=".35" transform="translate(0 12)" filter="url(#soft)"')}<g clip-path="url(#${id})"><g filter="url(#lens)">${lens}</g>${rect(0, 'fill="#081026" fill-opacity=".3"')}${rect(0, 'fill="url(#pane)"')}${rect(3, 'fill="none" stroke="url(#rim)" stroke-width="9" opacity=".55" filter="url(#bloom)"')}<svg x="${x}" y="${y}" width="${w}" height="${h}"><rect class="sweep" width="60%" height="100%" fill="url(#shine)" style="transform-box:fill-box"/></svg></g>${rect(0.9, 'fill="none" stroke="url(#rim)" stroke-width="1.8"')}`,
  };
}

/* ---------- hero ---------- */
function hero() {
  const W = 1000, H = 440, hz = 300;
  let floor = "";
  for (let i = -14; i <= 14; i++) floor += `<path d="M${500 + i * 34} ${hz}L${500 + i * 190} ${H}"/>`;
  for (let i = 0; i < 7; i++) {
    const ys = [];
    for (let k = 0; k <= 8; k++) ys.push(f(hz + 150 / (8 - i - k / 8)));
    floor += `<path d="M0 0H${W}" transform="translate(0 ${ys[0]})"><animateTransform attributeName="transform" type="translate" dur="2.6s" repeatCount="indefinite" values="${ys.map((y) => `0 ${y}`).join(";")}"/></path>`;
  }
  const scene = `<g id="scene"><rect width="${W}" height="${H}" fill="url(#bg)"/>
<circle class="a" cx="170" cy="90" r="260" fill="url(#gBlue)"/><circle class="b" cx="790" cy="200" r="300" fill="url(#gCyan)"/><circle class="a" cx="560" cy="430" r="230" fill="url(#gCoral)"/>
<g stroke="${CYAN}" stroke-opacity=".28" fill="none" mask="url(#fade)">${floor}</g>
<circle class="o1" cx="100" cy="392" r="42" fill="url(#bCyan)"/><circle class="o2" cx="545" cy="335" r="70" fill="url(#bCoral)"/><circle class="o3" cx="505" cy="72" r="30" fill="url(#bCyan)"/></g>`;
  const card = glass("card", 52, 58, 520, 324, 52);
  // M E R N chips on a tilted orbit; each is drawn behind and in front of the crystal.
  const back = [], front = [], N = 40, dur = 14, ox = 782, oy = 212;
  "MERN".split("").forEach((ch, i) => {
    const t = [], s = [], ob = [], of = [];
    for (let k = 0; k <= N; k++) {
      const a = (k / N + i / 4) * 2 * Math.PI, z = Math.sin(a), x = Math.cos(a);
      t.push(`${f(ox + 172 * x)} ${f(oy + 56 * z - 34 * x)}`);
      s.push((0.82 + 0.26 * z).toFixed(3));
      ob.push(z < 0 ? "0.65" : "0"); of.push(z < 0 ? "0" : "1");
    }
    const chip = (o) => `<g opacity="${o[0]}"><animate attributeName="opacity" calcMode="discrete" dur="${dur}s" repeatCount="indefinite" values="${o.join(";")}"/><g transform="translate(${t[0]})"><animateTransform attributeName="transform" type="translate" dur="${dur}s" repeatCount="indefinite" values="${t.join(";")}"/><g transform="scale(${s[0]})"><animateTransform attributeName="transform" type="scale" dur="${dur}s" repeatCount="indefinite" values="${s.join(";")}"/><rect x="-25" y="-25" width="50" height="50" rx="17" fill="#0d1d44" fill-opacity=".8"/><rect x="-25" y="-25" width="50" height="50" rx="17" fill="url(#pane)" stroke="url(#rim)" stroke-width="1.5"/><text y="9.5" text-anchor="middle" font-size="27" font-weight="700" fill="${INK}">${ch}</text></g></g></g>`;
    back.push(chip(ob)); front.push(chip(of));
  });
  const lines = ["React and Node web apps", "AI document and voice tools", "Open-source media editing tools"];
  const defs = `<linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="fade"><rect y="${hz}" width="${W}" height="${H - hz}" fill="url(#fg)"/></mask>${card.def}`;
  const css = `.o1{animation:o1 13s ease-in-out infinite alternate}.o2{animation:o2 16s ease-in-out infinite alternate}.o3{animation:o1 10s ease-in-out -4s infinite alternate-reverse}
@keyframes o1{to{transform:translate(70px,-8px)}}@keyframes o2{to{transform:translate(6px,-95px)}}
.ln{opacity:0;animation:ln 12s infinite}@keyframes ln{0%{opacity:0;transform:translateY(10px)}4%,30%{opacity:1;transform:none}34%,100%{opacity:0;transform:translateY(-10px)}}
.dot{animation:dot 2s ease-in-out infinite}@keyframes dot{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.ln:first-of-type{opacity:1}}`;
  return svg(W, H, "Abhay Dixit, full-stack MERN developer in Bhopal, India. Open to freelance and remote work.", defs, css, `${scene}
<ellipse cx="${ox}" cy="376" rx="150" ry="24" fill="url(#shade)"/>${back.join("")}
${solid("octa", { cx: ox, cy: oy, r: 46, dur: 9, dir: -1, tilt: 0.3, near: CORAL, far: "#ffb199", edge: "#ffe3d8", op: 0.8, frames: 36 })}
${solid("ico", { cx: ox, cy: oy, r: 112, dur: 24, frames: 60 })}${front.join("")}
${card.el}
<text x="88" y="150" font-size="66" font-weight="700" letter-spacing="-1.5" fill="${INK}">Abhay Dixit</text>
<text x="90" y="196" font-size="28" font-weight="600" fill="#a5ecff">Full-stack MERN developer</text>
<g font-size="24" fill="${INK}">${lines.map((l, i) => `<text class="ln" x="90" y="246" style="animation-delay:${i * 4}s">${l}</text>`).join("")}</g>
<text x="90" y="288" font-size="21" fill="${SOFT}">BlueFlute Codecraft, Bhopal, India</text>
<circle class="dot" cx="98" cy="331" r="7" fill="#46e6a0"/><text x="116" y="338" font-size="21" font-weight="600" fill="${INK}">Open to freelance and remote work</text>`);
}

/* ---------- stack: floating glass layers ---------- */
function stack() {
  const W = 1000, H = 500;
  const layers = [
    ["Frontend", ["React, Next.js, Redux, TypeScript", "Tailwind CSS, Bootstrap, Figma"], CYAN],
    ["Backend", ["Node.js, Express, GraphQL, Firebase", "Jest, Postman, Nginx"], "#5b8cff"],
    ["Data and cloud", ["MongoDB, MySQL, Redis, Docker", "AWS, Vercel, Netlify"], "#46e6a0"],
    ["Everyday tools", ["Git, GitHub, Linux, VS Code", "npm, webpack, Jenkins"], CORAL],
  ];
  const cx = 235, rx = 170, ry = 66, th = 16;
  const slab = layers.map(([name, items, c], i) => {
    const y = 105 + i * 98;
    const top = `M${cx} ${y - ry}L${cx + rx} ${y}L${cx} ${y + ry}L${cx - rx} ${y}Z`;
    const g = `<g class="fl" style="animation-delay:${-i * 1.1}s"><path d="M${cx - rx} ${y}L${cx} ${y + ry}V${y + ry + th}L${cx - rx} ${y + th}Z" fill="${c}" fill-opacity=".5"/><path d="M${cx + rx} ${y}L${cx} ${y + ry}V${y + ry + th}L${cx + rx} ${y + th}Z" fill="${c}" fill-opacity=".28"/><path d="${top}" fill="#0c1a3e" fill-opacity=".55"/><path d="${top}" fill="${c}" fill-opacity=".3"/><path d="${top}" fill="url(#pane)" stroke="#fff" stroke-opacity=".6" stroke-width="1.3"/><path d="M${cx} ${y - ry * 0.55}L${cx + rx * 0.55} ${y}L${cx} ${y + ry * 0.55}L${cx - rx * 0.55} ${y}Z" fill="none" stroke="${c}" stroke-opacity=".9" stroke-width="1.5"/></g>`;
    const t = `<path d="M${cx + rx + 12} ${y}H480" stroke="${c}" stroke-width="2" stroke-dasharray="3 7" stroke-linecap="round" class="dash"/><circle cx="490" cy="${y}" r="5" fill="${c}"/><text x="514" y="${y - 16}" font-size="27" font-weight="700" fill="${INK}">${name}</text><text x="514" y="${y + 14}" font-size="21" fill="${SOFT}">${items[0]}</text><text x="514" y="${y + 41}" font-size="21" fill="${SOFT}">${items[1]}</text>`;
    return [g, t];
  });
  const p = glass("panel", 462, 28, 508, 444, 52);
  return svg(W, H, "Tech stack. " + layers.map(([n, i]) => `${n}: ${i.join(", ")}`).join(". "), p.def, `.o1{animation:o1 13s ease-in-out infinite alternate}.o2{animation:o2 16s ease-in-out infinite alternate}@keyframes o1{to{transform:translate(-26px,64px)}}@keyframes o2{to{transform:translate(-22px,-74px)}}.fl{animation:fl 5s ease-in-out infinite alternate}@keyframes fl{from{transform:translateY(5px)}to{transform:translateY(-9px)}}.dash{animation:dash 1.4s linear infinite}@keyframes dash{to{stroke-dashoffset:-20}}`,
    `<g id="scene"><rect width="${W}" height="${H}" fill="url(#bg)"/><circle class="a" cx="230" cy="240" r="290" fill="url(#gBlue)"/><circle class="b" cx="900" cy="480" r="260" fill="url(#gCoral)" opacity=".6"/><circle class="o1" cx="955" cy="85" r="62" fill="url(#bCyan)"/><circle class="o2" cx="930" cy="425" r="74" fill="url(#bCoral)"/></g>${slab.map((s) => s[0]).reverse().join("")}${p.el}${slab.map((s) => s[1]).join("")}`);
}

/* ---------- contribution skyline ---------- */
function skyline({ cal, stars, repos }) {
  const W = 1000, H = 500, days = cal.weeks.flatMap((w) => w.contributionDays);
  const max = Math.max(1, ...days.map((d) => d.contributionCount));
  const O = [92, 172], wk = [15.6, 3.7], dy = [-8.4, 7.2], s = 0.82;
  const pal = ["#2456c9", "#2f86ea", CYAN, "#9cf0ff", CORAL];
  let tiles = "", bars = "", months = "", last = "", lastW = -9;
  cal.weeks.forEach((week, w) => {
    for (const d of week.contributionDays) {
      const x = O[0] + w * wk[0] + d.weekday * dy[0], y = O[1] + w * wk[1] + d.weekday * dy[1];
      const a = [x, y], b = [x + wk[0] * s, y + wk[1] * s], c = [b[0] + dy[0] * s, b[1] + dy[1] * s], e = [x + dy[0] * s, y + dy[1] * s];
      const q = (...p) => "M" + p.map(([m, n]) => `${f(m)} ${f(n)}`).join("L") + "Z";
      if (!d.contributionCount) { tiles += q(a, b, c, e); continue; }
      const r = Math.sqrt(d.contributionCount / max), h = 7 + r * 112, up = ([m, n]) => [m, n - h];
      const col = pal[Math.min(4, Math.floor(r * 5))];
      bars += `<g class="g" style="transform-origin:${f(x)}px ${f(c[1])}px;animation-delay:${(w * 0.025).toFixed(2)}s" fill="${col}"><path d="${q(e, c, up(c), up(e))}" fill-opacity=".62"/><path d="${q(b, c, up(c), up(b))}" fill-opacity=".36"/><path class="r" style="animation-delay:${(w * 0.07).toFixed(2)}s" d="${q(up(a), up(b), up(c), up(e))}"/></g>`;
    }
    const m = new Date(week.contributionDays[0].date + "T00:00:00Z").toLocaleString("en", { month: "short", timeZone: "UTC" });
    if (m !== last) { if (w - lastW > 2 && w < 52) { months += `<text x="${f(O[0] + w * wk[0] + 7 * dy[0])}" y="${f(O[1] + w * wk[1] + 7 * dy[1] + 22)}">${m}</text>`; lastW = w; } last = m; }
  });
  const stats = [[cal.totalContributions, "contributions"], [days.filter((d) => d.contributionCount).length, "active days"], [repos, "public repos"], [stars, "stars"]];
  const my = (d) => new Date(d.date + "T00:00:00Z").toLocaleString("en", { month: "short", year: "numeric", timeZone: "UTC" });
  const span = `${my(days[0])} to ${my(days.at(-1))}`;
  const p = glass("panel", 420, 28, 550, 108, 54);
  return svg(W, H, `${span}: ${stats.map(([n, l]) => `${n} ${l}`).join(", ")}`, p.def, `.g{animation:grow .9s cubic-bezier(.2,.8,.3,1) backwards}@keyframes grow{from{transform:scaleY(0)}}.r{animation:glow 5s ease-in-out infinite}@keyframes glow{0%,30%,100%{fill-opacity:.92}12%{fill:#fff;fill-opacity:1}}`,
    `<g id="scene"><rect width="${W}" height="${H}" fill="url(#bg)"/><circle class="a" cx="560" cy="60" r="230" fill="url(#gCyan)"/><circle class="b" cx="930" cy="120" r="200" fill="url(#gCoral)"/><circle class="a" cx="200" cy="420" r="280" fill="url(#gBlue)"/></g>
<text x="40" y="72" font-size="31" font-weight="700" fill="${INK}">My year in code</text><text x="40" y="104" font-size="21" fill="${SOFT}">${span}</text>
<path d="${tiles}" fill="#8fb8ff" fill-opacity=".13"/>${bars}<g font-size="18" fill="${SOFT}">${months}</g>${p.el}
${stats.map(([n, l], i) => `<g text-anchor="middle"><text x="${505 + i * 128}" y="82" font-size="36" font-weight="700" fill="${INK}">${n.toLocaleString("en")}</text><text x="${505 + i * 128}" y="111" font-size="18" fill="${SOFT}">${l}</text></g>`).join("")}`);
}

/* ---------- link buttons ---------- */
const LINKS = [["email", "Email", CORAL], ["linkedin", "LinkedIn", CYAN], ["x", "X", "#fff"], ["devto", "Dev.to", "#46e6a0"], ["instagram", "Instagram", "#ff8fb1"]];
function button([, label, c], i) {
  const W = 66 + label.length * 11, H = 48;
  const defs = `<radialGradient id="orb" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".55"/></radialGradient><clipPath id="cap"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="23"/></clipPath>`;
  return svg(W, H, label, defs, `.sweep{animation-delay:${i * 0.5}s}.q{animation:q ${7 + i}s ease-in-out infinite alternate}@keyframes q{from{transform:translateX(-8px)}to{transform:translateX(${W - 40}px)}}`,
    `<rect width="${W}" height="${H}" fill="#14203f"/><g clip-path="url(#cap)"><circle class="q" cx="20" cy="40" r="22" fill="${c}" opacity=".6" filter="url(#soft2)"/><rect width="${W}" height="${H}" fill="#081026" fill-opacity=".25"/><rect width="${W}" height="${H}" fill="url(#pane)"/><rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="21" fill="none" stroke="url(#rim)" stroke-width="5" opacity=".6" filter="url(#bloom2)"/><rect class="sweep" width="60%" height="100%" fill="url(#shine)" style="transform-box:fill-box"/></g><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="23" fill="none" stroke="url(#rim)" stroke-width="1.6"/><circle cx="25" cy="24" r="6" fill="url(#orb)"/><text x="${(W + 20) / 2}" y="30" text-anchor="middle" font-size="18" font-weight="600" fill="${INK}">${label}</text>`, 24);
}

mkdirSync("dist", { recursive: true });
const out = (name, s) => { writeFileSync(`dist/${name}.svg`, s); console.log(name, (s.length / 1024).toFixed(0) + " KB"); };
out("hero", hero());
out("stack", stack());
LINKS.forEach((l, i) => out(`link-${l[0]}`, button(l, i)));
out("skyline", skyline(await load()));

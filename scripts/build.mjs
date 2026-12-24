// Draws every visual on the profile as a self-contained animated SVG in assets/.
// No dependencies, no third-party image services. Nothing runs on a schedule: to refresh the
// numbers, run GITHUB_TOKEN=$(gh auth token) node scripts/build.mjs and commit assets/.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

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
<linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".28" stop-color="#fff" stop-opacity=".22"/><stop offset=".62" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity=".85"/></linearGradient>
<linearGradient id="pane" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".3" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient>
<linearGradient id="shine"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="gCyan"><stop offset="0" stop-color="${CYAN}" stop-opacity=".5"/><stop offset="1" stop-color="${CYAN}" stop-opacity="0"/></radialGradient>
<radialGradient id="gBlue"><stop offset="0" stop-color="${BLUE}" stop-opacity=".6"/><stop offset="1" stop-color="${BLUE}" stop-opacity="0"/></radialGradient>
<radialGradient id="gCoral"><stop offset="0" stop-color="${CORAL}" stop-opacity=".45"/><stop offset="1" stop-color="${CORAL}" stop-opacity="0"/></radialGradient>
<radialGradient id="bCyan" cx=".32" cy=".28" r=".8"><stop offset="0" stop-color="#d8f8ff"/><stop offset=".35" stop-color="${CYAN}"/><stop offset="1" stop-color="#0b3f8f"/></radialGradient>
<radialGradient id="bCoral" cx=".32" cy=".28" r=".8"><stop offset="0" stop-color="#ffe3d8"/><stop offset=".4" stop-color="${CORAL}"/><stop offset="1" stop-color="#7d1f3a"/></radialGradient>
<radialGradient id="shade"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<filter id="lens" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="2.2"/><feColorMatrix type="saturate" values="1.35"/></filter><filter id="soft" x="-15%" y="-25%" width="130%" height="150%"><feGaussianBlur stdDeviation="16"/></filter><filter id="ink" x="-5%" y="-10%" width="110%" height="120%"><feDropShadow dx="0" dy="1" stdDeviation="3" flood-color="#050a20" flood-opacity=".75"/></filter><filter id="bloom2" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="2"/></filter><filter id="soft2" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="8"/></filter><filter id="bloom" x="-5%" y="-10%" width="110%" height="120%"><feGaussianBlur stdDeviation="4"/></filter>`;
const BASE_CSS = `
.sweep{animation:sweep 9s ease-in-out infinite}@keyframes sweep{0%,55%{transform:translateX(-60%)}100%{transform:translateX(130%)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.sweep{opacity:0}}`;
const svg = (w, h, label, defs, css, body, rx = 40) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}" ${FONT}><title>${esc(label)}</title><defs>${DEFS}<clipPath id="frame"><rect width="${w}" height="${h}" rx="${rx}"/></clipPath>${defs}</defs><style>${BASE_CSS}${css}</style><g clip-path="url(#frame)">${body}</g><rect x=".75" y=".75" width="${w - 1.5}" height="${h - 1.5}" rx="${rx}" fill="none" stroke="#7fb4ff" stroke-opacity=".2" stroke-width="1.5"/></svg>\n`;
// Liquid glass, as on iOS 26: the scene shows through clearly and bends at the edge like a lens.
// Each ring towards the rim shows the scene squeezed a little more, then light is added on top.
const RINGS = 7;
function glass(id, x, y, w, h, rx = 44, behind = "") {
  const line = `<rect x="${x + 0.9}" y="${y + 0.9}" width="${w - 1.8}" height="${h - 1.8}" rx="${rx - 0.9}" fill="none" stroke="url(#rim)" stroke-width="1.8"/>`;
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
    still: `${rect(0, 'fill="#000" fill-opacity=".28" transform="translate(0 12)" filter="url(#soft)"')}<g clip-path="url(#${id})"><g filter="url(#lens)">${lens}</g>${rect(0, 'fill="#081026" fill-opacity=".1"')}${rect(0, 'fill="url(#pane)"')}${rect(3, 'fill="none" stroke="url(#rim)" stroke-width="9" opacity=".55" filter="url(#bloom)"')}</g>${line}`,
    live: `<g clip-path="url(#${id})">${behind && `<g transform="translate(${mx} ${my}) scale(.96 .93) translate(${-mx} ${-my})">${behind}</g>`}<svg x="${x}" y="${y}" width="${w}" height="${h}"><rect class="sweep" width="60%" height="100%" fill="url(#shine)" style="transform-box:fill-box"/></svg></g>${line}`,
  };
}

// Flowing colour bands, like a phone wallpaper, so there is something to see through the glass.
const RIBBON_DEFS = [["r1", "#1b3cff", "#19c8ff"], ["r2", "#6a3cff", "#ff5fa8"], ["r3", "#ff5a4a", "#ffb35c"]]
  .map(([id, a, b]) => `<linearGradient id="${id}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join("");
const ribbons = (y, k = 1, o = 0.62) => ["M-60 10C160 -120 330 190 560 60S860 -110 1080 40V128C860 -20 780 40 580 160S180 0 -60 120Z", "M-60 150C140 60 300 270 520 200S820 30 1080 170V236C840 120 760 190 560 280S140 170 -60 228Z", "M-60 270C170 210 330 350 540 300S850 190 1080 290V336C850 250 740 300 560 356S160 290 -60 330Z"]
  .map((d, i) => `<path transform="translate(0 ${y}) scale(1 ${k})" d="${d}" fill="url(#r${i + 1})" opacity="${o}"/>`).join("");

// Everything that never moves is drawn once by a browser and embedded as one picture.
const BAKED = [];
let pictureCount = 0;
const picture = (w, h, defs, body) => {
  BAKED.push({ w, h, svg: svg(w, h, "", defs, "", body, 0) });
  return `<image width="${w}" height="${h}" href="@BAKED${pictureCount++}@"/>`;
};
// The same for many small drawings at once: one sheet, cut into cells of c x c, each centred on 0,0.
const sprites = (c, defs, list) => {
  const w = c * list.length;
  const body = list.map(([, s], i) => `<g transform="translate(${i * c + c / 2} ${c / 2})">${s}</g>`).join("");
  BAKED.push({ w, h: c, cells: list.map((_, i) => ({ x: i * c, y: 0, width: c, height: c })), svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${c}"><defs>${DEFS}${defs}</defs>${body}</svg>` });
  return list.map(([id]) => `<image id="${id}" x="${-c / 2}" y="${-c / 2}" width="${c}" height="${c}" href="@BAKED${pictureCount++}@"/>`).join("");
};
const HALO = `stroke="#050a20" stroke-opacity=".3" stroke-width="3" stroke-linejoin="round" paint-order="stroke"`;

/* ---------- hero ---------- */
// Skill logos (Devicon, MIT; Simple Icons, CC0). A tile fades to its next logo at the far side of its orbit.
const LOGOS = JSON.parse(readFileSync(new URL("./logos.json", import.meta.url), "utf8"));
const OUTER = [["mongodb", "mysql"], ["typescript", "webpack"], ["express", "graphql"], ["github", "vscode"], ["react"], ["tailwindcss", "bootstrap"], ["nodejs", "nginx"], ["git", "linux"], ["nextdotjs", "npm"], ["redux", "jest"], ["vercel", "netlify"], ["docker", "jenkins"]];
const INNER = [["javascript", "html5"], ["figma", "postman"], ["redis", "css3"], ["firebase"], ["amazonwebservices"]];
function hero() {
  const W = 1000, H = 440, hz = 300;
  let floor = "";
  for (let i = -14; i <= 14; i++) floor += `<path d="M${500 + i * 34} ${hz}L${500 + i * 190} ${H}"/>`;
  for (let i = 0; i < 7; i++) floor += `<path d="M0 ${f(hz + 150 / (8 - i))}H${W}"/>`;
  const scene = `<g id="scene"><rect width="${W}" height="${H}" fill="url(#bg)"/>
<circle cx="170" cy="90" r="260" fill="url(#gBlue)"/><circle cx="790" cy="200" r="300" fill="url(#gCyan)"/><circle cx="560" cy="430" r="230" fill="url(#gCoral)"/>${ribbons(30)}
<g stroke="#9fe6ff" stroke-opacity=".25" fill="none" mask="url(#fade)">${floor}</g></g>`;
  const balls = `<g id="balls"><circle class="o1" cx="250" cy="398" r="40" fill="url(#bCyan)"/><circle class="o2" cx="560" cy="385" r="52" fill="url(#bCoral)"/><circle class="o3" cx="560" cy="34" r="30" fill="url(#bCyan)"/></g>`;
  const N = 48;
  // One tile on a path of N + 1 points [x, y, depth]; depth runs from -1 (far) to 1 (near).
  const tile = (logos, path, shift, dur, layer) => {
    const at = [], size = [], seen = [], shown = logos.map(() => []);
    const top = path.reduce((m, q, k) => (q[2] < path[m][2] ? k : m), 0);
    for (let k = 0; k <= logos.length * N; k++) {
      const n = k + shift, [x, y, z] = path[n % N];
      if (k <= N) {
        at.push(`${f(x)} ${f(y)}`);
        size.push((0.9 + 0.2 * z).toFixed(3));
        seen.push(!layer ? (0.86 + 0.14 * z).toFixed(2) : (z < 0) === (layer === "back") ? (z < 0 ? "0.65" : "1") : "0");
      }
      const now = Math.floor((n - top + N) / N) % logos.length;
      shown.forEach((v, i) => v.push(i === now ? "1" : "0"));
    }
    const run = `dur="${dur}s" repeatCount="indefinite"`;
    const move = (type, v) => `<animateTransform attributeName="transform" type="${type}" ${run} values="${v.join(";")}"/>`;
    const logo = (id, v) => `<g opacity="${v[0]}">${logos.length > 1 ? `<animate attributeName="opacity" dur="${dur * logos.length}s" repeatCount="indefinite" values="${v.join(";")}"/>` : ""}<use href="#l-${id}"/></g>`;
    return `<g opacity="${seen[0]}"><animate attributeName="opacity" ${layer ? 'calcMode="discrete" ' : ""}${run} values="${seen.join(";")}"/><g transform="translate(${at[0]})">${move("translate", at)}<g transform="scale(${size[0]})">${move("scale", size)}${logos.map((id, i) => logo(id, shown[i])).join("")}</g></g></g>`;
  };
  // Outer orbit: a rounded track along the card's edge, walked at an even speed, so it never crosses the text.
  const track = [], pow = (v) => Math.sign(v) * Math.abs(v) ** 0.42, fine = [];
  let len = 0;
  for (let k = 0; k <= 2000; k++) {
    const a = (k / 2000) * 2 * Math.PI, q = [500 + 450 * pow(Math.cos(a)), 220 + 172 * pow(Math.sin(a))];
    if (k) len += Math.hypot(q[0] - fine[k - 1][0], q[1] - fine[k - 1][1]);
    fine.push([...q, len]);
  }
  for (let k = 0; k < N; k++) {
    const [x, y] = fine.find((q) => q[2] >= (k / N) * len);
    track.push([x, y, (y - 220) / 172 - 0.001 * (1 - Math.abs(x - 500) / 450)]);
  }
  const outer = OUTER.map((l, i) => tile(l, track, (i * N) / OUTER.length, 48)).join("");
  // Inner orbit: a tilted ring around the crystal.
  const ox = 775, oy = 220, ring = [], c = Math.cos(-0.38), n = Math.sin(-0.38);
  for (let k = 0; k < N; k++) {
    const a = (k / N) * 2 * Math.PI, x = 122 * Math.cos(a), y = 46 * Math.sin(a);
    ring.push([ox + x * c - y * n, oy + x * n + y * c, Math.sin(a)]);
  }
  const inner = (layer) => INNER.map((l, i) => tile(l, ring, Math.round((i * N) / INNER.length), 26, layer)).join("");
  const crystal = `<ellipse cx="${ox}" cy="${oy}" rx="122" ry="46" transform="rotate(-21.8 ${ox} ${oy})" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1.2"/>${inner("back")}
${solid("octa", { cx: ox, cy: oy, r: 34, dur: 9, dir: -1, tilt: 0.3, near: CORAL, far: "#ffb199", edge: "#ffe3d8", op: 0.8, frames: 36 })}
${solid("ico", { cx: ox, cy: oy, r: 74, dur: 24, frames: 60 })}${inner("front")}`;
  const card = glass("card", 40, 36, 920, 368, 60, `<use href="#balls"/><use href="#outer"/>${crystal}`);
  const tileBox = `<g><rect x="-24" y="-24" width="48" height="48" rx="15" fill="#0a1230" fill-opacity=".62"/><rect x="-24" y="-24" width="48" height="48" rx="15" fill="url(#pane)"/><path d="M-20 -8Q-20 -20 -8 -20H8Q20 -20 20 -8Q0 -13 -20 -8Z" fill="#fff" opacity=".12"/><rect x="-23.2" y="-23.2" width="46.4" height="46.4" rx="14.4" fill="none" stroke="url(#rim)" stroke-width="1.6"/></g>`;
  const logoDefs = sprites(52, "", [...new Set([...OUTER, ...INNER].flat())].map((id) => [`l-${id}`, `${tileBox}<g transform="translate(-14.5 -14.5) scale(.2266)">${LOGOS[id]}</g>`]));
  const lines = ["React and Node web apps", "AI document and voice tools", "Open-source media editing tools"];
  const defs = `<linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="fade"><rect y="${hz}" width="${W}" height="${H - hz}" fill="url(#fg)"/></mask>${card.def}${RIBBON_DEFS}`;
  const css = `.o1{animation:o1 13s ease-in-out infinite alternate}.o2{animation:o2 16s ease-in-out infinite alternate}.o3{animation:o1 10s ease-in-out -4s infinite alternate-reverse}
@keyframes o1{to{transform:translate(70px,12px)}}@keyframes o2{to{transform:translate(20px,-40px)}}
.ln{opacity:0;animation:ln 12s infinite}@keyframes ln{0%{opacity:0;transform:translateY(10px)}4%,30%{opacity:1;transform:none}34%,100%{opacity:0;transform:translateY(-10px)}}
@media (prefers-reduced-motion:reduce){.ln:first-of-type{opacity:1}}`;
  return svg(W, H, "Abhay Dixit, software developer in Bhopal, India.", card.def + logoDefs + `<clipPath id="around"><path clip-rule="evenodd" d="M0 0H${W}V${H}H0ZM100 36H900A60 60 0 0 1 960 96V344A60 60 0 0 1 900 404H100A60 60 0 0 1 40 344V96A60 60 0 0 1 100 36Z"/></clipPath>`, css, `${picture(W, H, defs, scene + card.still)}<g clip-path="url(#around)">${balls}<g id="outer">${outer}</g></g>
${card.live}<g ${HALO}>
<text x="110" y="192" font-size="54" font-weight="700" letter-spacing="-1" fill="${INK}">Abhay Dixit<tspan dx="14" dy="-8" font-size="29" font-weight="600" letter-spacing="0" fill="#e2f9ff">Software Developer</tspan></text>
<g font-size="24" fill="${INK}">${lines.map((l, i) => `<text class="ln" x="112" y="284" style="animation-delay:${i * 4}s">${l}</text>`).join("")}</g>
<text x="112" y="242" font-size="23" fill="#e6eeff">BlueFlute Codecraft, Bhopal, India</text></g>`);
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
    const g = `<g class="fl" style="animation-delay:${-i * 1.1}s"><path d="M${cx - rx} ${y}L${cx} ${y + ry}V${y + ry + th}L${cx - rx} ${y + th}Z" fill="${c}" fill-opacity=".5"/><path d="M${cx + rx} ${y}L${cx} ${y + ry}V${y + ry + th}L${cx + rx} ${y + th}Z" fill="${c}" fill-opacity=".28"/><path d="${top}" fill="#0c1a3e" fill-opacity=".5"/><path d="${top}" fill="${c}" fill-opacity=".3"/><path d="${top}" fill="url(#pane)" stroke="#fff" stroke-opacity=".6" stroke-width="1.3"/><path d="M${cx} ${y - ry * 0.55}L${cx + rx * 0.55} ${y}L${cx} ${y + ry * 0.55}L${cx - rx * 0.55} ${y}Z" fill="none" stroke="${c}" stroke-opacity=".9" stroke-width="1.5"/></g>`;
    const t = `<path d="M${cx + rx + 12} ${y}H480" stroke="${c}" stroke-width="2" stroke-dasharray="3 7" stroke-linecap="round" class="dash"/><circle cx="490" cy="${y}" r="5" fill="${c}"/><text x="514" y="${y - 16}" font-size="27" font-weight="700" fill="${INK}">${name}</text><text x="514" y="${y + 14}" font-size="21" fill="#e6eeff">${items[0]}</text><text x="514" y="${y + 41}" font-size="21" fill="#e6eeff">${items[1]}</text>`;
    return [g, t];
  });
  const p = glass("panel", 462, 28, 508, 444, 52);
  return svg(W, H, "Tech stack. " + layers.map(([n, i]) => `${n}: ${i.join(", ")}`).join(". "), p.def, `.fl{animation:fl 5s ease-in-out infinite alternate}@keyframes fl{from{transform:translateY(5px)}to{transform:translateY(-9px)}}.dash{animation:dash 1.4s linear infinite}@keyframes dash{to{stroke-dashoffset:-20}}`,
    `${picture(W, H, p.def + RIBBON_DEFS, `<g id="scene"><rect width="${W}" height="${H}" fill="url(#bg)"/><circle cx="230" cy="240" r="290" fill="url(#gBlue)"/><circle cx="900" cy="480" r="260" fill="url(#gCoral)" opacity=".6"/>${ribbons(40, 1.15, 0.5)}<circle class="o1" cx="955" cy="85" r="62" fill="url(#bCyan)"/><circle class="o2" cx="930" cy="425" r="74" fill="url(#bCoral)"/></g>${p.still}`)}${slab.map((s) => s[0]).reverse().join("")}${p.live}<g ${HALO}>${slab.map((s) => s[1]).join("")}</g>`);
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
      bars += `<g class="g" style="transform-origin:${f(x)}px ${f(c[1])}px;animation-delay:${(w * 0.025).toFixed(2)}s" fill="${col}"><path d="${q(e, c, up(c), up(e))}" fill-opacity=".62"/><path d="${q(b, c, up(c), up(b))}" fill-opacity=".36"/><path fill-opacity=".92" d="${q(up(a), up(b), up(c), up(e))}"/></g>`;
    }
    const m = new Date(week.contributionDays[0].date + "T00:00:00Z").toLocaleString("en", { month: "short", timeZone: "UTC" });
    if (m !== last) { if (w - lastW > 2 && w < 52) { months += `<text x="${f(O[0] + w * wk[0] + 7 * dy[0])}" y="${f(O[1] + w * wk[1] + 7 * dy[1] + 22)}">${m}</text>`; lastW = w; } last = m; }
  });
  const stats = [[cal.totalContributions, "contributions"], [days.filter((d) => d.contributionCount).length, "active days"], [repos, "public repos"], [stars, "stars"]];
  const my = (d) => new Date(d.date + "T00:00:00Z").toLocaleString("en", { month: "short", year: "numeric", timeZone: "UTC" });
  const span = `${my(days[0])} to ${my(days.at(-1))}`;
  const p = glass("panel", 420, 28, 550, 108, 54);
  return svg(W, H, `${span}: ${stats.map(([n, l]) => `${n} ${l}`).join(", ")}`, "", `.g{animation:grow .9s cubic-bezier(.2,.8,.3,1) backwards}@keyframes grow{from{transform:scaleY(0)}}`,
    `${picture(W, H, p.def + RIBBON_DEFS + `<linearGradient id="rg"><stop offset=".3" stop-color="#000"/><stop offset=".5" stop-color="#fff"/></linearGradient><mask id="right"><rect width="1000" height="500" fill="url(#rg)"/></mask>`, `<g id="scene"><rect width="${W}" height="${H}" fill="url(#bg)"/><circle cx="560" cy="60" r="230" fill="url(#gCyan)"/><circle cx="930" cy="120" r="200" fill="url(#gCoral)"/><circle cx="200" cy="420" r="280" fill="url(#gBlue)"/><g mask="url(#right)">${ribbons(-20, 0.5, 0.75)}</g></g>${p.still}`)}
<text x="40" y="72" font-size="31" font-weight="700" fill="${INK}">My year in code</text><text x="40" y="104" font-size="21" fill="${SOFT}">${span}</text>
<path d="${tiles}" fill="#8fb8ff" fill-opacity=".13"/>${bars}<g font-size="18" fill="${SOFT}">${months}</g><g ${HALO}>
${stats.map(([n, l], i) => `<g text-anchor="middle"><text x="${505 + i * 128}" y="82" font-size="36" font-weight="700" fill="${INK}">${n.toLocaleString("en")}</text><text x="${505 + i * 128}" y="111" font-size="18" fill="#eef4ff">${l}</text></g>`).join("")}</g>`);
}

/* ---------- link buttons ---------- */
const glyph = (d, k = 1, fill = "#fff") => `<path transform="translate(${12 - 12 * k} ${12 - 12 * k}) scale(${k})" d="${d}" fill="${fill}"/>`;
// Logo paths: Simple Icons (CC0). Gmail is drawn in its own colours. Each tile is 34 x 34.
const LINKS = [
  { id: "email", label: "Email", glow: "#ea4335", tile: "#fff", logo: `<g transform="scale(.5)"><path fill="#4caf50" d="M45 16.2l-5 2.75-5 4.75V40h7c1.657 0 3-1.343 3-3z"/><path fill="#1e88e5" d="M3 16.2l3.614 1.71L13 23.7V40H6c-1.657 0-3-1.343-3-3z"/><path fill="#e53935" d="M35 11.2l-11 8.25L13 11.2 12 17l1 6.7 11 8.25 11-8.25 1-6.7z"/><path fill="#c62828" d="M3 12.298V16.2l10 7.5V11.2L9.876 8.859C9.132 8.301 8.228 8 7.298 8 4.924 8 3 9.924 3 12.298z"/><path fill="#fbc02d" d="M45 12.298V16.2l-10 7.5V11.2l3.124-2.341C38.868 8.301 39.772 8 40.702 8 43.076 8 45 9.924 45 12.298z"/></g>` },
  { id: "linkedin", label: "LinkedIn", glow: "#0a84ff", tile: "#fff", logo: glyph("M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z", 1.45, "#0a66c2") },
  { id: "x", label: "X", glow: "#8e9bb5", tile: "#000", logo: glyph("M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z", 0.86) },
  { id: "devto", label: "Dev.to", glow: "#7b5cff", tile: "#0a0a0a", logo: `<path d="M0 7h24v10H0z" fill="#fff"/>` + glyph("M7.42 10.05c-.18-.16-.46-.23-.84-.23H6l.02 2.44.04 2.45.56-.02c.41 0 .63-.07.83-.26.24-.24.26-.36.26-2.2 0-1.91-.02-1.96-.29-2.18zM0 4.94v14.12h24V4.94H0zM8.56 15.3c-.44.58-1.06.77-2.53.77H4.71V8.53h1.4c1.67 0 2.16.18 2.6.9.27.43.29.6.32 2.57.05 2.23-.02 2.73-.47 3.3zm5.09-5.47h-2.47v1.77h1.52v1.28l-.72.04-.75.03v1.77l1.22.03 1.2.04v1.28h-1.6c-1.53 0-1.6-.01-1.87-.3l-.3-.28v-3.16c0-3.02.01-3.18.25-3.48.23-.31.25-.31 1.88-.31h1.64v1.3zm4.68 5.45c-.17.43-.64.79-1 .79-.18 0-.45-.15-.67-.39-.32-.32-.45-.63-.82-2.08l-.9-3.39-.45-1.67h.76c.4 0 .75.02.75.05 0 .06 1.16 4.54 1.26 4.83.04.15.32-.7.73-2.3l.66-2.52.74-.04c.4-.02.73 0 .73.04 0 .14-1.67 6.38-1.8 6.68z", 1.45, "#0a0a0a") },
  { id: "instagram", label: "Instagram", glow: "#e1306c", tile: "url(#ig)", logo: glyph("M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077", 0.95) },
];
// See-through with a light smoke tint, so the white label stays readable on GitHub's light theme too.
function button({ label, glow, tile, logo }) {
  const W = Math.round(74 + label.length * 10.4), H = 54;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${label}" ${FONT}><title>${label}</title><defs>${DEFS}
<linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".3" stop-color="#fa7e1e"/><stop offset=".55" stop-color="#d62976"/><stop offset=".8" stop-color="#962fbf"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient>
<clipPath id="cap"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="26"/></clipPath><clipPath id="t"><rect width="34" height="34" rx="10"/></clipPath></defs>
<style>${BASE_CSS}</style>
<g clip-path="url(#cap)"><rect width="${W}" height="${H}" fill="#0d1526" opacity=".62"/><rect width="${W}" height="${H}" fill="${glow}" opacity=".16"/><circle cx="40" cy="48" r="26" fill="${glow}" opacity=".6" filter="url(#soft2)"/><rect width="${W}" height="${H}" fill="url(#pane)"/><rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="24" fill="none" stroke="url(#rim)" stroke-width="5" opacity=".55" filter="url(#bloom2)"/></g><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="26" fill="none" stroke="url(#rim)" stroke-width="1.5"/>
<g transform="translate(10 10)"><g clip-path="url(#t)"><rect width="34" height="34" fill="${tile}"/><g transform="translate(5 5)">${logo}</g></g><rect x=".5" y=".5" width="33" height="33" rx="9.5" fill="none" stroke="#fff" stroke-opacity=".3"/></g>
<text x="54" y="33.5" font-size="18.5" font-weight="600" fill="${INK}">${label}</text></svg>\n`;
}

mkdirSync("assets", { recursive: true });
const pages = { "hero-glass": hero(), stack: stack(), skyline: skyline(await load()) };
LINKS.forEach((l) => (pages[`link-${l.id}`] = button(l)));
const { bake } = await import("./bake.mjs");
const pictures = await bake(BAKED);
for (const [name, s] of Object.entries(pages)) {
  const full = s.replace(/@BAKED(\d+)@/g, (_, i) => pictures[i]);
  writeFileSync(`assets/${name}.svg`, full);
  console.log(name, (full.length / 1024).toFixed(0) + " KB");
}

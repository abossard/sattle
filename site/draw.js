// Drawings only. Each creature is centred on 0,0. Ink outline, one flat fill, one shadow plane.
const o = 'stroke="var(--ink)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
const eye = (x, y, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${o.replace('"2"', '"1.2"')}/><circle cx="${x - .6}" cy="${y}" r="${r / 2}" fill="#202124"/>`;
const creatures = {
  heron: `<path d="M-6 20 L-7 66 M10 20 L15 44 L11 66 M-16 67 L-7 66 L0 68 M2 67 L11 66 L19 68" fill="none" ${o}/>
    <path d="M-20 6 C-46 -10 -4 -30 -24 -52" fill="none" stroke="var(--ink)" stroke-width="14" stroke-linecap="round"/><path d="M-20 6 C-46 -10 -4 -30 -24 -52" fill="none" stroke="#f1f0ea" stroke-width="10" stroke-linecap="round"/>
    <path d="M-28 4 C-20 -14 14 -18 50 16 C40 24 28 28 14 27 C-6 28 -26 22 -28 4Z" fill="#aab4ba" ${o}/><path d="M-8 -4 C16 -10 36 4 50 16 C32 22 6 18 -8 -4Z" fill="#6b7983" ${o}/>
    <path d="M-20 -58 C-8 -64 4 -58 13 -50 C2 -53 -10 -51 -18 -50Z" fill="#30353a"/><path d="M-32 -57 L-66 -47 L-30 -47Z" fill="#e0a43a" ${o}/><ellipse cx="-24" cy="-53" rx="11" ry="7.5" fill="#f1f0ea" ${o}/>${eye(-28, -54, 2.6)}`,
  kite: `<path d="M-6 8 L-15 38 L0 28 L15 38 L6 8Z" fill="#8a4a2a" ${o}/><path d="M0 -4 C-16 -24 -44 -28 -76 -8 C-54 -10 -36 0 -18 12 L0 16 L18 12 C36 0 54 -10 76 -8 C44 -28 16 -24 0 -4Z" fill="#b76b3e" ${o}/>
    <path d="M-76 -8 C-60 -18 -48 -20 -40 -18 L-46 -8 M76 -8 C60 -18 48 -20 40 -18 L46 -8" fill="#30353a" ${o}/><circle cx="0" cy="-8" r="8.5" fill="#e6d8c6" ${o}/><path d="M-3 -15 L0 -23 L3 -15Z" fill="#e0a43a" ${o}/>`,
  frog: `<ellipse cx="4" cy="27" rx="54" ry="9" fill="#5c8a3c" ${o}/><path d="M4 27 L50 22 L52 31Z" fill="var(--water)"/><path d="M-32 14 C-38 -8 -16 -26 6 -14 C28 -6 36 8 34 24 L-22 24 C-28 24 -31 20 -32 14Z" fill="#86ad55" ${o}/>
    <path d="M8 24 C2 6 30 -2 36 12 C40 22 30 26 8 24Z" fill="#6a9140" ${o}/><path d="M-20 24 L-16 8 M-33 8 C-26 13 -16 12 -10 6" fill="none" ${o}/><circle cx="-17" cy="-17" r="8" fill="#86ad55" ${o}/>${eye(-18, -17, 4)}`,
  perch: `<path d="M-20 -17 L-14 -36 L-6 -24 L0 -36 L8 -23 L15 -31 L20 -12Z" fill="#b9a13f" ${o}/><path d="M-10 17 L-4 32 L8 17Z M14 12 L24 25 L26 8Z" fill="#d9683a" ${o}/>
    <path d="M-48 1 C-32 -24 8 -26 30 -6 L52 -19 L47 0 L52 19 L30 6 C8 24 -30 22 -48 1Z" fill="#b4b257" ${o}/><path d="M-14 -17 L-10 5 M0 -19 L3 6 M14 -14 L15 3" fill="none" stroke="#4c5a2c" stroke-width="5" stroke-linecap="round"/>${eye(-34, -4, 4)}<path d="M-24 -10 C-19 -3 -19 4 -24 11" fill="none" ${o}/>`,
  minnow: `<path d="M-38 0 C-24 -13 10 -13 25 -3 L42 -13 L37 0 L42 13 L25 3 C10 12 -24 12 -38 0Z" fill="#cfd8dc" ${o}/><path d="M-22 1 C-4 -3 12 -2 25 0" fill="none" stroke="#5f7d86" stroke-width="3.5"/><path d="M-4 -10 L6 -21 L12 -8Z" fill="#aebac0" ${o}/>${eye(-28, -2, 3.4)}`,
  daphnia: `<path d="M-10 -10 L-34 -28 M-22 -19 L-38 -14 M-26 -22 L-27 -36" fill="none" ${o}/><path d="M0 -26 C20 -26 25 5 9 23 L15 41 L2 26 C-18 24 -25 -6 -13 -19 C-9 -24 -5 -26 0 -26Z" fill="#edd9bd" ${o}/><path d="M4 -8 C14 -4 12 12 2 16" fill="none" stroke="#b98a55" stroke-width="3"/><circle cx="5" cy="1" r="4" fill="#b98a55"/><circle cx="1" cy="10" r="3.4" fill="#b98a55"/>${eye(-9, -13, 4.4)}`,
  midge: `<path d="M-2 2 L-16 28 M4 4 L2 32 M8 4 L24 28" fill="none" ${o}/><path d="M4 0 C16 6 26 12 34 24" fill="none" stroke="var(--ink)" stroke-width="11" stroke-linecap="round"/><path d="M4 0 C16 6 26 12 34 24" fill="none" stroke="#a7564d" stroke-width="7" stroke-linecap="round"/>
    <path d="M2 -4 C14 -30 36 -34 44 -26 C40 -14 20 -6 2 -4Z M0 -5 C2 -30 16 -44 26 -40 C28 -28 14 -12 0 -5Z" fill="#fff" fill-opacity=".75" ${o}/><circle cx="0" cy="0" r="9" fill="#a7564d" ${o}/><path d="M-15 -2 L-30 -14 M-15 0 L-33 -4" fill="none" ${o}/><circle cx="-12" cy="3" r="6.5" fill="#6d322c" ${o}/>${eye(-14, 2, 2.4)}`,
  algae: `<path d="M-46 26 C-50 0 -34 -8 -40 -34 M-24 26 C-22 6 -34 -14 -20 -42 M0 26 C6 4 -10 -12 0 -46 M22 26 C18 6 34 -10 22 -38 M46 26 C50 4 34 -6 44 -30" fill="none" stroke="var(--ink)" stroke-width="13" stroke-linecap="round"/>
    <path d="M-46 26 C-50 0 -34 -8 -40 -34 M0 26 C6 4 -10 -12 0 -46 M46 26 C50 4 34 -6 44 -30" fill="none" stroke="#6f9d2f" stroke-width="9" stroke-linecap="round"/><path d="M-24 26 C-22 6 -34 -14 -20 -42 M22 26 C18 6 34 -10 22 -38" fill="none" stroke="#93bd45" stroke-width="9" stroke-linecap="round"/>`,
};
const box = inner => `<rect x="-46" y="-31" width="92" height="62" fill="var(--bg)" ${o}/><g fill="none" ${o}>${inner}</g>`;
const parts = {
  heron: box('<path d="M-26 -18 H26 V18 H-26Z M-26 -8 H26 M-20 -13 H-19 M-14 -13 H-13"/>'), kite: box('<path d="M-11 -21 H11 V21 H-11Z M-3 15 H3"/>'),
  frog: box('<circle cx="-4" cy="-4" r="13"/><path d="M6 6 L18 18"/>'), perch: box('<circle cx="0" cy="-8" r="8"/><path d="M-16 18 C-14 2 14 2 16 18Z"/>'),
  minnow: box('<path d="M-16 -18 H16 V18 H-16Z M-9 -8 H9 M-9 0 H9 M-9 8 H3"/>'), daphnia: box('<path d="M-14 -18 H6 L14 -10 V18 H-14Z M6 -18 V-10 H14"/>'),
  midge: box('<path d="M-18 -14 H18 M-18 0 H18 M-18 14 H18 M-18 -14 V14"/>'), algae: box('<ellipse cx="0" cy="-12" rx="18" ry="6"/><path d="M-18 -12 V12 C-18 20 18 20 18 12 V-12"/>'),
};

export const place = { kite: [560, 84], heron: [262, 128], frog: [800, 196], perch: [262, 338], minnow: [520, 322], daphnia: [372, 470], midge: [690, 440], algae: [540, 562] };
// Labels sit on the side without links, so that no label covers a record.
const label = { kite: [0, -48], heron: [104, -18], frog: [44, 50], perch: [-30, 52], minnow: [122, -10], daphnia: [-124, 6], midge: [128, 8], algae: [128, 14] };
export const skins = {
  pond: { name: "Pond", art: creatures, verb: "eats", means: "An arrow goes from an animal to its food. An animal is Fed if a path of arrows reaches the algae.", say: { Yes: "Fed", Unknown: "Unknown", No: "Hungry" }, sensors: { bank: "Bank camera", deck: "Deck camera", lens: "Lens camera" },
    names: { heron: "Heron", kite: "Kite", frog: "Frog", perch: "Perch", minnow: "Minnow", daphnia: "Water flea", midge: "Midge", algae: "Algae" } },
  services: { name: "Cloud services", art: parts, verb: "calls", means: "An arrow goes from a service to a service that it calls. A service has data if a path of arrows reaches the disk.", say: { Yes: "Has data", Unknown: "Unknown", No: "Cut off" }, sensors: { bank: "Edge probe", deck: "Service probe", lens: "Storage probe" },
    names: { heron: "Portal", kite: "Mobile app", frog: "Search", perch: "Sessions", minnow: "Orders", daphnia: "Documents", midge: "Index", algae: "Disk" } },
};
export const bands = { bank: [0, 212], deck: [212, 392], lens: [392, 620] };

const spot = (a, b) => { // a gentle curve that stops outside both drawings
  if (a === b) { const [x, y] = place[a], k = label[a][0] > 0 ? -1 : 1, [p, q, r] = [[x + 50 * k, y - 34], [x + 190 * k, y], [x + 50 * k, y + 34]]; return { from: p, to: r, via: q, on: t => [0, 1].map(i => (1 - t) ** 2 * p[i] + 2 * t * (1 - t) * q[i] + t * t * r[i]) }; }
  const [x1, y1] = place[a], [x2, y2] = place[b], dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), cut = 58 / d;
  const mx = (x1 + x2) / 2 - dy * .1, my = (y1 + y2) / 2 + dx * .1, on = t => [(1 - t) ** 2 * x1 + 2 * t * (1 - t) * mx + t * t * x2, (1 - t) ** 2 * y1 + 2 * t * (1 - t) * my + t * t * y2];
  return { from: on(cut), to: on(1 - cut), via: [mx, my], on };
};
const n = v => v.toFixed(1);

// A picture of one graph. live: true, "items", "records" or false gives the parts that a person can select.
export function picture({ skin, rows, gone = new Set(), states, dark = new Set(), touched = new Set(), chosen, picked = new Set(), path = new Set(), live = true }) {
  const s = skins[skin], groups = Map.groupBy(rows, r => r.from + ">" + r.to), pond = skin === "pond";
  const ground = pond
    ? `<rect width="1000" height="620" fill="var(--sky)"/><circle cx="905" cy="70" r="34" fill="var(--sun)"/><path d="M0 170 C120 120 200 160 330 140 C470 118 560 168 700 140 C820 118 900 150 1000 128 V230 H0Z" fill="var(--hill)"/>
       <rect y="212" width="1000" height="408" fill="url(#deep)"/><path d="M0 150 C60 160 110 190 170 218 C120 300 60 380 0 420Z" fill="var(--bank)" ${o}/><path d="M1000 160 C950 170 900 196 862 222 C900 300 950 350 1000 380Z" fill="var(--bank)" ${o}/>
       <path d="M0 592 C160 566 300 604 470 592 C640 580 800 606 1000 584 V620 H0Z" fill="var(--bank)" ${o}/><path d="M170 212 H862" ${o} stroke-dasharray="46 7 18 7"/>
       <g fill="none" stroke="var(--reed)" stroke-width="4" stroke-linecap="round"><path d="M64 186 C60 130 70 90 62 44 M92 200 C96 150 84 120 96 72 M938 190 C944 140 930 110 940 66"/></g><g fill="#7b4a2b"><rect x="57" y="36" width="10" height="34" rx="5"/><rect x="91" y="64" width="10" height="34" rx="5"/><rect x="935" y="58" width="10" height="34" rx="5"/></g>`
    : `<rect width="1000" height="620" fill="var(--sky)"/><rect y="212" width="1000" height="180" fill="var(--zone)"/><rect y="392" width="1000" height="228" fill="var(--zone2)"/>`;
  const circles = [];
  const links = [...groups].map(([key, list]) => {
    const [a, b] = key.split(">"), p = spot(a, b), alive = list.some(r => !gone.has(r.id)), hot = path.has(key);
    const dots = list.map((r, i) => { const [x, y] = p.on(.5 + (i - (list.length - 1) / 2) * .13); const off = gone.has(r.id);
      return `<g class="rec${off ? " off" : ""}" ${live && live !== "items" ? `data-rec="${r.id}" tabindex="0" role="button" aria-pressed="${!off}" aria-label="Record ${r.id.slice(1)}: ${s.names[a]} ${s.verb} ${s.names[b]}. ${off ? "Withdrawn" : "Present"}"` : ""}><circle cx="${n(x)}" cy="${n(y)}" r="22" fill="transparent"/><circle class="dot" cx="${n(x)}" cy="${n(y)}" r="12"/><text x="${n(x)}" y="${n(y + 4.5)}">${r.id.slice(1)}</text></g>`; }).join("");
    circles.push(dots);
    return `<path class="link${alive ? "" : " off"}${hot ? " hot" : ""}" d="M${p.from.map(n)} Q${p.via.map(n)} ${p.to.map(n)}" marker-end="url(#${hot ? "tipHot" : "tip"})"/>`;
  }).join("");
  const nodes = Object.entries(place).map(([tag, [x, y]]) => {
    const v = states?.get(tag), wide = s.names[tag].length * 10.4 + (v ? s.say[v].length * 9 + 36 : 14);
    return `<g class="thing ${v ?? ""}${touched.has(tag) ? " touched" : ""}${chosen === tag ? " chosen" : ""}" transform="translate(${x} ${y})" ${live && live !== "records" ? `data-tag="${tag}" tabindex="0" role="button" aria-pressed="${chosen === tag || picked.has(tag)}" aria-label="${s.names[tag]}${v ? ": " + s.say[v] : ""}"` : ""}>
      <ellipse class="halo" cy="${tag === "heron" ? 4 : 0}" rx="${tag === "kite" ? 86 : 64}" ry="${tag === "heron" ? 76 : 52}"/><g class="rough">${s.art[tag]}</g>
      <g transform="translate(${label[tag].join(" ")})"><rect class="tagbox" x="${n(-wide / 2)}" y="-15" width="${n(wide)}" height="28"/><text class="name" x="${n(-wide / 2 + 7)}" y="5">${s.names[tag]}</text>${v ? `<rect class="chip" x="${n(wide / 2 - s.say[v].length * 9 - 20)}" y="-15" width="${n(s.say[v].length * 9 + 20)}" height="28"/><text class="say" x="${n(wide / 2 - s.say[v].length * 4.5 - 10)}" y="5">${s.say[v]}</text>` : ""}</g></g>`;
  }).join("");
  const off = [...dark].map(b => `<rect y="${bands[b][0]}" width="1000" height="${bands[b][1] - bands[b][0]}" fill="url(#hatch)"/>`).join("");
  return `<svg viewBox="0 0 1000 620" class="picture"${live ? "" : ` role="img" aria-label="${s.name}: ${Object.keys(place).map(t => `${s.names[t]}${states ? " " + s.say[states.get(t)] : ""}`).join(", ")}"`}><g class="rough">${ground}</g>${off}<g class="rough">${links}</g>${nodes}${circles.join("")}</svg>`;
}

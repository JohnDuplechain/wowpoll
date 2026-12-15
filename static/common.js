// Shared helpers
const $ = (s, el = document) => el.querySelector(s);

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    ...opts,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const msg = data && (typeof data.detail === "string" ? data.detail : "Something went wrong");
    const err = new Error(msg || `Error ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// Polls this browser created: { id: { token, question, created } }
const MyPolls = {
  all() {
    try { return JSON.parse(localStorage.getItem("myPolls") || "{}"); } catch { return {}; }
  },
  get(id) { return this.all()[id]; },
  save(id, info) {
    try {
      const all = this.all();
      all[id] = info;
      localStorage.setItem("myPolls", JSON.stringify(all));
    } catch {}
  },
};

function toast(msg) {
  let t = $(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 1600);
}

async function copy(text, label = "Copied!") {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const i = document.createElement("textarea");
    i.value = text; document.body.appendChild(i); i.select();
    document.execCommand("copy"); i.remove();
  }
  toast(label);
}

// ---------- tier list helpers ----------
const TIER_CLASSES = ["t0", "t1", "t2", "t3", "t4", "t5"];
const iconUrl = slug => `/static/wow-icons/${slug}.webp`;

// "achievement_boss_ragnaros" -> "Boss Ragnaros"
function iconLabel(slug) {
  return slug
    .replace(/^(inv|spell|ability|achievement|trade|ui|classicon|item|icon)[_-]+/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase())
    .trim()
    .slice(0, 40);
}

function tileHTML(item, i, extra = "") {
  const name = esc(item.name || "");
  if (item.icon) {
    return `<div class="tile ${extra}" data-i="${i}" title="${name}">` +
      `<img src="${iconUrl(item.icon)}" alt="" loading="lazy">${name ? `<span class="cap">${name}</span>` : ""}</div>`;
  }
  return `<div class="tile text ${extra}" data-i="${i}" title="${name}"><span>${name}</span></div>`;
}

// Recent polls / tier lists / raffles created in this browser, newest first.
function renderRecentList(section, list) {
  const all = Object.entries(MyPolls.all()).sort((a, b) => b[1].created - a[1].created).slice(0, 8);
  section.hidden = !all.length;
  const kinds = { tier: ["t", "🏆 "], raffle: ["r", "🎟️ "] };
  list.innerHTML = all.map(([id, p]) => {
    const [path, mark] = kinds[p.kind] || ["p", ""];
    return `<a href="/${path}/${id}">${mark}${esc(p.question)}</a>`;
  }).join("");
}

// ---------- raffle reel ----------
function reelIdle(el, text) {
  el.className = "reel idle";
  el.innerHTML = `<div class="strip"><div class="cell">${esc(text)}</div></div>`;
}
function reelShow(el, name) {
  el.className = "reel done";
  el.innerHTML = `<div class="strip"><div class="cell">${esc(name)}</div></div>`;
}
// Slot-machine spin through random entrant names that slows down and lands on the winner.
function spinReel(el, names, winner, duration = 5200) {
  return new Promise(resolve => {
    const pool = names.filter(n => n !== winner);
    const cells = [];
    for (let i = 0; i < 46; i++) cells.push(pool.length ? pool[Math.floor(Math.random() * pool.length)] : "• • •");
    cells.push(winner);
    el.className = "reel";
    el.innerHTML = `<div class="strip">${cells.map(n => `<div class="cell">${esc(n)}</div>`).join("")}</div>`;
    const strip = el.querySelector(".strip");
    const h = el.clientHeight || 84;
    strip.style.transform = "translateY(0)";
    strip.getBoundingClientRect(); // flush so the transition runs
    strip.style.transition = `transform ${duration}ms cubic-bezier(.06,.62,.12,1)`;
    strip.style.transform = `translateY(-${(cells.length - 1) * h}px)`;
    let finished = false;
    const done = () => { if (finished) return; finished = true; el.classList.add("done"); resolve(); };
    strip.addEventListener("transitionend", done, { once: true });
    setTimeout(done, duration + 300);
  });
}

function renderResults(container, poll) {
  const max = Math.max(...poll.counts);
  const rows = poll.options.map((opt, i) => {
    const n = poll.counts[i];
    const pct = poll.total ? Math.round((n / poll.total) * 100) : 0;
    const lead = poll.total && n === max;
    return `<div class="res${lead ? " lead" : ""}">
      <div class="bar" style="width:${pct}%"></div>
      <div class="line"><span>${esc(opt)}${poll.voted === i ? '<span class="mine">YOUR VOTE</span>' : ""}</span><span class="pct">${pct}%</span></div>
      <div class="cnt">${n.toLocaleString()} vote${n === 1 ? "" : "s"}</div>
    </div>`;
  });
  // Update in place so bar widths animate.
  if (container.children.length === rows.length) {
    rows.forEach((html, i) => {
      const tmp = document.createElement("div");
      tmp.innerHTML = html;
      const fresh = tmp.firstElementChild, old = container.children[i];
      old.className = fresh.className;
      old.querySelector(".bar").style.width = fresh.querySelector(".bar").style.width;
      old.querySelector(".line").innerHTML = fresh.querySelector(".line").innerHTML;
      old.querySelector(".cnt").innerHTML = fresh.querySelector(".cnt").innerHTML;
    });
  } else {
    container.innerHTML = rows.join("");
  }
}

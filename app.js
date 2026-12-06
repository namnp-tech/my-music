// ===== My Music – trình phát nhạc từ link YouTube =====
// Danh sách mặc định nằm trong songs.json. Mọi thay đổi trên web (thêm bài, danh mục, thứ tự)
// được lưu trong trình duyệt (localStorage). Bấm "Xuất JSON" để đưa vào songs.json.

const LS_ADDED = "mymusic.added";     // bài thêm từ giao diện
const LS_HIDDEN = "mymusic.hidden";   // id bài mặc định đã xoá
const LS_STATE = "mymusic.state";     // shuffle / repeat / audio-only / bài đang phát / danh mục đang xem
const LS_ORDER = "mymusic.order";     // thứ tự bài sau khi kéo thả
const LS_CATS = "mymusic.cats";       // danh sách tên danh mục
const LS_SONGCAT = "mymusic.songcat"; // { videoId: tên danh mục }
const UNCAT_LABEL = "Chưa phân loại";

const $ = (id) => document.getElementById(id);
let songs = [];          // [{id, title, category, source: 'default'|'mine'}]
let cats = [];           // ["Nhạc Việt", "Nhạc Âu Mỹ", ...]
let current = -1;        // chỉ số trong songs
let player = null, playerReady = false;
let state = Object.assign({ shuffle: false, repeat: "off", audio: false, lastId: null, cat: null },
  JSON.parse(localStorage.getItem(LS_STATE) || "{}"));
// state.cat: null = Tất cả, "" = Chưa phân loại, "tên" = một danh mục

// ---------- Lấy video ID từ mọi dạng link YouTube ----------
function parseYouTubeId(input) {
  input = (input || "").trim();
  if (/^[\w-]{11}$/.test(input)) return input;
  try {
    const u = new URL(input.startsWith("http") ? input : "https://" + input);
    const host = u.hostname.replace(/^www\.|^m\.|^music\./, "");
    if (host === "youtu.be") return u.pathname.slice(1, 12);
    if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      if (u.searchParams.get("v")) return u.searchParams.get("v").slice(0, 11);
      const m = u.pathname.match(/\/(embed|shorts|live|v)\/([\w-]{11})/);
      if (m) return m[2];
    }
  } catch (e) { /* not a URL */ }
  return null;
}

const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const load = (k, d = []) => { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); };
const saveState = () => save(LS_STATE, state);
const catOf = (s) => s.category || "";
const catLabel = (c) => (c === "" ? UNCAT_LABEL : c);

// ---------- Tải danh sách ----------
async function loadSongs() {
  let data = [];
  try {
    const res = await fetch("songs.json", { cache: "no-store" });
    data = await res.json();
  } catch (e) { console.warn("Không đọc được songs.json", e); }
  // songs.json có thể là mảng bài, hoặc { categories: [...], songs: [...] }
  const defaults = Array.isArray(data) ? data : data.songs || [];
  const jsonCats = Array.isArray(data) ? [] : data.categories || [];

  const hidden = new Set(load(LS_HIDDEN));
  const songCat = load(LS_SONGCAT, {});
  const list = [];
  const seen = new Set();
  for (const s of defaults) {
    const id = parseYouTubeId(s.url || s.id);
    if (!id || hidden.has(id) || seen.has(id)) continue;
    seen.add(id); list.push({ id, title: s.title || "", category: s.category || "", source: "default" });
  }
  for (const s of load(LS_ADDED)) {
    if (seen.has(s.id)) continue;
    seen.add(s.id); list.push({ id: s.id, title: s.title || "", category: s.category || "", source: "mine" });
  }
  for (const s of list) if (s.id in songCat) s.category = songCat[s.id];

  // Thứ tự đã kéo thả (bài mới chưa có trong thứ tự thì nằm cuối)
  const order = load(LS_ORDER);
  if (order.length) {
    const pos = new Map(order.map((id, i) => [id, i]));
    list.forEach((s, i) => (s._i = i));
    list.sort((a, b) => (pos.get(a.id) ?? 1e6 + a._i) - (pos.get(b.id) ?? 1e6 + b._i));
    list.forEach((s) => delete s._i);
  }
  songs = list;

  cats = [...load(LS_CATS, jsonCats)];
  for (const s of songs) if (catOf(s) && !cats.includes(catOf(s))) cats.push(catOf(s));
  if (state.cat !== null && state.cat !== "" && !cats.includes(state.cat)) state.cat = null;

  const v = viewIndices();
  const last = songs.findIndex((s) => s.id === state.lastId);
  const start = last >= 0 ? last : v.length ? v[0] : 0;
  render();
  if (songs.length) select(start, false); else showEmpty();
}

function persistAll() {
  save(LS_ADDED, songs.filter((s) => s.source === "mine").map(({ id, title, category }) => ({ id, title, category })));
  save(LS_ORDER, songs.map((s) => s.id));
  save(LS_SONGCAT, Object.fromEntries(songs.map((s) => [s.id, catOf(s)])));
  save(LS_CATS, cats);
}

// Các bài trong khung đang xem, theo đúng thứ tự hiển thị (cũng là hàng đợi phát)
function viewIndices() {
  const idx = songs.map((_, i) => i);
  if (state.cat === null) {
    if (!cats.length) return idx;
    return [...cats, ""].flatMap((c) => idx.filter((i) => catOf(songs[i]) === c));
  }
  return idx.filter((i) => catOf(songs[i]) === state.cat);
}

// ---------- Danh mục ----------
function askCatName(title, def = "") {
  const name = (prompt(title, def) || "").trim();
  if (!name) return null;
  if (name === UNCAT_LABEL) { alert("Tên này được dùng sẵn, hãy chọn tên khác."); return null; }
  if (cats.includes(name) && name !== def) { alert(`Danh mục "${name}" đã có.`); return null; }
  return name;
}

function addCategory() {
  const name = askCatName("Tên danh mục mới:");
  if (!name) return;
  cats.push(name);
  state.cat = name; saveState();
  persistAll(); render();
}

function renameCategory(old) {
  const name = askCatName(`Đổi tên danh mục "${old}" thành:`, old);
  if (!name || name === old) return;
  cats[cats.indexOf(old)] = name;
  songs.forEach((s) => { if (catOf(s) === old) s.category = name; });
  if (state.cat === old) { state.cat = name; saveState(); }
  persistAll(); render();
}

function deleteCategory(c) {
  const n = songs.filter((s) => catOf(s) === c).length;
  if (!confirm(`Xoá danh mục "${c}"?` + (n ? `\n${n} bài trong đó sẽ chuyển sang "${UNCAT_LABEL}" (không bị xoá).` : ""))) return;
  cats = cats.filter((x) => x !== c);
  songs.forEach((s) => { if (catOf(s) === c) s.category = ""; });
  state.cat = null; saveState();
  persistAll(); render();
}

// ---------- Kéo thả danh mục: nút danh mục (trái/phải) hoặc tiêu đề nhóm (lên/xuống, kéo cả nhóm bài) ----------
function startCatDrag(e, el, kind) {
  if (e.button !== 0) return;
  if (kind === "group") e.preventDefault();
  const container = kind === "chip" ? $("cat-bar") : $("playlist");
  const sx = e.clientX, sy = e.clientY;
  let dragging = false;

  const blockOf = (h) => { // tiêu đề + các bài của nhóm
    const els = [h];
    for (let n = h.nextElementSibling; n && !n.classList.contains("group"); n = n.nextElementSibling) els.push(n);
    return els;
  };
  const block = kind === "group" ? blockOf(el) : [el];
  const putBefore = (ref) => block.forEach((x) => container.insertBefore(x, ref));
  const putAfter = (o) => { const ob = kind === "group" ? blockOf(o) : [o]; const ref = ob[ob.length - 1].nextSibling; block.forEach((x) => container.insertBefore(x, ref)); };

  const move = (ev) => {
    if (!dragging) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; // chưa đủ xa → vẫn là bấm
      dragging = true;
      block.forEach((x) => x.classList.add("cat-dragging"));
      document.body.classList.add("sorting");
    }
    ev.preventDefault();
    const hit = document.elementFromPoint(ev.clientX, ev.clientY);
    if (kind === "chip") {
      const over = hit?.closest(".chip[data-cat]");
      if (!over || over === el || !container.contains(over)) return;
      if (!over.dataset.cat) return putBefore(over); // "Chưa phân loại" luôn đứng cuối
      const r = over.getBoundingClientRect();
      return ev.clientX > r.left + r.width / 2 ? putAfter(over) : putBefore(over);
    }
    // kind === "group": tìm nhóm dưới con trỏ (trỏ vào tiêu đề hay bài trong nhóm đều được)
    let li = hit?.closest("#playlist li");
    while (li && !li.classList.contains("group")) li = li.previousElementSibling;
    if (!li || li === el) return;
    if (!li.dataset.cat) return putBefore(li);
    const ob = blockOf(li);
    const top = ob[0].getBoundingClientRect().top, bottom = ob[ob.length - 1].getBoundingClientRect().bottom;
    ev.clientY > (top + bottom) / 2 ? putAfter(li) : putBefore(li);
  };

  const end = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    if (!dragging) return; // chỉ là bấm bình thường
    document.body.classList.remove("sorting");
    // chặn cú "click" phát sinh ngay sau khi thả
    const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener("click", eat, true);
    setTimeout(() => window.removeEventListener("click", eat, true), 0);
    const sel = kind === "chip" ? ".chip[data-cat]" : "li.group";
    cats = [...container.querySelectorAll(sel)].map((x) => x.dataset.cat).filter((c) => c);
    persistAll();
    flash("Đã cập nhật thứ tự danh mục.");
    render();
  };
  window.addEventListener("pointermove", move, { passive: false });
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}

function shiftCategory(c, dir) {
  const i = cats.indexOf(c), j = i + dir;
  if (i < 0 || j < 0 || j >= cats.length) return;
  [cats[i], cats[j]] = [cats[j], cats[i]];
  persistAll(); render();
}

function setSongCategory(i, c) {
  if (catOf(songs[i]) === c) return;
  songs[i].category = c;
  persistAll();
  flash(`Đã chuyển "${songs[i].title || songs[i].id}" vào "${catLabel(c)}".`);
}

function flash(text, err) {
  const m = $("add-msg");
  m.className = "add-msg" + (err ? " err" : "");
  m.textContent = text;
}

function renderCategories() {
  const bar = $("cat-bar");
  bar.innerHTML = "";
  const chip = (label, cat, count, active) => {
    const b = document.createElement("button");
    b.className = "chip" + (active ? " active" : "");
    if (cat !== undefined) b.dataset.cat = cat;
    b.innerHTML = `${cat ? '<i class="grip">⠿</i>' : ""}<span class="lbl"></span><small>${count}</small>`;
    b.querySelector(".lbl").textContent = label;
    b.onclick = () => { state.cat = cat === undefined ? null : cat; saveState(); render(); };
    if (cat) { // danh mục thật: kéo để đổi vị trí
      b.classList.add("movable");
      b.title = "Bấm để mở · Kéo sang trái/phải để đổi vị trí danh mục";
      b.onpointerdown = (e) => startCatDrag(e, b, "chip");
    }
    bar.appendChild(b);
  };
  chip("Tất cả", undefined, songs.length, state.cat === null);
  for (const c of cats) chip(c, c, songs.filter((s) => catOf(s) === c).length, state.cat === c);
  const unc = songs.filter((s) => catOf(s) === "").length;
  if (cats.length && (unc || state.cat === "")) chip(UNCAT_LABEL, "", unc, state.cat === "");
  const add = document.createElement("button");
  add.className = "chip add";
  add.textContent = "＋ Danh mục";
  add.title = "Tạo danh mục mới";
  add.onclick = addCategory;
  bar.appendChild(add);

  const tools = $("cat-tools");
  tools.innerHTML = "";
  if (state.cat) {
    const c = state.cat;
    const btn = (text, title, fn) => {
      const b = document.createElement("button");
      b.className = "link"; b.textContent = text; b.title = title; b.onclick = fn;
      tools.appendChild(b);
    };
    btn("✎ Đổi tên", "Đổi tên danh mục này", () => renameCategory(c));
    btn("◀", "Đưa danh mục lên trước", () => shiftCategory(c, -1));
    btn("▶", "Đưa danh mục ra sau", () => shiftCategory(c, 1));
    btn("🗑 Xoá danh mục", "Xoá danh mục (các bài không bị xoá)", () => deleteCategory(c));
  }
  tools.classList.toggle("hidden", !state.cat);
}

// ---------- Hiển thị danh sách ----------
function render() {
  renderCategories();
  const q = $("search").value.trim().toLowerCase();
  const ol = $("playlist");
  ol.innerHTML = "";
  const v = viewIndices();
  const grouped = state.cat === null && cats.length > 0 && !q;

  const header = (c) => {
    const h = document.createElement("li");
    h.className = "group";
    h.dataset.cat = c;
    const n = songs.filter((s) => catOf(s) === c).length;
    h.innerHTML = `<span class="g-left">${c ? '<span class="handle g-handle" title="Kéo để di chuyển cả danh mục">⠿</span>' : ""}<span class="g-name"></span></span><small>${n} bài</small>`;
    if (c) {
      const gh = h.querySelector(".g-handle");
      gh.onpointerdown = (e) => startCatDrag(e, h, "group");
      gh.onclick = (e) => e.stopPropagation();
    }
    h.querySelector(".g-name").textContent = catLabel(c);
    h.onclick = () => { state.cat = c; saveState(); render(); };
    h.title = "Mở danh mục này";
    ol.appendChild(h);
    if (!n) {
      const p = document.createElement("li");
      p.className = "placeholder";
      p.textContent = "Kéo bài vào đây";
      ol.appendChild(p);
    }
  };

  const addSong = (i, pos) => {
    const s = songs[i];
    const li = document.createElement("li");
    li.className = "song" + (i === current ? " active" : "");
    li.dataset.index = i;
    li.dataset.id = s.id;
    li.innerHTML = `
      <span class="handle" title="Kéo để sắp xếp hoặc thả vào danh mục (Alt + ↑/↓)" tabindex="0">⠿</span>
      <span class="idx">${i === current ? "▶" : pos + 1}</span>
      <img loading="lazy" alt="">
      <div class="meta"><div class="t"></div><div class="s"></div></div>
      <button class="del" title="Xoá khỏi danh sách">✕</button>`;
    li.querySelector("img").src = thumb(s.id);
    li.querySelector(".t").textContent = s.title || "(đang lấy tên...)";
    li.querySelector(".s").textContent = (state.cat === null && !grouped && cats.length ? catLabel(catOf(s)) + " · " : "") +
      (s.source === "mine" ? "Bạn đã thêm" : "Danh sách gốc");
    li.onclick = (e) => { if (!e.target.closest(".handle")) select(i, true); };
    const handle = li.querySelector(".handle");
    handle.onpointerdown = (e) => startDrag(e, li);
    handle.onkeydown = (e) => {
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        moveSong(i, e.key === "ArrowUp" ? -1 : 1);
        document.querySelector(`#playlist li[data-id="${s.id}"] .handle`)?.focus();
      }
    };
    li.querySelector(".del").onclick = (e) => { e.stopPropagation(); removeSong(i); };
    ol.appendChild(li);
  };

  if (grouped) {
    // Mỗi danh mục một nhóm có tiêu đề (cả nhóm rỗng, để có chỗ thả bài vào)
    let pos = 0;
    for (const c of [...cats, ""]) {
      header(c);
      v.filter((i) => catOf(songs[i]) === c).forEach((i) => addSong(i, pos++));
    }
  } else {
    v.forEach((i, pos) => {
      if (q && !(songs[i].title || "").toLowerCase().includes(q)) return;
      addSong(i, pos);
    });
  }

  if (!ol.querySelector("li.song") && !grouped) {
    const p = document.createElement("li");
    p.className = "placeholder";
    p.textContent = q ? "Không tìm thấy bài nào." : state.cat !== null ? "Danh mục trống. Dán link ở trên để thêm, hoặc kéo bài từ danh mục khác thả vào nút danh mục này." : "Chưa có bài nào.";
    ol.appendChild(p);
  }
  $("count").textContent = v.length;
  $("list-title").textContent = state.cat === null ? "Danh sách phát" : catLabel(state.cat);
}

function showEmpty() {
  $("empty").classList.remove("hidden");
  $("now-title").textContent = "Danh sách trống";
  if (playerReady) player.stopVideo();
}

// ---------- Kéo thả: sắp xếp & chuyển danh mục (chuột + cảm ứng) ----------
function startDrag(e, li) {
  if ($("search").value.trim()) { flash("Xoá ô tìm kiếm để kéo thả sắp xếp."); return; }
  e.preventDefault();
  const ol = $("playlist");
  const idx = +li.dataset.index;
  li.classList.add("dragging");
  document.body.classList.add("sorting");
  let lastX = e.clientX, lastY = e.clientY, chipOver = null;

  const reposition = (x, y) => {
    const over = document.elementFromPoint(x, y)?.closest("#playlist li");
    if (!over || over === li) return;
    const r = over.getBoundingClientRect();
    const after = y > r.top + r.height / 2;
    if (over.classList.contains("group") && !after && !over.previousElementSibling) return; // không thả trước tiêu đề đầu tiên
    ol.insertBefore(li, after ? over.nextSibling : over);
  };
  const markChip = (x, y) => {
    const c = document.elementFromPoint(x, y)?.closest(".chip[data-cat]");
    if (c !== chipOver) { chipOver?.classList.remove("drop"); c?.classList.add("drop"); chipOver = c; }
  };
  const move = (ev) => {
    lastX = ev.clientX; lastY = ev.clientY;
    markChip(lastX, lastY);
    if (!chipOver) reposition(lastX, lastY);
  };
  // Tự cuộn danh sách khi kéo gần mép trên/dưới
  const scrollTimer = setInterval(() => {
    if (chipOver) return;
    const r = ol.getBoundingClientRect();
    let dy = 0;
    if (lastY < r.top + 50 && lastY > r.top - 30) dy = -12;
    else if (lastY > r.bottom - 50) dy = 12;
    if (dy && ol.scrollHeight > ol.clientHeight) { ol.scrollTop += dy; reposition(lastX, lastY); }
  }, 30);

  const end = () => {
    clearInterval(scrollTimer);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    li.classList.remove("dragging");
    document.body.classList.remove("sorting");
    const curId = songs[current]?.id;

    if (chipOver) {
      // Thả lên nút danh mục → chuyển bài sang danh mục đó
      chipOver.classList.remove("drop");
      setSongCategory(idx, chipOver.dataset.cat);
      return render();
    }
    // Danh mục mới = tiêu đề nhóm đứng trước bài (khi đang xem "Tất cả")
    let newCat = state.cat === null ? catOf(songs[idx]) : state.cat;
    for (let p = li.previousElementSibling; p; p = p.previousElementSibling) {
      if (p.classList.contains("group")) { newCat = p.dataset.cat; break; }
    }
    // Ghép thứ tự mới của các bài đang hiển thị vào đúng các vị trí của chúng trong danh sách chung
    const newVisible = [...ol.querySelectorAll("li.song")].map((x) => +x.dataset.index);
    const slots = [...newVisible].sort((a, b) => a - b);
    const next = songs.slice();
    slots.forEach((p, k) => (next[p] = songs[newVisible[k]]));
    const moved = songs[idx];
    songs = next;
    current = songs.findIndex((s) => s.id === curId);
    const mi = songs.indexOf(moved);
    if (catOf(moved) !== newCat) setSongCategory(mi, newCat); else persistAll();
    render();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}

// Alt + ↑/↓: đổi chỗ với bài kề bên; nếu bài kề thuộc danh mục khác thì chuyển sang danh mục đó
function moveSong(i, dir) {
  const v = viewIndices();
  const j = v[v.indexOf(i) + dir];
  if (j === undefined) return;
  const curId = songs[current]?.id;
  const a = songs[i], b = songs[j];
  if (catOf(a) !== catOf(b)) {
    a.category = catOf(b);
    songs.splice(i, 1);
    const nb = songs.indexOf(b);
    songs.splice(dir < 0 ? nb + 1 : nb, 0, a);
  } else { songs[i] = b; songs[j] = a; }
  current = songs.findIndex((s) => s.id === curId);
  persistAll();
  render();
}

// ---------- Phát nhạc ----------
function select(i, autoplay) {
  if (!songs.length) return showEmpty();
  current = Math.min(Math.max(i, 0), songs.length - 1);
  const s = songs[current];
  state.lastId = s.id; saveState();
  $("empty").classList.add("hidden");
  $("now-title").textContent = s.title || "Đang tải...";
  document.title = (s.title ? s.title + " – " : "") + "My Music";
  render();
  if (!playerReady) return;
  if (autoplay) player.loadVideoById(s.id); else player.cueVideoById(s.id);
}

// Hàng đợi = các bài trong danh mục đang xem
function next(fromEnded) {
  const v = viewIndices();
  if (!v.length) return;
  if (fromEnded && state.repeat === "one") return select(current, true);
  const p = v.indexOf(current);
  if (state.shuffle && v.length > 1) {
    let r; do { r = v[Math.floor(Math.random() * v.length)]; } while (r === current);
    return select(r, true);
  }
  if (fromEnded && state.repeat === "off" && p === v.length - 1) return; // hết danh sách
  select(v[(p + 1) % v.length], true);
}
function prev() {
  const v = viewIndices();
  if (!v.length) return;
  const p = v.indexOf(current);
  select(v[p <= 0 ? v.length - 1 : p - 1], true);
}

// Hàm toàn cục mà YouTube IFrame API sẽ gọi
window.onYouTubeIframeAPIReady = function () {
  player = new YT.Player("player", {
    playerVars: { autoplay: 0, rel: 0, modestbranding: 1, playsinline: 1 },
    events: {
      onReady: () => {
        playerReady = true;
        if (current >= 0 && songs[current]) player.cueVideoById(songs[current].id);
      },
      onStateChange: (e) => {
        $("btn-play").textContent = e.data === YT.PlayerState.PLAYING ? "⏸" : "▶";
        if (e.data === YT.PlayerState.PLAYING) fillTitleFromPlayer();
        if (e.data === YT.PlayerState.ENDED) next(true);
      },
      onError: () => {
        $("now-title").textContent = "⚠ Video này không phát được (bị chặn nhúng hoặc đã bị xoá). Chuyển bài...";
        setTimeout(() => next(false), 2000);
      },
    },
  });
};

function fillTitleFromPlayer() {
  const s = songs[current];
  const t = player.getVideoData && player.getVideoData().title;
  if (s && t && !s.title) {
    s.title = t;
    $("now-title").textContent = t;
    document.title = t + " – My Music";
    persistAll();
    render();
  }
}

// Lấy tên video qua oEmbed (noembed.com hỗ trợ CORS)
async function fetchTitle(id) {
  try {
    const r = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${id}`);
    const j = await r.json();
    return j.title || "";
  } catch (e) { return ""; }
}

// ---------- Thêm / xoá ----------
$("add-form").onsubmit = async (e) => {
  e.preventDefault();
  const id = parseYouTubeId($("add-url").value);
  if (!id) return flash("Link không hợp lệ. Hãy dán link YouTube (youtube.com/watch?v=... hoặc youtu.be/...).", true);
  const existing = songs.findIndex((s) => s.id === id);
  if (existing >= 0) { flash(`Bài này đã có trong "${catLabel(catOf(songs[existing]))}".`); select(existing, true); return; }
  flash("Đang thêm...");
  const title = await fetchTitle(id);
  const category = state.cat || ""; // thêm vào danh mục đang mở
  songs.push({ id, title, category, source: "mine" });
  save(LS_HIDDEN, load(LS_HIDDEN).filter((h) => h !== id));
  persistAll();
  $("add-url").value = "";
  flash("✓ Đã thêm: " + (title || id) + (category ? ` → ${category}` : ""));
  if (songs.length === 1) select(0, true); else render();
};

function removeSong(i) {
  const s = songs[i];
  if (!confirm(`Xoá "${s.title || s.id}" khỏi danh sách?`)) return;
  if (s.source === "default") { const h = load(LS_HIDDEN); h.push(s.id); save(LS_HIDDEN, h); }
  const v = viewIndices();
  const p = v.indexOf(i);
  const curId = songs[current]?.id;
  songs.splice(i, 1);
  persistAll();
  if (s.id === curId) {
    const nv = viewIndices();
    if (nv.length) select(nv[Math.min(Math.max(p, 0), nv.length - 1)], false);
    else if (songs.length) select(0, false);
    else { current = -1; showEmpty(); render(); }
  } else { current = songs.findIndex((x) => x.id === curId); render(); }
}

// ---------- Nút điều khiển ----------
$("btn-play").onclick = () => {
  if (!playerReady || current < 0) return;
  const st = player.getPlayerState();
  st === YT.PlayerState.PLAYING ? player.pauseVideo() : player.playVideo();
};
$("btn-next").onclick = () => next(false);
$("btn-prev").onclick = prev;
$("btn-shuffle").onclick = () => { state.shuffle = !state.shuffle; saveState(); syncToggles(); };
$("btn-repeat").onclick = () => {
  state.repeat = { off: "all", all: "one", one: "off" }[state.repeat]; saveState(); syncToggles();
};
$("audio-only").onchange = (e) => { state.audio = e.target.checked; saveState(); syncToggles(); };
$("search").oninput = render;

$("btn-export").onclick = async () => {
  const data = {
    categories: cats,
    songs: songs.map((s) => ({ title: s.title, url: "https://www.youtube.com/watch?v=" + s.id, category: catOf(s) })),
  };
  const text = JSON.stringify(data, null, 2);
  try { await navigator.clipboard.writeText(text); alert("Đã sao chép danh sách (kèm danh mục)! Dán đè vào file songs.json trên GitHub để lưu vĩnh viễn."); }
  catch (e) { prompt("Sao chép đoạn này và dán vào songs.json:", text); }
};

function syncToggles() {
  $("btn-shuffle").classList.toggle("on", state.shuffle);
  const rb = $("btn-repeat");
  rb.classList.toggle("on", state.repeat !== "off");
  rb.textContent = state.repeat === "one" ? "🔂" : "🔁";
  rb.title = "Lặp lại: " + { off: "tắt", all: "cả danh sách", one: "một bài" }[state.repeat];
  $("audio-only").checked = state.audio;
  document.querySelector(".player-wrap").classList.toggle("audio", state.audio);
}

// Phím tắt: Space = phát/dừng, N = bài tiếp, P = bài trước
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.altKey) return;
  if (e.code === "Space") { e.preventDefault(); $("btn-play").click(); }
  if (e.key === "n" || e.key === "N") next(false);
  if (e.key === "p" || e.key === "P") prev();
});

syncToggles();
loadSongs();

// ===== My Music – trình phát nhạc từ link YouTube =====
// Danh sách mặc định nằm trong songs.json. Bài bạn thêm trên web được lưu trong trình duyệt (localStorage).

const LS_ADDED = "mymusic.added";     // bài thêm từ giao diện
const LS_HIDDEN = "mymusic.hidden";   // id bài mặc định đã xoá
const LS_STATE = "mymusic.state";     // shuffle / repeat / audio-only / bài đang phát
const LS_ORDER = "mymusic.order";     // thứ tự bài sau khi kéo thả

const $ = (id) => document.getElementById(id);
let songs = [];          // [{id, title, source: 'default'|'mine'}]
let current = -1;
let player = null, playerReady = false;
let state = Object.assign({ shuffle: false, repeat: "off", audio: false, lastId: null },
  JSON.parse(localStorage.getItem(LS_STATE) || "{}"));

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
const load = (k) => JSON.parse(localStorage.getItem(k) || "[]");
const saveState = () => save(LS_STATE, state);

// ---------- Tải danh sách ----------
async function loadSongs() {
  let defaults = [];
  try {
    const res = await fetch("songs.json", { cache: "no-store" });
    defaults = await res.json();
  } catch (e) { console.warn("Không đọc được songs.json", e); }
  const hidden = new Set(load(LS_HIDDEN));
  const list = [];
  const seen = new Set();
  for (const s of defaults) {
    const id = parseYouTubeId(s.url || s.id);
    if (!id || hidden.has(id) || seen.has(id)) continue;
    seen.add(id); list.push({ id, title: s.title || "", source: "default" });
  }
  for (const s of load(LS_ADDED)) {
    if (seen.has(s.id)) continue;
    seen.add(s.id); list.push({ id: s.id, title: s.title || "", source: "mine" });
  }
  // Áp dụng thứ tự đã kéo thả (bài mới chưa có trong thứ tự thì nằm cuối)
  const order = load(LS_ORDER);
  if (order.length) {
    const pos = new Map(order.map((id, i) => [id, i]));
    list.forEach((s, i) => (s._i = i));
    list.sort((a, b) => (pos.get(a.id) ?? 1e6 + a._i) - (pos.get(b.id) ?? 1e6 + b._i));
    list.forEach((s) => delete s._i);
  }
  songs = list;
  render();
  const start = Math.max(0, songs.findIndex((s) => s.id === state.lastId));
  if (songs.length) select(start, false); else showEmpty();
}

function persistMine() {
  save(LS_ADDED, songs.filter((s) => s.source === "mine").map(({ id, title }) => ({ id, title })));
  save(LS_ORDER, songs.map((s) => s.id));
}

// ---------- Kéo thả để sắp xếp (chuột + cảm ứng) ----------
function startDrag(e, li, handle) {
  if ($("search").value.trim()) {
    $("add-msg").className = "add-msg";
    $("add-msg").textContent = "Xoá ô tìm kiếm để kéo thả sắp xếp.";
    return;
  }
  e.preventDefault();
  const ol = $("playlist");
  li.classList.add("dragging");
  ol.classList.add("sorting");
  handle.setPointerCapture(e.pointerId);
  let scrollTimer = null, lastY = e.clientY;

  const reposition = (x, y) => {
    const over = document.elementFromPoint(x, y)?.closest("#playlist li");
    if (!over || over === li) return;
    const r = over.getBoundingClientRect();
    ol.insertBefore(li, y > r.top + r.height / 2 ? over.nextSibling : over);
  };
  const move = (ev) => {
    lastY = ev.clientY;
    reposition(ev.clientX, ev.clientY);
  };
  // Tự cuộn danh sách khi kéo gần mép trên/dưới
  scrollTimer = setInterval(() => {
    const r = ol.getBoundingClientRect();
    const edge = 50;
    let dy = 0;
    if (lastY < r.top + edge) dy = -12;
    else if (lastY > r.bottom - edge) dy = 12;
    if (dy && ol.scrollHeight > ol.clientHeight) {
      ol.scrollTop += dy;
      const lr = li.getBoundingClientRect();
      reposition(lr.left + lr.width / 2, lastY);
    }
  }, 30);
  const end = () => {
    clearInterval(scrollTimer);
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", end);
    handle.removeEventListener("pointercancel", end);
    li.classList.remove("dragging");
    ol.classList.remove("sorting");
    const curId = songs[current]?.id;
    songs = [...ol.children].map((x) => songs[+x.dataset.index]);
    current = songs.findIndex((s) => s.id === curId);
    persistMine();
    render();
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
}

function moveSong(i, delta) {
  const j = i + delta;
  if (j < 0 || j >= songs.length) return;
  const curId = songs[current]?.id;
  [songs[i], songs[j]] = [songs[j], songs[i]];
  current = songs.findIndex((s) => s.id === curId);
  persistMine();
  render();
}

// ---------- Hiển thị danh sách ----------
function render() {
  const q = $("search").value.trim().toLowerCase();
  const ol = $("playlist");
  ol.innerHTML = "";
  songs.forEach((s, i) => {
    if (q && !(s.title || "").toLowerCase().includes(q)) return;
    const li = document.createElement("li");
    li.className = i === current ? "active" : "";
    li.dataset.index = i;
    li.innerHTML = `
      <span class="handle" title="Kéo để sắp xếp (hoặc Alt + ↑/↓)" tabindex="0">⠿</span>
      <span class="idx">${i === current ? "▶" : i + 1}</span>
      <img loading="lazy" alt="">
      <div class="meta"><div class="t"></div><div class="s"></div></div>
      <button class="del" title="Xoá khỏi danh sách">✕</button>`;
    li.querySelector("img").src = thumb(s.id);
    li.querySelector(".t").textContent = s.title || "(đang lấy tên...)";
    li.querySelector(".s").textContent = s.source === "mine" ? "Bạn đã thêm" : "Danh sách gốc";
    li.onclick = (e) => { if (!e.target.closest(".handle")) select(i, true); };
    const handle = li.querySelector(".handle");
    handle.onpointerdown = (e) => startDrag(e, li, handle);
    handle.onkeydown = (e) => {
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        moveSong(i, e.key === "ArrowUp" ? -1 : 1);
        document.querySelector(`#playlist li[data-index="${i + (e.key === "ArrowUp" ? -1 : 1)}"] .handle`)?.focus();
      }
    };
    li.querySelector(".del").onclick = (e) => { e.stopPropagation(); removeSong(i); };
    ol.appendChild(li);
  });
  $("count").textContent = songs.length;
}

function showEmpty() {
  $("empty").classList.remove("hidden");
  $("now-title").textContent = "Danh sách trống";
  if (playerReady) player.stopVideo();
}

// ---------- Phát nhạc ----------
function select(i, autoplay) {
  if (!songs.length) return showEmpty();
  current = (i + songs.length) % songs.length;
  const s = songs[current];
  state.lastId = s.id; saveState();
  $("empty").classList.add("hidden");
  $("now-title").textContent = s.title || "Đang tải...";
  document.title = (s.title ? s.title + " – " : "") + "My Music";
  render();
  if (!playerReady) return;
  if (autoplay) player.loadVideoById(s.id); else player.cueVideoById(s.id);
}

function next(fromEnded) {
  if (!songs.length) return;
  if (fromEnded && state.repeat === "one") return select(current, true);
  if (state.shuffle && songs.length > 1) {
    let r; do { r = Math.floor(Math.random() * songs.length); } while (r === current);
    return select(r, true);
  }
  if (fromEnded && state.repeat === "off" && current === songs.length - 1) return; // hết danh sách
  select(current + 1, true);
}
const prev = () => select(current - 1, true);

// Hàm toàn cục mà YouTube IFrame API sẽ gọi
window.onYouTubeIframeAPIReady = function () {
  player = new YT.Player("player", {
    playerVars: { autoplay: 0, rel: 0, modestbranding: 1, playsinline: 1 },
    events: {
      onReady: () => {
        playerReady = true;
        if (current >= 0) player.cueVideoById(songs[current].id);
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
    if (s.source === "mine") persistMine();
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
  const msg = $("add-msg");
  const id = parseYouTubeId($("add-url").value);
  msg.className = "add-msg";
  if (!id) { msg.textContent = "Link không hợp lệ. Hãy dán link YouTube (youtube.com/watch?v=... hoặc youtu.be/...)."; msg.classList.add("err"); return; }
  const existing = songs.findIndex((s) => s.id === id);
  if (existing >= 0) { msg.textContent = "Bài này đã có trong danh sách."; select(existing, true); return; }
  msg.textContent = "Đang thêm...";
  const title = await fetchTitle(id);
  songs.push({ id, title, source: "mine" });
  persistMine();
  const hidden = load(LS_HIDDEN).filter((h) => h !== id); save(LS_HIDDEN, hidden);
  $("add-url").value = "";
  msg.textContent = "✓ Đã thêm: " + (title || id);
  if (songs.length === 1) select(0, true); else render();
};

function removeSong(i) {
  const s = songs[i];
  if (!confirm(`Xoá "${s.title || s.id}" khỏi danh sách?`)) return;
  if (s.source === "default") { const h = load(LS_HIDDEN); h.push(s.id); save(LS_HIDDEN, h); }
  songs.splice(i, 1);
  persistMine();
  if (i === current) { if (songs.length) select(Math.min(i, songs.length - 1), false); else { current = -1; showEmpty(); render(); } }
  else { if (i < current) current--; render(); }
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
  const data = songs.map((s) => ({ title: s.title, url: "https://www.youtube.com/watch?v=" + s.id }));
  const text = JSON.stringify(data, null, 2);
  try { await navigator.clipboard.writeText(text); alert("Đã sao chép danh sách! Dán vào file songs.json trên GitHub để lưu vĩnh viễn."); }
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
  if (e.target.tagName === "INPUT") return;
  if (e.code === "Space") { e.preventDefault(); $("btn-play").click(); }
  if (e.key === "n" || e.key === "N") next(false);
  if (e.key === "p" || e.key === "P") prev();
});

syncToggles();
loadSongs();

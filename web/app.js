// Ona (Nairobi): runs the Sendy delivery model in the browser and drives the step panel.
(function () {
  const $ = (s) => document.querySelector(s);

  // Nairobi areas (approximate centers). Pins can be dragged anywhere.
  const AREAS = [
    ["Westlands", -1.2676, 36.8108], ["Nairobi CBD", -1.2864, 36.8172], ["Kilimani", -1.2921, 36.7856],
    ["Upper Hill", -1.2990, 36.8143], ["Parklands", -1.2621, 36.8215], ["Lavington", -1.2797, 36.7700],
    ["Kileleshwa", -1.2817, 36.7830], ["Industrial Area", -1.3070, 36.8560], ["South B", -1.3100, 36.8360],
    ["Gigiri", -1.2335, 36.8022], ["Eastleigh", -1.2766, 36.8500], ["Karen", -1.3197, 36.7076],
    ["Kasarani", -1.2200, 36.8960], ["Embakasi", -1.3200, 36.8950],
  ];
  const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const HOURS = Array.from({ length: 15 }, (_, i) => i + 7);   // 7 AM to 9 PM, where nearly all orders fall

  let model = null, meta = null, map = null, pinA = null, pinB = null, line = null;
  const state = {
    from: 0, to: 2, pinned: false, distance_km: 8,
    pickup_hour: defaultHour(), weekday: ((new Date().getDay() + 6) % 7) + 1, temperature: 23.5,
    rider_orders: 1209, rider_days: 872, rider_rating: 14.05, rider_ratings: 158,
  };
  const START = { ...state };

  function defaultHour() { const h = new Date().getHours(); return HOURS.includes(h) ? h : 13; }
  const fmtHour = (h) => (h === 12 ? "12 PM" : h < 12 ? `${h} AM` : `${h - 12} PM`);
  const fmtNum = (n) => Math.round(n).toLocaleString("en-US");
  const fmtDays = (d) => (d < 365 ? `${Math.round(d / 30)} months` : `${(d / 365).toFixed(1)} years`);

  // ---------- Model ----------
  const row = (s) => model.features.map((f) => s[f]);
  function predict(s) {
    const r = row(s);
    const est = TreeModel.scoreForest(model.estimate, r);
    return { est, lo: Math.min(TreeModel.scoreForest(model.low, r), est), hi: Math.max(TreeModel.scoreForest(model.high, r), est) };
  }

  // Compare this trip with a typical order at the same distance, one factor group at a time
  const GROUPS = [
    { label: (s) => `Pickup at <b>${fmtHour(Math.floor(s.pickup_hour))}</b>`, keys: ["pickup_hour"], step: 0 },
    { label: (s) => `<b>${DAYS[s.weekday]}</b>`, keys: ["weekday"], step: 1 },
    { label: (s) => `<b>${s.temperature}°C</b> outside`, keys: ["temperature"], step: 1 },
    { label: (s) => `Rider with <b>${fmtNum(s.rider_orders)}</b> deliveries`, keys: ["rider_orders", "rider_days", "rider_ratings"], step: 2 },
    { label: (s) => `Rider rated <b>${s.rider_rating.toFixed(1)}</b>`, keys: ["rider_rating"], step: 2 },
  ];
  function breakdown(base) {
    const out = [];
    for (const g of GROUPS) {
      const alt = { ...state };
      g.keys.forEach((k) => (alt[k] = meta.typical[k]));
      const d = base - predict(alt).est;
      if (Math.abs(d) >= 0.5) out.push({ g, d });
    }
    return out.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  }

  // ---------- Render ----------
  // Drop off time = the chosen pickup time plus the predicted minutes
  function clock(min) {
    const t = Math.round(state.pickup_hour * 60 + min) % (24 * 60);
    const h = Math.floor(t / 60), m = t % 60;
    return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }
  function render() {
    if (!model) return;
    const { est, lo, hi } = predict(state);
    $("#tracker").dataset.state = "ready";
    $("#etaMin").textContent = Math.round(est);
    $("#etaClock").textContent = clock(est);
    $("#rangeText").textContent = `${Math.round(lo)} to ${Math.round(hi)} min`;
    const sc = (v) => `${Math.max(0, Math.min(100, (v / 90) * 100))}%`;
    $("#rangeFill").style.left = sc(lo);
    $("#rangeFill").style.width = `calc(${sc(hi)} - ${sc(lo)})`;
    $("#rangeMark").style.left = sc(est);
    const slow = est - predict({ ...state, ...pick(meta.typical, ["pickup_hour", "weekday", "temperature", "rider_orders", "rider_days", "rider_rating", "rider_ratings"]) }).est >= 3;
    $("#statusPill").classList.toggle("slow", slow);
    $("#statusPill span").textContent = slow ? "Slower than usual" : "Normal pace";
    $("#trackRoute").textContent = state.pinned
      ? `Custom route · ${state.distance_km.toFixed(1)} km`
      : `${AREAS[state.from][0]} to ${AREAS[state.to][0]} · ${state.distance_km.toFixed(1)} km`;

    const items = breakdown(est);
    $("#whyList").innerHTML = items.length
      ? items.map(({ g, d }) => `<li><span class="f">${g.label(state)}</span><span class="delta ${d > 0 ? "up" : "down"}">${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(0)} min</span></li>`).join("")
      : `<li class="empty">Nothing stands out. This trip should run at a typical pace for its distance.</li>`;
    if (step === 3) buildSummary();
  }
  const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));

  // ---------- Map ----------
  function hav(a, b) {
    const R = 6371, r = (x) => (x * Math.PI) / 180;
    const s = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }
  function updateDistance() {
    const a = pinA ? [pinA.getLatLng().lat, pinA.getLatLng().lng] : AREAS[state.from].slice(1);
    let b = pinB ? [pinB.getLatLng().lat, pinB.getLatLng().lng] : AREAS[state.to].slice(1);
    if (line) line.setLatLngs([a, b]);
    state.distance_km = Math.max(1, hav(a, b) * (meta ? meta.road_factor : 1.47));
    $("#distanceLabel").textContent = `${state.distance_km.toFixed(1)} km`;
    $("#distanceWarn").hidden = state.distance_km <= 27;
    render();
  }
  function placeRoute() {
    state.pinned = false;
    const a = AREAS[state.from].slice(1);
    const b = state.from === state.to ? [a[0] + 0.01, a[1] + 0.01] : AREAS[state.to].slice(1);
    if (map) {
      pinA.setLatLng(a); pinB.setLatLng(b);
      const wide = window.innerWidth > 860;
      map.fitBounds(L.latLngBounds([a, b]), { animate: false, maxZoom: 15,
        paddingTopLeft: wide ? [400, 60] : [36, 150], paddingBottomRight: wide ? [60, 60] : [36, 60] });
    }
    updateDistance();
  }
  function pin(cls, path) {
    return L.divIcon({ className: "", iconSize: [36, 36], iconAnchor: [4, 36],
      html: `<div class="pin ${cls}"><svg width="16" height="16" viewBox="0 0 24 24">${path}</svg></div>` });
  }
  function initMap() {
    if (typeof L === "undefined") return;
    map = L.map("map", { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
    pinA = L.marker(AREAS[0].slice(1), { draggable: true, title: "Pickup", icon: pin("pin-rest", '<path d="M20 7h-3V5a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v2H4a1 1 0 0 0-1 1v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a1 1 0 0 0-1-1zM9 5h6v2H9z"/>') }).addTo(map);
    pinB = L.marker(AREAS[2].slice(1), { draggable: true, title: "Drop off", icon: pin("pin-home", '<path d="M12 3 2 11h3v10h5v-6h4v6h5V11h3z"/>') }).addTo(map);
    line = L.polyline([], { color: "#C6F432", weight: 3, dashArray: "2 8", lineCap: "round" }).addTo(map);
    const drag = () => { state.pinned = true; updateDistance(); };
    pinA.on("drag", drag); pinB.on("drag", drag);
    window.addEventListener("resize", () => map.invalidateSize());
  }

  // ---------- Inputs ----------
  function fill(el) { el.style.setProperty("--p", `${((el.value - el.min) / (el.max - el.min)) * 100}%`); }
  function sync() {
    $("#fromArea").value = state.from; $("#toArea").value = state.to;
    $("#hour").value = Math.floor(state.pickup_hour); $("#weekday").value = state.weekday;
    $("#temp").value = state.temperature; $("#tempOut").textContent = `${state.temperature}°C`;
    $("#orders").value = state.rider_orders; $("#ordersOut").textContent = fmtNum(state.rider_orders);
    $("#days").value = state.rider_days; $("#daysOut").textContent = fmtDays(state.rider_days);
    $("#rating").value = state.rider_rating; $("#ratingOut").textContent = state.rider_rating.toFixed(1);
    $("#nratings").value = state.rider_ratings; $("#nratingsOut").textContent = fmtNum(state.rider_ratings);
    document.querySelectorAll("input[type=range]").forEach(fill);
  }
  function bind() {
    const opts = AREAS.map((a, i) => `<option value="${i}">${a[0]}</option>`).join("");
    $("#fromArea").innerHTML = opts; $("#toArea").innerHTML = opts;
    $("#hour").innerHTML = HOURS.map((h) => `<option value="${h}">${fmtHour(h)}</option>`).join("");
    $("#fromArea").onchange = (e) => { state.from = +e.target.value; placeRoute(); };
    $("#toArea").onchange = (e) => { state.to = +e.target.value; placeRoute(); };
    $("#hour").onchange = (e) => { state.pickup_hour = +e.target.value; render(); };
    $("#weekday").onchange = (e) => { state.weekday = +e.target.value; render(); };
    const slide = (id, key) => ($(id).oninput = (e) => { state[key] = +e.target.value; sync(); render(); });
    slide("#temp", "temperature"); slide("#orders", "rider_orders"); slide("#days", "rider_days");
    slide("#rating", "rider_rating"); slide("#nratings", "rider_ratings");
    document.querySelectorAll("#presets button").forEach((b) => (b.onclick = () => {
      state.pickup_hour = +b.dataset.hour; state.temperature = +b.dataset.temp; sync(); render();
    }));
    document.querySelectorAll("#riderPresets button").forEach((b) => (b.onclick = () => {
      Object.assign(state, { rider_orders: +b.dataset.o, rider_days: +b.dataset.d, rider_rating: +b.dataset.r, rider_ratings: +b.dataset.n }); sync(); render();
    }));
    $("#reset").onclick = () => { Object.assign(state, START); sync(); placeRoute(); go(0); };
  }

  // ---------- Steps ----------
  const panes = [...document.querySelectorAll(".pane")], dots = [...document.querySelectorAll(".dot")];
  const TITLES = ["Route", "When", "Rider", "Review"];
  let step = 0;
  function go(n) {
    step = Math.max(0, Math.min(panes.length - 1, n));
    panes.forEach((p, i) => (p.hidden = i !== step));
    dots.forEach((d, i) => { d.classList.toggle("on", i === step); d.classList.toggle("done", i < step); });
    $("#wzCount").textContent = `Step ${step + 1} of ${panes.length} · ${TITLES[step]}`;
    $("#back").disabled = step === 0;
    $("#next").textContent = step === panes.length - 2 ? "See my delivery" : step === panes.length - 1 ? "Plan another" : "Continue";
    $(".wz-body").scrollTop = 0;
    if (step === panes.length - 1) buildSummary();
  }
  function buildSummary() {
    const route = state.pinned ? "Custom pins on the map" : `${AREAS[state.from][0]} to ${AREAS[state.to][0]}`;
    const rows = [
      [0, "Route", `${route} · ${state.distance_km.toFixed(1)} km by road`],
      [1, "When", `${fmtHour(Math.floor(state.pickup_hour))} on ${DAYS[state.weekday]}, ${state.temperature}°C`],
      [2, "Rider", `${fmtNum(state.rider_orders)} deliveries over ${fmtDays(state.rider_days)}, rated ${state.rider_rating.toFixed(1)}`],
    ];
    $("#summary").innerHTML = rows.map(([i, k, v]) => `<li><button type="button" data-go="${i}"><span class="sk">${k}</span><span class="sv">${v}</span><span class="se">Edit</span></button></li>`).join("");
    $("#summary").querySelectorAll("button").forEach((b) => (b.onclick = () => go(+b.dataset.go)));
  }
  $("#back").onclick = () => go(step - 1);
  $("#next").onclick = () => go(step === panes.length - 1 ? 0 : step + 1);
  dots.forEach((d) => (d.onclick = () => go(+d.dataset.go)));

  // ---------- Model drawer ----------
  const NAMES = { distance_km: "Distance", pickup_hour: "Time of day", weekday: "Day of week", temperature: "Temperature",
    rider_orders: "Rider deliveries", rider_days: "Time on Sendy", rider_rating: "Rider rating", rider_ratings: "Ratings received" };
  function renderHow() {
    const m = meta.metrics, r = Object.fromEntries(m.results.map((x) => [x.model, x]));
    const gbm = r["LightGBM (tuned)"], avg = r["Average trip time"];
    $("#sMae").textContent = gbm.MAE.toFixed(1);
    $("#sBeat").textContent = `${Math.round((1 - gbm.MAE / avg.MAE) * 100)}%`;
    $("#sRows").textContent = fmtNum(m.train_rows + m.test_rows);
    const cmp = [["Guess the average", avg.MAE], ["Distance ÷ median speed", r["Distance at median speed"].MAE], ["Linear regression", r["Linear regression"].MAE], ["Ona (LightGBM)", gbm.MAE, 1]];
    const mx = Math.max(...cmp.map((c) => c[1]));
    $("#compareBars").innerHTML = cmp.map(([n, v, hi]) => `<div class="bar ${hi ? "hi" : ""}"><span class="n">${n}</span><span class="t"><span data-w="${(v / mx) * 100}"></span></span><span class="v">${v.toFixed(2)}</span></div>`).join("");
    const imp = Object.entries(m.importance).sort((a, b) => b[1] - a[1]);
    $("#importanceBars").innerHTML = imp.map(([f, v], i) => `<div class="bar ${i === 0 ? "hi" : ""}"><span class="n">${NAMES[f]}</span><span class="t"><span data-w="${(v / imp[0][1]) * 100}"></span></span><span class="v">${v.toFixed(0)}%</span></div>`).join("");
    $("#rangeNote").textContent = `The middle half of similar trips. On the test week, ${Math.round(m.range_coverage * 100)}% of real trips landed inside it.`;
  }
  const drawer = $("#how"), scrim = $("#scrim");
  $("#openModel").onclick = () => {
    scrim.hidden = false;
    requestAnimationFrame(() => { drawer.classList.add("open"); scrim.classList.add("open"); });
    drawer.setAttribute("aria-hidden", "false");
    setTimeout(() => document.querySelectorAll(".bar .t span").forEach((s) => (s.style.width = `${s.dataset.w}%`)), 200);
    $("#closeModel").focus();
  };
  const close = () => { drawer.classList.remove("open"); scrim.classList.remove("open"); drawer.setAttribute("aria-hidden", "true"); setTimeout(() => (scrim.hidden = true), 300); };
  $("#closeModel").onclick = close; scrim.onclick = close;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  window.__ona = { state, predict: (s) => predict(s || state) };   // for testing in the console

  bind(); sync(); initMap(); go(0);
  Promise.all([fetch("model/model.json").then((r) => r.json()), fetch("model/meta.json").then((r) => r.json())])
    .then(([m, mt]) => { model = m; meta = mt; renderHow(); placeRoute(); })
    .catch((e) => { console.error(e); $("#tracker").dataset.state = "error"; $("#errorBox").hidden = false; $("#whyList").innerHTML = ""; });
})();

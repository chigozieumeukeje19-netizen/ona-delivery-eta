// Ona: step-by-step panel, review summary and model drawer.
(function () {
  const $ = (s) => document.querySelector(s);
  const panes = [...document.querySelectorAll(".pane")];
  const dots = [...document.querySelectorAll(".dot")];
  const TITLES = ["Route", "Order", "Road", "Rider", "Review"];
  let step = 0;

  function go(n) {
    step = Math.max(0, Math.min(panes.length - 1, n));
    panes.forEach((p, i) => (p.hidden = i !== step));
    dots.forEach((d, i) => {
      d.classList.toggle("on", i === step);
      d.classList.toggle("done", i < step);
      d.setAttribute("aria-current", i === step ? "step" : "false");
    });
    $("#wzCount").textContent = `Step ${step + 1} of ${panes.length} · ${TITLES[step]}`;
    $("#back").disabled = step === 0;
    $("#next").textContent = step === panes.length - 2 ? "See my delivery" : step === panes.length - 1 ? "Plan another order" : "Continue";
    $(".wz-body").scrollTop = 0;
    if (step === panes.length - 1) buildSummary();
  }

  $("#back").addEventListener("click", () => go(step - 1));
  $("#next").addEventListener("click", () => go(step === panes.length - 1 ? 0 : step + 1));
  dots.forEach((d) => d.addEventListener("click", () => go(Number(d.dataset.go))));

  // Review summary, built from the live state
  function buildSummary() {
    const P = window.__pronto;
    if (!P) return;
    const s = P.state, N = P.names;
    const c = N.NG[s.city];
    const day = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][s.weekday];
    const area = { Metropolitian: "City center", Urban: "Town", "Semi-Urban": "Outskirts" }[s.city_type];
    const veh = { motorcycle: "Motorbike", scooter: "Scooter", electric_scooter: "E-scooter", bicycle: "Bicycle" }[s.vehicle];
    const cond = ["poor", "fair", "good", "great"][s.vehicle_condition];
    const route = s.pinned ? `${c.name}, custom pins` : `${c.areas[s.fromArea][0].split(" · ")[0]} to ${c.areas[s.toArea][0].split(" · ")[0]}`;
    const rows = [
      [0, "Route", `${route} · ${s.distance_km.toFixed(1)} km`],
      [1, "Order", `${s.order_type}, ${N.fmtHour(s.order_hour)} on ${day}${s.multiple_deliveries ? `, ${s.multiple_deliveries} other drop${s.multiple_deliveries > 1 ? "s" : ""}` : ""}`],
      [2, "Road", `${N.TRAFFIC_LABEL[s.traffic]}, ${N.WEATHER_LABEL[s.weather].toLowerCase()}, ${area.toLowerCase()}${s.festival === "Yes" ? ", holiday" : ""}`],
      [3, "Rider", `Rated ${s.rider_rating.toFixed(1)}, age ${s.rider_age}, ${veh.toLowerCase()} in ${cond} shape`],
    ];
    $("#summary").innerHTML = rows.map(([i, k, v]) =>
      `<li><button type="button" data-go="${i}"><span class="sk">${k}</span><span class="sv">${v}</span><span class="se">Edit</span></button></li>`).join("");
    $("#summary").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => go(Number(b.dataset.go))));
  }

  // Model drawer
  const drawer = $("#how"), scrim = $("#scrim");
  function openDrawer() {
    scrim.hidden = false;
    requestAnimationFrame(() => { drawer.classList.add("open"); scrim.classList.add("open"); });
    drawer.setAttribute("aria-hidden", "false");
    setTimeout(() => document.querySelectorAll(".bar .t span").forEach((s) => (s.style.width = `${s.dataset.w}%`)), 200);
    $("#closeModel").focus();
  }
  function closeDrawer() {
    drawer.classList.remove("open"); scrim.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    setTimeout(() => (scrim.hidden = true), 300);
    $("#openModel").focus();
  }
  $("#openModel").addEventListener("click", openDrawer);
  $("#closeModel").addEventListener("click", closeDrawer);
  scrim.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer.classList.contains("open")) closeDrawer(); });

  // Keep the review page current while it is open
  const wait = setInterval(() => {
    if (window.__pronto) {
      clearInterval(wait);
      window.__pronto.onRender = () => { if (step === panes.length - 1) buildSummary(); };
    }
  }, 50);

  // Leaflet needs a nudge when the map container changes size
  window.addEventListener("resize", () => { const m = window.__pronto && window.__pronto.getMap(); if (m) m.invalidateSize(); });

  go(0);
})();

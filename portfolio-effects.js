/* Shared scene clock. Animation follows elapsed time and the display refresh. */
(() => {
  "use strict";
  const root = document.documentElement;
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = matchMedia("(max-width: 760px)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const nativeScroll =
    typeof CSS !== "undefined" &&
    CSS.supports("animation-timeline: view()") &&
    CSS.supports("view-timeline-name: --portfolio-zone");
  root.classList.toggle("has-scroll-timelines", nativeScroll);
  const motionButton = document.querySelector(".motion-toggle");
  const motionLabel = motionButton.querySelector(".motion-label");
  const progressBar = document.querySelector(".reading-progress");
  const city = document.querySelector(".scene-pan");
  let paused = false;
  try {
    paused = localStorage.getItem("portfolio-motion") === "paused";
  } catch {}
  let active = false,
    started = false,
    frame = 0,
    lastTime = 0,
    needsMeasure = true,
    scrollDirty = true;
  let pageRange = 1,
    viewWidth = innerWidth,
    viewHeight = innerHeight;
  let scrollCurrent = scrollY,
    scrollTarget = scrollY;
  let heroVisible = true,
    pointerX = 0,
    pointerY = 0;
  let lastProgress = -1,
    lastOpacity = -1,
    canvasWidth = 0,
    canvasHeight = 0;
  let obscured = false;

  function createGlobe(canvas) {
    const ctx = canvas.getContext("2d", { alpha: true });
    const latitudes = 10,
      longitudes = 20,
      count = (latitudes + 1) * longitudes;
    const vertices = new Float32Array(count * 3),
      projected = new Float32Array(count * 3),
      edges = [];
    let size = 0,
      height = 0,
      angle = 0.4,
      lookX = 0,
      lookY = 0;
    for (let lat = 0; lat <= latitudes; lat++)
      for (let lon = 0; lon < longitudes; lon++) {
        const i = lat * longitudes + lon,
          p = (Math.PI * lat) / latitudes,
          t = (Math.PI * 2 * lon) / longitudes;
        vertices[i * 3] = Math.sin(p) * Math.cos(t);
        vertices[i * 3 + 1] = Math.cos(p);
        vertices[i * 3 + 2] = Math.sin(p) * Math.sin(t);
        edges.push(i, lat * longitudes + ((lon + 1) % longitudes));
        if (lat < latitudes) edges.push(i, i + longitudes);
      }
    const colors = [
      "rgba(163,113,255,.09)",
      "rgba(69,215,255,.19)",
      "rgba(118,231,250,.37)",
    ];
    // The globe takes the colour of the area the hero is showing.
    const tint = [118, 231, 250],
      tintTarget = [118, 231, 250];
    let tintColor = "rgb(118,231,250)";
    function setTint(hex) {
      const n = parseInt(hex.slice(1), 16);
      tintTarget[0] = n >> 16;
      tintTarget[1] = (n >> 8) & 255;
      tintTarget[2] = n & 255;
    }
    function draw(dt) {
      if (!ctx || !size) return;
      angle += dt * 0.09;
      if (tint.some((v, i) => Math.abs(v - tintTarget[i]) > 0.5)) {
        const k = 1 - Math.exp(-dt / 0.3);
        for (let i = 0; i < 3; i++) tint[i] += (tintTarget[i] - tint[i]) * k;
        const rgb = tint.map(Math.round).join(",");
        colors[1] = `rgba(${rgb},.2)`;
        colors[2] = `rgba(${rgb},.42)`;
        tintColor = `rgb(${rgb})`;
      }
      const follow = 1 - Math.exp(-dt / 0.16);
      lookX += (pointerX - lookX) * follow;
      lookY += (pointerY - lookY) * follow;
      const yaw = angle + lookX * 0.18,
        pitch = -0.28 + lookY * 0.14,
        cy = Math.cos(yaw),
        sy = Math.sin(yaw),
        cx = Math.cos(pitch),
        sx = Math.sin(pitch);
      ctx.clearRect(0, 0, size, height);
      for (let i = 0; i < count; i++) {
        const j = i * 3,
          x = vertices[j] * cy - vertices[j + 2] * sy,
          z = vertices[j] * sy + vertices[j + 2] * cy,
          y = vertices[j + 1] * cx - z * sx,
          depth = vertices[j + 1] * sx + z * cx,
          p = 3.6 / (3.6 - depth);
        projected[j] = size / 2 + x * size * 0.345 * p;
        projected[j + 1] = height / 2 + y * size * 0.345 * p;
        projected[j + 2] = depth;
      }
      // Three strokes replace hundreds of individual stroke and shadow calls.
      for (let bucket = 0; bucket < 3; bucket++) {
        ctx.beginPath();
        for (let i = 0; i < edges.length; i += 2) {
          const a = edges[i] * 3,
            b = edges[i + 1] * 3,
            depth = (projected[a + 2] + projected[b + 2]) / 2;
          if ((depth < 0 ? 0 : depth < 0.5 ? 1 : 2) !== bucket) continue;
          ctx.moveTo(projected[a], projected[a + 1]);
          ctx.lineTo(projected[b], projected[b + 1]);
        }
        ctx.strokeStyle = colors[bucket];
        ctx.lineWidth = bucket === 2 ? 0.9 : 0.65;
        ctx.stroke();
      }
      for (let color = 0; color < 2; color++) {
        ctx.beginPath();
        for (let i = color ? 7 : 0; i < count; i += 14) {
          const j = i * 3;
          if (projected[j + 2] < 0.1) continue;
          ctx.moveTo(projected[j] + 1.5, projected[j + 1]);
          ctx.arc(
            projected[j],
            projected[j + 1],
            color ? 1 : 1.6,
            0,
            Math.PI * 2,
          );
        }
        ctx.fillStyle = color ? tintColor : "#ff83e3";
        ctx.fill();
      }
    }
    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      size = rect.width;
      height = rect.height;
      const ratio = Math.min(devicePixelRatio || 1, 1.25);
      canvas.width = Math.round(size * ratio);
      canvas.height = Math.round(height * ratio);
      if (ctx) ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(0);
    }
    return { draw, resize, setTint };
  }

  const globe = createGlobe(document.querySelector("#signalGlobe"));
  // City parallax: each layer drifts against the cursor by its depth, and a
  // soft light follows the cursor across the sky.
  const scene = document.querySelector(".urban-scene");
  const spot = document.querySelector(".scene-spot");
  const DEPTH = { far: 10, mid: 24, near: 44 };
  const layers = [...document.querySelectorAll(".city-layer")].map((el) => ({
    el,
    depth: DEPTH[el.dataset.depth] || 0,
  }));
  let parallaxX = 0,
    parallaxY = 0,
    spotOn = false,
    spotX = 0,
    spotY = 0,
    spotTargetX = 0,
    spotTargetY = 0;
  function updateParallax(dt) {
    const k = 1 - Math.exp(-dt / 0.14);
    const dx = pointerX - parallaxX,
      dy = pointerY - parallaxY;
    if (Math.abs(dx) + Math.abs(dy) > 0.0005) {
      parallaxX += dx * k;
      parallaxY += dy * k;
      for (const layer of layers)
        layer.el.style.transform = `translate3d(${(-parallaxX * layer.depth).toFixed(2)}px,${(-parallaxY * layer.depth * 0.35).toFixed(2)}px,0)`;
    }
    if (spotOn) {
      const s = 1 - Math.exp(-dt / 0.09);
      spotX += (spotTargetX - spotX) * s;
      spotY += (spotTargetY - spotY) * s;
      spot.style.transform = `translate3d(${spotX.toFixed(1)}px,${spotY.toFixed(1)}px,0)`;
    }
  }
  const zones = [...document.querySelectorAll(".chapter-zone")].map(
    (element) => ({
      element,
      city: element.querySelector(".zone-city"),
      circuit: element.querySelector(".zone-circuit"),
      word: element.querySelector(".zone-word"),
      top: 0,
      height: 1,
    }),
  );
  const rail = [...document.querySelectorAll("[data-chapter-link]")];
  let currentChapter = "";
  const clamp = (n) => Math.max(0, Math.min(1, n));

  function measure() {
    const y = scrollY;
    viewWidth = innerWidth;
    viewHeight = innerHeight;
    const rectangles = zones.map((item) =>
      item.element.getBoundingClientRect(),
    );
    zones.forEach((item, index) => {
      item.top = rectangles[index].top + y;
      item.height = rectangles[index].height;
    });
    pageRange = Math.max(1, document.documentElement.scrollHeight - viewHeight);
    if (viewWidth !== canvasWidth || viewHeight !== canvasHeight) {
      globe.resize();
      canvasWidth = viewWidth;
      canvasHeight = viewHeight;
    }
    needsMeasure = false;
    scrollDirty = true;
  }
  function updateChapters(y, animated) {
    if (!nativeScroll || !animated) {
      for (const item of zones) {
        if (
          animated &&
          (item.top + item.height < y - 100 || item.top > y + viewHeight + 100)
        )
          continue;
        const p = animated
          ? clamp((y + viewHeight - item.top) / (viewHeight + item.height))
          : 0.5;
        item.city.style.transform = `translate3d(0,${(p - 0.5) * 70}px,0) scale(1.05)`;
        item.circuit.style.transform = `translate3d(${(p - 0.5) * -36}px,0,0)`;
        item.word.style.transform = `translate3d(0,${(p - 0.5) * -50}px,0) rotate(-5deg)`;
      }
    }
    let selected = "";
    for (const zone of zones)
      if (zone.top <= y + viewHeight * 0.38)
        selected = zone.element.dataset.zone;
    if (selected !== currentChapter) {
      rail.forEach((link) => {
        if (link.dataset.chapterLink === selected)
          link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
      currentChapter = selected;
    }
  }
  function updateScroll(dt, force = false) {
    scrollTarget = scrollY;
    const jump = Math.abs(scrollTarget - scrollCurrent) > viewHeight;
    if (nativeScroll || !active || jump || force) scrollCurrent = scrollTarget;
    else
      scrollCurrent +=
        (scrollTarget - scrollCurrent) * (1 - Math.exp(-dt / 0.055));
    const progress = scrollTarget / pageRange;
    if (Math.abs(progress - lastProgress) > 0.0001) {
      progressBar.style.transform = `scaleX(${progress})`;
      lastProgress = progress;
    }
    const opacity = Math.max(0.38, 1 - scrollTarget / (viewHeight * 1.3));
    if (Math.abs(opacity - lastOpacity) > 0.003) {
      city.style.opacity = String(opacity);
      lastOpacity = opacity;
    }
    updateChapters(scrollCurrent, active);
    scrollDirty = Math.abs(scrollTarget - scrollCurrent) > 0.2;
  }
  function tick(now) {
    frame = 0;
    if (document.hidden) return;
    const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
    lastTime = now;
    if (needsMeasure) measure();
    if (scrollDirty) updateScroll(dt);
    // Only the globe animates, so frames run only while it is on screen.
    const animating = active && started && !obscured && heroVisible;
    if (animating) {
      globe.draw(dt);
      updateParallax(dt);
    }
    if (animating || scrollDirty || needsMeasure)
      frame = requestAnimationFrame(tick);
  }
  function requestFrame() {
    if (!frame && !document.hidden) {
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function syncMotion() {
    active = !paused && !preference.matches;
    root.classList.toggle("motion-paused", !active);
    motionButton.disabled = preference.matches;
    motionButton.hidden = false;
    motionButton.setAttribute("aria-pressed", String(active));
    motionButton.setAttribute(
      "aria-label",
      preference.matches
        ? "Movimiento reducido según tu sistema"
        : active
          ? "Pausar animaciones decorativas"
          : "Activar animaciones decorativas",
    );
    motionLabel.textContent = preference.matches
      ? "Movimiento reducido"
      : active
        ? "Pausar animaciones"
        : "Activar animaciones";
    window.dispatchEvent(
      new CustomEvent("portfolio:motionchange", { detail: { active } }),
    );
    if (!active) {
      pointerX = pointerY = parallaxX = parallaxY = 0;
      spotOn = false;
      scene.classList.remove("has-spot");
      for (const layer of layers) layer.el.style.removeProperty("transform");
      releaseTilt();
    }
    needsMeasure = true;
    scrollDirty = true;
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    requestFrame();
  }
  motionButton.addEventListener("click", () => {
    paused = !paused;
    try {
      localStorage.setItem("portfolio-motion", paused ? "paused" : "active");
    } catch {}
    syncMotion();
  });
  preference.addEventListener("change", syncMotion);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    } else requestFrame();
  });
  addEventListener(
    "scroll",
    () => {
      scrollDirty = true;
      requestFrame();
    },
    { passive: true },
  );
  addEventListener(
    "resize",
    () => {
      needsMeasure = true;
      requestFrame();
    },
    { passive: true },
  );
  if ("ResizeObserver" in window)
    new ResizeObserver(() => {
      needsMeasure = true;
      requestFrame();
    }).observe(document.querySelector("main"));
  document.fonts?.ready.then(() => {
    needsMeasure = true;
    requestFrame();
  });

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
      },
      { threshold: 0.07, rootMargin: "0px 0px -20px 0px" },
    );
    const atTop = scrollY < 1 && !location.hash;
    document
      .querySelectorAll(
        ".section-heading,.experience-card,.project-card,.about-grid>div,.credential-card,.recognition-row,.skill-block,.contact-grid>div",
      )
      .forEach((element) => {
        // At the top of the page every one of these sits below the opening,
        // so skip measuring them: that would lay out chapters that are not
        // on screen yet. On a reload part-way down, measure as before.
        if (atTop || element.getBoundingClientRect().top >= innerHeight) {
          element.classList.add("reveal-pending");
          revealObserver.observe(element);
        }
      });
    new IntersectionObserver((entries) => {
      heroVisible = entries[0].isIntersecting;
      requestFrame();
    }).observe(document.querySelector("#signalGlobe"));
  }
  const hero = document.querySelector(".hero");
  hero.addEventListener(
    "pointermove",
    (event) => {
      if (!active || !finePointer.matches) return;
      pointerX = event.clientX / viewWidth - 0.5;
      pointerY = event.clientY / viewHeight - 0.5;
      spotTargetX = event.clientX;
      spotTargetY = event.clientY;
      if (!spotOn) {
        spotOn = true;
        spotX = spotTargetX;
        spotY = spotTargetY;
        scene.classList.add("has-spot");
      }
      requestFrame();
    },
    { passive: true },
  );
  hero.addEventListener("pointerleave", () => {
    pointerX = pointerY = 0;
    spotOn = false;
    scene.classList.remove("has-spot");
  });

  // Area colour: the hero map, a hovered highlight or the tour sets it, and the
  // city, its lights and the globe all follow.
  const AREA_COLORS = {
    systems: "#f1ff28",
    network: "#34edff",
    cloud: "#b08aff",
    security: "#ff468c",
  };
  let selectedArea = "systems";
  function showArea(key) {
    if (!AREA_COLORS[key]) return;
    scene.dataset.area = key;
    globe.setTint(AREA_COLORS[key]);
    requestFrame();
  }
  document.addEventListener("portfolio:area", (event) => {
    selectedArea = event.detail;
    showArea(selectedArea);
  });
  const badgeAreas = ["systems", "network", "cloud", "security"];
  document.querySelectorAll(".hero-badges a").forEach((badge, index) => {
    badge.addEventListener("pointerenter", () => showArea(badgeAreas[index]));
    badge.addEventListener("pointerleave", () => showArea(selectedArea));
    badge.addEventListener("focus", () => showArea(badgeAreas[index]));
    badge.addEventListener("blur", () => showArea(selectedArea));
  });

  // Tactile 3D: cards and buttons lean toward the cursor, catch a glare where
  // it points, pull slightly toward it and sink when pressed. Mouse or
  // trackpad only, and off while effects are paused.
  const TILT_GROUPS = [
    [".button-primary, .nav-contact", { tilt: 14, magnet: 0.28, lift: -3 }],
    [".hero-badges a, .contact-links a", { tilt: 14, magnet: 0.1, lift: -2 }],
    [
      ".case-card, .experience-card, .skill-block, .credential-card, .project-card",
      { tilt: 5, magnet: 0, lift: -4 },
    ],
    [".focus-panel", { tilt: 4, magnet: 0, lift: 0 }],
  ];
  const TILT_ANY = TILT_GROUPS.map(([selector]) => selector).join(",");
  // Nothing is prepared at load: one delegated listener sets an element up
  // the first time the cursor reaches it, so phones and the first render pay
  // nothing for this.
  let tilted = null,
    tiltOptions = null,
    tiltRect = null,
    tiltScroll = 0,
    tiltEvent = null,
    tiltPressed = false,
    tiltFrame = 0;
  const usable = (event) =>
    active && finePointer.matches && event.pointerType !== "touch";
  function prepare(element) {
    if (element.dataset.fx) return;
    element.dataset.fx = "1";
    const glare = document.createElement("span");
    glare.className = "fx-glare";
    glare.setAttribute("aria-hidden", "true");
    element.append(glare);
    if (getComputedStyle(element).position === "static")
      element.style.position = "relative";
    element.classList.add("fx-tilt");
  }
  function applyTilt() {
    tiltFrame = 0;
    if (!tilted || !tiltEvent) return;
    const r = tiltRect,
      top = r.top - (scrollY - tiltScroll),
      x = Math.max(0, Math.min(1, (tiltEvent.clientX - r.left) / r.width)),
      y = Math.max(0, Math.min(1, (tiltEvent.clientY - top) / r.height)),
      o = tiltOptions;
    tilted.style.setProperty("--pointer-x", `${x * r.width}px`);
    tilted.style.setProperty("--pointer-y", `${y * r.height}px`);
    tilted.style.setProperty("--gx", `${x * 100}%`);
    tilted.style.setProperty("--gy", `${y * 100}%`);
    const mx = (x - 0.5) * r.width * o.magnet,
      my = (y - 0.5) * r.height * o.magnet + o.lift + (tiltPressed ? 2 : 0);
    tilted.style.transform =
      `perspective(${Math.round(Math.max(700, r.width * 2.2))}px) ` +
      `translate3d(${mx.toFixed(1)}px,${my.toFixed(1)}px,0) ` +
      `rotateX(${((0.5 - y) * o.tilt).toFixed(2)}deg) ` +
      `rotateY(${((x - 0.5) * o.tilt).toFixed(2)}deg)` +
      (tiltPressed ? " scale(0.96)" : "");
  }
  function scheduleTilt() {
    if (!tiltFrame) tiltFrame = requestAnimationFrame(applyTilt);
  }
  function releaseTilt() {
    if (!tilted) return;
    if (tiltFrame) cancelAnimationFrame(tiltFrame);
    tiltFrame = 0;
    tilted.classList.remove("is-tilting");
    tilted.style.removeProperty("transform");
    tilted = tiltEvent = null;
    tiltPressed = false;
  }
  document.addEventListener(
    "pointerover",
    (event) => {
      if (!usable(event)) return;
      const element = event.target.closest(TILT_ANY);
      if (element === tilted) return;
      releaseTilt();
      if (!element) return;
      prepare(element);
      tiltOptions = TILT_GROUPS.find(([selector]) =>
        element.matches(selector),
      )[1];
      tilted = element;
      tiltRect = element.getBoundingClientRect();
      tiltScroll = scrollY;
      element.classList.add("is-tilting");
    },
    { passive: true },
  );
  document.addEventListener(
    "pointermove",
    (event) => {
      if (!tilted || !usable(event)) return;
      tiltEvent = event;
      scheduleTilt();
    },
    { passive: true },
  );
  document.addEventListener(
    "pointerout",
    (event) => {
      if (tilted && !tilted.contains(event.relatedTarget)) releaseTilt();
    },
    { passive: true },
  );
  document.addEventListener("pointerdown", (event) => {
    if (!tilted || !usable(event)) return;
    tiltPressed = true;
    tiltEvent = event;
    scheduleTilt();
  });
  document.addEventListener("pointerup", () => {
    if (!tiltPressed) return;
    tiltPressed = false;
    scheduleTilt();
  });
  // The idle light sweep on the main buttons is added once the page is idle.
  const addSheen = () =>
    document.querySelectorAll(".button-primary").forEach((button) => {
      const sheen = document.createElement("span");
      sheen.className = "fx-sheen";
      sheen.setAttribute("aria-hidden", "true");
      button.append(sheen);
    });
  const dialog = document.querySelector("#detailDialog");
  new MutationObserver(() => {
    obscured = dialog.open;
    root.classList.toggle("scene-obscured", obscured);
    requestFrame();
  }).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  syncMotion();
  // The globe starts turning once the page has loaded and the browser is
  // idle, so it doesn't compete with the first render. Until then it shows
  // its first still frame.
  const startScene = () => {
    started = true;
    addSheen();
    scene.classList.add("scene-live");
    root.classList.add("scene-on");
    requestFrame();
  };
  const startWhenIdle = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(startScene, { timeout: 1500 })
      : setTimeout(startScene, 300);
  if (document.readyState === "complete") startWhenIdle();
  else addEventListener("load", startWhenIdle, { once: true });
})();

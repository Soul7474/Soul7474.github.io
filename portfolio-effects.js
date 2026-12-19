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
  const cityOffset = document.querySelector(".scene-offset");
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
    function draw(dt) {
      if (!ctx || !size) return;
      angle += dt * 0.09;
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
        ctx.fillStyle = color ? "#8af0ff" : "#ff83e3";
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
    return { draw, resize };
  }

  const globe = createGlobe(document.querySelector("#signalGlobe"));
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
    if (animating) globe.draw(dt);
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
      cityOffset.style.transform = "none";
      document
        .querySelectorAll(".credential-card,.focus-panel")
        .forEach((card) => card.style.removeProperty("transform"));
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
  let scenePointerFrame = 0;
  hero.addEventListener(
    "pointermove",
    (event) => {
      if (!active || !finePointer.matches) return;
      pointerX = event.clientX / viewWidth - 0.5;
      pointerY = event.clientY / viewHeight - 0.5;
      if (!scenePointerFrame)
        scenePointerFrame = requestAnimationFrame(() => {
          cityOffset.style.transform = `translate3d(${-pointerX * 8}px,${-pointerY * 5}px,0)`;
          scenePointerFrame = 0;
        });
    },
    { passive: true },
  );
  hero.addEventListener("pointerleave", () => {
    pointerX = pointerY = 0;
    if (scenePointerFrame) cancelAnimationFrame(scenePointerFrame);
    scenePointerFrame = 0;
    cityOffset.style.transform = "none";
  });
  document
    .querySelectorAll(".project-card,.credential-card,.focus-panel")
    .forEach((card) => {
      let pointerFrame = 0;
      card.addEventListener("pointermove", (event) => {
        if (!active || !finePointer.matches || pointerFrame) return;
        pointerFrame = requestAnimationFrame(() => {
          const rect = card.getBoundingClientRect(),
            x = event.clientX - rect.left,
            y = event.clientY - rect.top;
          card.style.setProperty("--pointer-x", `${x}px`);
          card.style.setProperty("--pointer-y", `${y}px`);
          if (!card.classList.contains("project-card"))
            card.style.transform = `perspective(1000px) rotateX(${-(y / rect.height - 0.5) * 3}deg) rotateY(${(x / rect.width - 0.5) * 4}deg)`;
          pointerFrame = 0;
        });
      });
      card.addEventListener("pointerleave", () => {
        if (pointerFrame) cancelAnimationFrame(pointerFrame);
        pointerFrame = 0;
        card.style.removeProperty("transform");
      });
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
    requestFrame();
  };
  const startWhenIdle = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(startScene, { timeout: 1500 })
      : setTimeout(startScene, 300);
  if (document.readyState === "complete") startWhenIdle();
  else addEventListener("load", startWhenIdle, { once: true });
})();

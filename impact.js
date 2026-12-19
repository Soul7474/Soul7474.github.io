/* Passive showpieces driven by scrolling: section titles decode like a
   terminal, the headline figures count up and the key panels get a light
   running round their border. Nothing here needs the visitor to click. */
(() => {
  "use strict";
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const enabled = () =>
    !reduced.matches && !root.classList.contains("motion-paused");
  if (!("IntersectionObserver" in window)) return;

  // Titles: every letter starts as a random glyph and settles left to right.
  // The heading keeps its size and its real text for screen readers.
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>*+=";
  function decode(heading) {
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode())
      if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
    if (!nodes.length) return;
    const originals = nodes.map((node) => node.nodeValue);
    const total = originals.reduce((sum, text) => sum + text.length, 0);
    heading.setAttribute(
      "aria-label",
      heading.textContent.replace(/\s+/g, " ").trim(),
    );
    heading.style.height = `${heading.offsetHeight}px`;
    const start = performance.now(),
      duration = 950;
    let lastStep = 0;
    const finish = () => {
      nodes.forEach((node, i) => (node.nodeValue = originals[i]));
      heading.removeAttribute("aria-label");
      heading.style.removeProperty("height");
    };
    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      if (progress >= 1 || !enabled()) return finish();
      if (now - lastStep > 45) {
        lastStep = now;
        let settled = Math.floor(progress * progress * total * 1.05);
        nodes.forEach((node, i) => {
          const text = originals[i];
          let out = "";
          for (let c = 0; c < text.length; c++) {
            const ch = text[c];
            out +=
              settled > 0 || /[\s.,;:¿?¡!]/.test(ch)
                ? ch
                : GLYPHS[(Math.random() * GLYPHS.length) | 0];
            settled--;
          }
          node.nodeValue = out;
        });
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const titleObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          titleObserver.unobserve(entry.target);
          if (enabled()) decode(entry.target);
        }
    },
    { threshold: 0.6 },
  );
  document
    .querySelectorAll(".section-heading h2, #about-title, #contact-title")
    .forEach((heading) => titleObserver.observe(heading));

  // Figures roll into place like an odometer: each digit spins on its own
  // wheel, the last ones a little later. Screen readers get the plain number.
  const counterObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        counterObserver.unobserve(entry.target);
        if (!enabled()) continue;
        const element = entry.target,
          text = element.textContent.trim();
        if (!/^\d+$/.test(text)) continue;
        const plain = document.createElement("span");
        plain.className = "sr-only";
        plain.textContent = text;
        const odo = document.createElement("span");
        odo.className = "odo";
        odo.setAttribute("aria-hidden", "true");
        const wheels = [...text].map((digit, i) => {
          const wheel = document.createElement("span");
          wheel.className = "odo-wheel";
          wheel.textContent = "01234567890123456789";
          wheel.style.setProperty("--to", 10 + Number(digit));
          wheel.style.setProperty("--i", i);
          odo.append(wheel);
          return wheel;
        });
        element.replaceChildren(plain, odo);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => odo.classList.add("is-rolling")),
        );
        wheels.at(-1).addEventListener(
          "transitionend",
          () => element.replaceChildren(text),
          { once: true },
        );
      }
    },
    { threshold: 0.8 },
  );
  document
    .querySelectorAll(".evidence-grid strong")
    .forEach((figure) => counterObserver.observe(figure));

  // Border light on the key panels, running only while each is on screen.
  const beamObserver = new IntersectionObserver((entries) => {
    for (const entry of entries)
      entry.target.classList.toggle("is-running", entry.isIntersecting);
  });
  const addBeams = () =>
    [
      [".focus-panel", "#34edff"],
      [".case-lead", "#f1ff28"],
    ].forEach(([selector, color]) => {
      const panel = document.querySelector(selector);
      if (!panel) return;
      if (getComputedStyle(panel).position === "static")
        panel.style.position = "relative";
      const beam = document.createElement("span");
      beam.className = "fx-beam";
      beam.setAttribute("aria-hidden", "true");
      beam.style.setProperty("--beam", color);
      panel.append(beam);
      beamObserver.observe(beam);
    });
  // Rolling text: split the label into letters that slide up on hover. The
  // link keeps its full name for screen readers.
  document
    .querySelectorAll(".nav-menu > a, .button-primary")
    .forEach((link) => {
      const node = [...link.childNodes].find(
        (child) => child.nodeType === 3 && child.nodeValue.trim(),
      );
      if (!node) return;
      const text = node.nodeValue.trim();
      if (!link.hasAttribute("aria-label"))
        link.setAttribute("aria-label", link.textContent.replace(/\s+/g, " ").trim());
      const roll = document.createElement("span");
      roll.className = "roll";
      roll.setAttribute("aria-hidden", "true");
      [...text].forEach((ch, i) => {
        const letter = document.createElement("span");
        letter.textContent = ch;
        letter.style.setProperty("--i", i);
        roll.append(letter);
      });
      const lead = node.nodeValue.match(/^\s*/)[0],
        trail = node.nodeValue.match(/\s*$/)[0];
      node.replaceWith(
        ...(lead ? [document.createTextNode(lead)] : []),
        roll,
        ...(trail ? [document.createTextNode(trail)] : []),
      );
    });

  // Holographic foil on the credential cards.
  document.querySelectorAll(".credential-card").forEach((card) => {
    const foil = document.createElement("span");
    foil.className = "fx-holo";
    foil.setAttribute("aria-hidden", "true");
    card.append(foil);
  });

  // Sparks: a short burst from the point where a button is pressed.
  const SPARK_COLORS = ["#f1ff28", "#34edff", "#ff468c", "#ffffff"];
  document.addEventListener("pointerdown", (event) => {
    if (!enabled() || event.button !== 0) return;
    const target = event.target.closest(
      ".button-primary, .hero-badges a, .nav-contact, .contact-links a",
    );
    if (!target) return;
    target.classList.add("is-pressed");
    const release = () => target.classList.remove("is-pressed");
    addEventListener("pointerup", release, { once: true });
    addEventListener("pointercancel", release, { once: true });
    for (let i = 0; i < 12; i++) {
      const spark = document.createElement("span");
      spark.className = "fx-spark";
      spark.style.left = `${event.clientX}px`;
      spark.style.top = `${event.clientY}px`;
      spark.style.setProperty("--spark", SPARK_COLORS[i % SPARK_COLORS.length]);
      document.body.append(spark);
      const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.4,
        distance = 34 + Math.random() * 38;
      spark
        .animate(
          [
            { transform: "translate(0,0) scale(1.3) rotate(0deg)", opacity: 1 },
            {
              transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance}px) scale(0) rotate(160deg)`,
              opacity: 0,
            },
          ],
          { duration: 520 + Math.random() * 220, easing: "cubic-bezier(.15,.8,.3,1)" },
        )
        .finished.then(() => spark.remove(), () => spark.remove());
    }
  });

  // Tool buttons: each list deals its buttons in just before it reaches the
  // screen (nothing is hidden or layered at load), then one button at a time
  // pings while the list stays in view.
  const toolLists = [...document.querySelectorAll(".skill-block ul, .tags")].filter(
    (list) => list.querySelector(".tool-link"),
  );
  document.querySelectorAll(".stack-list li").forEach((item, i) => {
    item.style.setProperty("--i", i);
  });
  if ("IntersectionObserver" in window && toolLists.length) {
    const visibleLists = new Set();
    const dealt = new WeakSet();
    const dealIn = (list) => {
      dealt.add(list);
      if (!enabled()) return;
      list.querySelectorAll(".tool-link").forEach((link, i) => {
        link.animate(
          [
            { opacity: 0, transform: "translateY(22px) scale(0.8)" },
            { opacity: 1, transform: "none" },
          ],
          {
            duration: 520,
            delay: i * 32,
            easing: "cubic-bezier(.2,.9,.25,1.25)",
            fill: "backwards",
          },
        );
      });
    };
    const listObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const list = entry.target;
          if (entry.isIntersecting) {
            visibleLists.add(list);
            if (!dealt.has(list)) dealIn(list);
          } else visibleLists.delete(list);
        }
      },
      { rootMargin: "0px 0px 12% 0px" },
    );
    toolLists.forEach((list) => listObserver.observe(list));
    setInterval(() => {
      if (!enabled() || document.hidden) return;
      visibleLists.forEach((list) => {
        const links = [...list.querySelectorAll(".tool-link:not(:hover)")];
        if (!links.length) return;
        const link = links[Math.floor(Math.random() * links.length)];
        link.classList.add("is-ping");
        setTimeout(() => link.classList.remove("is-ping"), 1000);
      });
    }, 1600);
  }

  // Chapter labels flicker on like neon the first time they are seen.
  if ("IntersectionObserver" in window) {
    const signObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            if (enabled()) entry.target.classList.add("is-lit");
            signObserver.unobserve(entry.target);
          }
      },
      { threshold: 1 },
    );
    document
      .querySelectorAll(".section-heading .eyebrow, .contact-top .eyebrow")
      .forEach((sign) => signObserver.observe(sign));
  }

  // "About me": wrap each paragraph's text in one inline run, so the
  // scroll-driven ink can flow along its lines in reading order.
  document.querySelectorAll(".about-copy p").forEach((paragraph) => {
    const ink = document.createElement("span");
    ink.className = "ink";
    ink.append(...paragraph.childNodes);
    paragraph.append(ink);
  });

  // Pinned experience: when a keyboard user tabs into a job that is still
  // off to the side, scroll to the point where that slide is in view.
  const pin = document.querySelector(".exp-pin"),
    stage = pin?.querySelector(".exp-stage");
  if (pin && stage)
    pin.addEventListener("focusin", (event) => {
      if (getComputedStyle(stage).position !== "sticky") return;
      const cards = [...pin.querySelectorAll(".experience-card")],
        index = cards.findIndex((card) => card.contains(event.target));
      if (index < 0 || cards.length < 2) return;
      const top = pin.getBoundingClientRect().top + scrollY,
        travel = pin.offsetHeight - innerHeight,
        target = top + travel * (index ? 0.92 : 0.08);
      if (Math.abs(scrollY - target) > travel * 0.3)
        scrollTo({ top: target, behavior: "instant" });
    });

  // Toasts: copying the email shows a floating notice with the address and
  // a timer bar. Several copies stack up; hovering the stack fans it out.
  const status = document.querySelector(".copy-status");
  if (status) {
    const stack = document.createElement("div");
    stack.className = "toast-stack";
    stack.setAttribute("aria-hidden", "true");
    document.body.append(stack);
    const layout = () =>
      [...stack.children].reverse().forEach((toast, depth) => {
        toast.style.setProperty("--depth", depth);
        toast.classList.toggle("is-buried", depth > 2);
      });
    new MutationObserver(() => {
      const message = status.textContent.trim();
      if (!message) return;
      const ok = !/No se pudo/.test(message);
      const toast = document.createElement("div");
      toast.className = "toast" + (ok ? "" : " is-error");
      toast.innerHTML =
        '<span class="toast-icon">' + (ok ? "✓" : "!") + "</span>" +
        '<span class="toast-text"><strong>' +
        (ok ? "Correo copiado" : "No se pudo copiar") +
        "</strong><span>saulmartin.snz@gmail.com</span></span>" +
        '<span class="toast-timer"></span>';
      stack.append(toast);
      layout();
      const close = () => {
        toast.classList.add("is-leaving");
        setTimeout(() => {
          toast.remove();
          layout();
        }, 320);
      };
      let timer = setTimeout(close, 3200);
      toast.addEventListener("pointerenter", () => clearTimeout(timer));
      toast.addEventListener("pointerleave", () => (timer = setTimeout(close, 1400)));
    }).observe(status, { childList: true, characterData: true, subtree: true });
  }

  // Send: pressing "Write me an email" throws the arrow off like a paper
  // plane, and a new one slides back into the button.
  document.addEventListener("click", (event) => {
    const button = event.target.closest('a.button-primary[href^="mailto:"]');
    if (!button || !enabled()) return;
    const icon = button.querySelector(".arrow-icon");
    if (!icon) return;
    const box = icon.getBoundingClientRect(),
      plane = icon.cloneNode(true);
    plane.classList.add("fx-plane");
    Object.assign(plane.style, {
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    document.body.append(plane);
    plane
      .animate(
        [
          { transform: "translate(0,0) rotate(0deg) scale(1)", opacity: 1 },
          { transform: "translate(-10px,8px) rotate(-8deg) scale(1.1)", opacity: 1, offset: 0.18 },
          { transform: "translate(220px,-180px) rotate(18deg) scale(.4)", opacity: 0 },
        ],
        { duration: 820, easing: "cubic-bezier(.5,0,.6,1)" },
      )
      .finished.then(() => plane.remove(), () => plane.remove());
    icon.animate(
      [
        { transform: "translate(-14px,14px)", opacity: 0 },
        { transform: "translate(-14px,14px)", opacity: 0, offset: 0.5 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 900, easing: "cubic-bezier(.2,.9,.3,1.3)" },
    );
  });

  // Heat map: the contact chapter's background is a field of dots that
  // warms up in neon under the pointer. A press sends a wave out; on touch
  // screens a warm spot wanders by itself. Built only when the chapter is
  // first reached and drawn only while something is still warm.
  const heatZone = document.querySelector('.chapter-zone[data-zone="contact"]');
  if (heatZone && "IntersectionObserver" in window) {
    const startHeat = () => {
      const canvas = document.createElement("canvas");
      canvas.className = "heat-field";
      canvas.setAttribute("aria-hidden", "true");
      heatZone.querySelector(".zone-art")?.after(canvas);
      const ctx = canvas.getContext("2d");
      const GAP = 22,
        RADIUS = 120,
        touchOnly = matchMedia("(hover: none)").matches;
      const palette = Array.from({ length: 48 }, (_, i) => {
        const t = i / 47,
          stops = [
            [52, 237, 255, 0.16],
            [52, 237, 255, 0.9],
            [241, 255, 40, 1],
            [255, 70, 140, 1],
            [255, 255, 255, 1],
          ],
          pos = t * (stops.length - 1),
          k = Math.min(stops.length - 2, Math.floor(pos)),
          f = pos - k,
          mix = (n) => stops[k][n] + (stops[k + 1][n] - stops[k][n]) * f;
        return `rgba(${mix(0) | 0},${mix(1) | 0},${mix(2) | 0},${mix(3).toFixed(2)})`;
      });
      let cols = 0, rows = 0, heat = new Float32Array(0), width = 0, height = 0,
        visible = false, running = false, last = 0;
      const waves = [];
      const resize = () => {
        const dpr = Math.min(devicePixelRatio || 1, 1.5);
        width = heatZone.clientWidth;
        height = heatZone.clientHeight;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cols = Math.ceil(width / GAP) + 1;
        rows = Math.ceil(height / GAP) + 1;
        heat = new Float32Array(cols * rows);
        draw();
      };
      const warm = (x, y, strength, radius = RADIUS) => {
        const c0 = Math.max(0, Math.floor((x - radius) / GAP)),
          c1 = Math.min(cols - 1, Math.ceil((x + radius) / GAP)),
          r0 = Math.max(0, Math.floor((y - radius) / GAP)),
          r1 = Math.min(rows - 1, Math.ceil((y + radius) / GAP));
        for (let r = r0; r <= r1; r++)
          for (let c = c0; c <= c1; c++) {
            const d = Math.hypot(c * GAP + GAP / 2 - x, r * GAP + GAP / 2 - y);
            if (d >= radius) continue;
            const i = r * cols + c,
              f = 1 - d / radius;
            heat[i] = Math.min(1, heat[i] + strength * f * f);
          }
      };
      const draw = () => {
        ctx.clearRect(0, 0, width, height);
        let warmest = 0;
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            const h = heat[r * cols + c];
            if (h > warmest) warmest = h;
            ctx.fillStyle = palette[Math.round(h * 47)];
            const size = 1.2 + h * 4.6;
            ctx.fillRect(c * GAP + GAP / 2 - size / 2, r * GAP + GAP / 2 - size / 2, size, size);
          }
        return warmest;
      };
      const frame = (now) => {
        if (!visible || !enabled()) {
          running = false;
          heat.fill(0);
          draw();
          return;
        }
        const dt = Math.min(50, now - (last || now));
        last = now;
        if (touchOnly) {
          const t = now / 1000;
          warm(width * (0.5 + 0.38 * Math.sin(t * 0.37)), height * (0.5 + 0.34 * Math.sin(t * 0.53 + 1)), 0.12);
        }
        for (let w = waves.length - 1; w >= 0; w--) {
          const wave = waves[w];
          wave.r += dt * 0.9;
          if (wave.r > 700) waves.splice(w, 1);
          else warm(wave.x, wave.y, 0.22 * (1 - wave.r / 700), wave.r + 30);
        }
        const fade = Math.pow(0.93, dt / 16);
        for (let i = 0; i < heat.length; i++) heat[i] *= fade;
        const warmest = draw();
        if (warmest > 0.01 || waves.length || touchOnly) requestAnimationFrame(frame);
        else running = false;
      };
      const kick = () => {
        if (running || !visible || !enabled()) return;
        running = true;
        last = 0;
        requestAnimationFrame(frame);
      };
      const local = (event) => {
        const box = heatZone.getBoundingClientRect();
        return [event.clientX - box.left, event.clientY - box.top];
      };
      heatZone.addEventListener("pointermove", (event) => {
        if (event.pointerType !== "mouse" || !enabled()) return;
        const [x, y] = local(event);
        warm(x, y, 0.16);
        kick();
      });
      heatZone.addEventListener("pointerdown", (event) => {
        if (!enabled()) return;
        const [x, y] = local(event);
        waves.push({ x, y, r: 0 });
        warm(x, y, 0.9, 70);
        kick();
      });
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible && touchOnly) kick();
      }).observe(heatZone);
      if ("ResizeObserver" in window) new ResizeObserver(resize).observe(heatZone);
      else resize();
    };
    const heatStarter = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      heatStarter.disconnect();
      startHeat();
    }, { rootMargin: "200px 0px" });
    heatStarter.observe(heatZone);
  }

  if (document.readyState === "complete") setTimeout(addBeams, 1200);
  else addEventListener("load", () => setTimeout(addBeams, 1200), { once: true });
})();

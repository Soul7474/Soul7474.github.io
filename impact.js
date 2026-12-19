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

  // Figures count up from zero, keeping their leading zero.
  const counterObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        counterObserver.unobserve(entry.target);
        if (!enabled()) continue;
        const element = entry.target,
          text = element.textContent.trim(),
          target = parseInt(text, 10),
          width = text.length;
        if (!target) continue;
        element.setAttribute("aria-label", text);
        const start = performance.now(),
          duration = 1400;
        const step = (now) => {
          const p = Math.min(1, (now - start) / duration),
            eased = 1 - Math.pow(2, -10 * p);
          element.textContent = String(
            p >= 1 ? target : Math.round(target * eased),
          ).padStart(width, "0");
          if (p < 1) requestAnimationFrame(step);
          else element.removeAttribute("aria-label");
        };
        requestAnimationFrame(step);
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

  if (document.readyState === "complete") setTimeout(addBeams, 1200);
  else addEventListener("load", () => setTimeout(addBeams, 1200), { once: true });
})();

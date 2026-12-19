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
  if (document.readyState === "complete") setTimeout(addBeams, 1200);
  else addEventListener("load", () => setTimeout(addBeams, 1200), { once: true });
})();

/* Buscador de prácticas. Sin JavaScript, la lista sigue completa y desplegable. */
(() => {
  "use strict";
  const box = document.querySelector(".lab-search");
  const input = document.querySelector("#labSearch");
  const status = document.querySelector(".lab-status");
  if (!box || !input || !status) return;
  const plain = (text) =>
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const groups = [...document.querySelectorAll(".lab-group")].map((element) => ({
    element,
    name: plain(element.querySelector(".lab-name").textContent),
    tags: plain(
      [...element.querySelectorAll(".tags li")].map((t) => t.textContent).join(" | "),
    ),
    items: [...element.querySelectorAll(".lab-items > li")].map((li) => ({
      li,
      text: plain(li.textContent),
    })),
  }));
  box.hidden = false;

  // Enlaces directos: saulmartin.com/#wazuh abre ese grupo.
  const openFromHash = () => {
    const target = groups.find((g) => `#${g.element.id}` === location.hash);
    if (!target) return;
    if (input.value) {
      input.value = "";
      input.dispatchEvent(new Event("input"));
    }
    target.element.open = true;
    target.element.scrollIntoView({ behavior: "instant" });
  };
  // Al abrirse, la tarjeta ocupa toda la fila y puede cambiar de sitio:
  // se compensa el desplazamiento para que siga donde se ha pulsado.
  for (const { element } of groups) {
    const summary = element.querySelector("summary");
    summary.addEventListener("click", () => {
      const before = summary.getBoundingClientRect().top;
      requestAnimationFrame(() => {
        const moved = summary.getBoundingClientRect().top - before;
        if (moved) scrollBy({ top: moved, behavior: "instant" });
      });
    });
  }

  addEventListener("hashchange", openFromHash);
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link && link.hash === location.hash) openFromHash();
  });

  input.addEventListener("input", () => {
    const query = plain(input.value.trim());
    let total = 0;
    for (const group of groups) {
      const direct = group.items.filter((item) => item.text.includes(query));
      // Si coincide la tecnología entera, se enseña el grupo completo.
      const whole =
        !query ||
        group.name.startsWith(query) ||
        (!direct.length &&
          (group.name.includes(query) || group.tags.includes(query)));
      const visible = whole ? group.items : direct;
      for (const item of group.items) item.li.hidden = !visible.includes(item);
      group.element.hidden = !visible.length;
      group.element.open = Boolean(query && visible.length);
      total += visible.length;
    }
    if (!query) status.textContent = "";
    else if (!total)
      status.textContent = `No hay prácticas con «${input.value.trim()}». Prueba con Docker, VPN o Linux.`;
    else status.textContent = total === 1 ? "1 práctica" : `${total} prácticas`;
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !input.value) return;
    event.preventDefault();
    input.value = "";
    input.dispatchEvent(new Event("input"));
  });

  openFromHash();
})();

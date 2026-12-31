// Leest de productpagina's op mobiel, meet view item en add to cart, leest de winkelwagen en maakt hem leeg. Gaat nooit naar de checkout en vult niets in.
// Gebruik in de ingebouwde browser. Zie de technische bijlage voor de werkwijze.
//   globalThis.paginas = undefined; var op = { urls: ["https://SHOP/products/A", "https://SHOP/products/B", "https://SHOP/products/C"] };   eerste = product van de trackingcheck
//   await leesProducten(tab, op);                          herhalen zolang er NOG TE DOEN staat
//   console.log(await leesGoogleApp(tab.page));            Shopify: welke conversies de Google-app verstuurt
//   for (const [u, t] of Object.entries(paginas.teksten)) console.log(u + "\n" + t);   in een volgend script, volledig lezen
//   console.log(await sluitPopup(tab.page) || "geen pop-up");                         late pop-up, na het meten van Google
var sluitPopup = page => page.evaluate(() => {
  const fix = [195, 60, 330].flatMap(x => [300, 500, 700].map(y => document.elementFromPoint(Math.min(x, innerWidth - 5), Math.min(y, innerHeight - 5)))).map(e => { while (e && e != document.body && getComputedStyle(e).position != "fixed") e = e.parentElement; return e && e != document.body ? e : null; }).filter(e => e && !e.closest("header") && !/cart|winkel/i.test(e.id + e.className) && (e.innerText || "").trim().length > 20 && e.getBoundingClientRect().height > 100);
  if (!fix.length) return ""; const e = fix[0], b = [...e.querySelectorAll("button,[role=button]")].find(b => /close|sluit|dismiss/i.test((b.getAttribute("aria-label") || "") + b.className)); b?.click();
  return e.innerText.replace(/\s+/g, " ").trim().slice(0, 200) + (b ? " [gesloten]" : " [NIET GESLOTEN, doe dit met de hand]");
});
var leesProducten = async (tab, o) => {
  const page = tab.page, t0 = Date.now(), wacht = async ms => { while (ms > 0) { await page.waitForTimeout(Math.min(ms, 1000)); ms -= 1000; } };
  const S = globalThis.paginas ??= { q: [...o.urls], teksten: {}, cart: false };
  const hits = ev => page.evaluate(ev => { const l = performance.getEntriesByType("resource").map(r => r.name).filter(n => /\/g\/collect|viewthroughconversion|pagead\/conversion/.test(n)).map(n => new URL(n)), g = l.filter(u => /g\/collect/.test(u.pathname) && !u.searchParams.get("en")).length; return l.filter(u => u.searchParams.get("en") == ev || /viewthroughconversion/.test(u.pathname) && !u.searchParams.get("label")).map(u => u.host + u.pathname + " " + ["en", "label", "value", "currency_code", "cu", "data", "pr1", "gcs", "npa", "em"].filter(k => u.searchParams.get(k)).map(k => k + "=" + u.searchParams.get(k).slice(0, 260)).join(" & ")).concat(g ? [g + " gebundelde GA4-hits, de events daarin zijn niet te lezen"] : []); }, ev);
  const laag = ev => page.evaluate(ev => (window.dataLayer || []).map(x => { try { return JSON.stringify(x); } catch (e) { return ""; } }).filter(s => s.includes(ev)).map(s => s.slice(0, 700)), ev);
  const popup = async n => { for (let i = 0; i < n; i++) { const t = await sluitPopup(page); if (t) { await wacht(700); return t; } await wacht(1000); } return ""; };
  const open = async url => { await page.goto(url, { waitUntil: "commit" }); await page.evaluate(() => performance.setResourceTimingBufferSize(3000)); try { await page.waitForLoadState("load", { timeout: 6000 }); } catch (e) {} };
  // Sommige events gaan pas af als het tabblad voor staat en er is gescrold
  const wek = async () => { try { await page.bringToFront?.(); } catch (e) {} for (const y of [600, 0]) { await page.evaluate(y => { window.scrollTo(0, y); window.dispatchEvent(new Event("scroll")); }, y); await wacht(400); } };
  await page.setViewportSize({ width: 390, height: 844 });
  while (S.q.length) {
    if (Date.now() - t0 > 28000) { console.log("NOG TE DOEN:", S.q.join(", "), "- voer leesProducten opnieuw uit"); return; }
    const url = S.q.shift(); await open(url); const p = await popup(4); await tab.screenshot({ scale: 0.5 });
    const r = await page.evaluate(async () => { const m = document.querySelector("main") || document.body; m.querySelectorAll("details").forEach(d => d.open = true); const k = m.cloneNode(true); k.querySelectorAll("script,style,noscript,template,svg").forEach(e => e.remove());
      const alles = k.textContent.replace(/\s+/g, " "), zoek = re => [...new Set(alles.match(new RegExp(".{0,60}(" + re + ").{0,80}", "gi")) || [])].slice(0, 4).join(" || ") || "NIETS OP DE PAGINA", ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent).join(" ");
      let fotos = "niet bepaald, kijk op de schermafbeelding"; try { if (window.Shopify) fotos = (await (await fetch(location.pathname + ".js")).json()).images.length; } catch (e) {}
      return { tekst: m.innerText.replace(/\n\s*\n+/g, "\n"), retour: zoek("retour|terugstu|ruilen|bedenktijd"), verzend: zoek("verzendkosten|gratis verzend|gratis lever|verzending"), fotos, reviews: (ld.match(/"(ratingValue|reviewCount|ratingCount)"\s*:\s*"?[\d.,]+/g) || []).join(", ") || (/\d+\s*(reviews|beoordelingen)/i.exec(m.innerText) || ["niet gevonden"])[0] }; });
    S.teksten[url] = r.tekst;
    console.log("\n=== " + url, "\nPOP-UP", p || "niet gezien", "\nRETOUR", r.retour, "\nVERZENDKOSTEN", r.verzend, "\nFOTO'S", r.fotos, "| PRODUCTREVIEWS", r.reviews);
    if (url == o.urls[0]) { await wek(); await wacht(1000); }
    if (url == o.urls[0]) console.log("HITS", (await hits("view_item")).join("\n  ") || "geen", "\nDATALAYER", (await laag("view_item")).join("\n  ") || "geen");
  }
  if (S.cart) return; if (Date.now() - t0 > 16000) { console.log("NOG TE DOEN: winkelwagen - voer leesProducten opnieuw uit"); return; }
  S.cart = true; await open(o.urls[0]); await popup(3); await wek();
  const klik = () => page.evaluate(() => { const b = document.querySelector('form[action*="/cart/add"] [type=submit],form[action*="/cart/add"] button[name=add],#product-addtocart-button,.single_add_to_cart_button'); b?.click(); return b ? b.innerText.trim() || "gevonden" : ""; });
  const knop = await klik();
  if (!knop) { console.log("WINKELWAGEN: bestelknop niet gevonden, doe add to cart met de hand"); return; }
  let h = [], l = [], poging = 1; const kijk = async () => { for (let i = 0; i < 5; i++) { await wacht(1000); h = await hits("add_to_cart"); l = await laag("add_to_cart"); if (h.some(x => /en=add_to_cart/.test(x))) break; } return h.some(x => /en=add_to_cart/.test(x)) || l.length > 0; };
  if (!(await kijk())) { poging = 2; await page.evaluate(() => performance.clearResourceTimings()); await wek(); await klik(); if (!(await kijk())) poging = 0; }
  console.log("\n=== ADD TO CART via", knop, poging ? "| poging " + poging : "| NIET GEMETEN na 2 pogingen: noteer \"niet vast te stellen\", niet dat het event ontbreekt", "\nHITS", h.join("\n  ") || "geen", "\nDATALAYER", l.join("\n  ") || "geen"); await tab.screenshot({ scale: 0.5 });
  if (!(await page.evaluate(() => !!window.Shopify))) { console.log("Geen Shopify: bekijk de winkelwagen en maak hem met de hand leeg"); return; }
  await page.goto(new URL("/cart", o.urls[0]).href); await popup(1);
  console.log("WINKELWAGEN", (await page.evaluate(() => (document.querySelector("main") || document.body).innerText)).replace(/\n+/g, " / ").slice(0, 1500)); await tab.screenshot({ scale: 0.5 });
  console.log("LEEGGEMAAKT, aantal nu:", await page.evaluate(async () => (await (await fetch("/cart/clear.js", { method: "POST" })).json()).item_count));
};
var leesGoogleApp = page => page.evaluate(() => { const h = document.documentElement.innerHTML.replace(/\\+/g, ""), i = h.indexOf('gtag_events":['); return i < 0 ? "Google-app van Shopify: niet gevonden" : "GOOGLE-APP " + [...h.slice(i, h.indexOf('],"enable_monitoring', i) > 0 ? h.indexOf('],"enable_monitoring', i) : i + 1800).matchAll(/"type":"(\w+)","action_label":(\[[^\]]*\]|"[^"]*")/g)].map(m => m[1] + " " + m[2].replace(/["\[\]]/g, "")).join(" | "); });

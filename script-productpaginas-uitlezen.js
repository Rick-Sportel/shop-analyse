// Leest de productpagina's op mobiel, ook uitklapteksten en maattabel. Meet view item en add to cart, leest het winkelwagenpaneel en de winkelwagen en maakt hem leeg. Gaat nooit naar de checkout en vult niets in.
// Gebruik in de ingebouwde browser. Zie de technische bijlage voor de werkwijze.
//   globalThis.paginas = undefined; var op = { urls: ["https://SHOP/products/A", "https://SHOP/products/B", "https://SHOP/products/C"], producten: 4, maat: "M" };   eerste = product van de trackingcheck, maat = een leverbare maat daarvan (mag weg), producten = hoeveel van de eerste urls een productpagina zijn
//   await leesProducten(tab, op);                          herhalen zolang er NOG TE DOEN staat
//   console.log(await leesGoogleApp(tab.page));            Shopify: welke conversies de Google-app verstuurt
//   for (const [u, t] of Object.entries(paginas.teksten)) console.log(u + "\n" + t);   in een volgend script, volledig lezen
//   console.log(await sluitPopup(tab.page) || "geen pop-up");                         late pop-up, na het meten van Google
var sluitPopup = page => page.evaluate(() => {
  const fix = [195, 60, 330].flatMap(x => [300, 500, 700].map(y => document.elementFromPoint(Math.min(x, innerWidth - 5), Math.min(y, innerHeight - 5)))).map(e => { while (e && e != document.body && getComputedStyle(e).position != "fixed") e = e.parentElement; return e && e != document.body ? e : null; }).filter(e => e && !e.closest("header") && !/cart|winkel/i.test(e.id + e.className) && (e.innerText || "").trim().length > 20 && e.getBoundingClientRect().height > 100);
  if (!fix.length) return ""; const e = fix[0], b = [...e.querySelectorAll("button,[role=button]")].find(b => /close|sluit|dismiss/i.test((b.getAttribute("aria-label") || "") + b.className)); b?.click();
  return e.innerText.replace(/\s+/g, " ").trim().slice(0, 200) + (b ? " [gesloten]" : " [NIET GESLOTEN, doe dit met de hand]");
});
var regels = page => page.evaluate(() => (document.body.innerText || "").split("\n").map(z => z.trim()).filter(Boolean));
var nieuweTekst = async (page, voor, max) => { const s = new Set(voor); return (await regels(page)).filter(z => !s.has(z)).join(" / ").slice(0, max); };
// Zet een nummer op zichtbare knoppen waarvan de tekst past, buiten header, menu en footer
var merkElement = (page, naam, soort, tekst, niet) => page.evaluate(([naam, soort, tekst, niet]) => {
  document.querySelectorAll("[data-wx-" + naam + "]").forEach(e => e.removeAttribute("data-wx-" + naam));
  const re = new RegExp(tekst, "i"), nee = niet ? new RegExp(niet, "i") : null, uit = [];
  for (const e of document.querySelectorAll(soort)) { if (!e.offsetHeight || e.disabled || e.closest("header,nav,footer")) continue; const t = ((e.innerText || "").trim() || e.getAttribute("aria-label") || e.value || "").replace(/\s+/g, " ").trim(); if (!t || t.length > 45 || !re.test(t) || nee && nee.test(t) || uit.includes(t)) continue; e.setAttribute("data-wx-" + naam, uit.length); uit.push(t); }
  return uit;
}, [naam, soort, tekst, niet || ""]);
var klikMerk = (page, naam, i) => page.evaluate(([n, i]) => document.querySelector("[data-wx-" + n + '="' + i + '"]')?.click(), [naam, i]);
var openTeksten = async (page, wacht, alles) => {
  const uit = [], KN = "button,[role=button],[role=tab],summary,a[href^='#']", dicht = async () => { await page.keyboard.press("Escape"); await wacht(250); };
  const l = await merkElement(page, "uitklap", KN, "beschrijving|omschrijving|details|kenmerk|functies|eigenschap|materia|specificat|samenstelling|onderhoud|wasvoorschrift|description|features|product ?info|meer info|lees meer" + (alles ? "|levering|verzend|bezorg|retour|delivery|shipping|return" : ""), "review|filter|wishlist|verlang|winkel|cart");
  for (let i = 0; i < Math.min(l.length, 6); i++) { const v = await regels(page); await klikMerk(page, "uitklap", i); await wacht(350); const t = await nieuweTekst(page, v, 1800); if (t) uit.push("[" + l[i] + "] " + t); if (await page.evaluate(() => [...document.querySelectorAll("[role=dialog],dialog[open]")].some(e => e.offsetHeight > 200))) await dicht(); }
  const m = await merkElement(page, "maat", KN + ",a", "maattabel|maatgids|matentabel|maatadvies|maatwijzer|maten ?(tabel|gids)|pasvormgids|size ?(guide|chart)");
  if (!m.length) return uit.concat("MAATTABEL niet gevonden");
  const v = await regels(page); await klikMerk(page, "maat", 0); await wacht(900); let t = await nieuweTekst(page, v, 1800);
  const g = t ? await merkElement(page, "gids", KN, "pasvorm|meetgids|hoe meet|opmeten|fit guide|measure") : [], j = g.findIndex(z => !m.includes(z));
  if (j >= 0) { const w = await regels(page); await klikMerk(page, "gids", j); await wacht(500); t += " || [" + g[j] + "] " + await nieuweTekst(page, w, 900); }
  await dicht(); return uit.concat("MAATTABEL [" + m[0] + "] " + (t || "opent niet, bekijk hem op de schermafbeelding"));
};
// Kiest een leverbare maat: de opgegeven maat, anders M, anders de eerste die niet als uitverkocht is gemerkt
var kiesMaat = (page, maat) => page.evaluate(maat => {
  const tx = e => ((e.innerText || "").trim() || e.getAttribute("aria-label") || e.value || "").replace(/\s+/g, " ").trim(), isMaat = /^(maat |size )?(xxs|xs|s|m|l|xl|xxl|\d?xl|one size|\d{2}([.,]5)?|\d{2}\s?[\/-]\s?\d{2})\b/i, op = /sold|uitverkocht|unavailable|disabled|out-?of-?stock|niet (leverbaar|op voorraad)/i;
  const kies = l => (maat && l.find(e => tx(e).toLowerCase().startsWith(String(maat).toLowerCase()))) || l.find(e => /^(maat |size )?m\b/i.test(tx(e))) || l[0], m = document.querySelector("main") || document.body;
  for (const s of m.querySelectorAll("select")) { if (/qty|aantal|quantity/i.test(s.name + s.id + s.className)) continue; const l = [...s.options].filter(x => isMaat.test(x.text.trim()) && !x.disabled && !op.test(x.text)); if (!l.length) continue; const k = kies(l); s.value = k.value; s.dispatchEvent(new Event("change", { bubbles: true })); return "keuzelijst " + k.text.trim(); }
  const l = [...m.querySelectorAll("label,button,[role=radio],[role=option],a")].filter(e => { const i = e.control || e.querySelector("input"); return e.offsetHeight && tx(e).length < 25 && isMaat.test(tx(e)) && !e.disabled && !i?.disabled && e.getAttribute("aria-disabled") != "true" && !op.test(e.className + " " + tx(e) + " " + (e.getAttribute("aria-label") || "")); });
  if (!l.length) return ""; const k = kies(l); k.click(); return tx(k);
}, maat);
var wagenLeeg = page => page.evaluate(() => /(winkel\S*|mandje|tas|cart|bag|basket)\s.{0,30}(leeg|empty)|(leeg|empty|lege) (winkel\S*|mandje|tas|cart|bag|basket)|geen (producten|artikelen) in/i.test(document.body.innerText.replace(/\s+/g, " ")));
// Maakt de winkelwagen leeg: eerst via Shopify, anders met de knoppen op de pagina. Controleert het resultaat na opnieuw laden
var maakLeeg = async (page, wacht, url) => {
  const n = await page.evaluate(async () => { try { const a = await fetch("/cart/clear.js", { method: "POST" }); return a.ok ? (await a.json()).item_count : null; } catch (e) { return null; } });
  if (n === 0) return "ja";
  const druk = echt => page.evaluate(echt => {
    const w = e => [e.getAttribute("aria-label"), e.title, e.name, e.getAttribute("class"), e.getAttribute("data-testid"), e.innerText, e.getAttribute("href")].join(" "), ok = e => e.offsetHeight && !e.closest("header,nav,footer"), l = [...document.querySelectorAll("button,a,[role=button],input[type=submit]")].filter(e => ok(e) && !/wish|verlang|filter|checkout|afrekenen|coupon|korting|cookie/i.test(w(e)));
    const e = l.find(e => /verwijder|remove|delete|prullen|trash/i.test(w(e))) || [...document.querySelectorAll("span,div,i,p")].find(e => ok(e) && /^\W*(verwijder(en)?|remove|delete)$/i.test((e.innerText || "").replace(/\s+/g, " ").trim())) || [...document.querySelectorAll("main *,body *")].find(e => ok(e) && !e.children.length && /^[×✕✖x]$/i.test((e.innerText || "").trim()) && !e.closest("[role=dialog],dialog,.modal")) || l.find(e => /decrease|decrement|verlaag|minder|minus|qty-?down/i.test(w(e)) || /^[-−–]$/.test((e.innerText || "").trim())); if (echt) e?.click(); return e ? w(e).trim().slice(0, 60) || "knop" : "";
  }, echt);
  let gedrukt = 0; for (let i = 0; i < 6 && !(await wagenLeeg(page)); i++) { if (!(await druk(true))) break; gedrukt++; await wacht(1800); }
  await page.goto(url); await wacht(700); return (await wagenLeeg(page)) || gedrukt && !(await druk(false)) ? "ja" : "NEE, maak hem met de hand leeg";
};
var leesProducten = async (tab, o) => {
  const page = tab.page, t0 = Date.now(), wacht = async ms => { while (ms > 0) { await page.waitForTimeout(Math.min(ms, 1000)); ms -= 1000; } };
  const S = globalThis.paginas ??= { q: [...o.urls], teksten: {}, cart: false };
  const hits = ev => page.evaluate(ev => { const l = performance.getEntriesByType("resource").map(r => r.name).filter(n => /\/g\/collect|[?&]tid=G-|viewthroughconversion|pagead\/conversion/.test(n)).map(n => new URL(n)), g = l.filter(u => /^G-/.test(u.searchParams.get("tid") || "") && !u.searchParams.get("en")).length; return l.filter(u => u.searchParams.get("en") == ev || /viewthroughconversion/.test(u.pathname) && !u.searchParams.get("label")).map(u => u.host + u.pathname + " " + ["en", "label", "value", "currency_code", "cu", "data", "pr1", "gcs", "npa", "em"].filter(k => u.searchParams.get(k)).map(k => k + "=" + u.searchParams.get(k).slice(0, 260)).join(" & ")).concat(g ? [g + " gebundelde GA4-hits, de events daarin zijn niet te lezen"] : []); }, ev).then(l => { const u = [...new Set(l)], r = u.filter(z => z.includes(ev) || /gebundelde/.test(z)), rest = u.filter(z => !r.includes(z)); return [...r.slice(0, 8), ...rest.slice(0, 2), ...(u.length > 10 ? ["en " + (u.length - Math.min(r.length, 8) - Math.min(rest.length, 2)) + " andere hits zonder " + ev] : [])]; });
  const laag = ev => page.evaluate(ev => (window.dataLayer || []).map(x => { try { return JSON.stringify(x); } catch (e) { return ""; } }).filter(s => new RegExp(ev == "view_item" ? "view_?item\\b|view_?product|product_?(detail_?)?view" : "add_?to_?(cart|bag|basket)", "i").test(s) && !s.includes('"event":"gtm.')).map(s => s.slice(0, 700)), ev);
  const popup = async n => { for (let i = 0; i < n; i++) { const t = await sluitPopup(page); if (t) { await wacht(700); return t; } await wacht(1000); } return ""; };
  const open = async url => { await page.goto(url, { waitUntil: "commit" }); await page.evaluate(() => performance.setResourceTimingBufferSize(3000)); try { await page.waitForLoadState("load", { timeout: 6000 }); } catch (e) {} };
  // Sommige events gaan pas af als het tabblad voor staat en er is gescrold
  const wek = async () => { try { await page.bringToFront?.(); } catch (e) {} for (const y of [600, 0]) { await page.evaluate(y => { window.scrollTo(0, y); window.dispatchEvent(new Event("scroll")); }, y); await wacht(400); } };
  await page.setViewportSize({ width: 390, height: 844 });
  const tel = () => { const l = Object.values(S.tel ||= {}); if (l.length) console.log("TELLING productpagina's:", l.length, "| met productreviews", l.filter(z => z.reviews).length, "| met retour", l.filter(z => z.retour).length, "| met verzendkosten", l.filter(z => z.verzend).length, "| neem deze aantallen over"); };
  while (S.q.length) {
    if (Date.now() - t0 > 28000) { console.log("NOG TE DOEN:", S.q.join(", "), "- voer leesProducten opnieuw uit"); return; }
    const url = S.q.shift(); await open(url); let p = await popup(1); await tab.screenshot({ scale: 0.5 });
    const r = await page.evaluate(async () => { const m = document.querySelector("main") || document.body; m.querySelectorAll("details").forEach(d => d.open = true); const k = m.cloneNode(true); k.querySelectorAll("script,style,noscript,template,svg").forEach(e => e.remove());
      const alles = k.textContent.replace(/\s+/g, " "), zoek = re => [...new Set(alles.match(new RegExp(".{0,60}(" + re + ").{0,80}", "gi")) || [])].slice(0, 4).join(" || ") || "NIETS OP DE PAGINA", ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent).join(" ");
      let fotos = "niet bepaald, kijk op de schermafbeelding"; try { if (window.Shopify) fotos = (await (await fetch(location.pathname + ".js")).json()).images.length; } catch (e) {}
      return { tekst: m.innerText.replace(/\n\s*\n+/g, "\n"), retour: zoek("retour|terugstu|ruilen|bedenktijd"), verzend: zoek("verzendkosten|gratis verzend|gratis lever|verzending"), fotos, reviews: (ld.match(/"(ratingValue|reviewCount|ratingCount)"\s*:\s*"?[\d.,]+/g) || []).join(", ") || (/\d+\s*(reviews|beoordelingen)/i.exec(m.innerText) || ["niet gevonden"])[0] }; });
    const uitklap = o.urls.indexOf(url) < (o.producten || 4) ? await openTeksten(page, wacht, url == o.urls[0]) : [], q = await sluitPopup(page); if (!/maat|pasvorm|size/i.test(q.slice(0, 40))) p = p || q;
    S.teksten[url] = (uitklap.length ? "--- UITKLAPTEKSTEN\n" + uitklap.join("\n") + "\n--- PAGINA\n" : "") + r.tekst;
    const kort = uitklap.map(t => t.replace(/\s+/g, " ")).filter(t => /^MAATTABEL|levering|verzend|bezorg|retour|delivery|shipping|return/i.test(t)).map(t => t.slice(0, 900)).filter(t => !(S.gezien ??= new Set()).has(t) && S.gezien.add(t));
    console.log("\n=== " + url, "\nPOP-UP", p || "niet gezien", "\nRETOUR", r.retour, "\nVERZENDKOSTEN", r.verzend, "\nFOTO'S", r.fotos, "| PRODUCTREVIEWS", r.reviews, uitklap.length ? "\nLEVERING, RETOUR EN MAATTABEL\n  " + (kort.join("\n  ") || "zelfde als hierboven") : "");
    if (o.urls.indexOf(url) < (o.producten || 4)) { const u = uitklap.join(" "); (S.tel ||= {})[url] = { reviews: r.reviews != "niet gevonden" && !/"?(reviewCount|ratingCount)"?\s*:\s*"?0\b/.test(r.reviews), retour: r.retour != "NIETS OP DE PAGINA" || /retour|terugstu|bedenktijd/i.test(u), verzend: r.verzend != "NIETS OP DE PAGINA" || /verzendkosten|gratis (verzend|lever)|verzending/i.test(u) }; }
    if (url == o.urls[0]) { await wek(); await wacht(1000); }
    if (url == o.urls[0]) console.log("HITS", (await hits("view_item")).join("\n  ") || "geen", "\nDATALAYER", (await laag("view_item")).join("\n  ") || "geen");
  }
  if (S.cart) return; tel(); if (Date.now() - t0 > 12000) { console.log("NOG TE DOEN: winkelwagen - voer leesProducten opnieuw uit"); return; }
  S.cart = true; await open(o.urls[0]); await popup(3); await wek();
  const maat = await kiesMaat(page, o.maat); await wacht(500);
  const vast = await page.evaluate(() => { document.querySelectorAll("[data-wx-koop]").forEach(e => e.removeAttribute("data-wx-koop")); const b = [...document.querySelectorAll('form[action*="/cart/add"] [type=submit],form[action*="/cart/add"] button[name=add],#product-addtocart-button,.single_add_to_cart_button')].find(b => b.offsetHeight); b?.setAttribute("data-wx-koop", 0); return b ? (b.innerText || b.value || "").trim() || "gevonden" : ""; });
  const knop = vast || (await merkElement(page, "koop", "button,[type=submit],[role=button],a", "(in|aan) .{0,12}(winkel(wagen|mand)|mandje|tas\\b|cart|bag)|toevoegen aan .{0,6}(winkel|tas|mand)|^bestel(len)?\\b|add to .{0,4}(cart|bag|basket)", "verlang|wish|bekijk|view"))[0];
  if (!knop) { console.log("WINKELWAGEN: bestelknop niet gevonden, doe add to cart met de hand"); return; }
  const klik = async () => { try { await page.locator('[data-wx-koop="0"]').click({ timeout: 2000 }); } catch (e) { await klikMerk(page, "koop", 0); } };
  const voor = await regels(page); await klik();
  let h = [], l = [], poging = 1; const kijk = async () => { for (let i = 0; i < 5; i++) { await wacht(1000); h = await hits("add_to_cart"); l = await laag("add_to_cart"); if (h.some(x => /en=add_to_cart/.test(x))) break; } return h.some(x => /en=add_to_cart/.test(x)) || l.length > 0; };
  let gemeten = await kijk(), paneel = await nieuweTekst(page, voor, 2000); if (paneel.length < 40) { await wacht(1500); paneel = await nieuweTekst(page, voor, 2000); }
  if (!gemeten && !paneel) { poging = 2; await page.evaluate(() => performance.clearResourceTimings()); await wek(); await klik(); gemeten = await kijk(); }
  console.log("\n=== ADD TO CART via", knop, "| maat", maat || "geen keuze", gemeten ? "| poging " + poging : "| NIET GEMETEN: noteer \"niet vast te stellen\", niet dat het event ontbreekt", "\nHITS", h.join("\n  ") || "geen", "\nDATALAYER", l.join("\n  ") || "geen", "\nPANEEL NA TOEVOEGEN", paneel || await nieuweTekst(page, voor, 2000) || "geen"); await tab.screenshot({ scale: 0.5 });
  const wagen = await page.evaluate(() => { const a = [...document.querySelectorAll("a[href]")].find(a => a.host == location.host && /\/(cart|winkelwagen|winkelmand|winkelmandje|basket|bag)(\.html|\.php)?\/?$/.test(a.pathname)); return a ? a.href : new URL("/cart", location.href).href; });
  await page.goto(wagen); await popup(1);
  console.log("WINKELWAGEN", wagen, (await page.evaluate(() => (document.querySelector("main") || document.body).innerText)).replace(/\n+/g, " / ").slice(0, 2000)); await tab.screenshot({ scale: 0.5 });
  console.log("LEEGGEMAAKT:", await maakLeeg(page, wacht, wagen));
};
var leesGoogleApp = page => page.evaluate(() => { const h = document.documentElement.innerHTML.replace(/\\+/g, ""), i = h.indexOf('gtag_events":['); return i < 0 ? "Google-app van Shopify: niet gevonden" : "GOOGLE-APP " + [...h.slice(i, h.indexOf('],"enable_monitoring', i) > 0 ? h.indexOf('],"enable_monitoring', i) : i + 1800).matchAll(/"type":"(\w+)","action_label":(\[[^\]]*\]|"[^"]*")/g)].map(m => m[1] + " " + m[2].replace(/["\[\]]/g, "")).join(" | "); });

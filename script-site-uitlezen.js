// Leest de site van een shop in één keer: cookiebanner en consent, platform, infopagina's, buitenlandse sites en de productlijst. Vult niets in.
// Gebruik in de ingebouwde browser, na het laden van script-advertenties-uitlezen.js. Zie de technische bijlage voor de werkwijze.
//   var prod = await leesSite(tab.page, "https://SHOP/");   geeft de productlijst. Is die niet te lezen, dan toont hij de opbouw van een categoriepagina en is prod null
//   var prod = await haalCategorieen(tab.page, ["/CATEGORIE-1", "/CATEGORIE-2"], "PAD.NAAR.LIJST", "page");   alleen dan. Herhalen zolang er NOG TE DOEN staat. Geeft de lijst in de vorm van haalShopify. Bij "zonder prijs" boven 0: controleer het pad
//   vatAanbodSamen(prod);   aantal, gemiddelde prijs zonder korting, aandeel afgeprijsd en producten per soort
var leesSite = async (page, url) => {
  const t0 = Date.now(), wacht = async ms => { while (ms > 0) { await page.waitForTimeout(Math.min(ms, 1000)); ms -= 1000; } };
  const kijk = () => page.evaluate(() => {
    const vlak = [...document.querySelectorAll("div,section,aside,dialog,form")].filter(e => e.offsetHeight > 40 && /cookie/i.test(e.innerText || "") && e.innerText.length < 2500 && [...e.querySelectorAll("button,a,[role=button]")].some(b => /accept|akkoord|toestaan|weiger|allow|ok\b|instellingen|voorkeuren/i.test(b.innerText || ""))).sort((a, b) => a.innerText.length - b.innerText.length)[0];
    const c = (window.dataLayer || []).filter(x => x && x[0] == "consent").map(x => JSON.stringify([...x])), i = window.google_tag_data?.ics?.entries;
    return { banner: vlak ? vlak.innerText.replace(/\s+/g, " ").slice(0, 250) : "", consent: c.join(" ") || (i ? JSON.stringify(Object.fromEntries(Object.entries(i).map(([k, v]) => [k, v.update ?? v.default]))) : "geen signalen") };
  });
  await page.setViewportSize({ width: 1280, height: 900 }); await page.goto(url); await wacht(1500); let c = await kijk(), keer = 1;
  if (!c.banner) { await page.evaluate(() => { const h = location.hostname.split("."); for (const k of document.cookie.split(";")) for (const d of ["", ...h.map((_, i) => ";domain=." + h.slice(i).join("."))]) document.cookie = k.split("=")[0].trim() + "=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/" + d; try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} }); await page.reload(); await wacht(2000); c = await kijk(); keer = 2; }
  console.log("COOKIEBANNER", c.banner || "niet gezien, ook niet na wissen", "| keer " + keer, "\nCONSENT", c.consent);
  const s = await page.evaluate(async () => {
    const h = document.documentElement.innerHTML, u = {}, basis = location.hostname.split(".").slice(-2).join("."), eigen = location.hostname.split(".").slice(-2)[0];
    u.platform = [[/cdn\.shopify|myshopify/, "Shopify" + (window.Shopify ? "" : " (losse voorkant)")], [/woocommerce/i, "WooCommerce"], [/Magento_|\/mage\/|data-mage-init/, "Magento"], [/webshopapp|lightspeed/i, "Lightspeed"], [/shopware/i, "Shopware"], [/ccv-?shop/i, "CCV Shop"], [/demandware/i, "Salesforce"]].filter(([r]) => r.test(h)).map(x => x[1]).join(", ") || "onbekend";
    u.tags = [...new Set(h.match(/GTM-[A-Z0-9]{5,}|AW-\d{8,}|\bG-[A-Z0-9]{9,}/g) || [])].join(", ");
    const a = [...document.querySelectorAll("a[href]")].filter(e => /^http/.test(e.href)).map(e => ({ u: e.href.split("#")[0], t: (e.textContent || e.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim(), h: e.hostname, p: e.pathname }));
    u.landen = [...new Set([...[...document.querySelectorAll("link[hreflang]")].map(e => e.hreflang + " " + new URL(e.href).host), ...a.filter(x => x.h != location.hostname && x.h.split(".").slice(-2)[0] == eigen).map(x => x.h)])].slice(0, 25).join(", ");
    u.kanalen = [...new Set(a.filter(x => /bol\.com|amazon\.|zalando|kaufland|etsy/i.test(x.h) || /winkels|stores?\b|verkooppunt|dealers/i.test(x.t)).map(x => x.t.slice(0, 40) + " " + x.u))].slice(0, 6).join(" | ");
    const nav = [...document.querySelectorAll("header a[href],nav a[href]")].filter(e => e.hostname == location.hostname && e.pathname.length > 1).map(e => e.pathname); u.menu = [...new Set(nav)].slice(0, 60).join(" ");
    // Verzend-, retourpagina en FAQ worden volledig gelezen. Alleen pagina's waar de site naartoe linkt
    const kern = x => /verzend|bezorg|levering|retour|ruil|shipping|delivery|return|veelgesteld|faq/i.test(x.t + " " + x.p);
    const info = [...new Map(a.filter(x => /verzend|bezorg|lever|retour|shipping|delivery|return|voorwaarden|terms|veelgesteld|faq|klantenservice|over ons|about|contact/i.test(x.t + " " + x.p) && !/product|collection|blog/i.test(x.p) && x.h.endsWith(basis)).map(x => [x.u.split("?")[0], x])).values()].sort((a, b) => kern(b) - kern(a)).slice(0, 12);
    u.elders = info.filter(x => x.h != location.hostname).map(x => x.u).join(" ");
    const zin = /€|werkdag|gratis|retour|bedenktijd|verzendkosten|levertijd|voor \d{1,2}[.:]\d{2}|besteld|douane|invoer|b\.v\.|\bbv\b|kvk|k\.v\.k|btw|leverancier|magazijn/i; u.info = [];
    await Promise.all(info.filter(x => x.h == location.hostname).map(async x => { try { const r = await fetch(x.u); if (!r.ok) { u.info.push(x.p + ": status " + r.status); return; } const d = new DOMParser().parseFromString(await r.text(), "text/html"); d.querySelectorAll("script,style,noscript,header,nav,footer,svg").forEach(e => e.remove()); d.querySelectorAll("p,li,td,th,h1,h2,h3,h4,div,br").forEach(e => e.append("\n")); const l = [...new Set((d.body?.textContent || "").split(/\n|(?<=[.!?])\s/).map(z => z.replace(/\s+/g, " ").trim()).filter(z => z.length > 8 && (kern(x) || z.length < 350 && zin.test(z))))]; const t = l.join(" / "), max = kern(x) ? 7000 : 1500; u.info.push(x.p + ": " + (t.slice(0, max) || "geen tekst") + (t.length > max && kern(x) ? " [AFGEKAPT, lees de rest]" : "")); } catch (e) { u.info.push(x.p + ": " + e.message); } }));
    u.footer = [...new Set((document.querySelector("footer")?.innerText || "").split("\n").map(z => z.trim()).filter(z => /b\.?v\.?\b|kvk|btw|©/i.test(z)))].join(" / ").slice(0, 300);
    return u;
  });
  console.log("PLATFORM", s.platform, "| tags", s.tags, "\nBUITENLAND", s.landen || "geen", "\nKANALEN", s.kanalen || "geen", "\nFOOTER", s.footer || "-", "\nINFO OP EEN ANDER DOMEIN, lees met WebFetch:", s.elders || "geen", "\nMENU", s.menu, "\nINFOPAGINA'S\n" + s.info.join("\n"));
  const prod = /Shopify/.test(s.platform) ? await haalShopify(page) : null;
  if (prod) { vatAanbodSamen(prod); console.log("tijd", Date.now() - t0); return prod; }
  // Geen productlijst: laat zien hoe de gegevens op een categoriepagina staan
  const pad = s.menu.split(" ").filter(p => !/account|login|cart|winkel(wagen|mand)|blog|pages\/|contact|sale|service/i.test(p)).sort((a, b) => b.split("/").length - a.split("/").length)[0];
  if (pad) console.log("CATEGORIEPAGINA", pad, await page.evaluate(async pad => {
    const r = await fetch(pad); if (!r.ok) return "status " + r.status + ": niet verder proberen, beoordeel alleen de 4 producten"; const t = await r.text(), d = new DOMParser().parseFromString(t, "text/html"), uit = [];
    const loop = (o, p, n) => { if (!o || typeof o != "object" || n > 8) return; if (Array.isArray(o)) { if (o.length > 5 && o[0] && typeof o[0] == "object" && /price|prijs/i.test(JSON.stringify(o[0]))) uit.push("PAD " + p + " [" + o.length + "] " + JSON.stringify(o[0]).slice(0, 1500)); else o.slice(0, 2).forEach((x, i) => loop(x, p + "." + i, n + 1)); return; } for (const k in o) loop(o[k], p ? p + "." + k : k, n + 1); };
    const nx = d.getElementById("__NEXT_DATA__"); if (nx) try { loop(JSON.parse(nx.textContent), "", 0); } catch (e) {}
    if (!uit.length) { const l = productenUitHtml(d); uit.push("PAD html [" + l.length + "] " + JSON.stringify(l.slice(0, 2)) + " | volgende pagina: " + ([...d.querySelectorAll("a[href]")].map(a => a.getAttribute("href")).find(h => /[?&]\w+=2\b|\/page\/2/.test(h)) || "niet gevonden")); }
    let n = ""; try { const m = await (await fetch("/sitemap.xml")).text(); n = (m.match(/<loc>/g) || []).length + " regels in sitemap.xml: " + [...m.matchAll(/<loc>([^<]*product[^<]*)/gi)].slice(0, 5).map(x => x[1]).join(" "); } catch (e) {}
    return uit.slice(0, 3).join("\n") + "\n" + n;
    function productenUitHtml(d) { const M = new Map(); d.querySelectorAll("header,nav:not([class*=pag i]):not([aria-label*=pag i]),footer,script,style").forEach(e => e.remove()); for (const a of d.querySelectorAll("a[href]")) { let e = a; for (let i = 0; i < 5 && e.parentElement && !/€\s?\d|\d[.,]\d{2}\b/.test(e.textContent); i++) e = e.parentElement; const x = e.textContent.replace(/\s+/g, " ").trim(); if (x.length > 400 || !/€\s?\d|\d[.,]\d{2}\b/.test(x)) continue; const h = a.getAttribute("href"); if (!M.has(h)) M.set(h, { url: h, titel: (a.getAttribute("title") || a.textContent).replace(/\s+/g, " ").trim(), tekst: x }); } return [...M.values()]; }
  }, pad));
  console.log("Productlijst niet leesbaar. tijd", Date.now() - t0); return null;
};
// Zet items uit categoriepagina's in de vorm van haalShopify. Bij html komen de prijzen uit de tekst
var naarLijst = l => l.map(x => {
  const num = z => +String(z ?? "").replace(/[^\d.,]/g, "").replace(",", ".") || 0, kaal = z => String(z ?? "").replace(/^P/, "");
  const t = x.price == null && x.tekst ? (x.tekst.match(/€\s?\d+(?:[.,]\d{2})?|\d+[.,]\d{2}\b/g) || []).map(num) : [];
  const prijs = num(x.price ?? x.lowestPrice ?? x.prijs) || (t.length ? Math.min(...t) : 0), oud = num(x.compareAtPrice ?? x.compare_at_price ?? x.originalPrice ?? x.wasPrice) || (t.length ? Math.max(...t) : 0), maten = x.availableSizes || x.variants || x.sizes || [];
  const v = (maten.length ? maten : [x]).map(y => { const p = num(y.price) || prijs; return { id: maten.length ? kaal(y.id ?? y.variantId) : "", sku: y.sku || "", o: maten.length ? [y.size ?? y.title ?? y.option1].filter(z => z != null) : [], prijs: p, van: oud > p ? oud : 0, ok: !!(y.inStock ?? y.available ?? true) }; });
  return { id: kaal(x.id ?? x.productId ?? x.sku ?? x.url), titel: x.title || x.name || x.titel || "", url: x.url || (x.handle ? "/products/" + x.handle : ""), soort: x.type || x.productType || x.categorie || "", kleur: x.colour || x.color || "", opties: maten.length ? ["Size"] : [], v, tekst: String(x.description || x.tekst || "").replace(/<[^>]+>/g, " ").slice(0, 3000) };
});
// Leest categoriepagina's rustig na elkaar, twee tegelijk, en stopt meteen als de site weigert
var haalCategorieen = async (page, urls, pad, param = "page") => {
  const S = globalThis.cats ??= { q: urls.map(u => [u, 1]), l: new Map(), n: {} }, t0 = Date.now();
  while (S.q.length) {
    if (Date.now() - t0 > 33000) { console.log("NOG TE DOEN:", S.q.map(x => x.join(" vanaf pagina ")).join(", "), "- voer haalCategorieen opnieuw uit"); return null; }
    const [u, p] = S.q[0], r = await page.evaluate(async ([u, p, pad, param]) => { const een = async p => { const r = await fetch(u + (u.includes("?") ? "&" : "?") + param + "=" + p); if (!r.ok) return "STATUS " + r.status; const d = new DOMParser().parseFromString(await r.text(), "text/html"); if (pad == "html") { const M = new Map(); d.querySelectorAll("header,nav:not([class*=pag i]):not([aria-label*=pag i]),footer,script,style").forEach(e => e.remove()); for (const a of d.querySelectorAll("a[href]")) { let e = a; for (let i = 0; i < 5 && e.parentElement && !/€\s?\d|\d[.,]\d{2}\b/.test(e.textContent); i++) e = e.parentElement; const x = e.textContent.replace(/\s+/g, " ").trim(); if (x.length > 400 || !/€\s?\d|\d[.,]\d{2}\b/.test(x)) continue; const h = a.getAttribute("href"); if (!M.has(h)) M.set(h, { url: h, titel: (a.getAttribute("title") || a.textContent).replace(/\s+/g, " ").trim(), tekst: x }); } return [...M.values()]; } let o = JSON.parse(d.getElementById("__NEXT_DATA__").textContent); for (const k of pad.split(".")) o = o?.[k]; return o || []; }; return JSON.stringify(await Promise.all([een(p), een(p + 1)])).replace(/"id":(\d+)/g, '"id":"P$1"'); }, [u, p, pad, param]);
    let nieuw = 0; for (const l of JSON.parse(r)) { if (typeof l == "string") { console.log("GEWEIGERD,", l, "bij", u, "pagina", p, "- niet opnieuw proberen"); S.q = []; break; } for (const x of l) { const k = x.id || x.url || x.handle; if (!S.l.has(k)) { S.l.set(k, { ...x, categorie: u }); nieuw++; } } }
    if (!S.q.length) break; S.n[u] = (S.n[u] || 0) + nieuw; if (nieuw) S.q[0][1] = p + 2; else S.q.shift();
  }
  const uit = naarLijst([...S.l.values()]); console.log("UITGELEZEN", S.l.size, JSON.stringify(S.n), "| varianten", uit.reduce((n, p) => n + p.v.length, 0), "| zonder prijs", uit.filter(p => !p.v[0].prijs).length); return uit;
};
var vatAanbodSamen = prod => {
  const l = prod.filter(p => !/cadeau|gift|giftcard|kadobon|toeslag/i.test(p.titel + " " + p.url) && p.v.length && Math.max(...p.v.map(v => v.prijs)) > 0), set = l.filter(p => /\bset\b|bundel|bundle|pakket/i.test(p.titel)), los = l.filter(p => !set.includes(p)), gem = f => (los.reduce((n, p) => n + f(p.v[0]), 0) / (los.length || 1)).toFixed(2), s = {};
  for (const p of l) s[p.soort || "?"] = (s[p.soort || "?"] || 0) + 1;
  console.log("AANBOD", l.length, "producten, waarvan", set.length, "sets | gemiddelde prijs zonder korting €", gem(v => v.van || v.prijs), "| nu €", gem(v => v.prijs), "| afgeprijsd", l.filter(p => p.v.some(v => v.van)).length, "| met varianten", l.filter(p => p.v.length > 1).length, "\nSOORTEN", Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 25).map(x => x.join(" ")).join(", "));
};

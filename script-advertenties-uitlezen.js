// Meet Google, koppelt de advertenties aan de producten van de shop en beoordeelt de voorraad. Leest alleen, klikt nooit op een advertentie.
// Gebruik in de ingebouwde browser. Laad dit bestand één keer, daarna blijven de functies bestaan. Zie de technische bijlage voor de werkwijze.
//   var o = { shop: /NAAM/i, mc: ["MERCHANT CENTER-ID"], generiek: ["term 1", "term 2"], merk: ["MERK product"], los: "MERK", bedrijf: /MERK|JURIDISCHE NAAM/i, max: 24 };
//   await meetGoogle(tab.page, o);            herhalen tot er KLAAR staat. Resultaat in meting.d, betaler per tekstadvertentie in ta.betaler, alleen bij merknaamtermen. Nieuwe shop of start van fase 2: eerst meting = undefined, anders meldt het script meteen KLAAR zonder te meten
//   var prod = await haalShopify(tab.page);   op een pagina van de shop. Ander platform: maak zelf een lijst in dezelfde vorm. De omschrijving (maximaal 3.000 tekens) staat in prod[i].tekst. Toon alleen de teksten die je nodig hebt
//   var ads = koppelAdvertenties(meting.d, prod, s => o.shop.test(s.shop), 1);   laatste getal: het eerste nummer in de tabel
//   Zet vooraf o.drempel (gratis verzending vanaf), dan toont koppelAdvertenties de verzendtekst onder en boven de drempel
//   toonTermen(meting.d);   per zoekterm posities en adverteerders, bezoekersaantallen, logo en de teksten van de eigen Search ads
//   tabelAdvertenties(ads);  telShops(meting.d);   toont ook bij welke andere shops producten van het merk (o.los) staan, met de beste positie per shop
var meetGoogle = async (page, o) => {
  const t0 = Date.now(), wacht = async ms => { while (ms > 0) { await page.waitForTimeout(Math.min(ms, 1000)); ms -= 1000; } };
  const S = globalThis.meting ??= { d: [], q: [...o.generiek.map(t => [t, "generiek"]), ...(o.merk || []).map(t => [t, "merk"]), ...(o.los ? [[o.los, "los"]] : [])], ververst: false, start: 0, stop: false, adv: {} }; S.o = o;
  const eigen = s => o.mc?.includes(s.mc) || o.shop.test(s.shop), zelf = a => o.shop.test(a.domein) && (a.betaler === undefined || (o.bedrijf || o.shop).test(a.betaler));
  const klaar = t => { const r = S.d.filter(x => x.term == t); return r.some(x => x.sh.some(eigen)) && r.some(x => x.ta.some(zelf)); };
  await page.setViewportSize({ width: 1280, height: 900 }); // altijd desktop, ook na het productscript
  while (!S.stop) {
    if (!S.q.length) {
      if (!S.ververst) { S.ververst = true; S.q = [...new Map(S.d.map(x => [x.term, x.soort]))].filter(([t, s]) => s != "los" && !klaar(t)); if (o.los && !klaar(o.los)) S.q.push([o.los, "los"]); if (S.q.length) continue; }
      else if (o.los && !klaar(o.los) && S.d.filter(x => x.term == o.los).length < 4) { S.q.push([o.los, "los"]); continue; }
      console.log("KLAAR,", S.d.length, "zoekopdrachten"); return;
    }
    if (S.d.length >= (o.max || 24)) { console.log("MAXIMUM BEREIKT, niet geladen:", S.q.map(x => x[0]).join(", ")); return; }
    if (Date.now() - t0 > (S.q[0][1] == "generiek" ? 30000 : 18000)) { console.log("NOG TE DOEN:", S.q.map(x => x[0]).join(", "), "- voer meetGoogle opnieuw uit"); return; }
    const [term, soort] = S.q.shift();
    await wacht(3000 - (Date.now() - S.start)); S.start = Date.now();
    await page.goto("https://www.google.nl/search?hl=nl&gl=nl&q=" + encodeURIComponent(term).replace(/%20/g, "+"));
    if ((await page.url()).includes("/sorry")) { S.stop = true; console.log("GEBLOKKEERD bij", term); return; }
    if (await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(b => /Alles afwijzen/.test(b.innerText) && b.offsetHeight); b?.click(); return !!b; })) await wacht(2000);
    try { await page.waitForSelector("a[data-merchant-id][data-offer-id]", { state: "attached", timeout: 1500 }); } catch (e) {}
    const x = await page.evaluate(() => {
      const k = a => a.dataset.merchantId + "|" + a.dataset.offerId, sel = "a[data-merchant-id][data-offer-id]", al = new Set(), sh = [];
      // Topposities: het eerste Shopping-blok. Bovenaan alleen wat volledig in beeld staat, rechts het hele blok
      const alle = [...document.querySelectorAll(sel)], vak = e => e.getBoundingClientRect(), rechts = e => !!e.closest("#rhs") || vak(e).left > innerWidth * .6 && !e.closest("#center_col"), zicht = e => { const r = vak(e); if (!r.width) return false; let l = 0, re = document.documentElement.clientWidth; for (let p = e.parentElement; p && p != document.body; p = p.parentElement) if (getComputedStyle(p).overflowX != "visible") { const q = vak(p); l = Math.max(l, q.left); re = Math.min(re, q.right); } return r.left >= l - 2 && r.right <= re + 2; };
      const eerste = alle.find(e => vak(e).width && !e.closest("#rhs") && vak(e).top + scrollY < 700), boven = eerste && !rechts(eerste), top = new Set(alle.filter(e => boven ? !e.closest("#rhs") && zicht(e) && Math.abs(vak(e).top - vak(eerste).top) < 40 : vak(e).width && rechts(e)).map(k)), blok = !top.size ? "" : boven ? "boven" : "rechts";
      for (const a of alle) { if (al.has(k(a))) continue; al.add(k(a)); let b = a; while (b.parentElement && new Set([...b.parentElement.querySelectorAll(sel)].map(k)).size < 2) b = b.parentElement; sh.push({ top: top.has(k(a)), id: a.dataset.offerId, mc: a.dataset.merchantId, shop: (a.getAttribute("aria-label") || "").replace(/^.*(?:\bvan|\) bij) /, ""), r: b.innerText.split("\n").map(z => z.trim()).filter(Boolean) }); }
      const ta = [...document.querySelectorAll("[data-text-ad]")].map(e => ({ domein: e.querySelector("[data-dtld]")?.dataset.dtld || e.querySelector("cite")?.innerText || "?", kop: e.querySelector("[role=heading]")?.innerText || "", tekst: e.innerText.replace(/\s*\n\s*/g, " / "), logo: (i => !i ? "?" : i.tagName == "IMG" ? "logo" : /M324-111/.test(i.innerHTML) ? "wereldbol" : "?")(e.querySelector("img:not([alt^=Afbeelding]),svg")) }));
      sh.sort((a, b) => b.top - a.top).forEach((s, i) => s.pos = i + 1);
      return { sh, ta, blok, tijd: new Date().toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam" }) };
    });
    Object.assign(x, { term, soort }); S.d.push(x);
    if (soort != "generiek" && x.ta.length) {
      for (const b of await leesBetalers(page, wacht)) { Object.assign(x.ta[b.j], { betaler: b.naam, advId: b.id }); if (b.naam && b.id) S.adv[b.id] = b.naam; }
      for (const a of S.d.flatMap(y => y.ta)) if (a.betaler === "" && S.adv[a.advId]) a.betaler = S.adv[a.advId];
    }
    const mijn = x.ta.filter(a => o.shop.test(a.domein)), vreemd = mijn.filter(a => !zelf(a));
    console.log(term, "|", x.tijd, "| Shopping", x.sh.filter(eigen).map(s => s.pos).join(",") || "niet gezien", "van", x.sh.length, "| top", x.sh.filter(s => s.top).length, x.blok, "| Search", mijn.some(zelf) ? "ja" : "nee", vreemd.length ? "| LET OP, ANDERE BETALER OP HET DOMEIN: " + vreemd.map(a => (a.betaler || "niet gelezen") + " " + a.advId).join(", ") : "", "|", x.sh.slice(0, 3).map(s => (s.r.find(z => !/UITVERKOOP|KORTING|PRIJSDALING/i.test(z)) || "").slice(0, 45)).join(" // "));
  }
};
var leesBetalers = async (page, wacht) => {
  const uit = [], n = await page.evaluate(() => { const l = [...document.querySelectorAll("[data-text-ad]")]; return [...document.querySelectorAll('[aria-label="Waarom deze advertentie?"]')].filter(b => b.closest("[data-text-ad]")).map(b => { const j = l.indexOf(b.closest("[data-text-ad]")); b.setAttribute("data-wx", j); return j; }); });
  for (const j of n) {
    await page.evaluate(j => document.querySelector('[data-wx="' + j + '"]').click(), j);
    let r = ["", ""], open = 0;
    for (let i = 0; i < 9 && !r[0]; i++) {
      await wacht(700);
      r = await page.evaluate(klik => {
        const d = [...document.querySelectorAll("[role=dialog]")].filter(e => e.offsetHeight), t = d.map(e => e.innerText).join("\n"), naam = (t.match(/Betaald door\s+([^\n]+)/) || [])[1] || "";
        const id = d.flatMap(e => [...e.querySelectorAll('a[href*="adstransparency"]')]).map(a => (a.href.match(/AR\d+/) || [])[0]).filter(Boolean)[0] || "";
        const e = naam || !klik ? null : [...document.querySelectorAll("*")].filter(e => e.children.length < 4 && /^Over deze adverteerder/.test((e.innerText || "").trim()) && e.offsetHeight).pop();
        if (e) (e.closest("[role=button],button") || e).click();
        return [naam, id, !!e];
      }, open == 0 || open == 5);
      if (r[2] || open) open++;
    }
    uit.push({ j, naam: r[0], id: r[1] }); await page.keyboard.press("Escape"); await wacht(400);
  }
  return uit;
};
// Dossier in 1 ronde: startMeting zet alle termen klaar, ververs kiest na de eerste ronde de merkterm met categorie als er geen ads staan, de generieke termen zonder Shopping ads, en die met de shop in de topposities zonder eigen Search ad.
var startMeting = o => { globalThis.meting = { d: [], q: [...o.generiek.map(t => [t, "generiek"]), ...(o.merk || []).map(t => [t, "merk"]), ...(o.los ? [[o.los, "los"]] : [])], ververst: true, start: 0, stop: false, adv: {}, o }; };
var ververs = () => { const S = globalThis.meting, o = S.o, eigen = s => o.mc?.includes(s.mc) || o.shop.test(s.shop); if (S.q.length || S.tweede) { console.log("NIET VERVERST:", S.q.length ? "eerste ronde is nog niet klaar" : "is al gedaan"); return; } S.tweede = true; S.q = S.d.filter(x => x.soort == "merk" && !x.sh.length && !x.ta.length || x.soort == "generiek" && (!x.sh.length || x.sh.some(s => s.top && eigen(s)) && !x.ta.some(a => o.shop.test(a.domein)))).map(x => [x.term, x.soort]); console.log("VERVERSEN:", S.q.map(x => x[0]).join(", ") || "niets"); };
var haalShopify = async page => {
  const uit = [];
  for (let p = 1; p <= 40; p++) {
    const r = await page.evaluate(async p => { const a = await fetch("/products.json?limit=250&page=" + p); if (!a.ok) return "FOUT " + a.status; return JSON.stringify((await a.json()).products.map(x => ["P" + x.id, x.title, x.handle, x.product_type, (x.options || []).map(y => y.name), x.variants.map(y => ["V" + y.id, "S" + (y.sku || ""), [y.option1, y.option2, y.option3].filter(z => z != null), "E" + y.price, "E" + (y.compare_at_price || 0), y.available ? 1 : 0]), (x.body_html || "").replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, 3000)])); }, p);
    if (r.startsWith("FOUT")) { console.log("Productlijst niet leesbaar,", r); return null; }
    const l = JSON.parse(r);
    for (const x of l) uit.push({ id: x[0].slice(1), titel: x[1], url: "/products/" + x[2], soort: x[3], opties: x[4], v: x[5].map(y => ({ id: y[0].slice(1), sku: y[1].slice(1), o: y[2], prijs: +y[3].slice(1), van: +y[4].slice(1) > +y[3].slice(1) ? +y[4].slice(1) : 0, ok: !!y[5] })), tekst: x[6] });
    if (l.length < 250) break;
  }
  console.log("Producten:", uit.length, "| varianten:", uit.reduce((n, p) => n + p.v.length, 0)); return uit;
};
// Regel uit stap 5 van fase 1. Met kleur en maat in één product telt alleen de maatboog van de geadverteerde kleur.
var beoordeelVoorraad = (p, v) => {
  const m = p.opties.findIndex(n => /maat|size|gr(ö|o)(ß|ss)e|taille|lengte/i.test(n)); let l = p.v;
  if (m >= 0 && v) l = l.filter(y => y.o.every((z, i) => i == m || z == v.o[i]));
  if (l.length < 3) return null; const op = l.filter(y => !y.ok).length, uit = { n: l.length, op, slecht: op > l.length / 2, tekst: op + " van " + l.length + " niet leverbaar" };
  if (m >= 0) { const L = ["xxxs", "xxs", "xs", "s", "m", "l", "xl", "xxl", "2xl", "xxxl", "3xl", "4xl", "5xl"], g = y => { const z = String(y.o[m]).toLowerCase().trim(); return L.includes(z) ? L.indexOf(z) : parseFloat(((z.match(/\d+([.,]\d+)?/) || [])[0] || "x").replace(",", ".")); }; if (l.every(y => !isNaN(g(y)))) l = [...l].sort((a, b) => g(a) - g(b)); const n = l.length; let k = n < 4 ? 1 : n % 2 ? 3 : 2; if (n > 9) { k = Math.round(n / 3); if ((n - k) % 2) k++; } const pop = l.slice((n - k) / 2, (n + k) / 2), po = pop.filter(y => !y.ok).length; Object.assign(uit, { pop: k, popOp: po, slecht: uit.slecht || po > k / 2, tekst: op + " van " + n + " maten niet leverbaar, waarvan " + po + " van " + k + " populaire (" + pop.map(y => y.o[m]).join(", ") + ")" }); }
  return uit;
};
var koppelAdvertenties = (d, prod, eigen, vanaf = 1) => {
  const V = new Map(); for (const p of prod || []) for (const v of p.v) { V.set(v.id, [p, v]); if (v.sku) V.set("sku:" + v.sku.toLowerCase(), [p, v]); } for (const p of prod || []) if (!V.has(p.id)) V.set(p.id, [p, p.v[0]]);
  const zoek = id => V.get(id) || V.get(id.split(/[_-]/).pop()) || V.get("sku:" + id.toLowerCase()), euro = z => +z.replace(/[^\d,]/g, "").replace(",", "."), A = new Map();
  for (const x of d) for (const s of x.sh) { if (!eigen(s)) continue; const af = /redacted/.test(s.id), pr = s.r.filter(z => /^€\s?[\d.,]+$/.test(z)).map(euro), was = s.r.some(z => /^was\s€/i.test(z)), titel = s.r.find(z => !/^(UITVERKOOP|KORTING|PRIJSDALING|NIEUW|.*%.*KORTING.*|(was\s)?€.*)$/i.test(z)) || "", k = af ? titel + "|" + pr : s.id; const a = A.get(k) || { id: af ? "afgeschermd" : s.id, mc: s.mc, titel, prijs: pr[0], van: pr[1] || 0, waar: [], top: 99, retour: false }; a.regels = [...(a.regels || []), ...s.r]; a.waar.push(x.term + " " + x.tijd.replace(/:\d\d$/, "") + " (" + s.pos + ")"); if (x.soort == "generiek") { a.top = Math.min(a.top, s.pos); a.tp ||= s.top; } const T = s.r.join(" / "); a.retour ||= /retour/i.test(T); a.verzend ||= (T.match(/(\+?€\s?[\d.,]+ verzend\w*|Gratis)(?= \/|$)/i) || [""])[0]; a.reviews ||= (s.r.find(z => /^\([\d.]+\)$/.test(z)) || "").slice(1, -1); a.van ||= pr[1] || 0; a.was ||= was; a.score ||= (T.match(/Winkelscore:? ?[\d.,]+\/5/) || [""])[0]; a.css ||= (s.r.at(-1).match(/^Van (.+)/) || [])[1] || "?"; if (!af && zoek(s.id)) [a.p, a.v] = zoek(s.id); A.set(k, a); }
  const l = [...A.values()], g = l.filter(a => a.p), T = (f, u) => l.filter(f).length + " van " + (u || l.length); l.forEach((a, i) => { a.nr = vanaf + i; a.vr = a.p && beoordeelVoorraad(a.p, a.v); });
  const W = g.filter(a => a.vr), S = W.filter(a => a.vr.slecht), af = g.filter(a => a.v.van);
  console.log("ADVERTENTIES", l.length, "| gekoppeld", g.length, "| afgeschermd", l.filter(a => a.id == "afgeschermd").length, "| CSS", JSON.stringify(l.reduce((o, a) => (o[a.css] = (o[a.css] || 0) + 1, o), {})), "\nVerzendkosten", T(a => a.verzend), "| retour", T(a => a.retour), "| winkelscore", T(a => a.score), "| productreviews", T(a => a.reviews), "| van-prijs", af.filter(a => a.van).length + " van " + af.length, "op de site afgeprijsd, alleen \"was\"", af.filter(a => !a.van && a.was).length + "\nPrijs gelijk", g.filter(a => Math.abs(a.prijs - a.v.prijs) < .011).length + " van " + g.length, "| geadverteerde variant niet leverbaar", g.filter(a => !a.v.ok).length + " van " + g.length, "| eerste variant", g.filter(a => a.p.v.length > 1 && a.p.v[0] == a.v).length + " van " + g.filter(a => a.p.v.length > 1).length);
  const tel = (m, f) => Object.entries(m.reduce((u, a) => { for (const z of new Set([f(a)].flat())) if (z) u[z] = (u[z] || 0) + 1; return u; }, {})).map(x => x[0] + " (" + x[1] + ")").join(" | ") || "geen", dr = globalThis.meting?.o?.drempel;
  console.log("MERCHANT CENTER", tel(l, a => a.mc), "\nVERZENDTEKST", dr ? "onder € " + dr + ": " + tel(l.filter(a => a.prijs < dr), a => a.verzend || "ontbreekt") + " || vanaf € " + dr + ": " + tel(l.filter(a => a.prijs >= dr), a => a.verzend || "ontbreekt") : tel(l, a => a.verzend || "ontbreekt"), "\nRETOURTEKST", tel(l, a => a.regels.filter(z => /retour/i.test(z))), "\nACTIES", tel(l, a => a.regels.filter(z => /korting|\bcode\b|\bactie|prijsdaling|uitverkoop|\bsale\b|cadeau|\d ?%|bestelling|bespaar|^koop \d/i.test(z) && !/verzend|retour/i.test(z)).map(z => /bestelling/i.test(z) && a.prijs ? z.replace(/€\s?[\d.,]+/, b => Math.round(100 - 100 * euro(b) / a.prijs) + "% lager") : z)));
  console.log("ONGEZONDE VOORRAAD", S.length, "van", W.length, "| in de topposities:", S.filter(a => a.tp).length, "| alle populaire maten op:", W.filter(a => a.vr.pop && a.vr.popOp == a.vr.pop).length); for (const a of [...S].sort((a, b) => a.top - b.top).slice(0, 12)) console.log(" ", a.top, "|", a.p.titel, "|", a.vr.tekst);
  console.log("AFWIJKINGEN\n" + g.filter(a => Math.abs(a.prijs - a.v.prijs) >= .011 || a.v.van && !a.van || !a.v.ok).map(a => a.nr + " " + a.p.titel + ": " + [Math.abs(a.prijs - a.v.prijs) >= .011 && "prijs " + a.prijs + ", site " + a.v.prijs, a.v.van && !a.van && (a.was ? "alleen \"was\", geen van-prijs" : "van-prijs ontbreekt"), !a.v.ok && "variant " + a.v.o.join("/") + " uitverkocht"].filter(Boolean).join(", ")).join("\n"));
  return l;
};
var tabelAdvertenties = l => console.log("| Nr. | Feed-ID | Titel | Prijs | Van-prijs | Zoekterm, tijd en positie | Product op de site | Categorie |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n" + l.map(a => "| " + [a.nr, a.id, a.titel, a.prijs, a.van || "-", a.waar.join("; "), a.p ? a.p.titel + ", " + a.v.o.join("/") : "niet gekoppeld", a.p?.soort || "?"].map(z => String(z).replace(/\|/g, "\\|")).join(" | ") + " |").join("\n"));
var telShops = d => { const g = d.filter(x => x.soort == "generiek"), n = new Set(g.map(x => x.term)).size, A = {}, B = {}; for (const x of g) { for (const s of x.sh.filter(s => s.top)) { const y = A[s.shop] ??= { t: new Set(), c: new Set() }; y.t.add(x.term); y.c.add(s.r.at(-1).replace(/^Van /, "")); } for (const a of x.ta) (B[a.domein] ??= new Set()).add(x.term); } console.log("TOPPOSITIES (van", n + " termen):", Object.entries(A).sort((a, b) => b[1].t.size - a[1].t.size).slice(0, 8).map(([s, y]) => s + " " + y.t.size + " (" + [...y.c].join("/") + ")").join(", "), "\nSEARCH:", Object.entries(B).sort((a, b) => b[1].size - a[1].size).slice(0, 8).map(([s, y]) => s + " " + y.size).join(", ")); telMerk(g, n); };
// Per zoekterm de positie, de eigen Search ad en andere adverteerders. Daarna bezoekersaantallen, logo en de teksten van de eigen Search ads
var toonTermen = d => {
  const o = globalThis.meting.o, eigen = s => o.mc?.includes(s.mc) || o.shop.test(s.shop), zelf = a => o.shop.test(a.domein) && (!a.betaler || (o.bedrijf || o.shop).test(a.betaler)), keer = l => new Set(l).size == 1 ? l[0] : l.join(" / "), B = new Map(), L = {}, K = new Map();
  for (const t of new Set(d.map(x => x.term))) { const r = d.filter(x => x.term == t); console.log(t, "| Shopping", keer(r.map(x => { const e = x.sh.find(eigen); return !x.sh.length ? "geen ads" : !e ? "nee" : e.pos + (e.top ? "" : " (niet in top)"); })), "| blok", [...new Set(r.map(x => x.sh.filter(s => s.top).length + " " + (x.blok || "")))].join(" / "), "| Search", keer(r.map(x => !x.ta.length ? "geen ads" : x.ta.some(zelf) ? "ja" + (x.ta.filter(zelf).every(a => a.betaler === "") ? " (betaler niet gelezen)" : "") : "nee")), "| andere", [...new Set(r.flatMap(x => x.ta.filter(a => !o.shop.test(a.domein)).map(a => a.domein)))].slice(0, 3).join(", ") || "geen"); }
  for (const x of d) for (const a of x.ta) { const b = a.tekst.match(/(meer dan )?[\d.,]+\+?( miljoen| mln\.?)?\+? bezoeken/i); if (b) B.set(a.domein, b[0]); if (zelf(a)) { L[a.logo] = (L[a.logo] || 0) + 1; const k = "KOP: " + (a.kop || "niet gelezen") + " || HELE AD: " + a.tekst.slice(0, 1500); if (!K.has(k)) K.set(k, []); K.get(k).push(x.term); } }
  console.log("MEERDERE EIGEN PRODUCTEN IN DE TOPPOSITIES:", new Set(d.filter(x => x.soort == "generiek" && x.sh.filter(s => s.top && eigen(s)).length > 1).map(x => x.term)).size, "generieke termen\nBEZOEKERS", [...B].map(x => x.join(": ")).join(" | ") || "niet gezien", "\nLOGO EIGEN SEARCH ADS", JSON.stringify(L), "\nTEKSTEN EIGEN SEARCH ADS\n" + [...K].map(([k, t]) => [...new Set(t)].join(", ") + ": " + k).join("\n"));
};
var telMerk = (g, n) => {
  const o = globalThis.meting?.o; if (!o?.los) return;
  const eigen = s => o.mc?.includes(s.mc) || o.shop.test(s.shop), merk = new RegExp("(^|[^\\p{L}\\p{N}])" + o.los.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^\\p{L}\\p{N}])", "iu"), M = new Map(), zelf = new Set(g.filter(x => x.sh.some(s => s.top && eigen(s))).map(x => x.term));
  for (const x of g) for (const s of x.sh) { if (eigen(s) || !merk.test(s.r.join(" "))) continue; const y = M.get(x.term) || M.set(x.term, new Map()).get(x.term); if (!y.has(s.shop) || y.get(s.shop).pos > s.pos) y.set(s.shop, { pos: s.pos, top: s.top, prijs: s.r.find(z => /^€\s?[\d.,]+$/.test(z)) || "?" }); }
  console.log("MERK BIJ ANDERE SHOPS:", M.size, "van", n, "termen, op", [...M].filter(([t, y]) => !zelf.has(t) && [...y.values()].some(z => z.top)).length, "daarvan staat een ander in de topposities en de shop niet" + [...M].map(([t, y]) => "\n  " + t + (zelf.has(t) ? "" : " (shop niet in top)") + ": " + [...y].map(([s, z]) => s + " op " + z.pos + (z.top ? " (top)" : "") + ", " + z.prijs).join("; ")).join(""));
};
// Telt de titelgebreken. g = { 1: [advertentienummers], 2: [...] } volgens de instructie. Markeert gelijke titelopbouw met andere nummers
var telTitels = (ads, g) => {
  const per = ads.map(a => ({ nr: a.nr, titel: a.titel, g: Object.keys(g).filter(k => g[k].includes(a.nr)) })), n = per.length, pct = x => x + " van " + n + " (" + Math.round(100 * x / (n || 1)) + "%)";
  console.log("2 OF MEER GEBREKEN", pct(per.filter(p => p.g.length > 1).length), "| minstens 1", pct(per.filter(p => p.g.length).length));
  console.log("PER GEBREK", Object.keys(g).map(k => k + ": " + per.filter(p => p.g.includes(k)).length).join(" | "), "\nPER TITEL", [...new Set(per.map(p => p.g.length))].sort((a, b) => b - a).map(c => c + " gebreken: " + pct(per.filter(p => p.g.length == c).length) + ", bv. " + per.find(p => p.g.length == c).titel).join(" | "));
  const groep = {}; for (const p of per) (groep[p.titel.split("|")[0].trim().toLowerCase()] ||= []).push(p);
  for (const [k, l] of Object.entries(groep)) if (new Set(l.map(p => p.g.join())).size > 1) console.log("LOOP NA, zelfde opbouw \"" + k + "\":", l.map(p => p.nr + " [" + p.g.join() + "]").join(", "));
};

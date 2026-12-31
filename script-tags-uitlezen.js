// Leest de Google Ads- en GA4-tags uit een openbare Tag Manager-container. Leest alleen, vuurt niets af.
// Gebruik in de ingebouwde browser, op een pagina van de shop: await leesTags(tab.page, "GTM-XXXX");
var leesTags = async (page, id) => {
  const [src, host] = await page.evaluate(async id => [await (await fetch("https://www.googletagmanager.com/gtm.js?id=" + id)).text(), location.host], id);
  let i = src.indexOf("{", src.indexOf('"resource"')), d = 0, q = false, e = false, j = i;
  for (; j < src.length; j++) { const c = src[j]; if (q) { if (e) e = false; else if (c == "\\") e = true; else if (c == '"') q = false; } else if (c == '"') q = true; else if (c == "{") d++; else if (c == "}" && !--d) break; }
  const R = JSON.parse(src.slice(i, j + 1));
  const W = (x, n = 0) => {
    if (!Array.isArray(x)) return x;
    if (x[0] == "template") return x.slice(1).map(y => W(y, n)).join("");
    if (x[0] == "list") return x.slice(1).map(y => W(y, n)).join("; ");
    if (x[0] == "map") { const o = {}; for (let k = 1; k < x.length; k += 2) o[x[k]] = W(x[k + 1], n); return o.key !== undefined ? o.key + "=" + o.value : (o.parameter || o.name) + "=" + (o.parameterValue || o.value); }
    if (x[0] != "macro" || n > 2) return String(x);
    const m = R.macros[x[1]];
    if (m.function == "__c") return W(m.vtp_value, n + 1);
    if (m.vtp_map) { const r = m.vtp_map.slice(1).find(a => { try { return new RegExp("^(" + a[2] + ")$", "i").test(host); } catch (z) { return false; } }); return r ? W(r[4], n + 1) : "standaard:" + W(m.vtp_defaultValue, n + 1); }
    if (m.vtp_javascript) { const s = String(W(m.vtp_javascript, n + 1)); return "js(" + (s.match(/\b(item_id|id|item_variant|quantity|\w*variant_id):[^,}]+/g) || [s.slice(0, 80)]).join(", ") + ")"; }
    return "{" + (m.vtp_name || m.function) + "}";
  };
  const trig = n => R.rules.filter(r => r.some(c => c[0] == "add" && c.includes(n))).map(r => r.filter(c => c[0] == "if").flatMap(c => c.slice(1)).map(p => W(R.predicates[p].arg0) + "~" + W(R.predicates[p].arg1)).join(" & ").slice(0, 160)).join(" OF ");
  console.log("SERVER", [...new Set([...src.matchAll(/(server_container_url|transport_url)[^{}\[\]]{0,160}/g)].map(m => m[0]))].join(" ; ") || "geen eigen tagserver ingesteld");
  R.tags.forEach((t, n) => {
    const f = t.function, ev = String(W(t.vtp_eventName));
    if (f == "__awct") console.log("CONVERSIE", W(t.vtp_conversionId) + "/" + W(t.vtp_conversionLabel), "| waarde", W(t.vtp_conversionValue), W(t.vtp_currencyCode), "| producten", t.vtp_enableProductReporting, W(t.vtp_items) || "", "| new customer", t.vtp_enableNewCustomerReporting, "| enhanced", t.vtp_enableEnhancedConversion, "| bij", trig(n));
    if (f == "__sp") console.log("REMARKETING", W(t.vtp_conversionId), "| event", W(t.vtp_eventName) || "", "| items", W(t.vtp_eventItems) || "", String(W(t.vtp_customParams) || "").slice(0, 200), "| bij", trig(n));
    if (f == "__gaawe" && /view_item|add_to_cart|begin_checkout|purchase|\{/.test(ev)) console.log("GA4", ev, "| ecommerce", t.vtp_sendEcommerceData, t.vtp_getEcommerceDataFrom || "", String(W(t.vtp_eventSettingsTable) || "").slice(0, 260), "| bij", trig(n));
  });
};

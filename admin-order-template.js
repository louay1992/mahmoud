(function (root) {
  "use strict";

  const withoutDirectionMarks = value => String(value ?? "").replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, "");
  const digits = value => withoutDirectionMarks(value).normalize("NFKC")
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x6f0));
  const exactKey = value => digits(value).replace(/[\u0640\u064b-\u065f\u0670]/gu, "")
    .replace(/\s+/gu, " ").trim().toLowerCase();
  const key = value => exactKey(value).replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  const aliases = new Map(Object.entries({
    kind: ["نوع الطلب", "طريقة التوصيل", "طريقة تنفيذ الطلب"],
    name: ["اسم الزبون", "اسم العميل", "الاسم", "الزبون", "اسم"],
    phone: ["رقم موبايل الزبون", "رقم موبايل العميل", "موبايل الزبون", "هاتف الزبون", "رقم هاتف الزبون", "الهاتف", "الموبايل", "رقم الموبايل", "رقم الهاتف", "الرقم", "رقم", "موبايل", "هاتف"],
    governorate: ["محافظة الزبون", "محافظة العميل", "المحافظة", "محافظة"],
    area: ["منطقة الزبون", "منطقة العميل", "المنطقة", "منطقة"],
    address: ["عنوان الزبون", "عنوان العميل", "عنوان التوصيل", "العنوان", "عنوان"],
    map: ["رابط الخريطة", "الموقع", "رابط الموقع", "الخريطة", "لوكيشن"],
    note: ["ملاحظة الطلب", "ملاحظات الطلب", "ملاحظة", "ملاحظات"],
    marketer: ["اسم المسوقة", "اسم المسوق", "المسوقة", "المسوق", "مسوقة", "مسوق"],
    products: ["المنتجات", "الطلب", "الطلبية"],
    routing: ["الكابتن", "كابتن", "المندوب", "شركة الشحن"],
  }).flatMap(([field, labels]) => labels.map(label => [key(label), field])));

  const ordinals = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"].map(key);
  const itemLabels = [
    ["price", /^(?:سعر (?:بيع )?(?:القطعه|للقطعه|المنتج)|سعر البيع|السعر|سعر)(?: (.+))?$/u],
    ["qty", /^(?:الكميه|كميه المنتج|كميه|عدد القطع|العدد)(?: (.+))?$/u],
    ["name", /^المنتج(?: (.+))?$/u],
  ];
  const itemFieldPrefix = /^(?:المنتج|سعر|السعر|الكميه|كميه|عدد القطع|العدد)(?:\s|$)/u;

  function itemLabel(label) {
    for (const [field, pattern] of itemLabels) {
      const match = label.match(pattern);
      if (!match) continue;
      if (!match[1]) return {field, number: null};
      const number = /^\d+$/.test(match[1]) ? Number(match[1]) : ordinals.indexOf(match[1]) + 1;
      if (Number.isSafeInteger(number) && number > 0) return {field, number};
    }
    return null;
  }

  function template({kind = "", marketer = true} = {}) {
    const lines = [
      ...(kind ? ["نوع الطلب: " + (kind === "shipping" ? "شحن" : "توصيل")] : []),
      "اسم الزبون: ", "رقم موبايل الزبون: ", "محافظة الزبون: ", "منطقة الزبون: ", "عنوان الزبون: ",
      "رابط الخريطة: ", "ملاحظة الطلب: ", ...(marketer ? ["اسم المسوّقة: "] : []),
    ];
    for (let index = 1; index <= 3; index++) {
      lines.push("", "المنتج " + index + ": ", "الكمية " + index + ": ", "سعر بيع القطعة " + index + ": ");
    }
    return lines.join("\n");
  }

  function compactItem(line) {
    const value = digits(line).replace(/^(?:[•▪●·]\s*|\d+[.)]\s*)/u, "").trim();
    const match = value.match(/^(.+?)\s*[×✕]\s*([^=:@]*?)(?:\s*[=:@]\s*(.*))?$/u)
      || value.match(/^(.+?)\s*[xX*–-]\s*([+-]?\d+(?:[.٫]\d+)?)\s*[=:@]\s*(.*)$/u)
      || value.match(/^(.+?)\s+[-–]\s+(\d+)(?:\s*[=:@]\s*(.*))?$/u);
    const name = (match ? match[1].trim() : value).replace(/^\*+(.+?)\*+$/u, "$1");
    return match ? {name, qty: match[2].trim(), price: match[3]?.trim()} : {name};
  }

  function parse(text) {
    const fields = {}, items = [], issues = [];
    const numbered = new Map();
    let mode = "", current = null;
    const startItem = number => {
      const item = {number};
      items.push(item);
      if (number !== null) numbered.set(number, item);
      return item;
    };
    function capture(target, field, value, lineNumber) {
      if (value && target[field] && target[field] !== value) issues.push("قيمة مكرّرة ومختلفة في السطر " + lineNumber + ".");
      else if (value) target[field] = value;
    }

    withoutDirectionMarks(text).split(/\r\n?|\n/u).forEach((raw, index) => {
      const line = raw.trim().replace(/^(?:>\s*)+/u, "")
        .replace(/^(?:[-•▪●·]\s+|\d+[.)]\s+)/u, "").trim();
      if (!line) return;
      const parts = line.match(/^([^:：]{1,64})[:：]\s*(.*)$/u);
      const label = parts ? key(parts[1].replace(/\*/g, "")) : "";
      const value = parts?.[2].replace(/^\*+|\*+$/g, "").trim() || "";
      const field = aliases.get(label);
      const numberedLabel = itemLabel(label);

      if (field) {
        mode = field;
        current = null;
        if (field === "products" && value) Object.assign(current = startItem(null), compactItem(value));
        else if (field !== "products" && field !== "routing") capture(fields, field, value, index + 1);
      } else if (numberedLabel) {
        const {field: itemField, number} = numberedLabel;
        if (number !== null) current = numbered.get(number) || startItem(number);
        else if (itemField === "name") current = startItem(null);
        if (current) {
          if (number === null && itemField === "name") Object.assign(current, compactItem(value));
          else capture(current, itemField, value, index + 1);
        } else if (value) issues.push("اربط الكمية أو السعر بمنتج في السطر " + (index + 1) + ".");
        mode = "item";
      } else if (itemFieldPrefix.test(label)) {
        issues.push("راجع اسم حقل المنتج أو رقمه في السطر " + (index + 1) + ".");
      } else if (mode === "address" || mode === "note") {
        fields[mode] = [fields[mode], line].filter(Boolean).join(mode === "note" ? "\n" : " ");
      } else if (validLink(line)) {
        capture(fields, "map", line, index + 1);
      } else if (mode === "products") {
        Object.assign(current = startItem(null), compactItem(line));
      } else {
        issues.push("تعذّر قراءة السطر " + (index + 1) + ". راجع أسماء الحقول في الكليشة.");
      }
    });
    return {fields, items: items.filter(item => item.name || item.qty || item.price), issues};
  }

  function validLink(value) {
    if (!/^https?:\/\/\S+$/iu.test(value)) return false;
    try { return Boolean(new URL(value).hostname); } catch (_) { return false; }
  }

  function phone(value) {
    const cleaned = digits(value).replace(/[\s().\-–]/gu, "");
    const international = cleaned.startsWith("00") ? "+" + cleaned.slice(2) : cleaned;
    return /^(?:\+[1-9]\d{6,14}|\d{7,15})$/u.test(international) ? international : null;
  }

  function quantity(value) {
    const text = digits(value).trim();
    const result = Number(text);
    return /^\d+$/u.test(text) && result > 0 && result <= 2147483647 ? result : null;
  }

  const currencyKey = value => key(value).replace(/[\s.]/g, "");
  const syrianCurrency = new Set(["ل.س", "ليرة سورية", "ليرة", "SYP"].map(currencyKey));

  function price(value, currency = "ل.س") {
    const text = digits(value).trim().replace(/[٬،]/gu, ",").replace(/٫/gu, ".");
    const match = text.match(/^(\d(?:[\d., ]*\d)?)(.*)$/u);
    if (!match) return null;
    const suffix = currencyKey(match[2]), configured = currencyKey(currency);
    if (match[2].trim() && (!suffix || (suffix !== configured && !(syrianCurrency.has(configured) && syrianCurrency.has(suffix))))) return null;
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+)(?:\.\d{1,2})?$/u.test(match[1])) return null;
    const amount = Number(match[1].replace(/[, ]/g, ""));
    return amount <= 9999999999.99 ? amount : null;
  }

  function kind(value) {
    const label = key(value);
    if (!label) return "";
    if (["توصيل", "طلب توصيل", "توصيل بكابتن", "delivery"].includes(label)) return "delivery";
    if (["شحن", "طلب شحن", "شحن بشركه", "shipping"].includes(label)) return "shipping";
    return null;
  }

  function editDistance(a, b) {
    let beforePrevious = [], previous = Array.from({length: b.length + 1}, (_, index) => index);
    for (let i = 1; i <= a.length; i++) {
      const current = [i];
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          current[j] = Math.min(current[j], beforePrevious[j - 2] + 1);
        }
      }
      beforePrevious = previous;
      previous = current;
    }
    return previous[b.length];
  }

  function matchName(value, entries) {
    const exact = exactKey(value);
    const matches = exact ? entries.filter(entry => exactKey(entry.name) === exact) : [];
    if (matches.length === 1) return {match: matches[0], suggestions: []};
    if (matches.length > 1) return {match: null, suggestions: matches.slice(0, 4)};
    const query = key(value);
    if (query.length < 2 || query.length > 120) return {match: null, suggestions: []};
    const ranked = [];
    for (const entry of entries) {
      const name = key(entry.name);
      const length = Math.max(name.length, query.length);
      if (!name || length > 120) continue;
      const limit = Math.min(4, Math.max(1, Math.floor(length / 4)));
      if (Math.abs(name.length - query.length) <= limit) {
        const distance = editDistance(query, name);
        if (distance <= limit) {
          ranked.push({entry, score: distance / length});
          continue;
        }
      }
      if (query.length >= 3 && name.includes(query)) ranked.push({entry, score: 1 - query.length / length});
    }
    ranked.sort((a, b) => a.score - b.score || a.entry.name.localeCompare(b.entry.name, "ar"));
    return {match: null, suggestions: ranked.slice(0, 4).map(result => result.entry)};
  }

  root.AdminOrderTemplate = {template, parse, quantity, price, phone, kind, matchName, validLink, key};
})(globalThis);

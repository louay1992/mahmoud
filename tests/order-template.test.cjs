const assert = require("node:assert/strict");
const {test, before} = require("node:test");

let order;
before(async () => {
  await import("../admin-order-template.js");
  order = globalThis.AdminOrderTemplate;
});

test("a copied template can be pasted with unused product slots left blank", () => {
  const message = order.template({kind: "shipping", marketer: true})
    .replace("اسم الزبون: ", "اسم الزبون: هدى أحمد")
    .replace("المنتج 1: ", "المنتج 1: سيروم")
    .replace("سعر بيع القطعة 1: ", "سعر بيع القطعة 1: ٥٠٬٠٠٠ ل.س");
  const result = order.parse(message);
  assert.deepEqual(result.issues, []);
  assert.equal(order.kind(result.fields.kind), "shipping");
  assert.equal(result.fields.name, "هدى أحمد");
  assert.equal(result.fields.area, undefined);
  assert.deepEqual(result.items, [{number: 1, name: "سيروم", price: "٥٠٬٠٠٠ ل.س"}]);
  assert.equal(order.price(result.items[0].price), 50000);
  assert.doesNotMatch(order.template({marketer: false}), /المسوّقة|نوع الطلب/);
});

test("the optional area is read separately from the governorate and address", () => {
  const updated = order.template().replace("منطقة الزبون: ", "منطقة الزبون: جمرايا");
  assert.equal(order.parse(updated).fields.area, "جمرايا");
  const result = order.parse("المحافظة: ريف دمشق\nمنطقة العميل: جَمرايا\nعنوان الزبون: جانب المدرسة\nالشارع: الأول");
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.fields, {governorate: "ريف دمشق", area: "جَمرايا", address: "جانب المدرسة الشارع: الأول"});
});

test("Arabic ordinals, localized numbers and indexed prices stay attached to their product", () => {
  const result = order.parse([
    "> *اسم الزبون:* هدى أحمد",
    "رقم موبايل الزبون： ٠٠٩٦٣ (٩٤٤) ١٢٣-٤٥٦",
    "محافظة الزبون: محافظة ريف دمشق",
    "عنوان الزبون: جمرايا",
    "الشارع: الأول",
    "ملاحظة الطلب: بعد الظهر",
    "اتصال قبل الوصول",
    "اسم المسوقة: سارة حمد",
    "المنتج الاول: سيروم",
    "المنتج الثاني: كريم",
    "سعر المنتج الثاني: ۷۰٬۰۰۰",
    "الكمية ١: ۲",
    "سعر المنتج الأول: ۳۰٬۰۰۰٫٥",
    "المنتج ٤: مرطب",
    "سعر بيع القطعة 4: 90000",
    "الكابتن: من رسالة قديمة",
  ].join("\r\n"));
  assert.deepEqual(result.issues, []);
  assert.equal(order.phone(result.fields.phone), "+963944123456");
  assert.equal(result.fields.governorate, "محافظة ريف دمشق");
  assert.equal(result.fields.address, "جمرايا الشارع: الأول");
  assert.equal(result.fields.note, "بعد الظهر\nاتصال قبل الوصول");
  assert.equal(result.fields.marketer, "سارة حمد");
  assert.deepEqual(result.items.map(item => [item.number, item.name, order.quantity(item.qty), order.price(item.price)]), [
    [1, "سيروم", 2, 30000.5], [2, "كريم", null, 70000], [4, "مرطب", null, 90000],
  ]);
});

test("the earlier WhatsApp list and a missing price remain readable", () => {
  const result = order.parse("الاسم: هدى\nالهاتف: ٠٩٤٤١٢٣٤٥٦\nالمنتجات:\n- سيروم × ٢ = ٣٢٬٥٠٠\n- كريم * 3: 20000\n- مرطب - 2 @ 25000\n- مسك");
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.items.map(item => [item.name, item.qty, item.price]), [
    ["سيروم", "2", "32٬500"], ["كريم", "3", "20000"], ["مرطب", "2", "25000"], ["مسك", undefined, undefined],
  ]);
});

test("conflicting labels are reported and a price cannot disappear from a nameless item", () => {
  const result = order.parse("اسم الزبون: هدى\nالاسم: سارة\nالمنتج 1: كريم\nسعر المنتج الأول: 20000\nالسعر 1: 22000\nسعر بيع القطعة 2: 10000");
  assert.equal(result.issues.length, 2);
  assert.deepEqual(result.items, [{number: 1, name: "كريم", price: "20000"}, {number: 2, price: "10000"}]);
  assert.equal(order.parse("سعر المنتج: 20000").issues.length, 1);
  assert.equal(order.parse("المنتج 1: كريم\nسعر البند؟: 20000").issues.length, 1);
  assert.equal(order.parse("ملاحظة الطلب: بعد الظهر\nالمنتج الاوال: كريم").issues.length, 1);
});

test("a catalog name ending in a model number remains a name in a legacy list", () => {
  const result = order.parse("المنتجات:\n•سيروم X250\n- كريم-2=20000");
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.items.map(item => [item.name, item.qty]), [["سيروم X250", undefined], ["كريم", "2"]]);
});

test("explicit sale prices reject ranges, mixed currencies, malformed grouping and extra decimals", () => {
  for (const [value, expected] of [
    ["٢٠٬٠٠٠٫٥", 20000.5], ["۳۲ ۵۰۰ ليرة سورية", 32500], ["12,500.75 SYP", 12500.75],
    ["0", 0], ["٩٩٩٩٩٩٩٩٩٩٫٩٩", 9999999999.99],
  ]) assert.equal(order.price(value), expected, value);
  for (const value of ["", "20,00", "10.000", "15.555", "2,00,000", "30,000 - 35,000", "10000 USD", "$50", "1e4", "-10", "10x", "10000000000"]) {
    assert.equal(order.price(value), null, value);
  }
  assert.equal(order.price("50.50 USD", "USD"), 50.5);
  assert.equal(order.price("50 ل.س", "USD"), null);
  assert.equal(order.quantity("٢٫٥"), null);
  assert.equal(order.quantity("٢١٤٧٤٨٣٦٤٨"), null);
  assert.equal(order.phone("٠٩٤٤١٢٣٤٥٦ أو ٠٩٤٤١٢٣٤٥٧"), null);
});

test("exact catalog matches are automatic and similar or duplicate names require a choice", () => {
  const catalogue = [
    {id: "a", name: "سيروم فيتامين سي"},
    {id: "b", name: "سيروم فيتامين د"},
    {id: "c", name: "كريم الوجه"},
  ];
  assert.equal(order.matchName("  سِيروم  فيتامين سي ", catalogue).match.id, "a");
  const typo = order.matchName("سيرمو فيتامين سي", catalogue);
  assert.equal(typo.match, null);
  assert.equal(typo.suggestions[0].id, "a");
  assert.equal(order.matchName("كريم", catalogue).match, null);
  const duplicate = order.matchName("كريم الوجه", [...catalogue, {id: "d", name: "كريم الوجه"}]);
  assert.equal(duplicate.match, null);
  assert.deepEqual(duplicate.suggestions.map(entry => entry.id), ["c", "d"]);
  assert.equal(order.matchName("ساره", [{id: "m", name: "سارة"}]).suggestions[0].id, "m");
  assert.equal(order.matchName("ريف دمشق", [{id: "dam", name: "دمشق"}, {id: "rural", name: "ريف دمشق"}]).match.id, "rural");
});

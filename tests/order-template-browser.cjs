const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const {serve, route, populate} = require("./workspace-fixture.cjs");

const id = n => "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const message = [
  "اسم الزبون: هدى أحمد",
  "رقم موبايل الزبون: ٠٩٤٤ ١٢٣ ٤٥٦",
  "محافظة الزبون: ريف دمشق",
  "عنوان الزبون: جمرايا، جانب المدرسة",
  "رابط الخريطة: https://example.test/location",
  "ملاحظة الطلب: اتصال قبل الوصول",
].join("\n");

async function enter(page, text) {
  if (await page.locator("#order-template").getAttribute("open") === null) {
    await page.locator("#order-template > summary").click();
  }
  await page.locator("#wapaste").fill(text);
  await page.getByRole("button", {name: "تعبئة النموذج", exact: true}).click();
}

async function submissions(page) {
  return page.evaluate(() => fixtures.calls.filter(call => call.rpc === "submit_order").map(call => JSON.parse(JSON.stringify(call.args))));
}

async function desktop(page) {
  await enter(page, message + "\n" + [
    "نوع الطلب: توصيل",
    "الكابتن: كابتن 2",
    "اسم المسوقة: مسوقه 2",
    "المنتج الأول: سيرمو فيتامين سي",
    "الكمية ١: ٢",
    "سعر المنتج الاول: ٣٠٬٥٠٠",
    "المنتج الثاني: منتج العناية 3",
    "سعر المنتج الثاني:",
  ].join("\n"));
  assert.equal(await page.locator("#op").inputValue(), "0944123456");
  assert.equal(await page.locator("#og").inputValue(), "ريف دمشق");
  const captain = await page.locator("#oc").inputValue();
  assert.ok(captain);
  assert.equal(await page.evaluate(captain => D.captains.find(c => c.id === captain).warehouse_id, captain), id(101));
  assert.equal(await page.locator('#oc option[value="' + id(202) + '"]').count(), 0);
  const rows = page.locator("#orows > .row");
  assert.equal(await rows.count(), 2);
  assert.equal(await rows.first().locator("select").inputValue(), "");
  assert.equal(await rows.last().locator(".pr").inputValue(), "");
  assert.equal(await page.locator("#omk").inputValue(), "");

  await page.locator('#wares [data-wa-choice="' + id(2) + '"]').click();
  assert.equal(await rows.first().locator("select").inputValue(), id(2));
  assert.equal(await rows.first().locator(".pr").inputValue(), "30500", "choosing a product keeps the pasted unit price");
  await page.locator('#wares [data-wa-choice="' + id(302) + '"]').click();
  await page.evaluate(() => { void saveOrder(); });
  assert.equal((await submissions(page)).length, 0, "an unpriced line prevents the whole submission");
  assert.match(await page.locator("#otot").innerText(), /استكمال المنتجات والأسعار/);

  await rows.last().locator(".pr").fill("27999.75");
  assert.equal(await rows.last().locator(".q").inputValue(), "1");
  await page.locator("#wapaste").fill(message + "\nحقل غير معروف: قيمة");
  await page.evaluate(() => { void saveOrder(); });
  assert.equal((await submissions(page)).length, 0, "unapplied changes to the pasted text prevent saving the previous draft");
  await page.locator("#wapaste").fill("");
  await page.evaluate(() => { void saveOrder(); });
  await page.locator("#order-template-confirm").waitFor();
  assert.match(await page.locator("#order-template-confirm").innerText(), /30,500[\s\S]*93,999\.75/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal((await submissions(page)).length, 0);
  await page.getByRole("button", {name: "تأكيد وإنشاء الطلب", exact: true}).click();
  await page.waitForFunction(() => fixtures.calls.some(call => call.rpc === "submit_order"));
  const [request] = await submissions(page);
  assert.equal(request.p_kind, "delivery");
  assert.deepEqual(request.p_details, {
    p_name: "هدى أحمد", p_phone: "0944123456", p_governorate: "ريف دمشق", p_address: "جمرايا، جانب المدرسة",
    p_map: "https://example.test/location", p_note: "اتصال قبل الوصول", p_captain: captain, p_marketer: id(302),
    p_items: [{product_id: id(2), qty: 2, unit_price: 30500}, {product_id: id(3), qty: 1, unit_price: 27999.75}],
  });
}

async function mobile(page) {
  const text = message + "\n" + [
    "نوع الطلب: شحن",
    "شركة الشحن: قدموس",
    "الاسم: زبون مختلف",
    "المنتجات:",
    "- سيروم فيتامين سي × ٢ = ٣٠٬٥٠٠",
    "- منتج العناية 3 × 1 = 32,000",
  ].join("\n");
  await enter(page, text);
  assert.match(await page.locator("#wares").innerText(), /مكرّرة ومختلفة/);
  assert.equal(await page.locator("#on").inputValue(), "");
  await enter(page, text.replace("الاسم: زبون مختلف\n", ""));
  assert.equal(await page.locator("#nm_s").getAttribute("class"), "on");
  assert.equal(await page.locator("#ocar").inputValue(), "");
  assert.equal(await page.locator("#oc").inputValue(), "");
  const review = page.locator('[data-aw="new-step"][data-value="3"]');
  await review.click();
  assert.equal(await page.locator("#ocar").getAttribute("aria-invalid"), "true");
  assert.equal((await submissions(page)).length, 0);
  await page.locator("#ocar").selectOption(id(601));
  await page.locator("#ocost").fill("7000");
  await page.locator("#ofee").fill("9000");
  await review.click();
  assert.match(await page.locator("#otot").innerText(), /93,000[\s\S]*الشحن على الزبون[\s\S]*102,000/);
  assert.equal(await page.locator("#aw-review .order-review-item").count(), 2);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole("button", {name: "تأكيد وإنشاء الطلب", exact: true}).click();
  await page.locator(".aw-success").waitFor();
  const [request] = await submissions(page);
  assert.equal(request.p_kind, "shipping");
  assert.equal(request.p_details.p_carrier, id(601));
  assert.equal(request.p_details.p_wh, id(101));
  assert.equal(request.p_details.p_captain, undefined);
  assert.equal(request.p_details.p_fee, 9000);
  assert.equal(request.p_details.p_cost, 7000);
  assert.deepEqual(request.p_details.p_items, [{product_id: id(2), qty: 2, unit_price: 30500}, {product_id: id(3), qty: 1, unit_price: 32000}]);
}

async function testOrderTemplate() {
  const {server, origin} = await serve();
  let browser;
  try {
    browser = await chromium.launch({headless: true, executablePath: process.env.ORDER_TEST_BROWSER});
    for (const [viewport, check] of [[{width: 1280, height: 900}, desktop], [{width: 390, height: 844}, mobile]]) {
      const context = await browser.newContext({viewport, isMobile: check === mobile, hasTouch: check === mobile, serviceWorkers: "block", reducedMotion: "reduce"});
      await route(context, origin);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(origin + "/admin.html");
      await populate(page, "new");
      await check(page);
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log("Order template builds the expected delivery and shipping submissions on desktop and mobile.");
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}

module.exports = testOrderTemplate;
if (require.main === module) testOrderTemplate().catch(error => { console.error(error); process.exitCode = 1; });

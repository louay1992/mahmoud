const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const {serve, route, populate} = require("./workspace-fixture.cjs");
const {bootstrap, seedAccount, claims, userId} = require("./database-fixture.cjs");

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

async function selectShipmentMarketer(page) {
  assert.equal(await page.locator("#shpbox #order-marketer-label").innerText(), "مسوّقة الشحنة (اختياري)");
  await page.locator("#shpbox #omkb").click();
  await page.locator(".dlg #pks").fill("مسوقة 2");
  await page.locator(".dlg #pkl").getByText("مسوّقة 2", {exact:true}).click();
  assert.equal(await page.locator("#omk").inputValue(), id(302));
}

async function desktop(page) {
  await page.locator("#nm_s").click();
  await selectShipmentMarketer(page);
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

async function connectShipmentDatabase(page, db) {
  const admin = "shipping-ui@example.test";
  await bootstrap(db);
  await seedAccount(db, admin);
  await db.exec(`
    insert into admins(email,auth_user_id) values ('${admin}','${userId(admin)}');
    insert into products(id,name,price,cost) values
      ('${id(2)}','سيروم فيتامين سي',26000,15700), ('${id(3)}','منتج العناية 3',27000,16400);
    update warehouses set is_main=false;
    insert into warehouses(id,name,is_main) values ('${id(101)}','المستودع الرئيسي',true);
    insert into stock(warehouse_id,product_id,qty) values
      ('${id(101)}','${id(2)}',10), ('${id(101)}','${id(3)}',10);
    insert into marketers(id,name) values ('${id(302)}','مسوّقة 2');
    insert into carriers(id,name) values ('${id(601)}','قدموس');
    set role authenticated;
  `);
  await db.query("select set_config('request.jwt.claims',$1,false)", [claims(admin)]);
  await page.exposeFunction("writeTestShipment", async (name, args) => {
    let orderId;
    let data = null;
    if (name === "submit_order") {
      const result = await db.query("select submit_order($1,$2,$3::jsonb) as id", [
        args.p_request_id, args.p_kind, JSON.stringify(args.p_details),
      ]);
      orderId = data = result.rows[0].id;
    } else {
      orderId = args.p_order;
      await db.query("select set_shipment_status_checked($1,$2,$3,$4,$5,$6)", [
        orderId, args.p_status, args.p_note, args.p_restock, args.p_expected_status, args.p_expected_stock_out,
      ]);
    }
    const result = await db.query(`
      select to_jsonb(o) || jsonb_build_object('order_items', (
        select jsonb_agg(to_jsonb(i) || jsonb_build_object('products', jsonb_build_object('name',p.name)))
        from order_items i join products p on p.id=i.product_id where i.order_id=o.id
      )) as shipment from orders o where o.id=$1
    `, [orderId]);
    const events = await db.query("select * from shipment_events where order_id=$1 order by created_at desc", [orderId]);
    return {data, shipment: result.rows[0].shipment, events: events.rows};
  });
  await page.evaluate(() => {
    const rpc = sb.rpc;
    sb.rpc = (name, args) => {
      if (name !== "submit_order" && name !== "set_shipment_status_checked") return rpc(name, args);
      fixtures.calls.push({rpc:name, args});
      return writeTestShipment(name, args).then(({data, shipment, events}) => {
        fixtures.tables.orders = [shipment, ...fixtures.tables.orders.filter(order => order.id !== shipment.id)];
        fixtures.tables.shipment_events = events;
        return {data, error:null};
      });
    };
  });
}

async function mobileShipment(page, db) {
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
  await selectShipmentMarketer(page);
  await page.locator("#nm_d").click();
  assert.ok(await page.locator("#omkb").isVisible());
  await page.locator("#nm_s").click();
  assert.match(await page.locator("#shpbox #omkb").innerText(), /مسوّقة 2/);
  await page.locator("#ocost").fill("7000");
  await page.locator("#ofee").fill("9000");
  await review.click();
  assert.match(await page.locator("#otot").innerText(), /93,000[\s\S]*الشحن على الزبون[\s\S]*102,000/);
  assert.equal(await page.locator("#aw-review .order-review-item").count(), 2);
  assert.match(await page.locator("#aw-review").innerText(), /المسوّقة[\s\S]*مسوّقة 2/);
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
  assert.equal(request.p_details.p_marketer, id(302));
  assert.deepEqual(request.p_details.p_items, [{product_id: id(2), qty: 2, unit_price: 30500}, {product_id: id(3), qty: 1, unit_price: 32000}]);

  const shipmentId = await page.locator('[data-aw="created-open"]').getAttribute("data-value");
  const balance = async () => (await db.query(`
    select delivered_count::int, pending::double precision, earned::double precision, balance::double precision
    from marketer_balances where marketer_id=$1
  `, [id(302)])).rows[0];
  const pending = {delivered_count:0, pending:14000, earned:0, balance:0};
  assert.deepEqual(await balance(), pending);
  assert.deepEqual((await db.query(`
    select status, ship_status, marketer_id, total::double precision
    from orders where id=$1
  `, [shipmentId])).rows[0], {status:"new", ship_status:"preparing", marketer_id:id(302), total:102000});

  await page.locator('[data-aw="created-open"]').click();
  const details = page.locator("#modal .dsec").first();
  assert.match(await details.innerText(), /المسوّقة[\s\S]*مسوّقة 2/);
  async function changeStatus(status, label) {
    await page.locator(`#modal .capb button[onclick*="'${status}'"]:visible`).click();
    await page.locator(".dlg #dk").click();
    await page.locator("#modal .stp.cur").getByText(label, {exact:true}).waitFor();
  }
  await changeStatus("handed", "سُلِّمت للشركة");
  assert.deepEqual(await balance(), pending);
  await changeStatus("delivered", "سُلِّمت للزبون");
  assert.deepEqual(await balance(), {delivered_count:1, pending:0, earned:14000, balance:14000});
  assert.deepEqual((await db.query(`
    select capital::double precision, profit::double precision from order_profits where order_id=$1
  `, [shipmentId])).rows[0], {capital:79000, profit:14000});
  assert.deepEqual((await db.query(`
    select ship_status from shipment_events where order_id=$1 order by created_at
  `, [shipmentId])).rows.map(row => row.ship_status), ["preparing", "handed", "delivered"]);
  assert.deepEqual((await db.query("select qty from stock where warehouse_id=$1 order by product_id", [id(101)])).rows.map(row => row.qty), [8, 9]);
  await assert.rejects(db.query("select set_shipment_status_checked($1,'delivered',null,false,'handed',true)", [shipmentId]), /تغيّرت حالة الشحنة/);
  assert.equal((await balance()).balance, 14000);
}

async function mobile(page) {
  const {PGlite} = await import("@electric-sql/pglite");
  const db = new PGlite();
  try {
    await connectShipmentDatabase(page, db);
    await mobileShipment(page, db);
  } finally {
    await db.close();
  }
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
    console.log("Order template and shipment selection passed on desktop and mobile; shipment delivery credits the marketer once.");
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}

module.exports = testOrderTemplate;
if (require.main === module) testOrderTemplate().catch(error => { console.error(error); process.exitCode = 1; });

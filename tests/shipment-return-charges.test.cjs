const {test} = require("node:test");
const assert = require("node:assert/strict");
const {bootstrap, claims, id, seedAccount, userId} = require("./database-fixture.cjs");

test("shipment return fees are booked once to the chosen account and insufficient balances require acknowledgement", async () => {
  const {PGlite} = await import("@electric-sql/pglite");
  const db = new PGlite();
  const admin = "return-admin@example.test", staff = "return-staff@example.test";
  const [product, warehouse, marketer, carrier] = [1, 2, 3, 4].map(id);
  const row = async (sql, args) => (await db.query(sql, args)).rows[0];
  const as = async email => {
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('request.jwt.claims',$1,false)", [claims(email)]);
  };
  const settings = value => db.query("update settings set value=$1 where key='shipment_return_payer'", [value]);
  const create = async (name, marketerId = marketer) => (await row(`
    select create_shipment($1,'0900000000',null,$2::jsonb,null,null,$3,null,$4,null,10,15,$5) as id
  `, [name, JSON.stringify([{product_id: product, qty: 1, unit_price: 160}]), marketerId, carrier, warehouse])).id;
  const hand = order => db.query("select set_shipment_status_checked($1,'handed',null,false,'preparing',false)", [order]);
  const returnShipment = (order, cost, payer, {allow = false, restock = true, stage = "handed", marketerId = marketer} = {}) =>
    db.query("select record_shipment_return($1,'Test reason',$2,$3,true,$4,$5,$6,$7)",
      [order, restock, stage, marketerId, cost, payer, allow]);
  const balance = () => row(`select earned::float8, paid::float8, pending::float8, balance::float8,
      return_charges::float8 from marketer_balances where marketer_id=$1`, [marketer]);
  const charge = order => row(`select ship_status,shipping_cost::float8,shipping_return_cost::float8,
      shipping_return_payer,stock_out from orders where id=$1`, [order]);
  const booked = async order => {
    const {statement} = await row("select carrier_statement($1) as statement", [carrier]);
    const {shipping_cost} = statement.orders.find(o => o.id === order);
    const {admin_cost} = await row("select shipping_cost::float8 as admin_cost from admin_profit_items() where order_id=$1", [order]);
    return {company: shipping_cost, administration: admin_cost};
  };

  try {
    await bootstrap(db);
    for (const email of [admin, staff]) await seedAccount(db, email);
    await db.exec(`
      insert into admins(email,auth_user_id,perms) values
        ('${admin}','${userId(admin)}',null), ('${staff}','${userId(staff)}',array['create_orders','view_orders']);
      insert into products(id,name,price,cost) values ('${product}','Unit',100,60);
      insert into warehouses(id,name) values ('${warehouse}','Warehouse');
      insert into stock(warehouse_id,product_id,qty) values ('${warehouse}','${product}',20);
      insert into marketers(id,name) values ('${marketer}','Marketer');
      insert into carriers(id,name) values ('${carrier}','Carrier');
    `);
    await as(admin);
    assert.deepEqual(await row("select value from settings where key='shipment_return_payer'"), {value: "administration"});
    await assert.rejects(settings("invalid"), /settings_shipment_return_payer/);

    const delivered = await create("Delivered");
    await hand(delivered);
    await db.query("select set_shipment_status_checked($1,'delivered',null,false,'handed',true)", [delivered]);
    await db.query("insert into marketer_payments(marketer_id,amount) values($1,10)", [marketer]);

    const adminReturn = await create("Default return");
    await hand(adminReturn);
    await returnShipment(adminReturn, 8, "administration");
    assert.deepEqual(await booked(adminReturn), {company: 8, administration: 8});
    assert.deepEqual(await balance(), {earned: 60, paid: 10, pending: 0, balance: 50, return_charges: 0});

    await settings("marketer");
    const charged = await create("Marketer return");
    await hand(charged);
    await assert.rejects(returnShipment(charged, 12.5, "administration"), /تغيّرت الجهة/);
    for (const invalid of ["-1", "Infinity", "NaN"]) {
      await assert.rejects(returnShipment(charged, invalid, "marketer"), /أجرة المرتجع غير صالحة/);
    }
    await returnShipment(charged, 12.5, "marketer");
    assert.deepEqual(await charge(charged), {ship_status: "returned", shipping_cost: 10, shipping_return_cost: 12.5,
      shipping_return_payer: "marketer", stock_out: false});
    assert.deepEqual(await booked(charged), {company: 12.5, administration: 0});
    assert.deepEqual(await balance(), {earned: 60, paid: 10, pending: 0, balance: 37.5, return_charges: 12.5});

    const short = await create("Insufficient balance");
    await hand(short);
    await assert.rejects(returnShipment(short, 40, "marketer"), /رصيد المسوّقة لا يكفي/);
    assert.equal((await charge(short)).stock_out, true);
    assert.equal((await charge(short)).ship_status, "handed");
    assert.deepEqual(await balance(), {earned: 60, paid: 10, pending: 60, balance: 37.5, return_charges: 12.5});
    await returnShipment(short, 40, "marketer", {allow: true});
    await assert.rejects(returnShipment(short, 40, "marketer", {allow: true}), /تغيّرت بيانات الشحنة/);
    assert.deepEqual(await balance(), {earned: 60, paid: 10, pending: 0, balance: -2.5, return_charges: 52.5});
    assert.deepEqual(await row("select count(*)::int as moves from stock_movements where kind='return' and order_id=$1", [short]), {moves: 1});
    await assert.rejects(db.query("update orders set shipping_return_cost=41 where id=$1", [short]), /لا يمكن تعديل أجرة مرتجع/);

    const free = await create("No carrier charge");
    await hand(free);
    await returnShipment(free, 0, "marketer", {restock: false});
    assert.deepEqual(await booked(free), {company: 0, administration: 0});
    assert.equal((await charge(free)).stock_out, true);
    assert.equal((await balance()).balance, -2.5);

    const noMarketer = await create("No marketer", null);
    await hand(noMarketer);
    await returnShipment(noMarketer, 13, "administration", {marketerId: null});
    await returnShipment(delivered, 11, "administration", {stage: "delivered"});
    assert.deepEqual(await booked(noMarketer), {company: 13, administration: 13});
    assert.deepEqual(await booked(delivered), {company: 11, administration: 11});
    assert.deepEqual(await balance(), {earned: 0, paid: 10, pending: 0, balance: -62.5, return_charges: 52.5});

    // Verify the mobile statement against the actual migrated views, including a paid, then returned delivery.
    require("../admin-statement-model.js");
    const rows = async table => (await db.query("select to_jsonb(t) as v from "+table+" t where marketer_id=$1", [marketer])).rows.map(r=>r.v);
    const book = MarketerLedger.project(await rows("orders"),await rows("order_profits"),await rows("marketer_payments"),(await rows("marketer_balances"))[0]);
    assert.equal(book.balance,-6250);
    assert.equal(book.movements.filter(r=>r.kind==="reversal").length,1);
    assert.equal(MarketerLedger.report(book).fees,-5250);

    const cancelled = await create("Cancelled before dispatch");
    await db.query("select set_shipment_status_checked($1,'cancelled',null,false,'preparing',false)", [cancelled]);
    assert.equal((await charge(cancelled)).shipping_return_payer, null);
    assert.deepEqual(await row(`select (x->>'fees')::float8 as fees
      from jsonb_array_elements(carrier_balances()) x where x->>'carrier_id'=$1`, [carrier]), {fees: 84.5});

    await settings("administration");
    assert.equal((await balance()).return_charges, 52.5);
    assert.equal((await charge(charged)).shipping_return_payer, "marketer");
    const legacy = await create("Previous client");
    await hand(legacy);
    await as(staff);
    assert.equal(await row("select value from settings where key='shipment_return_payer'"), undefined);
    await assert.rejects(returnShipment(legacy, 10, "administration"), /غير مسموح/);
    await as(admin);
    await db.query("select set_shipment_status_checked($1,'returned',null,true,'handed',true)", [legacy]);
    assert.deepEqual(await booked(legacy), {company: 10, administration: 10});
  } finally {
    await db.close();
  }
});

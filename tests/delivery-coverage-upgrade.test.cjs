const assert = require('node:assert/strict');
const {test} = require('node:test');
const {bootstrap, claims, id, seedAccount, userId} = require('./database-fixture.cjs');

async function openDatabase() {
  const connectionString = process.env.COVERAGE_UPGRADE_TEST_URL;
  if (!connectionString) {
    const {PGlite} = await import('@electric-sql/pglite');
    return new PGlite();
  }
  const {hostname, pathname} = new URL(connectionString);
  assert.ok(['127.0.0.1', 'localhost'].includes(hostname) && pathname === '/coverage_upgrade_test',
    'Use a fresh loopback PostgreSQL cluster and the coverage_upgrade_test database');
  const {Client} = require('pg');
  const client = new Client({connectionString});
  await client.connect();
  return {exec: sql => client.query(sql), query: (sql, params) => client.query(sql, params), close: () => client.end()};
}

test('upgrading a live order schema preserves historical data and keeps open orders actionable', async () => {
  const db = await openDatabase();
  const admin = 'coverage-upgrade-admin@example.test';
  const captainEmail = 'coverage-upgrade-captain@example.test';
  const [product, warehouse, captain, marketer, carrier, areaCaptain, areaWarehouse] = [71, 72, 73, 74, 75, 76, 77].map(id);
  const legacyProvince = 'محافظة سابقة خارج القائمة';
  const legacyAddress = 'الحي السابق، البناء ٥';
  const mapUrl = 'https://maps.example.test/legacy';
  const prices = JSON.stringify([{product_id: product, qty: 2, unit_price: 160}]);
  const rows = async (sql, params) => (await db.query(sql, params)).rows;
  const scalar = async (sql, params) => Object.values((await rows(sql, params))[0])[0];
  const asUser = async email => {
    await db.exec('reset role; set role authenticated');
    await db.query("select set_config('request.jwt.claims', $1, false)", [claims(email)]);
  };
  const asDatabaseOwner = () => db.exec("reset role; reset request.jwt.claims");
  const createDelivery = (name, governorate, assigned) => scalar(
    "select create_order($1, '0900000001', 'ملاحظة قديمة', $2, $3::jsonb, $4, $5, $6, $7)",
    [name, assigned, prices, legacyAddress, mapUrl, marketer, governorate]);
  const createShipment = (name, bill) => scalar(
    "select create_shipment($1, '0900000002', null, $2::jsonb, $3, $4, $5, $6, $7, $8, 10, 15, $9)",
    [name, prices, legacyAddress, mapUrl, marketer, 'دمشق', carrier, bill, warehouse]);
  const shipStatus = (order, previous, next, stockOut) => db.query(
    'select set_shipment_status_checked($1, $2, null, false, $3, $4)', [order, next, previous, stockOut]);
  const snapshots = [
    'orders', 'order_items', 'order_item_capital', 'order_events', 'shipment_events', 'order_profits',
    'stock', 'stock_movements', 'warehouses', 'captain_balances', 'marketer_balances'
  ];
  const snapshot = async () => {
    const data = {};
    for (const table of snapshots) {
      data[table] = await scalar(`select jsonb_agg(row_data order by row_data::text)::text
        from (select to_jsonb(r) as row_data from public.${table} r) as records`);
    }
    data.carrier_balances = await scalar('select carrier_balances()::text');
    data.visible_orders = await scalar(`select jsonb_agg(o order by o->>'id')::text
      from jsonb_array_elements(working_orders(300)) as orders(o)`);
    return data;
  };

  let assigned, noProvince, delivered, inTransit, returned, before;
  try {
    await bootstrap(db, {beforeMigration: async file => {
      if (!file.endsWith('_delivery_coverage.sql')) return;
      assert.equal(await scalar("select to_regclass('public.delivery_areas')"), null);
      for (const user of [admin, captainEmail]) await seedAccount(db, user);
      await db.query('insert into admins(email, auth_user_id) values ($1, $2)', [admin, userId(admin)]);
      await db.query("insert into products(id, name, price, cost) values ($1, 'منتج قبل الترحيل', 100, 60)", [product]);
      await db.query("insert into warehouses(id, name, governorates) values ($1, 'مستودع قديم', $2)",
        [warehouse, [legacyProvince, 'دمشق']]);
      await db.query(`insert into captains(id, name, email, warehouse_id, delivery_fee, auth_user_id)
        values ($1, 'كابتن قديم', $2, $3, 5, $4)`, [captain, captainEmail, warehouse, userId(captainEmail)]);
      await db.query("insert into warehouses(id, name, governorates) values ($1, 'مستودع حلب', array['حلب'])", [areaWarehouse]);
      await db.query("insert into captains(id, name, warehouse_id, delivery_fee) values ($1, 'كابتن الاستثناء', $2, 9)",
        [areaCaptain, areaWarehouse]);
      await db.query("insert into stock(warehouse_id, product_id, qty) values ($1, $2, 60)", [warehouse, product]);
      await db.query("insert into marketers(id, name) values ($1, 'مسوّقة قديمة')", [marketer]);
      await db.query("insert into carriers(id, name) values ($1, 'شركة قديمة')", [carrier]);

      await asUser(admin);
      assigned = await createDelivery('توصيل قبل التحديث', legacyProvince, captain);
      noProvince = await createDelivery('طلب بلا محافظة', null, null);
      delivered = await createDelivery('طلب تم تسليمه', 'دمشق', captain);
      inTransit = await createShipment('شحنة قيد النقل', 'OLD-1001');
      returned = await createShipment('شحنة مرتجعة', 'OLD-1002');
      for (const order of [inTransit, returned]) await shipStatus(order, 'preparing', 'handed', false);
      await shipStatus(inTransit, 'handed', 'in_transit', true);
      await db.query(`select record_shipment_return($1, 'مرتجع قبل الترحيل', true, 'handed',
        true, $2, 8, 'administration', false)`, [returned, marketer]);
      await asUser(captainEmail);
      await db.query('select deliver_order($1, null)', [delivered]);

      await asUser(admin);
      before = await snapshot();
      assert.ok(JSON.parse(before.captain_balances).some(row => Number(row.balance) > 0));
      assert.ok(JSON.parse(before.marketer_balances).some(row => Number(row.earned) > 0));
      assert.equal(JSON.parse(before.orders).find(row => row.id === returned).shipping_return_cost, 8);
      await asDatabaseOwner();
    }});

    assert.ok(before, 'the previous schema was populated before the coverage migration');
    await asUser(admin);
    assert.deepEqual(await snapshot(), before, 'application of the migration must preserve every snapshotted field');

    await db.query('select add_delivery_location($1)', [legacyProvince]);
    await db.query("select add_delivery_location('الحي السابق', $1)", [legacyProvince]);
    assert.deepEqual(await snapshot(), before, 'registering a province or area must not rewrite earlier orders');
    const setException = assignedCaptain => scalar("select set_delivery_area_captain($1, 'الحي السابق', $2)",
      [legacyProvince, assignedCaptain]);
    const quote = await setException(areaCaptain);
    assert.deepEqual(quote, {captain_id: areaCaptain, available: true, delivery_fee: 9});
    assert.deepEqual(await snapshot(), before, 'configuring the exception must preserve existing order and accounting rows');
    await setException(null);
    assert.deepEqual(await snapshot(), before, 'clearing the exception must preserve existing order and accounting rows');
    assert.equal(await scalar('select governorate from orders where id=$1', [noProvince]), null);

    const intactOrder = () => scalar("select (to_jsonb(o) - 'customer_name')::text from orders o where id=$1", [assigned]);
    const original = await intactOrder();
    await db.query('select edit_order($1, $2::jsonb)', [assigned, JSON.stringify({
      name: 'تعديل اسم الزبون', phone: '0900000001', address: legacyAddress,
      map_url: mapUrl, marketer_id: marketer, governorate: legacyProvince
    })]);
    assert.equal(await intactOrder(), original);
    assert.equal(await scalar('select customer_name from orders where id=$1', [assigned]), 'تعديل اسم الزبون');

    await shipStatus(inTransit, 'in_transit', 'delivered', true);
    assert.equal(await scalar('select waybill from orders where id=$1', [inTransit]), 'OLD-1001');
    assert.equal(await scalar('select status from orders where id=$1', [inTransit]), 'delivered');
    await asUser(captainEmail);
    await db.query('select deliver_order($1, null)', [assigned]);
    assert.equal(await scalar('select status from orders where id=$1', [assigned]), 'delivered');

    await asUser(admin);
    const details = {
      p_name: 'توصيل بعد التحديث', p_phone: '0900000003', p_governorate: legacyProvince,
      p_captain: captain, p_items: JSON.parse(prices), p_address: legacyAddress, p_area_name: 'الحي السابق',
      p_area_route: await setException(areaCaptain)
    };
    const submitted = await scalar("select submit_order($1, 'delivery', $2::jsonb)", [id(80), JSON.stringify(details)]);
    assert.deepEqual(await rows('select captain_id, delivery_fee::int, total::int, status from orders where id=$1', [submitted]),
      [{captain_id: areaCaptain, delivery_fee: 9, total: 329, status: 'assigned'}]);
  } finally {
    await db.close();
  }
});

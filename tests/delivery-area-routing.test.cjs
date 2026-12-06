const assert = require('node:assert/strict');
const {test} = require('node:test');
const {bootstrap, claims, id, seedAccount, userId} = require('./database-fixture.cjs');

test('area exceptions route only new matching delivery orders and preserve the governorate fallback', async () => {
  const {PGlite} = await import('@electric-sql/pglite');
  const db = new PGlite();
  const admin = 'area-admin@example.test';
  const clerk = 'area-clerk@example.test';
  const primaryEmail = 'primary-captain@example.test';
  const exceptionEmail = 'area-captain@example.test';
  const [product, primaryWarehouse, otherWarehouse, primary, exception, unlinked, carrier, removable] =
    [1, 2, 3, 4, 5, 6, 7, 8].map(id);
  const province = 'دمشق';
  const otherProvince = 'حلب';
  const area = 'الحي الشرقي';
  const regularArea = 'الحي الغربي';
  const asUser = async email => {
    await db.exec('reset role; set role authenticated');
    await db.query("select set_config('request.jwt.claims', $1, false)", [claims(email)]);
  };
  const asOwner = () => db.exec('reset role; reset request.jwt.claims');
  const scalar = async (sql, params) => Object.values((await db.query(sql, params)).rows[0])[0];
  const setCaptain = (captain, group = province, name = area) =>
    scalar('select set_delivery_area_captain($1, $2, $3)', [group, name, captain]);
  const submitted = (request, changes = {}, kind = 'delivery') => scalar('select submit_order($1, $2, $3::jsonb)', [
    id(request), kind, JSON.stringify({
      p_name: `طلب ${request}`, p_phone: `0900000${request}`, p_governorate: province, p_captain: primary,
      p_items: [{product_id: product, qty: 2, unit_price: 130}], ...changes
    })
  ]);
  const assignment = async order => (await db.query(`select captain_id, status, delivery_fee::int, total::int
      from orders where id=$1`, [order])).rows[0];

  try {
    await bootstrap(db);
    for (const email of [admin, clerk, primaryEmail, exceptionEmail]) await seedAccount(db, email);
    await db.query(`insert into admins(email, auth_user_id, perms) values ($1,$2,null),($3,$4,array['create_orders'])`,
      [admin, userId(admin), clerk, userId(clerk)]);
    await db.query(`insert into warehouses(id,name,governorates) values
      ($1,'مستودع دمشق',array[$3]),($2,'مستودع حلب',array[$4])`, [primaryWarehouse, otherWarehouse, province, otherProvince]);
    await db.query(`insert into captains(id,name,email,auth_user_id,warehouse_id,delivery_fee) values
      ($1,'كابتن المحافظة',$5,$6,$9,5),($2,'كابتن المنطقة',$7,$8,$10,11),
      ($3,'كابتن بلا مستودع',null,null,null,7),($4,'كابتن قابل للحذف',null,null,$10,8)`,
      [primary, exception, unlinked, removable, primaryEmail, userId(primaryEmail), exceptionEmail, userId(exceptionEmail),
        primaryWarehouse, otherWarehouse]);
    await db.query("insert into products(id,name,price,cost) values ($1,'منتج اختبار',100,70)", [product]);
    await db.query("insert into carriers(id,name) values ($1,'شركة الاختبار')", [carrier]);

    await asUser(admin);
    for (const [name, group] of [[area, province], [regularArea, province], [area, otherProvince]]) {
      await db.query('select add_delivery_location($1, $2)', [name, group]);
    }
    await assert.rejects(setCaptain(unlinked), /مرتبطًا بمستودع/);
    await assert.rejects(setCaptain(exception, otherProvince, regularArea), /المنطقة غير موجودة/);
    const defaultAssignment = {captain_id: primary, status: 'assigned', delivery_fee: 5, total: 265};
    const before = await submitted(100, {p_area_name: area, p_area_route: null});
    const quote = await setCaptain(exception);
    assert.deepEqual(quote, {captain_id: exception, available: true, delivery_fee: 11});
    assert.deepEqual(await assignment(before), defaultAssignment);

    await assert.rejects(submitted(101, {p_area_name: area, p_area_route: null}), {code: 'P0015'});
    const overridden = await submitted(101, {p_area_name: area, p_area_route: quote});
    const exceptionAssignment = {captain_id: exception, status: 'assigned', delivery_fee: 11, total: 271};
    assert.deepEqual(await assignment(overridden), exceptionAssignment);
    assert.deepEqual(await assignment(await submitted(102, {p_area_name: regularArea, p_area_route: null})), defaultAssignment);
    assert.deepEqual(await assignment(await submitted(103, {
      p_governorate: otherProvince, p_area_name: area, p_area_route: null
    })), defaultAssignment);
    assert.deepEqual(await assignment(await submitted(104, {p_address: `${area}، عنوان من تطبيق قديم`})), defaultAssignment);
    const shipment = await submitted(105, {
      p_area_name: area, p_area_route: null, p_carrier: carrier, p_cost: 9, p_fee: 12, p_wh: primaryWarehouse
    }, 'shipping');
    assert.deepEqual((await db.query('select captain_id, carrier_id, fulfillment, delivery_fee::int from orders where id=$1',
      [shipment])).rows[0], {captain_id: null, carrier_id: carrier, fulfillment: 'shipping', delivery_fee: 12});

    await asUser(clerk);
    const clerkCoverage = await scalar('select delivery_coverage_options()');
    const clerkQuote = {captain_id: null, available: true, delivery_fee: 11};
    assert.deepEqual(clerkCoverage.areas.find(entry => entry.governorate === province && entry.name === area).captain_override, clerkQuote);
    await assert.rejects(setCaptain(primary), {code: '42501'});
    await assert.rejects(db.query(`select create_order_with_resolved_captain(null,null,null,$1,null,null,null,null,null)`, [primary]),
      {code: '42501'});
    await assert.rejects(submitted(106, {p_area_name: regularArea, p_area_route: null}), /غير مسموح بإسناد الكابتن/);
    const clerkOrder = await submitted(107, {p_area_name: area, p_area_route: clerkQuote, p_captain: null});
    await asUser(exceptionEmail);
    const ownOrders = await scalar('select working_orders()');
    assert.deepEqual(new Set(ownOrders.map(order => order.id)), new Set([overridden, clerkOrder]));
    assert.deepEqual((await db.query("select order_id from notifications where audience='captain' and order_id=$1", [clerkOrder])).rows,
      [{order_id: clerkOrder}]);
    await asUser(primaryEmail);
    const governorateOrders = await scalar('select working_orders()');
    assert.ok(governorateOrders.some(order => order.id === before));
    assert.ok(governorateOrders.every(order => ![overridden, clerkOrder].includes(order.id)));

    await asOwner();
    await db.query('update captains set active=false where id=$1', [exception]);
    await asUser(admin);
    const unavailable = {captain_id: exception, available: false, delivery_fee: 0};
    await assert.rejects(submitted(108, {p_area_name: area, p_area_route: quote}), {code: 'P0015'});
    const pending = {captain_id: null, status: 'new', delivery_fee: 0, total: 260};
    assert.deepEqual(await assignment(await submitted(108, {p_area_name: area, p_area_route: unavailable})), pending);
    await setCaptain(removable);
    await asOwner();
    await db.query('delete from captains where id=$1', [removable]);
    await asUser(admin);
    assert.deepEqual(await assignment(await submitted(109, {
      p_area_name: area, p_area_route: {...unavailable, captain_id: null}
    })), pending);
    assert.equal(await setCaptain(null), null);
    assert.deepEqual(await assignment(await submitted(110, {p_area_name: area, p_area_route: null})), defaultAssignment);
    assert.equal(await submitted(101, {p_area_name: area, p_area_route: quote}), overridden);
    assert.deepEqual(await assignment(overridden), exceptionAssignment);
    assert.deepEqual(await assignment(clerkOrder), exceptionAssignment);
    assert.deepEqual(await assignment(before), defaultAssignment);
  } finally {
    await db.close();
  }
});

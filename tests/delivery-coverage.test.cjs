const assert = require('node:assert/strict');
const {test} = require('node:test');
const {bootstrap, claims, seedAccount, userId} = require('./database-fixture.cjs');

test('delivery coverage preserves the Syrian provinces and enforces administrator writes', async () => {
  const {PGlite} = await import('@electric-sql/pglite');
  const db = new PGlite();
  const admin = 'coverage-admin@example.test';
  const creator = 'coverage-creator@example.test';
  const viewer = 'coverage-viewer@example.test';
  const asUser = async email => {
    await db.exec('reset role; set role authenticated');
    await db.query("select set_config('request.jwt.claims', $1, false)", [claims(email)]);
  };
  const catalog = async () => (await db.query('select delivery_coverage_options() as catalog')).rows[0].catalog;
  const add = async (name, governorate = null) =>
    (await db.query('select add_delivery_location($1, $2) as name', [name, governorate])).rows[0].name;

  try {
    await bootstrap(db);
    for (const [email, permissions] of [[admin, null], [creator, ['create_orders']], [viewer, ['view_orders']]]) {
      await seedAccount(db, email);
      await db.query('insert into admins (email, auth_user_id, perms) values ($1, $2, $3)', [email, userId(email), permissions]);
    }

    await asUser(admin);
    const initial = await catalog();
    assert.deepEqual(new Set(initial.governorates), new Set([
      'دمشق', 'ريف دمشق', 'حلب', 'حمص', 'حماة', 'اللاذقية', 'طرطوس',
      'إدلب', 'درعا', 'السويداء', 'القنيطرة', 'دير الزور', 'الرقة', 'الحسكة'
    ]));
    assert.deepEqual(initial.areas, []);

    const province = await add('  محافظة   المعاينة  ');
    assert.equal(province, 'محافظة المعاينة');
    assert.equal(await add(' الحي الجديد ', province), 'الحي الجديد');
    await add('الحي الجديد', 'دمشق');
    await assert.rejects(add(province), {code: '23505'});
    await assert.rejects(add('الحي   الجديد', province), {code: '23505'});
    await assert.rejects(add('منطقة بلا محافظة', 'غير موجودة'), {code: '23503'});
    await assert.rejects(add('   '), /أدخل اسمًا صالحًا/);

    await asUser(creator);
    const saved = await catalog();
    assert.ok(saved.governorates.includes(province));
    assert.equal(saved.governorates.length, 15);
    assert.deepEqual(saved.areas, [
      {name: 'الحي الجديد', governorate: 'دمشق'},
      {name: 'الحي الجديد', governorate: province}
    ]);
    await assert.rejects(add('محاولة موظف'), {code: '42501'});
    await assert.rejects(db.query("insert into delivery_governorates values ('محاولة إدخال مباشرة')"), {code: '42501'});

    await asUser(viewer);
    await assert.rejects(catalog(), {code: '42501'});
    await db.exec('reset role; set role anon');
    await assert.rejects(catalog(), {code: '42501'});
    await assert.rejects(add('محاولة دون حساب'), {code: '42501'});
  } finally {
    await db.close();
  }
});

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const {serve,route,populate}=require('./workspace-fixture.cjs');
(async()=>{
 const {server,origin}=await serve();
 let browser;
 try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ar',timezoneId:'Asia/Damascus'});
  await route(context,origin);
  const p=await context.newPage(),errors=[];
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await p.goto(origin+'/admin.html');await populate(p,'marketers');
  await p.evaluate(async()=>{
    await offline.ready;
    offline.ownerId='fixture';
    offline.cryptoKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const tables=fixtures.tables, m=D.marketers[0], base=D.orders[0];
    m.name='نور الهدى محمود';
    const at=i=>'2026-06-'+String(i).padStart(2,'0')+'T10:00:00Z';
    const rows=[['delivered',50000],['returned',8000],['delivered',25000],['returned',11000],['new',18000],['delivered',12000]];
    tables.orders=rows.map(([status,profit],k)=>({...base,order_no:1041+k,id:'order'+k,items_total:profit+40000,list_total:profit+40000,status,created_at:at(1),
      status_at:at(k+2),delivered_at:status==='delivered'?at(k+2):k===1?at(2):null,shipping_return_cost:k===3?3500:null,shipping_return_payer:k===3?'marketer':null}));
    tables.order_profits=tables.orders.map(o=>({...o,order_id:o.id,profit:o.items_total-40000,capital:40000}));
    tables.marketer_payments=[{id:'payment1234',marketer_id:m.id,created_at:at(6),amount:20000,note:'ملاحظة خاصة'}];
    Object.assign(D.mbal[0],{earned:87000,paid:20000,pending:18000,balance:63500,return_charges:3500,delivered_count:3});
    go('marketers');
  });
  const click=key=>p.locator('[data-ms="'+key+'"]').click();
  await p.locator('[data-aw="mk-statement"]').first().click();
  await p.locator('.ms-hero').waitFor();
  await fs.mkdir('test-results/statement',{recursive:true});
  await p.waitForTimeout(500);
  await p.screenshot({path:'test-results/statement/mobile.png'});
  assert.equal(await p.locator('.ms-hero>div>.ms-money').textContent(),'+63,500');
  for(const width of [320,360,390,430]){
    await p.setViewportSize({width,height:844});
    assert.ok(await p.evaluate(()=>Array.from(document.querySelectorAll('.ms-sheet,.ms-row,.ms-body,.ms-hero')).every(el=>el.scrollWidth<=el.clientWidth+1)));
  }
  await click('filters');
  await p.screenshot({path:'test-results/statement/filters.png'});
  await p.selectOption('[name="kind"]','minus');
  await p.locator('.ms-form button.primary').click();
  assert.equal(await p.locator('.ms-row').count(),3);
  assert.equal(await p.locator('.ms-hero>div>.ms-money').textContent(),'+63,500');
  await click('clear');
  await click('since');
  assert.equal(await p.locator('.ms-row').count(),1);
  await click('clear');
  await click('export');
  await p.selectOption('[name="mode"]','orders');
  await p.locator('.ms-form button.primary').click();
  const proof=await p.locator('.ms-proof').innerText();
  assert.ok(!/رأس المال|ملاحظة خاصة|سارة|0944123456/.test(proof));
  assert.ok(proof.includes('−20,000'));
  await p.screenshot({path:'test-results/statement/proof.png'});
  for(const [key,ext]of [['excel','xlsx'],['pdf','pdf']]){
    const [download]=await Promise.all([p.waitForEvent('download'),click(key)]);
    await download.saveAs('test-results/statement/report.'+ext);
    assert.ok(download.suggestedFilename().endsWith(ext));
  }
  await p.evaluate(()=>{navigator.canShare=()=>true;navigator.share=async({files})=>{window.shareType=files[0].type;};});
  await click('share');
  assert.equal(await p.evaluate(()=>window.shareType),'application/pdf');
  await click('back');
  await p.locator('.ms-hero summary').click();
  await click('archive');await click('saved');
  assert.equal(await p.locator('.ms-proof').innerText(),proof);
  await click('back');
  await p.locator('[data-ms="tab"][data-value="orders"]').click();
  await click('pick');
  await p.locator('[data-mark]').first().check();
  await click('export');
  await p.selectOption('[name="audience"]','internal');
  await p.selectOption('[name="mode"]','orders');
  await p.locator('.ms-form button.primary').click();
  assert.ok((await p.locator('.ms-proof').innerText()).includes('رأس المال'));
  assert.equal(await p.locator('[data-ms="share"]').count(),0);
  assert.equal(await p.locator('.ms-doc section:not(.line)').count(),1);
  await click('back');
  await p.evaluate(()=>{
    const tables=fixtures.tables,base=tables.orders[0];
    for(let i=0;i<510;i++){
      const order={...base,id:'extra'+i,order_no:3000+i,items_total:41000};
      tables.orders.push(order);
      tables.order_profits.push({...order,order_id:order.id,profit:1000,capital:40000});
    }
    Object.assign(D.mbal[0],{balance:573500,earned:597000,delivered_count:513});
  });
  await click('refresh');
  await p.locator('.ms-hero').waitFor();
  assert.equal(await p.locator('.ms-hero>div>.ms-money').textContent(),'+573,500');
  assert.equal(await p.locator('.ms-row').count(),24);
  await click('more');
  assert.equal(await p.locator('.ms-row').count(),48);
  await click('filters');
  await p.fill('[name="q"]','3509');
  await p.locator('.ms-form button.primary').click();
  assert.equal(await p.locator('.ms-row').count(),1);
  assert.match(await p.locator('.ms-row').innerText(),/3509/);
  await p.evaluate(()=>{D.mbal[0].balance=99000;});
  await click('refresh');
  await p.locator('.ms-empty[role="alert"]').waitFor();
  assert.equal(await p.locator('[data-ms="export"]').count(),0);
  await click('close');
  await p.evaluate(()=>{ACC.role='staff';MarketerStatement.open(D.marketers[0].id);});
  assert.equal(await p.locator('#modal .ms-sheet').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Mobile statement passed');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

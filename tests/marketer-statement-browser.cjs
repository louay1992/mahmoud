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
    tables.orders[1].customer_name='هدى حسن';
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
  assert.match(await p.locator('.ms-row summary').filter({hasText:'#1042'}).first().innerText(),/هدى حسن/);
  assert.match(await p.locator('.ms-row summary').first().innerText(),/#1041/);
  assert.match(await p.locator('.ms-row summary').last().innerText(),/#1046/);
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
  await p.locator('.ms-form button.primary').click();
  const simple=p.locator('.ms-entry');
  assert.deepEqual(await simple.locator('.ms-person bdi').allTextContents(),['#1041','#1042','#1042','#1043','#1044','#1046']);
  assert.match(await simple.first().innerText(),/سارة أحمد الرفاعي/);
  assert.match(await simple.first().innerText(),/ربح الطلب/);
  assert.equal(await simple.first().locator('.ms-effect bdi').innerText(),'+50,000');
  assert.equal(await simple.last().locator('.ms-running bdi').innerText(),'63,500');
  assert.match(await simple.nth(2).innerText(),/إلغاء ربح الطلب/);
  assert.match(await simple.nth(2).innerText(),/أُضيف الربح في 02\/06\/2026/);
  assert.equal(await simple.nth(5).locator('.ms-effect').evaluate(e=>getComputedStyle(e).color),'rgb(34, 93, 163)');
  assert.match(await simple.nth(4).innerText(),/أجرة إرجاع/);
  assert.doesNotMatch(await simple.nth(5).innerText(),/سارة|هدى حسن|ربح الطلب|#/);
  assert.doesNotMatch(await p.locator('.ms-proof').innerText(),/رأس المال|ملاحظة خاصة|0944123456/);
  for(const width of [320,390,430]){
    await p.setViewportSize({width,height:844});
    assert.ok(await p.locator('.ms-doc').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await click('export');
  await p.selectOption('[name="mode"]','orders');
  await p.locator('.ms-form button.primary').click();
  const proof=await p.locator('.ms-proof').innerText();
  assert.match(proof,/هدى حسن/);
  assert.doesNotMatch(proof,/رأس المال|ملاحظة خاصة|0944123456/);
  assert.ok(proof.includes('−20,000'));
  await p.screenshot({path:'test-results/statement/proof.png'});
  for(const [key,ext]of [['excel','xlsx'],['pdf','pdf']]){
    const [download]=await Promise.all([p.waitForEvent('download'),click(key)]);
    await download.saveAs('test-results/statement/report.'+ext);
    assert.ok(download.suggestedFilename().endsWith(ext));
  }
  await p.evaluate(()=>{
    navigator.canShare=()=>true;
    navigator.share=async({files})=>{
      const [file]=files;
      window.sharedStatement={type:file.type,header:await file.slice(0,5).text(),count:files.length};
    };
  });
  await click('share');
  // Wait for page rendering and the asynchronous share callback, not just the button click.
  await p.waitForFunction(()=>!!window.sharedStatement);
  assert.deepEqual(await p.evaluate(()=>window.sharedStatement),{type:'application/pdf',header:'%PDF-',count:1});
  await click('back');
  await p.locator('.ms-hero summary').click();
  await click('archive');await click('saved');
  assert.equal(await p.locator('.ms-proof').innerText(),proof);
  await click('back');
  await click('export');
  await p.selectOption('[name="mode"]','custom');
  const col=key=>p.locator('input[name="col"][value="'+key+'"]');
  assert.ok(await col('orderNo').isChecked());
  assert.ok(!await col('customerName').isChecked());
  assert.ok(await col('phone').isHidden());
  await col('customerName').check();
  await p.locator('#ms-export button.primary').click();
  const entries=p.locator('.ms-doc section:not(.line)');
  const returned=entries.filter({hasText:'#1042'});
  assert.equal(await returned.count(),2);
  for(const row of await returned.all())assert.match(await row.locator('.ms-person').innerText(),/هدى حسن/);
  assert.match(await entries.filter({hasText:'#1041'}).innerText(),/سارة أحمد الرفاعي/);
  assert.doesNotMatch(await entries.filter({hasText:'payment1234'}).innerText(),/اسم الزبون|#/);
  assert.doesNotMatch(await p.locator('.ms-proof').innerText(),/0944123456|رأس المال|ملاحظة خاصة/);
  for(const [key,ext] of [['excel','xlsx'],['pdf','pdf']]){
    const [download]=await Promise.all([p.waitForEvent('download'),click(key)]);
    await download.saveAs('test-results/statement/custom.'+ext);
  }
  await click('export');
  await p.selectOption('[name="mode"]','custom');
  await col('orderNo').uncheck();
  await col('customerName').check();
  await p.locator('#ms-export button.primary').click();
  assert.match(await p.locator('.ms-proof').innerText(),/هدى حسن/);
  assert.doesNotMatch(await p.locator('.ms-proof').innerText(),/#104/);
  await click('export');
  await p.selectOption('[name="mode"]','custom');
  await p.selectOption('[name="audience"]','internal');
  for(const k of ['phone','customerName','capital','note'])await col(k).check();
  await p.selectOption('[name="audience"]','public');
  await p.locator('#ms-export button.primary').click();
  assert.match(await p.locator('.ms-proof').innerText(),/#1042/);
  assert.doesNotMatch(await p.locator('.ms-proof').innerText(),/سارة|هدى حسن|0944123456|رأس المال|ملاحظة خاصة/);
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
  await click('pick');
  await click('export');
  await p.locator('#ms-export button.primary').click();
  const pending=p.locator('.ms-entry').filter({hasText:'#1045'});
  assert.match(await pending.innerText(),/معلّق خارج الرصيد/);
  assert.equal(await pending.locator('.ms-effect bdi').innerText(),'0');
  await click('back');
  await p.locator('[data-ms="tab"][data-value="ledger"]').click();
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
  await click('export');
  await p.locator('.ms-logo-controls summary').click();
  const logo=await p.evaluate(()=>{
    const c=document.createElement('canvas'),ctx=c.getContext('2d');
    c.width=140;c.height=60;ctx.fillStyle='#074f49';ctx.fillRect(0,0,140,60);
    ctx.fillStyle='white';ctx.font='bold 24px Arial';ctx.fillText('TEST',30,40);
    return c.toDataURL().split(',')[1];
  });
  await p.locator('[name="logoFile"]').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:Buffer.from(logo,'base64')});
  await p.locator('.ms-logo-controls img').waitFor();
  await p.locator('#ms-export button.primary').click();
  const effects=await p.locator('.ms-effect bdi').allTextContents();
  assert.equal(effects.length,517);
  await p.evaluate(()=>{window.previousNative=pushClient.native;pushClient.native={embedded:true};});
  const [print]=await Promise.all([p.waitForEvent('popup'),click('print')]);
  await print.locator('svg').first().waitFor();
  const sheets=await print.locator('svg').evaluateAll(pages=>pages.map(svg=>({
    logo:!!svg.querySelector('image'),
    titles:[...svg.querySelectorAll('text')].map(t=>t.textContent),
    outside:[...svg.querySelectorAll('text')].filter(t=>{const b=t.getBBox();return b.x<0||b.y<0||b.x+b.width>794||b.y+b.height>1123;}).length
  })));
  assert.ok(sheets.length>2);
  const orderNos=sheets.flatMap(s=>s.titles.flatMap(t=>t.match(/#\d+/g)||[]));
  const expectedOrders=await p.locator('.ms-person bdi').allTextContents();
  assert.deepEqual(orderNos,expectedOrders);
  let offset=0,carry=0;
  for(const [i,sheet] of sheets.entries()){
    const labels=sheet.titles;
    assert.equal(sheet.outside,0);
    assert.ok(sheet.logo&&labels.includes('صفحة '+(i+1)+' من '+sheets.length));
    for(const header of ['التاريخ','تفاصيل الحركة','المبلغ','الرصيد بعدها'])assert.ok(labels.includes(header));
    if(i){
      const incoming=labels.indexOf('رصيد منقول من الصفحة السابقة');
      assert.ok(incoming>=0);
      assert.equal(labels[incoming+1],carry.toLocaleString('en-US'));
    }
    const values=labels.slice(labels.indexOf('الرصيد بعدها')+1).filter(t=>/^[+−][0-9,]+$/.test(t));
    assert.ok(values.length);
    for(const amount of values){
      assert.equal(amount,effects[offset++]);
      carry+=Number(amount.replaceAll(',','').replace('−','-'));
    }
    const footer=labels.indexOf(i===sheets.length-1?'رصيدكِ في نهاية الفترة':'رصيد مرحّل إلى الصفحة التالية');
    assert.ok(footer>=0);
    assert.equal(labels[footer+1],carry.toLocaleString('en-US')+' ل.س');
  }
  assert.equal(offset,517);
  assert.equal(carry,573500);
  const printed=await print.pdf({path:'test-results/statement/multi.pdf',preferCSSPageSize:true,printBackground:true});
  assert.equal(printed.toString('latin1').match(/\/Type\s*\/Page\b/g).length,sheets.length);
  await print.close();
  await p.evaluate(()=>{pushClient.native=window.previousNative;});
  await click('back');
  console.log('Verified '+offset+' movements across '+sheets.length+' pages');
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
  await require('./captain-statement-browser.cjs')(context,origin);
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{chromium}=require('playwright');
const {serve,route,populate}=require('./workspace-fixture.cjs');

async function verifyCoverage(context,origin){
 const page=await context.newPage();
 const province='محافظة المعاينة', area='حي المعاينة', street='شارع الاختبار';
 const exceptionCaptain='00000000-0000-0000-0000-000000000202';
 try{
  await page.goto(origin+'/admin.html');
  await populate(page,'warehouses');
  await page.evaluate(()=>{
   fixtures.deliveryCoverage={governorates:['دمشق','ريف دمشق','حلب'],areas:[]};
   D.deliveryCoverage=structuredClone(fixtures.deliveryCoverage);
   fixtures.tables.warehouses[0].governorates.push('تغطية قديمة');
   const rpc=sb.rpc;
   sb.rpc=(name,args)=>{
    const coverage=fixtures.deliveryCoverage;
    if(name==='delivery_coverage_options')return Promise.resolve({data:structuredClone(coverage),error:null});
    if(name==='add_delivery_location'){
     const {p_name:name,p_governorate:governorate}=args;
     if(!governorate&&coverage.governorates.includes(name)){
      return Promise.resolve({data:null,error:{code:'23505',message:'هذه المحافظة موجودة بالفعل'}});
     }
     if(governorate)coverage.areas.push({governorate,name});
     else coverage.governorates.push(name);
     return Promise.resolve({data:name,error:null});
    }
    if(name==='set_delivery_area_captain'){
     const area=coverage.areas.find(area=>area.name===args.p_area&&area.governorate===args.p_governorate);
     const captain=D.captains.find(c=>c.id===args.p_captain);
     const quote=captain?{captain_id:captain.id,available:true,delivery_fee:captain.delivery_fee}:null;
     if(quote)area.captain_override=quote;
     else delete area.captain_override;
     return Promise.resolve({data:structuredClone(quote),error:null});
    }
    if(name==='save_warehouse'){
     fixtures.tables.warehouses.find(warehouse=>warehouse.id===args.p_id).governorates=args.p_governorates;
    }
    return rpc(name,args);
   };
  });
  await page.locator('#admin-more-toggle').click();
  await page.locator('[data-aw-more-destination="coverage"]').click();
  await page.getByRole('heading',{name:'المحافظات والمناطق'}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.getByLabel('عرض مناطق المحافظة').inputValue(),'');
  assert.equal(await page.getByRole('button',{name:'إضافة منطقة',exact:true}).isDisabled(),true);
  await page.evaluate(()=>{D.deliveryCoverageError=true;AdminDeliveryCoverage.render();});
  const retry=page.getByRole('button',{name:'إعادة المحاولة',exact:true});
  await retry.press('Enter');
  await retry.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement.id==='coverage-governorate');
  const provinceName=page.getByLabel('اسم المحافظة',{exact:true});
  await provinceName.fill(province);
  await page.getByRole('button',{name:'إضافة محافظة',exact:true}).click();
  await page.waitForFunction(name=>document.getElementById('coverage-status').textContent.includes(name),province);
  const parent=page.getByLabel('عرض مناطق المحافظة');
  const areaName=page.getByLabel('اسم المنطقة',{exact:true});
  await parent.selectOption(province);
  await areaName.fill(area);
  await parent.selectOption('دمشق');
  assert.equal(await areaName.inputValue(),'');
  await parent.selectOption(province);
  assert.equal(await areaName.inputValue(),area);
  await page.getByRole('button',{name:'إضافة منطقة',exact:true}).click();
  await page.locator('#coverage-areas').getByText(area,{exact:true}).waitFor();
  await provinceName.fill('محافظة إضافية');
  await provinceName.press('Enter');
  await page.waitForFunction(()=>document.getElementById('coverage-status').textContent.includes('محافظة إضافية'));
  assert.equal(await parent.inputValue(),province);
  await provinceName.fill(province);
  await page.locator('#coverage-governorate-form').evaluate(form=>form.requestSubmit());
  await page.getByText('هذه المحافظة موجودة بالفعل',{exact:true}).waitFor();
  assert.equal(await provinceName.inputValue(),province);
  await page.getByRole('button',{name:`إضافة استثناء لمنطقة ${area}`,exact:true}).click();
  await page.locator(`.dlg input[name="pk"][value="${exceptionCaptain}"]`).click();
  await page.getByRole('button',{name:`تعديل الاستثناء لمنطقة ${area}`,exact:true}).waitFor();
  assert.match(await page.locator('#coverage-areas').innerText(),/كابتن 2/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

  await page.evaluate(()=>go('warehouses'));
  await page.getByRole('button',{name:'إدارة',exact:true}).first().click();
  assert.equal(await page.getByLabel('تغطية قديمة',{exact:true}).isChecked(),true);
  await page.getByLabel(province,{exact:true}).check();
  await page.getByRole('button',{name:'حفظ التعديلات',exact:true}).click();
  await page.getByRole('button',{name:'إدارة',exact:true}).first().waitFor();
  await page.locator('#main').getByText(province,{exact:false}).first().waitFor();

  await page.evaluate(()=>go('new'));
  await page.locator('#on').fill('زبون المنطقة');
  await page.locator('#op').fill('0944000000');
  await page.locator('#og').selectOption(province);
  const defaultCaptain=await page.locator('#oc').inputValue();
  assert.ok(defaultCaptain&&defaultCaptain!==exceptionCaptain);
  await page.locator('#oarea').selectOption(area);
  assert.equal(await page.locator('#oc').inputValue(),exceptionCaptain);
  assert.equal(await page.locator('#oc').isDisabled(),true);
  await page.locator('#oarea').selectOption('');
  assert.equal(await page.locator('#oc').inputValue(),defaultCaptain);
  assert.equal(await page.locator('#oc').isDisabled(),false);
  await page.locator('#oarea').selectOption(area);
  await page.locator('#og').selectOption('دمشق');
  assert.equal(await page.locator('#oarea').inputValue(),'');
  assert.equal(await page.locator('#order-area-field').isVisible(),false);
  await page.locator('#og').selectOption(province);
  await page.locator('#oarea').selectOption(area);
  await page.locator('#oa').fill(street);
  await page.locator('[data-aw="new-next"]').click();
  await page.evaluate(()=>addRow('orows'));
  await page.locator('[data-aw="new-step"][data-value="3"]').click();
  await page.locator('#aw-review').getByText([province,area,street].join('، '),{exact:true}).waitFor();
  await page.locator('#aw-review').getByText('كابتن 2',{exact:true}).waitFor();
  await page.evaluate(()=>{
   fixtures.deliveryCoverage.areas.find(area=>area.captain_override).captain_override.delivery_fee=6000;
   fixtures.writeError={code:'P0015',message:'تغيّر إسناد المنطقة. راجع الكابتن وأجور التوصيل وأعد الحفظ'};
  });
  await page.locator('[data-aw="new-next"]').click();
  await page.waitForFunction(()=>document.getElementById('aw-save-error').textContent.includes('تغيّر إسناد المنطقة'));
  assert.equal(await page.locator('#on').inputValue(),'زبون المنطقة');
  assert.equal(await page.locator('#oc').isDisabled(),true);
  assert.equal(await page.evaluate(()=>orderDeliveryFee()),6000);
  await page.evaluate(()=>{fixtures.writeError=null;});
  await page.locator('[data-aw="new-next"]').click();
  await page.getByRole('heading',{name:'تم إنشاء الطلب',exact:true}).waitFor();
  const payload=await page.evaluate(()=>fixtures.calls.filter(call=>call.rpc==='submit_order').at(-1).args.p_details);
  assert.equal(payload.p_governorate,province);
  assert.equal(payload.p_address,[area,street].join('، '));
  assert.equal(payload.p_captain,exceptionCaptain);
  assert.equal(payload.p_area_name,area);
  assert.deepEqual(payload.p_area_route,{captain_id:exceptionCaptain,available:true,delivery_fee:6000});

  await page.setViewportSize({width:1100,height:844});
  await page.locator('#side').getByRole('button',{name:'المستودعات',exact:true}).click();
  await page.getByRole('button',{name:'المحافظات والمناطق',exact:true}).click();
  await page.getByRole('heading',{name:'المحافظات والمناطق',exact:true}).waitFor();
  await page.evaluate(()=>go('new'));
  await page.locator('#nm_s').click();
  await page.locator('#og').selectOption(province);
  await page.locator('#oarea').selectOption(area);
  await page.locator('#oa').fill([area,street].join('، '));
  await page.locator('#on').fill('زبون الشحنة');
  await page.locator('#op').fill('0944000001');
  await page.locator('#ocar').selectOption({label:'قدموس'});
  await page.evaluate(()=>addRow('orows'));
  await page.getByRole('button',{name:'إنشاء الطلب',exact:true}).click();
  await page.waitForFunction(()=>fixtures.calls.some(call=>call.rpc==='submit_order'&&call.args.p_kind==='shipping'));
  const shipment=await page.evaluate(()=>fixtures.calls.find(call=>call.rpc==='submit_order'&&call.args.p_kind==='shipping').args.p_details);
  assert.equal(shipment.p_address,[area,street].join('، '));
  assert.equal(Object.hasOwn(shipment,'p_area_name'),false);
  await page.evaluate(()=>go('coverage'));
  await page.getByLabel('عرض مناطق المحافظة').selectOption(province);
  await page.getByRole('button',{name:`تعديل الاستثناء لمنطقة ${area}`,exact:true}).click();
  await page.getByRole('button',{name:'العودة لإسناد المحافظة',exact:true}).click();
  await page.getByRole('button',{name:`إضافة استثناء لمنطقة ${area}`,exact:true}).waitFor();
  assert.match(await page.locator('#coverage-areas').innerText(),/إسناد المحافظة/);
  console.log('Coverage creation, rule setup and removal, mobile assignment and quote refresh, and desktop shipping passed.');
 }finally{await page.close();}
}

async function verifyLegacyOrderEditing(context,origin){
 const page=await context.newPage();
 try{
  await page.goto(origin+'/admin.html');
  await populate(page,'orders');
  const legacy=await page.evaluate(()=>{
   D.deliveryCoverage={governorates:['دمشق','حلب'],areas:[{governorate:'دمشق',name:'المزة'}]};
   const [delivery, shipment, noProvince]=D.orders;
   Object.assign(delivery,{status:'assigned',governorate:'محافظة سابقة خارج القائمة',map_url:'https://maps.example.test/old'});
   delivery.order_items=[{...delivery.order_items[0],product_id:D.products[0].id}];
   Object.assign(shipment,{fulfillment:'shipping',ship_status:'in_transit',stock_out:true,waybill:'OLD-1001',carrier_id:D.carriers[0].id});
   Object.assign(noProvince,{governorate:null,customer_address:'قرب المخفر القديم'});
   noProvince.order_items=[{...noProvince.order_items[0],product_id:D.products[0].id}];
   return [delivery,shipment,noProvince];
  });
  for(const order of legacy){
   await page.evaluate(id=>openOrder(id),order.id);
   const details=page.locator('#modal .order-details');
   await details.getByText(order.customer_address,{exact:true}).waitFor();
   if(order.governorate)await details.getByText(order.governorate,{exact:true}).waitFor();
   if(order.waybill)await details.getByText(order.waybill,{exact:true}).waitFor();
   await details.getByRole('button',{name:/تعديل الطلب/}).click();
   assert.equal(await page.locator('#eg').inputValue(),order.governorate||'');
   assert.equal(await page.locator('#ea').inputValue(),order.customer_address);
   assert.equal(await page.locator('#em2').inputValue(),order.map_url||'');
   assert.equal(await page.locator('#oarea').count(),0);
   if(order.stock_out)assert.equal(await page.locator('#erows').count(),0);
   else assert.equal(Number(await page.locator('#erows .pr').inputValue()),order.order_items[0].unit_price);
   await page.locator('#en').fill('اسم زبون مصحح');
   await page.locator('#modal').getByRole('button',{name:'حفظ التعديلات',exact:true}).click();
   await page.locator('#modal').waitFor({state:'hidden'});

   const payload=await page.evaluate(()=>fixtures.calls.filter(call=>call.rpc==='edit_order').at(-1).args);
   assert.equal(payload.p_order,order.id);
   assert.equal(payload.p_info.governorate,order.governorate||'');
   assert.equal(payload.p_info.address,order.customer_address);
   assert.equal(payload.p_info.map_url,order.map_url||'');
   assert.equal(Object.hasOwn(payload,'p_items'),false);
  }
  console.log('Legacy delivery, in-transit shipment and order without a governorate retained their original location and item data through edit.');
 }finally{await page.close();}
}

(async()=>{
 const {server,origin}=await serve();let browser;
 try{
  await fs.mkdir('test-results/admin-workspace',{recursive:true});browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'Asia/Amman',reducedMotion:'reduce'}),errors=[];
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));await route(context,origin);
  for(const width of [320,360,390,430,600]){
   const p=await context.newPage();await p.setViewportSize({width,height:844});await p.goto(origin+'/admin.html');await populate(p,'stock');
   for(const screen of ['stock','warehouses','marketers','captains','products','profit','stats','customers','carriers','settings']){
    await p.evaluate(screen=>go(screen),screen);await p.locator('.aw-page').waitFor();await p.locator('.aw-skeleton').waitFor({state:'detached'});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'/'+screen+' overflow');
    assert.equal(await p.locator('#main table').count(),0,screen+' has intentional phone components');
    if(width===390){await p.screenshot({path:`test-results/admin-workspace/after-${screen}.png`});await p.screenshot({path:`test-results/admin-workspace/full-${screen}.png`,fullPage:true});}
   }
   await p.evaluate(()=>go('new'));await p.locator('#on').fill('اسم عميل طويل جدًا لاختبار وضوح العناوين');await p.locator('#op').fill('0944000000');await p.locator('#oa').fill('عنوان تفصيلي طويل لاختبار لوحة المفاتيح والتمرير');
   await p.locator('[data-aw="new-next"]').click();await p.evaluate(()=>{addRow('orows');document.querySelector('#orows .q').value='2';document.querySelector('#orows .pr').value='26000';upd();});
   await p.locator('[data-aw="new-step"][data-value="2"]').click();await p.locator('[data-aw="new-step"][data-value="3"]').click();
   assert.equal(await p.locator('#on').inputValue(),'اسم عميل طويل جدًا لاختبار وضوح العناوين');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(width===390)await p.screenshot({path:'test-results/admin-workspace/after-new-review.png'});await p.close();
   console.log(width+'px: all administration destinations, long names and retained order stages verified');
  }
  await verifyCoverage(context,origin);
  await verifyLegacyOrderEditing(context,origin);
  const p=await context.newPage();await p.goto(origin+'/admin.html');await populate(p,'stock');
  await p.locator('#aw-stock-q').fill('فيتامين');assert.equal(await p.locator('#aw-stock-list .aw-record').count(),1);await p.locator('[data-aw="stock-filters"]').click();await p.locator('#aw-stock-wh').selectOption('00000000-0000-0000-0000-000000000101');await p.locator('[data-aw="stock-apply"]').click();assert.match(await p.locator('#aw-stock-list').innerText(),/مخزون منخفض/);
  await p.evaluate(()=>go('warehouses'));await p.locator('[data-aw="warehouse"]').first().click();await p.locator('[data-aw="warehouse-tab"][data-value="invoices"]').click();await p.locator('[data-aw="warehouse-more"]').waitFor();assert.equal(await p.locator('#aw-wh-body article').count(),30);
  await p.locator('[data-aw="invoice-detail"]').first().click();assert.match(await p.locator('.aw-sheet').innerText(),/المرجع الداخلي/);assert.equal(await p.locator('#app').getAttribute('inert'),'');await p.keyboard.press('Escape');assert.equal(await p.locator('#app').getAttribute('inert'),null);
  await p.locator('[data-aw="warehouse-more"]').click();await p.waitForFunction(()=>document.querySelectorAll('#aw-wh-body article').length===60);assert.equal(await p.locator('#aw-wh-body article').count(),60);
  await p.locator('[data-aw="warehouse-filters"]').click();await p.locator('#aw-w-from').fill('2026-12-20');await p.locator('#aw-w-to').fill('2026-01-01');await p.locator('[data-aw="warehouse-apply"]').click();assert.match(await p.locator('#aw-filter-error').innerText(),/البداية/);await p.keyboard.press('Escape');
  await p.evaluate(()=>fixtures.fail=true);await p.locator('[data-aw="warehouse-tab"][data-value="movements"]').click();await p.locator('[data-aw="warehouse-retry"]').waitFor();assert.match(await p.locator('#aw-wh-body').innerText(),/لم تكتمل القراءة/);await p.evaluate(()=>fixtures.fail=false);await p.locator('[data-aw="warehouse-retry"]').click();await p.locator('.aw-move').first().waitFor();assert.equal(await p.locator('.aw-move').count(),30);
  await p.evaluate(async()=>{fixtures.tables.stock_movements.unshift({...fixtures.tables.stock_movements[0],id:'00000000-0000-0000-0000-000000009999',note:'حركة حديثة'});await appRefresh.manual();});assert.match(await p.locator('#aw-wh-body').innerText(),/حركة حديثة/);
  const query=await p.evaluate(()=>fixtures.calls.filter(c=>c.table==='stock_movements').at(-1));assert.ok(query.filters.some(x=>x[1]==='warehouse_id'));assert.deepEqual(query.range,[0,30]);
  await p.evaluate(()=>go('profit'));await p.locator('[data-aw="profit-filters"]').waitFor();await p.evaluate(async()=>{const row=fixtures.profit.find(r=>r.status==='delivered');window.beforeProfit=AdminWorkspace.profitSummary().totals.adm;row.qty++;await appRefresh.manual();});assert.equal(await p.evaluate(()=>AdminWorkspace.profitSummary().totals.adm),await p.evaluate(()=>beforeProfit+7000));const before=await p.evaluate(()=>AdminWorkspace.profitSummary());assert.equal(before.loss,7000);await p.locator('[data-aw="profit-filters"]').click();await p.locator('#aw-p-product').selectOption('00000000-0000-0000-0000-000000000001');await p.locator('[data-aw="profit-apply"]').click();const after=await p.evaluate(()=>AdminWorkspace.profitSummary());assert.equal(after.loss,0);assert.ok(after.rows.every(r=>r.product_id==='00000000-0000-0000-0000-000000000001'));
  await p.evaluate(()=>{fixtures.paymentFail=true;go('carriers');});await p.locator('[data-aw="retry"]').waitFor();assert.equal(await p.locator('.aw-metric').count(),0);await p.evaluate(()=>fixtures.paymentFail=false);
  await p.evaluate(()=>go('new'));await p.locator('[data-aw="new-next"]').click();assert.equal(await p.locator('#on').getAttribute('aria-invalid'),'true');await p.locator('#on').fill('زبون الاختبار');await p.locator('#op').fill('0944000000');await p.locator('[data-aw="new-step"][data-value="1"]').click();await p.evaluate(()=>{addRow('orows');document.querySelector('#orows .pr').value='26000';upd();});await p.locator('#orows .q').fill('2');
  await p.setViewportSize({width:1000,height:844});assert.equal(await p.locator('#on').inputValue(),'زبون الاختبار');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.setViewportSize({width:390,height:844});assert.equal(await p.locator('#on').inputValue(),'زبون الاختبار');
  // Live notifications must not render away a draft, and the same event is announced once.
  await p.evaluate(()=>{const n={id:991,order_id:D.orders[0].id,kind:'new_order',title:'طلب جديد',body:'وصل طلب جديد',read_by:[],created_at:new Date().toISOString()};AdminWorkspace.realtimeNotification(n);AdminWorkspace.realtimeNotification(n);});await p.locator('#aw-arrival').waitFor();assert.equal(await p.locator('#aw-arrival').count(),1);assert.equal(await p.locator('#on').inputValue(),'زبون الاختبار');assert.equal(await p.evaluate(()=>appRefresh.safe()),false);
  await p.locator('[data-aw="arrival-close"]').click();await p.evaluate(()=>{void go('stock');});await p.locator('.dlg #dc').click();assert.equal(await p.locator('#aw-order-form').count(),1);
  await p.locator('[data-aw="new-step"][data-value="3"]').click();await p.evaluate(()=>{fixtures.hold=true;fixtures.calls=[];});await p.locator('[data-aw="new-next"]').click();await p.evaluate(()=>{AdminWorkspace.saveNewOrder();AdminWorkspace.saveNewOrder();});assert.equal(await p.evaluate(()=>fixtures.calls.filter(c=>c.rpc==='submit_order').length),1);assert.equal(await p.locator('#on').isDisabled(),true);
  await p.evaluate(()=>fixtures.complete({data:fixtures.created,error:null}));await p.locator('.aw-success').waitFor();assert.match(await p.locator('.aw-success').innerText(),/أكّد الخادم/);assert.equal(await p.evaluate(()=>AdminWorkspace.hasDraft()),false);
  await p.locator('[data-aw="new-another"]').click();assert.equal(await p.locator('#on').inputValue(),'');
  // Connection failures retain values; an unknown outcome is never silently retried.
  await p.locator('#on').fill('زبون الشبكة');await p.locator('#op').fill('0944000000');await p.locator('[data-aw="new-step"][data-value="1"]').click();await p.evaluate(()=>{addRow('orows');fixtures.hold=false;fixtures.writeError={code:'P0001',message:'اختبار رفض الخادم'};});await p.locator('[data-aw="new-step"][data-value="3"]').click();await p.locator('[data-aw="new-next"]').click();await p.waitForFunction(()=>document.getElementById('aw-save-error').textContent.includes('رفض الخادم'));assert.equal(await p.locator('#on').inputValue(),'زبون الشبكة');
  await p.evaluate(()=>{fixtures.calls=[];Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});});await p.locator('[data-aw="new-next"]').click();assert.equal(await p.evaluate(()=>fixtures.calls.filter(c=>c.rpc==='submit_order').length),0);assert.match(await p.locator('#aw-save-error').innerText(),/لا يوجد اتصال/);
  await p.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});fixtures.writeError=null;fixtures.hold=true;window.originalTimer=window.setTimeout;window.setTimeout=(f,n,...a)=>originalTimer(f,n===20000?30:n,...a);});await p.locator('[data-aw="new-next"]').click();await p.waitForFunction(()=>!document.getElementById('aw-uncertain').hidden);await p.evaluate(()=>{window.setTimeout=originalTimer;});await p.locator('[data-aw="new-next"]').click();assert.equal(await p.evaluate(()=>fixtures.calls.filter(c=>c.rpc==='submit_order').length),1);assert.equal(await p.locator('#on').inputValue(),'زبون الشبكة');
  await p.evaluate(()=>{AdminWorkspace.reset();fixtures.hold=false;go('new');});await p.locator('#on').fill('زبون الشحن');await p.locator('#op').fill('0944000000');await p.locator('[data-aw="new-step"][data-value="1"]').click();await p.evaluate(()=>{addRow('orows');document.querySelector('#orows .q').value='2';document.querySelector('#orows .pr').value='26000';upd();});await p.locator('[data-aw="new-step"][data-value="2"]').click();await p.locator('[data-aw="new-mode"][data-value="shipping"]').click();await p.locator('#ocar').selectOption('00000000-0000-0000-0000-000000000601');await p.locator('[data-aw="new-step"][data-value="3"]').click();assert.equal(await p.locator('#og').getAttribute('aria-invalid'),'true');assert.equal(await p.locator('.aw-order-section:not([hidden])').getAttribute('data-step'),'0');await p.locator('#og').selectOption('دمشق');await p.locator('[data-aw="new-step"][data-value="2"]').click();await p.locator('#ocost').fill('7000');await p.locator('#ofee').fill('9000');await p.locator('[data-aw="new-step"][data-value="3"]').click();await p.evaluate(()=>fixtures.calls=[]);await p.locator('[data-aw="new-next"]').click();await p.locator('.aw-success').waitFor();const shipment=await p.evaluate(()=>fixtures.calls.find(c=>c.rpc==='submit_order'&&c.args.p_kind==='shipping').args.p_details);assert.equal(shipment.p_cost,7000);assert.equal(shipment.p_fee,9000);assert.equal(shipment.p_items[0].qty,2);assert.equal(shipment.p_items[0].unit_price,26000);assert.equal(shipment.p_wh,'00000000-0000-0000-0000-000000000101');
  await p.evaluate(()=>{AdminWorkspace.reset();go('stock');});await p.locator('[data-aw="stock-filters"]').click();await p.keyboard.press('Escape');
  await p.evaluate(()=>{D.notifs=[{id:555,title:'تحديث حساب',body:'تفاصيل',kind:'payment',created_at:new Date().toISOString(),read_by:[]}];go('notifs');});await p.locator('[data-dn="read-all"]').click();await p.waitForFunction(()=>!D.notifs.some(n=>notificationCenter.unread(n)));assert.equal(await p.locator('.dn-unread').count(),0);await p.keyboard.press('Escape');
  // Reduced motion and 200% text preserve usable layouts.
  await p.evaluate(()=>{AdminWorkspace.reset();go('marketers');document.documentElement.style.fontSize='200%';});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.evaluate(()=>{ACC={role:'staff',perms:['create_orders']};AdminWorkspace.reset();renderNav();go('new');});assert.equal(await p.locator('[data-aw="customer-pick"],#omk,#oc,#shpbox').count(),0);assert.equal(await p.locator('.aw-metrics').count(),0);await p.evaluate(()=>go('profit'));assert.equal(await p.locator('#aw-order-form').count(),1);
  await p.locator('#admin-more-toggle').click();
  assert.equal(await p.locator('[data-aw-more-destination]').count(),1);
  await p.locator('[data-aw-more-destination="settings"]').click();
  assert.equal(await p.locator('#main').getByRole('button',{name:'تسجيل الخروج'}).isVisible(),true);
  assert.equal(await p.locator('#main').getByRole('button',{name:'الحسابات والصلاحيات'}).count(),0);
  await p.close();assert.deepEqual(errors,[]);await context.close();console.log('Filters, warehouse pagination/error/retry, financial scope, dialogs, drafts, live events, single submit, confirmation, large text and staff authorization passed.');
  // Before screenshots use the exact pre-change source with the same fixtures.
  const beforeContext=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Amman'});await route(beforeContext,origin);
  for(const screen of ['stock','warehouses','profit','stats','marketers','captains','new']){const before=await beforeContext.newPage();await before.goto(origin+'/before.html');await populate(before,screen);await before.screenshot({path:`test-results/admin-workspace/before-${screen}.png`});await before.close();}await beforeContext.close();
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});

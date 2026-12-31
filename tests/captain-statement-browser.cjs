const assert=require('node:assert/strict');
const {populate}=require('./workspace-fixture.cjs');

// The same recorded charges and returns must appear on both sides of the account.
async function fixture(captain){
  if(captain){
    me={id:'capt-1',name:'سامر أحمد',email:'captain@example.test'};
    $('login').style.display='none';$('app').style.display='block';hideSplash();go('acc');
  }
  const person=captain?me:D.captains[0],captain_id=person.id;
  person.name='سامر أحمد';
  CUR='ل.س';D.settings.business_name='الصحة والجمال · نموذج تجريبي';
  const time=(d,h)=>'2026-'+(d===0?'11-28':'12-'+String(d).padStart(2,'0'))+'T'+h+':00+03:00';
  const data=[[98,'سمر',135,0,'10:00'],[104,'رنا خالد',145,1,'14:20'],[109,'يمنى علي',95,2,'11:10'],
    [115,'مريم عادل',170,6,'14:00'],[124,'هدى أحمد',80,9,'12:15'],[132,'سارة محمود',110,10,'16:35'],
    [140,'غنى سعيد',135,14,'15:30'],[155,'مرح عمر',155,16,'13:45'],[163,'حنين خالد',125,19,'11:10'],
    [171,'روان حسن',75,20,'15:30'],[192,'ميس يوسف',210,24,'14:20'],[206,'ليان محمد',160,29,'16:15']];
  const items=data.map(([order_no,customer_name,v,d,h])=>({id:'o'+order_no,order_no,customer_name,items_total:v*1000,
    owed_amount:v*1000,list_total:(v-(order_no===132?5:0))*1000,delivery_fee:10000,delivered_at:time(d,h)}));
  const returns=[{...items.splice(2,1)[0],captain_id,status:'returned',status_at:time(8,'12:15')}];
  const payments=[[0,50,'18:00'],[4,200,'10:20'],[12,220,'13:00'],[18,350,'15:40'],[27,400,'12:25']].map(([d,v,h])=>
    ({id:'pay'+d,amount:v*1000,created_at:time(d,h),note:'ملاحظة خاصة',captain_id}));
  const balance=window.testBalance={captain_id,delivered_total:1500000,delivered_count:11,paid_total:1220000,balance:280000,
    fees_total:110000,sales_total:1500000,list_total:1495000,variance:5000};
  sb.rpc=(name,args)=>({abortSignal:async()=>name==='captain_statement'&&args.p_captain===captain_id?
    {data:{orders:items,payments,balance}}:{error:true}});
  sb.from=table=>{
    const filter={};
    const q={select:()=>q,eq:(k,v)=>{filter[k]=v;return q;},order:()=>q,range:()=>q,
      abortSignal:async()=>table==='orders'&&filter.captain_id===captain_id&&filter.status==='returned'?{data:returns,count:1}:{error:true}};
    return q;
  };
}
module.exports=async(context,origin)=>{
  for(const captain of [false,true]){
    const p=await context.newPage(),errors=[];
    p.setDefaultTimeout(6500);
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await p.goto(origin+(captain?'/captain.html':'/admin.html'));
    if(!captain)await populate(p,'captains');
    else await p.waitForFunction(()=>document.getElementById('splash').classList.contains('off'));
    await p.evaluate(fixture,captain);
    await p.locator(captain?'.cs-open':'[data-aw="captain-statement"]').first().click();
    await p.locator('.ms-form summary').click();
    const input=k=>p.locator('.ms-form [name='+k+']');
    await input('from').fill('2026-12-01');
    await input('to').fill('2026-12-31');
    const proof=p.locator('.ms-proof');
    assert.doesNotMatch(await proof.innerText(),/ملاحظة خاصة|المسوّقة/);
    assert.deepEqual(await proof.locator('.ms-running bdi').allTextContents(),
      [230,325,125,295,200,280,390,170,305,460,110,235,310,520,120,280].map(n=>(n*1000).toLocaleString('en-US')));
    assert.equal(await proof.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    const output=key=>p.locator('[data-file='+key+']').click();
    await p.evaluate(()=>{pushClient.native={embedded:true};});
    const [print]=await Promise.all([p.waitForEvent('popup'),output('print')]);
    await print.locator('svg').first().waitFor();
    const pages=await print.locator('svg').evaluateAll(pages=>pages.map(svg=>[...svg.querySelectorAll('text')].map(t=>t.textContent)));
    assert.equal(pages.length,2);
    const carry=pages[0][pages[0].indexOf('رصيد مرحّل إلى الصفحة التالية')+1];
    assert.equal(carry,pages[1][pages[1].indexOf('رصيد منقول من الصفحة السابقة')+1]+' ل.س');
    assert.ok(pages[1].includes('280,000 ل.س'));
    assert.equal(pages.flat().filter(t=>/تسليم طلب|إرجاع طلب|دفعة للإدارة/.test(t)).length,16);
    const pdf=await print.pdf({path:'test-results/statement/captain-'+(captain?'self':'admin')+'.pdf',preferCSSPageSize:true,printBackground:true});
    assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g).length,2);
    await print.close();
    await input('names').uncheck();
    assert.doesNotMatch(await proof.innerText(),/رنا خالد/);
    await input('prices').check();
    assert.match(await proof.innerText(),/105,000/);
    await input('kind').selectOption('payment');
    assert.equal(await proof.locator('.ms-entry').count(),4);
    assert.equal(await proof.locator('.ms-running').count(),0);
    if(captain)assert.equal(await input('notes').count(),0);
    else{
      await input('notes').check();
      assert.match(await proof.innerText(),/ملاحظة خاصة/);
      assert.ok(await p.locator('[data-file=share]').isHidden());
    }
    await p.evaluate(()=>testBalance.balance++);
    await p.locator('[data-cs=refresh]').click();
    await p.locator('.ms-empty[role=alert]').waitFor();
    assert.equal(await p.locator('[data-file]').count(),0);
    await p.locator('[data-cs=close]').click();
    await p.evaluate(captain=>{if(!captain)ACC.role='staff';CaptainStatement.open({id:'another'});},captain);
    assert.equal(await p.locator('#modal .ms-sheet').count(),0);
    assert.deepEqual(errors,[]);
    await p.close();
  }
  console.log('Captain statement passed on both sides');
};

/* A read-only captain ledger. All amounts are integer hundredths until presentation. */
globalThis.CaptainStatement=(()=>{
  const labels={delivery:'تسليم طلب',returned:'إرجاع طلب',payment:'دفعة للإدارة'};
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Damascus',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const stamp=t=>clock.format(t).replace(', ',' · ');
  const day=t=>stamp(t).slice(0,10).split('/').reverse().join('-');
  const date=s=>s.split('-').reverse().join('/');
  const money=n=>'\u2066'+(n/100).toLocaleString('en-US',{maximumFractionDigits:2})+'\u2069';
  const check=ok=>{if(!ok)throw Error('Incomplete captain statement');};
  function cents(value){
    const match=/^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
    check(match);
    const n=Number(match[2]+(match[3]||'').padEnd(2,'0'));
    check(Number.isSafeInteger(n));
    return match[1]?-n:n;
  }
  const sum=(rows,key)=>rows.reduce((n,r)=>{const next=n+(r[key]??0);check(Number.isSafeInteger(next));return next;},0);
  function project(id,{balance:b,orders,payments},returns){
    check(id&&b?.captain_id===id&&[orders,payments,returns].every(Array.isArray));
    const seen=new Set(),rows=[];
    function unique(key,item){
      check(item.id&&!seen.has(key+item.id));
      seen.add(key+item.id);
    }
    function order(o,returned){
      unique('o',o);
      check((o.captain_id===id||(!returned&&o.captain_id==null))&&(returned?o.status==='returned':o.status==null||o.status==='delivered'));
      if(returned&&!o.delivered_at)return; // No previous charge to reverse.
      const t=Date.parse(o.delivered_at||o.status_at||o.created_at);
      check(Number.isFinite(t)&&o.order_no!=null);
      const actual=cents(o.items_total),list=cents(o.list_total);
      // The pricing policy can change after delivery. Use the recorded liability.
      const owed=cents(o.owed_amount??o.items_total),fee=cents(o.delivery_fee);
      const common={id:o.id,customerName:o.customer_name,orderNo:String(o.order_no),actual,list,fee,variance:actual-list};
      rows.push({...common,kind:'delivery',t,amount:owed});
      if(returned){
        const at=Date.parse(o.status_at);
        check(at>=t);
        rows.push({...common,kind:'returned',t:at,original:t,amount:-owed});
      }
    }
    orders.forEach(o=>order(o,false));
    returns.forEach(o=>order(o,true));
    for(const p of payments){
      unique('p',p);
      const t=Date.parse(p.created_at),amount=cents(p.amount);
      check(p.captain_id===id&&Number.isFinite(t)&&amount>0);
      rows.push({id:p.id,kind:'payment',t,amount:-amount,note:p.note});
    }
    const priority={delivery:0,returned:1,payment:2};
    rows.sort((a,b)=>a.t-b.t||priority[a.kind]-priority[b.kind]||String(a.id).localeCompare(String(b.id)));
    let balance=0,sequence=0;
    for(const row of rows){
      if(row.kind==='payment')row.paymentRef='P-'+String(++sequence).padStart(3,'0');
      row.when=stamp(row.t);
      row.day=day(row.t);
      row.before=balance;
      row.after=balance+=row.amount;
      check(Number.isSafeInteger(balance));
    }
    const all=totals(rows);
    check(orders.length===Number(b.delivered_count)&&balance===cents(b.balance)&&all.netOwed===cents(b.delivered_total)&&
      -all.paid===cents(b.paid_total)&&all.fees===cents(b.fees_total)&&all.sales===cents(b.sales_total)&&
      all.list===cents(b.list_total)&&all.variance===cents(b.variance));
    return {rows,account:balance,asOf:Date.now()};
  }
  function totals(rows){
    const delivered=rows.filter(r=>r.kind==='delivery'),returned=rows.filter(r=>r.kind==='returned');
    const net=k=>sum(delivered,k)-sum(returned,k);
    const charged=sum(delivered,'amount'),reversed=sum(returned,'amount'),paid=sum(rows.filter(r=>r.kind==='payment'),'amount');
    return {charged,reversed,paid,netOwed:charged+reversed,net:sum(rows,'amount'),fees:net('fee'),
      sales:net('actual'),list:net('list'),variance:net('variance'),deliveries:delivered.length,returns:returned.length};
  }
  function report(book,{from='',to='',kind='',names=true,prices=false,notes=false,before=false}={}){
    check((!kind||Object.hasOwn(labels,kind))&&(!from||!to||from<=to));
    const opening=from?sum(book.rows.filter(r=>r.day<from),'amount'):0;
    const selected=book.rows.filter(r=>(!from||r.day>=from)&&(!to||r.day<=to)&&(!kind||r.kind===kind));
    const a=totals(selected),complete=!kind;
    const statement={...a,captain:true,complete,account:book.account,showBalance:complete,
      opening:complete?opening:null,closing:complete?opening+a.net:null};
    const rows=selected.map(r=>{
      const {kind,when,orderNo,paymentRef,amount}=r;
      const details=[],activity=labels[kind];
      if(kind==='payment'){
        if(notes&&r.note)details.push('ملاحظة الإدارة · '+r.note);
      }else{
        if(kind==='returned')details.push('تسليم '+stamp(r.original).slice(0,10));
        if(prices||r.variance)details.push('المثبّت '+money(r.list)+'  ·  الفعلي '+money(r.actual)+'  ·  الفرق '+money(r.variance));
      }
      return {kind,when,orderNo,paymentRef,activity,label:activity+(paymentRef?' '+paymentRef:''),details,amount,
        customerName:names?r.customerName:undefined,fee:kind==='returned'?-r.fee:r.fee,after:complete?r.after:null,before:complete&&before?r.before:null};
    });
    const period=from||to?(from?'من '+date(from):'منذ البداية')+(to?' إلى '+date(to):' حتى الآن'):'منذ البداية';
    const scope=[period,kind?labels[kind]:'كل الحركات',rows.length+' حركة'].join('  ·  ');
    const totalsList=complete?[['رصيد سابق',opening],['رصيد آخر الفترة',statement.closing]]:[['صافي النتائج',a.net]];
    totalsList.push(['مطلوب التسليمات',a.charged],['المرتجعات',a.reversed],['صافي المطلوب',a.netOwed],['دفعات للإدارة',-a.paid],
      ['صافي أجور التوصيل',a.fees],['فرق الأسعار',a.variance],['رصيد كامل الحساب',book.account]);
    return {statement,scope,rows,totals:totalsList,simple:true,internal:notes,asOf:stamp(book.asOf)};
  }

  async function read(id,signal){
    const {data,error}=await sb.rpc('captain_statement',{p_captain:id}).abortSignal(signal);
    check(!error&&data);
    // The RPC contains only currently delivered orders. Read every returned order
    // under the same user's RLS, rejecting overlapping/incomplete snapshots.
    const returns=[];
    let expected;
    do{
      const page=await sb.from('orders').select('id,captain_id,status,order_no,customer_name,items_total,owed_amount,list_total,delivery_fee,delivered_at,status_at',{count:'exact'})
        .eq('captain_id',id).eq('status','returned').order('id').range(returns.length,returns.length+499).abortSignal(signal);
      check(!page.error&&Array.isArray(page.data)&&Number.isSafeInteger(page.count));
      expected??=page.count;
      check(page.count===expected&&(page.data.length||!expected));
      returns.push(...page.data);
    }while(returns.length<expected);
    check(returns.length===expected);
    return project(id,data,returns);
  }

  let controller;
  function dispose(){controller?.abort();controller=null;}
  async function open(person){
    const admin=typeof ACC!=='undefined',id=person?.id,owner=admin?ME:me?.id;
    const allowed=()=>owner&&!authGate.blocked&&!offline.subscription.locked&&
      (admin?ME===owner&&ACC.role==='full':owner===id&&me?.id===owner);
    if(!id||!allowed())return;
    dispose();
    const request=controller=new AbortController(),modal=$('modal');
    modal.innerHTML=`<div class="sheet ms-sheet" dir="rtl" role="dialog" aria-label="كشف حساب الكابتن">
      <div class="sh-h"><div><small>كشف حساب الكابتن</small><b>${esc(person.name)}</b></div>
      <button data-cs="refresh" aria-label="تحديث">${ic('refresh')}</button><button data-cs="close" aria-label="إغلاق">${ic('x')}</button></div>
      <div class="ms-body"><p role="status">جارٍ مطابقة الحركات مع رصيد الحساب…</p></div></div>`;
    modal.style.display='flex';
    globalThis.AdminMotion?.sync();
    const root=modal.firstElementChild,body=root.lastElementChild;
    const valid=()=>controller===request&&root.isConnected&&allowed();
    root.querySelector('[data-cs=close]').onclick=()=>closeStatus();
    root.querySelector('[data-cs=refresh]').onclick=()=>{if(valid())open(person);};
    const timer=setTimeout(()=>request.abort(),20000);
    let book;
    try{
      check(!offline.readonly&&navigator.onLine);
      book=await read(id,request.signal);
      check(!request.signal.aborted&&!offline.readonly);
    }catch{
      if(valid())body.innerHTML='<div role="alert" class="ms-empty">تعذّر جلب السجل الكامل ومطابقة الرصيد. تحقّق من الاتصال وأعد التحديث.</div>';
      return;
    }finally{clearTimeout(timer);}
    if(!valid())return;
    body.innerHTML=`<details class="ms-form"><summary>الفترة ونوع الحركة وتفاصيل الكشف</summary>
      <form><div class="ms-grid"><label>من تاريخ<input type="date" name="from"></label><label>إلى تاريخ<input type="date" name="to"></label></div>
      <label>الحركات<select name="kind"><option value="">كل الحركات</option><option value="delivery">التسليمات</option><option value="returned">المرتجعات</option><option value="payment">الدفعات</option></select></label>
      <label><input name="names" type="checkbox" checked> اسم الزبون</label>
      <label><input name="prices" type="checkbox"> عرض السعر المثبّت والفعلي حتى عند التطابق</label>
      <label><input name="before" type="checkbox"> الرصيد قبل كل حركة في الكشف الكامل</label>
      ${admin?'<label><input name="notes" type="checkbox"> ملاحظات الدفعات في نسخة الإدارة فقط</label>':''}
      <button type="reset">منذ البداية</button></form></details>
      <div class="ms-proof"></div><div class="ms-actions">
        <button class="primary" data-file="pdf">حفظ PDF</button><button data-file="share">مشاركة</button>
        <button data-file="print">طباعة</button><button data-file="excel">Excel</button></div>`;
    const form=body.querySelector('form'),proof=body.querySelector('.ms-proof'),actions=body.querySelector('.ms-actions');
    let file;
    function render(){
      const f=new FormData(form),from=f.get('from'),to=f.get('to');
      file=null;
      actions.hidden=true;
      if(!valid())return;
      if(!form.checkValidity()||from&&to&&from>to){
        proof.textContent='تحقّق من تاريخ البداية والنهاية.';return;
      }
      const options={from,to,kind:f.get('kind'),names:f.has('names'),prices:f.has('prices'),before:f.has('before'),notes:admin&&f.has('notes')};
      file={...report(book,options),name:person.name,title:D.settings.business_name||'كشف الحساب',currency:CUR||'ل.س',
        logo:D.settings.statement_logo,issued:stamp(Date.now()),ref:'CAP-'+day(book.asOf).replaceAll('-','')+'-'+String(book.asOf).slice(-6)};
      proof.innerHTML=StatementFiles.html(file);
      actions.querySelector('[data-file=share]').hidden=file.internal;
      actions.hidden=false;
    }
    form.oninput=render;
    form.onsubmit=e=>e.preventDefault();
    form.onreset=()=>queueMicrotask(render);
    actions.onclick=async e=>{
      const mode=e.target.closest('[data-file]')?.dataset.file;
      if(!mode||!file||!valid()||actions.inert)return;
      actions.inert=true;
      try{await StatementFiles.output(file,mode);}
      catch{toast('تعذّر استخراج الكشف. أعد المحاولة.','err');}
      finally{actions.inert=false;}
    };
    render();
  }
  return {project,report,open,dispose};
})();

/* Admin-only statement. The payment dialog is the only financial write path. */
globalThis.MarketerStatement=(()=>{
  const L=MarketerLedger;
  const tabs={ledger:'الحركات',orders:'الطلبات',payments:'الدفعات'};
  const periods={all:'منذ البداية',today:'اليوم',yesterday:'أمس',week:'هذا الأسبوع',month:'هذا الشهر',previous:'الشهر الماضي',since:'منذ آخر دفعة',custom:'فترة مخصصة'};
  const dates={movement:'تاريخ الحركة',created:'إنشاء الطلب',delivered:'التسليم والاستحقاق'};
  const kinds={'':'كل الحركات',plus:'الموجب فقط',minus:'السالب فقط',returns:'المرتجعات والرسوم',...L.titles,review:'تحتاج مراجعة'};
  const fmt=n=>(Math.abs(n)/100).toLocaleString('en-US',{maximumFractionDigits:2});
  const signed=n=>(n<0?'−':n>0?'+':'')+fmt(n);
  const tone=n=>n<0?'minus':n>0?'plus':'zero';
  const amount=n=>`<bdi dir="ltr" class="ms-money ${tone(n)}">${signed(n)}</bdi>`;
  const date=t=>new Date(t).toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'});
  const stamp=t=>date(t)+' · '+new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
  const btn=(action,label,val='',cls='')=>`<button type="button" class="${cls}" data-ms="${action}" data-value="${esc(val)}">${label}</button>`;
  const pair=(label,value)=>`<div class="ms-pair"><span>${esc(label)}</span><strong>${value}</strong></div>`;
  const option=(options,value)=>Object.entries(options).map(([v,l])=>`<option value="${esc(v)}" ${value===v?'selected':''}>${esc(l)}</option>`).join('');
  const input=(key,label,type,value,extra='')=>`<label>${label}<input type="${type}" name="${key}" value="${esc(value)}" ${extra}></label>`;
  const select=(key,label,options,value)=>`<label>${label}<select name="${key}">${option(options,value)}</select></label>`;
  const defaults=()=>({period:'all',date:'movement'});
  const status=n=>n<0?'رصيد عليها':n>0?'المستحق لها':'الحساب متوازن';
  const fields='id,marketer_id,order_no,customer_name,customer_phone,governorate,status,status_at,created_at,delivered_at,items_total,list_total,delivery_fee,carrier_id,waybill,shipping_return_cost,shipping_return_payer,order_items(qty,unit_price,products(name))';
  let active;
  function dispose(){
    active?.controller.abort();
    active=null;
  }
  async function open(id,previous){
    if(ACC.role!=='full'||authGate.blocked)return;
    const person=D.marketers.find(m=>m.id===id);
    if(!person)return;
    dispose();
    const modal=$('modal');
    modal.innerHTML='<div class="sheet ms-sheet" dir="rtl"><div class="sh-h"><b>كشف الحساب</b></div><div class="ms-body"></div></div>';
    modal.style.display='flex';
    const root=modal.firstElementChild, body=root.lastElementChild;
    const state=active={id,person,root,body,user:ME,controller:new AbortController(),f:previous?.f||defaults(),tab:previous?.tab||'ledger',selected:new Set(),limit:24};
    const valid=()=>active===state&&root.isConnected&&ME===state.user&&ACC.role==='full'&&!authGate.blocked;
    root.firstElementChild.innerHTML=`<div><small>كشف الحساب</small><b>${esc(person.name)}</b></div>${btn('refresh',ic('refresh')+'<span>تحديث</span>') }${btn('close',ic('x')+'<span>إغلاق</span>')}`;
    body.innerHTML='<p role="status">جارٍ جلب السجل الكامل ومطابقة الرصيد…</p>';
    root.addEventListener('click',e=>{
      const b=e.target.closest('[data-ms]');
      if(b&&valid())Promise.resolve(action(state,b.dataset.ms,b.dataset.value)).catch(()=>toast('تعذّر إكمال العملية. أعد المحاولة.','err'));
    });
    root.addEventListener('change',e=>{if(valid())change(state,e.target);});
    root.addEventListener('submit',e=>{e.preventDefault();if(valid())apply(state,e.target);});
    AdminMotion.sync();
    try{
      if(offline.readonly||!navigator.onLine)throw Error();
      const page=(table,columns,key='id')=>readPages(()=>sb.from(table).select(columns).eq('marketer_id',id).order(key),state.controller.signal);
      const results=await Promise.all([page('orders',fields),page('order_profits','order_id,marketer_id,capital,profit,status,items_total,delivered_at','order_id'),
        page('marketer_payments','id,marketer_id,created_at,amount,note'),
        timedRead(sb.from('marketer_balances').select('*').eq('marketer_id',id).maybeSingle(),15000,state.controller.signal)]);
      if(!valid())return;
      if(offline.readonly||results.some(r=>r.error))throw Error();
      const [orders,profits,pays,account]=results.map(r=>r.data);
      if(account?.marketer_id!==id||[orders,profits,pays].some(rows=>rows.some(r=>r.marketer_id!==id)))throw Error();
      state.book=L.project(orders,profits,pays,account);
      state.asOf=Date.now();
      render(state);
    }catch{
      if(valid())body.innerHTML=`<div class="ms-empty" role="alert">تعذّر التحقق من اكتمال الكشف ومطابقته للرصيد. تأكد من الاتصال ثم أعد المحاولة.${btn('refresh','إعادة المحاولة','','primary')}</div>`;
    }
  }
  function scope(s){
    const {f,book}=s;
    const text=[f.period==='since'&&book.lastPayment?'بعد دفعة '+stamp(book.lastPayment.at):f.period==='since'?'منذ البداية · لم تسجّل دفعات':periods[f.period]];
    if(f.from||f.to)text.push((f.from||'البداية')+' — '+(f.to||'الآن'));
    if(f.date!=='movement')text.push(dates[f.date]);
    if(f.kind)text.push(kinds[f.kind]);
    if(f.status)text.push(ST[f.status]);
    if(f.carrier)text.push(carName(f.carrier));
    if(f.gov)text.push(f.gov);
    if(f.product)text.push(f.product);
    if(f.min||f.max)text.push('القيمة المطلقة '+(f.min||'0')+' – '+(f.max||'∞'));
    if(f.q)text.push('بحث مخصص');
    return text.join(' · ');
  }
  const products=r=>r.o.order_items.map((i,k)=>r.products[k]+' × '+i.qty+' ('+moneyText(i.unit_price)+')').join('، ');
  function details(r){
    let out=pair('وقت الحركة',esc(stamp(r.at)));
    if(r.posted)out+=pair('الرصيد قبلها',amount(r.before))+pair('الرصيد بعدها',amount(r.after));
    if(r.p)return out+pair('مرجع الدفعة',esc(r.p.id))+pair('الملاحظة',esc(r.p.note||'دون ملاحظة'));
    const o=r.o;
    out+=pair('حالة الطلب الآن',esc(ST[o.status]))+pair('تاريخ الإنشاء',esc(stamp(r.created)))+
      (r.delivered?pair('التسليم',esc(stamp(r.delivered))):'')+
      pair('الزبون',esc(o.customer_name))+pair('الهاتف',esc(o.customer_phone))+pair('المحافظة',esc(o.governorate))+
      (o.carrier_id?pair('الشركة',esc(carName(o.carrier_id)))+pair('البوليصة',esc(o.waybill)):'')+
      pair('المنتجات وسعر الوحدة',esc(products(r)))+pair('سعر البيع',money(o.items_total))+pair('رأس المال',money(r.capital/100))+
      pair('أجور التوصيل',money(o.delivery_fee));
    if(o.list_total!=null&&Number(o.list_total)!==Number(o.items_total))out+=pair('فرق البيع عن القائمة',amount(L.cents(o.items_total)-L.cents(o.list_total)));
    if(o.shipping_return_payer)out+=pair('أجرة الإرجاع',money(o.shipping_return_cost)+' · '+(o.shipping_return_payer==='marketer'?'على المسوّقة':'على الإدارة'));
    return out+pair('ربح الطلب عند التسليم',amount(r.profit));
  }
  function card(s,r){
    const info=r.kind==='profit'?'ربح الطلب':r.kind==='pending'?'معلّق '+signed(r.profit):!r.posted?'لا أثر مالي':r.amount>0?'إضافة':r.amount<0?'خصم':'دون تغيير';
    const title=r.p?'دفعة للمسوّقة':(r.kind==='profit'?'طلب':L.titles[r.kind])+' <bdi>#'+esc(r.o.order_no)+'</bdi>';
    return `<article class="ms-row ${tone(r.amount)} ${r.p?'ms-payment':''}">${s.picking?`<input type="checkbox" data-mark="${r.key}" aria-label="تحديد الطلب ${esc(r.o.order_no)}" ${s.selected.has(r.key)?'checked':''}>`:''}
      <details><summary><span><b>${title}</b>${r.o?.customer_name?`<small>${esc(r.o.customer_name)}</small>`: ''}<small>${date(r.at)} ${s.book.issues.has(r.o?.id)?' · للمراجعة':''}</small></span>
      <span class="ms-value">${r.posted?amount(r.amount):''}<small>${info}</small></span></summary>
      <div class="ms-info">${details(r)}</div></details>
      ${r.posted?`<div class="ms-after">الرصيد بعدها ${amount(r.after)}</div>`:''}</article>`;
  }
  function comparison(book,f){
    if(!f.from||!f.to||f.period==='since')return '';
    const delta=Math.round((Date.parse(f.to)-Date.parse(f.from))/86400000)+1;
    const shift=d=>{const t=new Date(d+'T12:00:00');t.setDate(t.getDate()-delta);return L.day(t);};
    const prev={from:shift(f.from),to:shift(f.to)};
    const net=range=>{const a=L.report(book,range);return a.earned+a.reversed;};
    const a=net({from:f.from,to:f.to}),b=net(prev);
    return `<h4>مقارنة أرباح الحساب حسب تاريخ الحركة</h4>${pair('الفترة الحالية',amount(a))}${pair(prev.from+' — '+prev.to,amount(b))}${pair('التغيّر',amount(a-b))}`;
  }
  function render(s){
    const {book:b,tab,f,body}=s;
    const a=s.report=L.report(b,f,tab);
    const count=b.issues.size, filtered=Object.keys(f).some(k=>f[k]&&f[k]!==defaults()[k]);
    const stats=Object.entries(a.counts).map(([k,n])=>esc(ST[k])+' '+n).join(' · ');
    const counts={};
    for(const r of b.records)counts[r.o.status]=(counts[r.o.status]||0)+1;
    const line=tab==='orders'?'أثر آخر حركة للطلبات':'صافي الحركات المعروضة';
    body.innerHTML=`<section class="ms-hero ${tone(b.balance)}">
      <small>${status(b.balance)} الآن · ${esc(CUR)}</small><div>${amount(b.balance)}</div>
      ${b.balance<0?'<b>تنبيه · الرصيد سالب</b>':''}
      <div class="ms-totals"><span>أرباح صافية${amount(L.cents(b.account.earned))}</span><span>دفعات${amount(-L.cents(b.account.paid))}</span><span>أجور الراجع${amount(-L.cents(b.account.return_charges))}</span></div>
      <details><summary>تفاصيل الحساب والفترة</summary>
      ${pair('أرباح معلّقة خارج الرصيد',money(b.pending/100))}${pair('رصيد بداية الفترة',amount(a.opening))}${pair('رصيد نهاية الفترة',amount(a.closing))}
      <p>كل الطلبات · ${Object.entries(counts).map(([k,n])=>esc(ST[k])+' '+n).join(' · ')||'لا توجد طلبات'}</p>
      <p>الأرصدة تشمل كل الحركات المالية حسب تاريخها. الدفعات على الحساب دون تخصيص لطلبات.</p>
      ${comparison(b,f)}${btn('archive','النسخ المحفوظة على الجهاز','','wide')}<p>آخر تحديث ${stamp(s.asOf)} · من السجلات الحالية</p></details></section>
      <div class="ms-tabs">${Object.entries(tabs).map(([k,l])=>btn('tab',l,k,k===tab?'on':'')).join('')}</div>
      <div class="ms-tools">${btn('filters','الفلاتر'+(filtered?' •':''))}${btn('since','منذ آخر دفعة') }${tab==='orders'?btn('pick',s.picking?'إلغاء':'تحديد'):''}${filtered?btn('clear','مسح'):''}</div>
      ${count?btn('review','للمراجعة · '+count):''}
      <p class="ms-scope">${esc(scope(s))} · من الأقدم إلى الأحدث</p>
      <details class="ms-sub"><summary>${a.rows.length} نتيجة · ${line} ${amount(a.net)}</summary>
      ${pair('مبيعات التسليم قبل الراجع',money(a.sales/100))}${pair('الأرباح',amount(a.earned))}${pair('عكس الأرباح',amount(a.reversed))}${pair('أجور الراجع',amount(a.fees))}${pair('الدفعات',amount(a.paid))}${tab==='orders'?pair('المعلّق ضمن النتائج',money(a.pending/100)):''}<p>${stats}</p></details>
      <div class="ms-items">${a.rows.slice(0,s.limit).map(r=>card(s,r)).join('')||'<p class="ms-empty">لا توجد نتائج مطابقة</p>'}</div>
      ${a.rows.length>s.limit?btn('more','عرض المزيد','','wide'):''}
      <div class="ms-actions">${btn('export',s.selected.size?'استخراج المحدد ('+s.selected.size+')':'استخراج الكشف','','primary')}${btn('pay','تسديد دفعة')}</div>`;
  }
  function filters(s){
    const {f,book}=s;
    const options=(label,list)=>Object.fromEntries([['',label],...[...new Set(list.filter(Boolean))].sort().map(v=>[v,v])]);
    const carriers=Object.fromEntries([['','كل الشركات'],...[...new Set(book.records.map(r=>r.o.carrier_id).filter(Boolean))].map(id=>[id,carName(id)])]);
    s.body.innerHTML=`<form class="ms-form"><h3>تصفية الكشف</h3>
      <div class="ms-tools">${btn('quick','المسلّمة','delivered')}${btn('quick','المعلّقة','pending')}${btn('quick','المرتجعات','returns')}</div>
      ${input('q','البحث','search',f.q,'placeholder="رقم الطلب أو البوليصة أو الدفعة أو بيانات الزبون"')}
      <div class="ms-grid">${select('period','الفترة',periods,f.period)}${select('date','حسب',dates,f.date)}
      ${input('from','من','date',f.from)}${input('to','إلى','date',f.to)}
      ${select('kind','نوع الحركة',kinds,f.kind)}${select('status','حالة الطلب',{'':'كل الحالات',...ST},f.status)}
      ${input('min','أقل مبلغ','number',f.min,'min="0" step="0.01"')}${input('max','أعلى مبلغ','number',f.max,'min="0" step="0.01"')}
      ${select('gov','المحافظة',options('كل المحافظات',book.records.map(r=>r.o.governorate)),f.gov)}
      ${select('carrier','شركة الشحن',carriers,f.carrier)}</div>
      ${select('product','المنتج',options('كل المنتجات',book.records.flatMap(r=>r.products)),f.product)}
      <p>المبالغ بالقيمة المطلقة. فلاتر الطلبات تستبعد الدفعات المستقلة. اختيار المعلّق أو الملغى يفتح الطلبات.</p>
      <div class="ms-actions"><button class="primary">تطبيق</button>${btn('clear','مسح') }${btn('back','رجوع')}</div></form>`;
  }
  function apply(s,form){
    const data=new FormData(form),f=Object.fromEntries(data);
    if(form.id==='ms-export')return preview(s,f,data.getAll('col'));
    if((f.from&&f.to&&f.from>f.to)||(f.min&&f.max&&Number(f.min)>Number(f.max)))return toast('تحقّق من ترتيب التواريخ والمبالغ','err');
    if(f.period==='since')f.date='movement';
    if(['pending','returned','cancelled','review'].includes(f.kind))s.tab='orders';
    else if(f.kind==='payment'){s.tab='payments';Object.assign(f,{date:'movement',status:'',product:'',carrier:'',gov:''});}
    else if(s.tab==='payments'&&(f.date!=='movement'||f.status||f.product||f.carrier||f.gov||['plus','returns','fee','profit','reversal'].includes(f.kind)))s.tab='ledger';
    s.f=f; resetView(s);
  }
  function change(s,el){
    const form=el.form;
    if(el.name==='logoFile')return selectLogo(s,el);
    if(el.dataset.mark){
      if(el.checked)s.selected.add(el.dataset.mark);else s.selected.delete(el.dataset.mark);
      s.body.querySelector('[data-ms="export"]').textContent=s.selected.size?'استخراج المحدد ('+s.selected.size+')':'استخراج الكشف';
    }else if(el.name==='period'){
      const d=L.bounds(el.value);
      form.elements.from.value=d.from;form.elements.to.value=d.to;
      if(el.value==='since')form.elements.date.value='movement';
    }else if(['from','to'].includes(el.name))form.elements.period.value='custom';
    else if(form?.id==='ms-export'){
      if(el.name==='audience'&&el.value==='public')form.querySelector('[value="customerName"]').checked=false;
      form.querySelector('.ms-logo-controls').hidden=form.elements.audience.value!=='public'||['summary','due'].includes(form.elements.mode.value);
      form.querySelector('fieldset').hidden=form.elements.mode.value!=='custom';
      form.querySelectorAll('.ms-private').forEach(n=>n.hidden=form.elements.audience.value!=='internal');
    }
  }
  const columns={orderNo:'رقم الطلب',customerName:'اسم الزبون',balance:'الرصيد قبل وبعد',status:'حالة الطلب',dates:'التواريخ',shipment:'الشحن والبوليصة',products:'المنتجات والكميات',sale:'البيع والتوصيل',pending:'الربح المعلّق',phone:'هاتف الزبون',capital:'رأس المال',note:'ملاحظات الدفعات'};
  const privateKeys=['phone','capital','note'];
  function displayLogo(s){
    const image=s.body.querySelector('.ms-logo-controls img');
    image.hidden=!s.logo;
    if(s.logo)image.src=s.logo;else image.removeAttribute('src');
    const save=s.body.querySelector('[data-ms="logo-save"]');
    if(save)save.textContent=s.logo?'حفظ الشعار لكل الكشوف':'إزالة الشعار المحفوظ';
  }
  async function selectLogo(s,input){
    const file=input.files[0];
    if(!file)return;
    const controls=input.form.querySelectorAll('button,input[type=file]');
    controls.forEach(el=>el.disabled=true);
    try{
      if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>5*1024*1024)throw Error();
      const img=await createImageBitmap(file);
      try{
        if(active!==s||!input.isConnected)return;
        const c=document.createElement('canvas'),factor=Math.min(280/img.width,120/img.height,1);
        c.width=Math.max(1,Math.round(img.width*factor));c.height=Math.max(1,Math.round(img.height*factor));
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        const logo=c.toDataURL('image/png');
        if(!StatementFiles.validLogo(logo))throw Error();
        s.logo=logo;displayLogo(s);
      }finally{img.close();}
    }catch{
      input.value='';toast('اختاري صورة PNG أو JPG أو WebP بحجم حتى 5 ميغابايت','err');
    }finally{controls.forEach(el=>el.disabled=false);}
  }
  function exporter(s){
    s.body.innerHTML=`<form class="ms-form" id="ms-export"><h3>استخراج الكشف</h3>
      <p>${s.selected.size?s.selected.size+' طلبات محددة':tabs[s.tab]+' · '+s.report.rows.length+' نتيجة'} · ${esc(scope(s))}</p>
      ${select('audience','النسخة',{public:'للمسوّقة · دون بيانات داخلية',internal:'للإدارة فقط'},'public')}
      ${select('mode','المحتوى',{detail:'كشف مبسّط',summary:'ملخص',orders:'تفصيلي مع بيانات الطلبات',due:'الرصيد المستحق الآن فقط',custom:'اختيار الحقول'},'detail')}
      <fieldset hidden><legend>حقول إضافية</legend>${Object.entries(columns).map(([k,l])=>`<label ${privateKeys.includes(k)?'class="ms-private" hidden':''}><input type="checkbox" name="col" value="${k}" ${k==='orderNo'?'checked':''}>${l}</label>`).join('')}</fieldset>
      <details class="ms-logo-controls"><summary>شعار الشركة · اختياري</summary>
        <img alt="شعار الشركة" hidden width="94" height="44" style="object-fit:contain">
        ${pushClient.native?.embedded?'<p>يمكنكِ ضبط الشعار من شاشة استخراج الكشف في متصفح الويب.</p>':
          `<label>اختيار صورة للشعار<input type="file" name="logoFile" accept="image/png,image/jpeg,image/webp"></label>
          ${btn('logo-clear','بدون شعار')}${btn('logo-save','حفظ الشعار لكل الكشوف')}
          <p>يُستخدم الاختيار لهذا الكشف فقط حتى حفظه لجميع المسوّقات.</p>`}
      </details>
      <p>يشمل الكشف المبسّط رقم الطلب واسم الزبون وربح الطلب. لإخفاء الاسم استخدم «اختيار الحقول». يبقى الهاتف ورأس المال وملاحظات الدفعات للإدارة فقط. يظهر الرصيد المستحق على مستوى الحساب.</p>
      <div class="ms-actions"><button class="primary">معاينة الكشف</button>${btn('back','رجوع')}</div></form>`;
    s.logo=StatementFiles.validLogo(D.settings.statement_logo)?D.settings.statement_logo:'';
    displayLogo(s);
  }
  function preview(s,f,cols){
    const {book:b}=s, internal=f.audience==='internal',due=f.mode==='due';
    const a=L.report(b,s.f,s.tab,s.selected);
    const simple=!internal&&!due&&f.mode!=='summary';
    const selected=f.mode==='custom'?cols:f.mode==='orders'?Object.keys(columns):
      simple?['orderNo','customerName','balance','pending']:['orderNo','customerName','balance','status','pending','note'];
    const fields=selected.filter(k=>internal||!privateKeys.includes(k));
    const show=k=>fields.includes(k), rows=[];
    if(!due&&f.mode!=='summary')for(const r of a.rows){
      const o=r.o, details=[];
      if(!simple&&show('balance')&&r.posted)details.push('قبلها '+'\u2066'+signed(r.before)+'\u2069   /   بعدها \u2066'+signed(r.after)+'\u2069');
      if(show('note')&&r.p?.note)details.push('ملاحظة · '+r.p.note);
      if(o){
        if(r.kind==='reversal')details.push('أُضيف الربح في '+date(r.delivered));
        if(r.kind==='fee')details.push('عاد الطلب دون تسليم · أجرة الإرجاع على المسوّقة');
        if(r.kind==='profit'&&r.amount<0)details.push('خسارة في بيع الطلب');
        if(show('status'))details.push('الحالة الحالية · '+ST[o.status]);
        if(show('pending')&&r.kind==='pending')details.push('معلّق خارج الرصيد '+signed(r.profit));
        if(show('dates'))details.push('الإنشاء '+date(r.created)+(r.delivered?' · التسليم '+date(r.delivered):''));
        if(show('shipment'))details.push([o.governorate,o.carrier_id?carName(o.carrier_id):null,o.waybill].filter(Boolean).join(' · '));
        if(show('products'))details.push(products(r));
        if(show('sale'))details.push('البيع '+moneyText(o.items_total)+' · التوصيل '+moneyText(o.delivery_fee));
        if(show('phone')&&o.customer_phone)details.push('هاتف الزبون · '+o.customer_phone);
        if(show('capital'))details.push('رأس المال '+moneyText(r.capital/100));
      }
      rows.push({kind:r.kind,paymentRef:r.p?.id,label:L.titles[r.kind]+(r.p?' '+r.p.id:''),
        orderProfit:o?(r.kind==='profit'?r.profit:r.kind==='reversal'?r.amount:0):undefined,
        orderNo:o&&show('orderNo')?String(o.order_no??''):undefined,
        customerName:o&&show('customerName')?o.customer_name?.trim()||'—':undefined,
        amount:r.amount,when:stamp(r.at),details,
        before:show('balance')&&(!simple||f.mode!=='detail')?r.before:undefined,after:show('balance')?r.after:undefined});
    }
    const totals=[[status(b.balance),b.balance]];
    if(simple){
      const partial=!a.complete;
      totals[0][0]=b.balance<0?'المبلغ المطلوب منكِ':b.balance>0?'المبلغ المستحق لكِ':'الحساب متوازن';
      if(!partial&&a.opening)totals.push(['رصيد بداية الفترة',a.opening]);
      if(a.reversed||a.fees||a.paid||partial||a.opening){
        for(const [label,value] of [['أرباح الطلبات',a.earned],['أرباح أُلغيت بعد الإرجاع',a.reversed],['أجور المرتجعات',a.fees],['دفعات استلمتِها',a.paid]]){
          if(value)totals.push([label,value]);
        }
      }
      if(partial)totals.push([s.tab==='orders'?'صافي آخر حركة لكل طلب معروض':'صافي الحركات المعروضة',a.net]);
      if(!partial&&s.f.to&&a.closing!==b.balance)totals.push(['رصيد نهاية الفترة',a.closing]);
      if(b.pending&&show('pending'))totals.push(['أرباح معلّقة خارج رصيد الحساب',b.pending]);
    }else if(!due)totals.push(['رصيد بداية الفترة',a.opening],['رصيد نهاية الفترة',a.closing],['مبيعات التسليم قبل الراجع',a.sales],['أرباح التسليم قبل الراجع',a.earned],['عكس الأرباح',a.reversed],['أجور الراجع',a.fees],['الدفعات',a.paid],['المعلّق الحالي لكامل الحساب',b.pending],[s.tab==='orders'?'أثر آخر حركة للطلبات':'صافي النتائج',a.net]);
    const ref='MS-'+Date.now().toString(36).toUpperCase()+'-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase();
    const statement=simple?{complete:a.complete,opening:a.opening,closing:a.closing,netProfit:a.netProfit,
      earned:a.earned,reversed:a.reversed,fees:a.fees,paid:a.paid,net:a.net,account:b.balance,
      pending:show('pending')?b.pending:0,showBalance:show('balance'),orders:s.tab==='orders'}:undefined;
    s.file={ref,internal,simple,statement,logo:simple?s.logo:undefined,rows,totals,currency:CUR,title:D.settings.business_name||'كشف الحساب',name:s.person.name,
      scope:due?'الرصيد الحالي لكامل الحساب':simple?scope(s)+' · '+(s.selected.size?'طلبات محددة':tabs[s.tab])+' ('+a.rows.length+')':tabs[s.tab]+' · '+scope(s)+' · '+a.rows.length+(s.selected.size?' محددة':' نتيجة'),
      asOf:stamp(s.asOf),issued:stamp(Date.now())};
    showProof(s);
  }
  function showProof(s){
    const {internal}=s.file;
    const native=pushClient.native?.embedded;
    s.body.innerHTML=`<div class="ms-proof">${StatementFiles.html(s.file)}</div>
      <p>${native?'لحفظ PDF ومشاركته اختر الطباعة، ثم شارك الملف المحفوظ من الهاتف.':'تُحفظ نسخة مؤرخة عند التنزيل. لمشاركة PDF اختر واتساب من قائمة المشاركة.'}</p>
      <div class="ms-actions">${native?'':btn('pdf','PDF','','primary')}${btn('print',native?'طباعة / PDF':'طباعة')}${btn('excel',native?'Excel (CSV)':'Excel')}
      ${internal||native?'':btn('share','مشاركة PDF')}${btn('export','تعديل')}${btn('back','رجوع')}</div>`;
    s.root.scrollTop=0;
  }
  // Reuse the admin's encrypted, device-local storage. The existing sign-out purge removes it.
  async function archive(s,file){
    const owner=offline.ownerId,generation=offline.generation;
    const valid=()=>owner&&owner===offline.ownerId&&generation===offline.generation&&active===s&&
      s.root.isConnected&&s.user===ME&&ACC.role==='full'&&!authGate.blocked;
    if(!valid()||!offline.cryptoKey)return false;
    try{
      const key='statements:'+await offline.digest([owner,s.id]);
      const list=await offline.unseal(await offline.get(key),owner)||[];
      if(!valid())return false;
      if(file&&!list.some(item=>item.ref===file.ref)){
        list.unshift(file);
        list.length=Math.min(10,list.length);
        const value=await offline.seal(key,owner,list);
        if(!valid())return false;
        await offline.tx('readwrite',store=>store.put(value));
      }
      if(!valid())return false;
      s.archive=list;
      return true;
    }catch{return false;}
  }
  async function history(s){
    if(!await archive(s))return toast('تعذّر فتح السجل المحلي على هذا الهاتف','err');
    s.body.innerHTML=`<div class="ms-form"><h3>النسخ المحفوظة</h3>
      <p>آخر 10 كشوف مستخرجة لهذا الحساب على الجهاز. تُمسح عند تسجيل الخروج.</p>
      ${s.archive.map((item,k)=>btn('saved',esc((item.internal?'إدارة':'مسوّقة')+' · '+item.issued)+'<br><bdi>'+esc(item.ref)+'</bdi>',k,'wide')).join('')||'<p>لا توجد نسخ محفوظة بعد.</p>'}
      <div class="ms-actions">${btn('back','رجوع')}</div></div>`;
    s.root.scrollTop=0;
  }
  function resetView(s){
    s.selected.clear();s.picking=false;s.limit=24;s.file=null;
    render(s);s.root.scrollTop=0;
  }
  async function action(s,key,v){
    if(key==='close')return closeStatus();
    if(key==='refresh')return open(s.id,s);
    if(key==='pay'){
      if(offline.readonly||!navigator.onLine)return toast('يتطلب التسديد اتصالاً بالإنترنت','err');
      const current=D.mbal.find(a=>a.marketer_id===s.id);
      if(!current||L.cents(current.balance)!==s.book.balance)return toast('تغيّر الحساب. حدّث بيانات الإدارة قبل التسديد.','err');
      closeStatus();return payMarketer(s.id);
    }
    if(key==='logo-clear'){
      s.logo='';s.body.querySelector('[name="logoFile"]').value='';return displayLogo(s);
    }
    if(key==='logo-save'){
      const value=s.logo;
      if(offline.readonly||!navigator.onLine)return toast('حفظ شعار الشركة يتطلب اتصالاً بالإنترنت','err');
      if(!confirm(value?'اعتماد هذا الشعار لكشوف جميع المسوّقات؟':'إزالة الشعار من الكشوف الجديدة لجميع المسوّقات؟'))return;
      const {error}=await sb.from('settings').upsert({key:'statement_logo',value});
      if(s.user!==ME||authGate.blocked)return;
      if(error)return toast('تعذّر حفظ شعار الشركة','err');
      D.settings.statement_logo=value;
      return toast(value?'تم حفظ الشعار':'تمت إزالة الشعار');
    }
    if(key==='archive')return history(s);
    if(key==='saved'){s.file=s.archive[Number(v)];return showProof(s);}
    if(['pdf','print','share','excel'].includes(key)){
      const file=s.file;
      if(await StatementFiles.output(file,key)===false)return;
      if(!await archive(s,file)&&active===s)toast('لم تُحفظ نسخة في سجل الجهاز');
      return;
    }
    if(key==='tab'){
      s.tab=v;
      if(v==='payments')s.f={period:s.f.period,from:s.f.from,to:s.f.to,date:'movement'};
      else if((v==='ledger'&&['pending','cancelled','returned'].includes(s.f.kind))||(v==='orders'&&s.f.kind==='payment'))s.f.kind='';
    }
    if(key==='quick'){
      s.f=defaults();s.tab='orders';
      if(v==='delivered')s.f.status=v;else s.f.kind=v;
    }
    if(key==='clear')s.f=defaults();
    if(key==='review'){s.f={...defaults(),kind:'review'};s.tab='orders';}
    if(key==='since'){
      if(!s.book.lastPayment)return toast('لم تُسجّل دفعات بعد');
      s.f={...defaults(),period:'since'};s.tab='ledger';
    }
    if(key==='pick'||key==='more'){
      const top=s.root.scrollTop;
      if(key==='pick'){s.picking=!s.picking;s.selected.clear();}
      else s.limit+=24;
      render(s);s.root.scrollTop=top;return;
    }
    if(key==='filters')filters(s);
    else if(key==='export')exporter(s);
    else if(key==='back')render(s);
    else resetView(s);
    s.root.scrollTop=0;
  }
  return {open,dispose};
})();

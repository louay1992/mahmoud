/* A read-only projection of order_profits, marketer_payments and marketer_balances.
   Monetary values within the projection are integer hundredths. */
globalThis.MarketerLedger = (() => {
  function cents(value) {
    if (value == null || value === '' || !Number.isSafeInteger(Math.round(Number(value)*100)))
      throw Error('قيمة مالية غير مكتملة');
    return Math.round(Number(value)*100);
  }
  const time = value => {
    const n = Date.parse(value);
    if (!Number.isFinite(n)) throw Error('تاريخ غير مكتمل');
    return n;
  };
  const day = value => {
    const d = new Date(value);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  const sum = (rows, key='amount') => rows.reduce((a,r)=>a+r[key],0);
  const recent = (a,b)=>a.at-b.at || a.key.localeCompare(b.key);
  const titles = {profit:'ربح تسليم', reversal:'عكس ربح بعد الإرجاع', fee:'أجرة مرتجع', payment:'دفعة للمسوّقة',
    pending:'بانتظار التسليم', cancelled:'طلب ملغى', returned:'مرتجع دون خصم'};
  function project(orders, profits, payments, account) {
    const byId = new Map(profits.map(p=>[p.order_id,p]));
    const movements=[], records=[], issues=[];
    if (byId.size!==profits.length || orders.length!==byId.size || new Set(orders.map(o=>o.id)).size!==orders.length
        || new Set(payments.map(p=>p.id)).size!==payments.length) throw Error('بيانات مكررة أو ناقصة');
    for (const o of orders) {
      const p=byId.get(o.id);
      if (!p || p.status!==o.status || cents(p.items_total)!==cents(o.items_total) || p.delivered_at!==o.delivered_at)
        throw Error('تغيّرت بيانات الطلب');
      const profit=cents(p.profit), created=time(o.created_at), delivered=o.delivered_at?time(o.delivered_at):null;
      const changed=time(o.status_at||o.created_at);
      const data={o,profit,capital:cents(p.capital),created,delivered,
        products:(o.order_items||[]).map(i=>i.products?.name||'منتج غير محدد')};
      function line(kind,at,amount,post=true) {
        const r={...data,key:kind+'-'+o.id,kind,at,amount,posted:post};
        if(post) movements.push(r);
        return r;
      }
      let record;
      if (o.status==='delivered' || (o.status==='returned' && delivered!==null)) {
        record=line('profit',delivered??changed,profit);
        if(delivered===null || profit<0)issues.push(o.id);
      }
      if(o.status==='returned'){
        // A post-delivery return removes the original profit. It is not a second shipping debit.
        if(delivered!==null) record=line('reversal',changed,-profit);
        else if(o.shipping_return_payer==='marketer') record=line('fee',changed,-cents(o.shipping_return_cost));
        else record=line('returned',changed,0,false);
      }
      if(o.status==='cancelled')record=line('cancelled',changed,0,false);
      if(['new','assigned','in_delivery','no_answer','closed','other'].includes(o.status))
        record=line('pending',created,0,false);
      if(!record)throw Error('حالة طلب غير معروفة');
      if(!o.order_items?.length || (o.status==='returned' && !o.status_at))issues.push(o.id);
      records.push(record);
    }
    for(const p of payments)movements.push({key:'payment-'+p.id,kind:'payment',p,posted:true,at:time(p.created_at),amount:-cents(p.amount)});
    let balance=0,lastPayment;
    movements.sort(recent).forEach((r,index)=>{
      r.index=index;
      r.before=balance;
      balance+=r.amount;
      r.after=balance;
      if(r.p)lastPayment=r;
    });
    const kind=k=>movements.filter(r=>r.kind===k);
    const pending=sum(records.filter(r=>r.kind==='pending'),'profit');
    if(!account || cents(account.balance)!==balance || cents(account.paid)!==-sum(kind('payment'))
       || cents(account.return_charges)!==-sum(kind('fee')) || cents(account.pending)!==pending
       || cents(account.earned)!==sum(kind('profit'))+sum(kind('reversal'))
       || Number(account.delivered_count)!==records.filter(r=>r.kind==='profit').length)
      throw Error('الرصيد لا يطابق السجل');
    return {movements,records:records.sort(recent),balance,pending,lastPayment,issues:new Set(issues),account};
  }
  function bounds(preset,now=new Date()){
    const start=new Date(now),end=new Date(now);
    if(preset==='yesterday'){start.setDate(start.getDate()-1);end.setTime(start.getTime());}
    if(preset==='week')start.setDate(start.getDate()-((start.getDay()+1)%7));
    if(preset==='month')start.setDate(1);
    if(preset==='previous'){start.setDate(1);start.setMonth(start.getMonth()-1);end.setDate(0);}
    return ['today','yesterday','week','month','previous'].includes(preset)?{from:day(start),to:day(end)}:{from:'',to:''};
  }
  const norm=s=>String(s??'').toLowerCase().replace(/[٠-٩]/g,n=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(n))).replace(/[\s-]/g,'');
  function report(book,f={},tab='ledger',selected=new Set()){
    const {lastPayment,issues}=book, since=f.period==='since'&&lastPayment;
    const inside=d=>d!=null&&(!f.from||day(d)>=f.from)&&(!f.to||day(d)<=f.to);
    const afterPay=r=>!since||recent(r,lastPayment)>0;
    const onDate=r=>afterPay(r)&&inside(f.date==='created'?r.created:f.date==='delivered'?r.delivered:r.at);
    const opening=sum(book.movements.filter(r=>since?!afterPay(r):f.from&&day(r.at)<f.from));
    const period=book.movements.filter(r=>afterPay(r)&&inside(r.at));
    const closing=opening+sum(period);
    function match(r){
      const o=r.o, v=Math.abs(r.kind==='pending'?r.profit:r.amount);
      if(!onDate(r)|| (f.status&&o?.status!==f.status) || (f.gov&&o?.governorate!==f.gov)
        || (f.carrier&&o?.carrier_id!==f.carrier) || (f.product&&!r.products?.includes(f.product))
        || (f.min&&v<cents(f.min)) || (f.max&&v>cents(f.max)))return false;
      if(f.q&&![o?.order_no,o?.customer_name,o?.customer_phone,o?.waybill,r.p?.id].some(x=>norm(x).includes(norm(f.q))))return false;
      if(f.kind==='review')return issues.has(o?.id);
      if(f.kind==='returns')return ['fee','reversal','returned'].includes(r.kind);
      if(f.kind==='plus')return r.amount>0;
      if(f.kind==='minus')return r.amount<0;
      return !f.kind||f.kind===r.kind;
    }
    const source=tab==='orders'?book.records:book.movements;
    const rows=source.filter(r=>(tab!=='payments'||r.p)&&match(r)&&(!selected.size||selected.has(r.key)));
    const part=k=>sum(rows.filter(r=>r.kind===k));
    const counts={}, counted=new Set();
    for(const r of rows){
      if(!r.o||counted.has(r.o.id))continue;
      counted.add(r.o.id);
      counts[r.o.status]=(counts[r.o.status]||0)+1;
    }
    // A filtered selection must never be presented as the full account equation.
    const complete=tab==='ledger'&&rows.length===period.length&&rows.every((row,i)=>row===period[i]);
    const net=sum(rows),netProfit=part('profit')+part('reversal')+part('fee');
    if(![opening,closing,net,netProfit].every(Number.isSafeInteger)||netProfit+part('payment')!==net||
       (complete&&opening+net!==closing))throw Error('تعذّر مطابقة حركات الفترة');
    return {rows,opening,closing,complete,netProfit,periodNet:sum(period),net,earned:part('profit'),reversed:part('reversal'),
      fees:part('fee'),paid:part('payment'),pending:sum(rows.filter(r=>r.kind==='pending'),'profit'),
      sales:sum(rows.filter(r=>r.kind==='profit').map(r=>({amount:cents(r.o.items_total)}))),counts};
  }
  return {project,report,cents,day,bounds,titles};
})();

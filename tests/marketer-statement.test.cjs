const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../admin-statement-model.js');
const {report,project,bounds}=globalThis.MarketerLedger;
function ledger() {
  const orders=[
    {id:'a',status:'returned',created_at:'2026-03-30',delivered_at:'2026-03-31',status_at:'2026-04-04'},
    {id:'b',status:'delivered',created_at:'2026-04-01',delivered_at:'2026-04-02',status_at:'2026-04-02'},
    {id:'c',status:'new',created_at:'2026-04-05'},
    {id:'d',status:'returned',shipping_return_payer:'marketer',shipping_return_cost:'2.25',created_at:'2026-04-01',status_at:'2026-04-03'},
    {id:'e',status:'returned',shipping_return_payer:'administration',shipping_return_cost:'5.25',created_at:'2026-04-02',status_at:'2026-04-05'},
  ].map((o,i)=>({...o,order_no:100+i,customer_name:'آمال',items_total:55,order_items:[{products:{name:'شامبو'}}]}));
  const profits=orders.map(o=>({...o,order_id:o.id,profit:'5.15',capital:'49.85'}));
  const payments=[{id:'p',amount:3,created_at:'2026-04-02T13:00:00'}];
  const account={earned:'5.15',paid:3,balance:'-0.10',pending:'5.15',return_charges:'2.25',delivered_count:1};
  return [orders,profits,payments,account];
}
test('statement reverses post-delivery profit once, isolates pending, reconciles negative balance',()=>{
  const book=project(...ledger());
  assert.equal(book.balance,-10);
  assert.equal(book.pending,515);
  assert.deepEqual(book.movements.map(r=>r.amount),[515,515,-300,-225,-515]);
  const all=report(book);
  assert.equal(all.opening,0);assert.equal(all.closing,-10);assert.equal(all.net,-10);
  assert.equal(report(book,{kind:'pending'},'orders').pending,515);
  assert.equal(report(book,{kind:'returns'},'orders').rows.length,3);
  assert.equal(report(book,{period:'since'}).opening,730);
  assert.equal(report(book,{period:'since'}).net,-740);
  assert.equal(report(book,{product:'شامبو',q:'١٠١',min:'5',max:'6'}).net,515);
  assert.equal(report(book,{},'orders',new Set(['profit-b'])).net,515);
});
test('date and search filters keep full chronological opening, ending and running balances',()=>{
  const book=project(...ledger());
  const month=report(book,{from:'2026-04-01',to:'2026-04-03',kind:'minus'});
  assert.equal(month.opening,515);assert.equal(month.closing,505);
  assert.equal(month.net,-525);assert.equal(month.rows[1].after,505);
  assert.equal(report(book,{date:'delivered',from:'2026-04-01'}).net,515);
  assert.equal(report(book,{date:'created',to:'2026-03-31'}).net,0);
  assert.deepEqual(bounds('previous',new Date(2026,0,1)),{from:'2025-12-01',to:'2025-12-31'});
  assert.deepEqual(bounds('yesterday',new Date(2024,2,1)),{from:'2024-02-29',to:'2024-02-29'});
});
test('never publishes a missing, duplicated or unreconciled ledger',()=>{
  for (const change of [
    ([o])=>o.pop(),([,p])=>p.pop(),([,,p])=>p.push(p[0]),([,,,a])=>a.balance++,
    ([,,,a])=>a.earned++,([,,,a])=>a.return_charges++,([,,,a])=>a.paid++,([,,,a])=>a.pending++
  ]){
    const args=ledger();change(args);assert.throws(()=>project(...args));
  }
});
test('full periods reconcile with opening balances and exclude pending profit and other periods',()=>{
  const book=project(...ledger());
  const partial=report(book,{from:'2026-04-01',to:'2026-04-03'});
  assert.deepEqual([partial.complete,partial.opening,partial.netProfit,partial.paid,partial.closing],[true,515,290,-300,505]);
  for(const f of [{},{period:'since'},{from:'2026-04-04'},{to:'2026-03-15'}]){
    const a=report(book,f);
    assert.ok(a.complete);
    assert.equal(a.opening+a.netProfit+a.paid,a.closing);
    for(const r of a.rows)assert.equal(r.before+r.amount,r.after);
  }
  assert.equal(report(book,{}).closing,-10);
  assert.equal(report(book,{kind:'returns'}).complete,false);
  assert.equal(report(book,{},'payments').complete,false);
  assert.equal(report(book,{},'orders').complete,false);
});

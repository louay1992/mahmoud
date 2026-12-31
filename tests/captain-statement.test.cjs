const {test}=require('node:test'),assert=require('node:assert/strict');
require('../delivery-statement.js');
const {project,report}=CaptainStatement;
const first='2026-12-01T20:59:59Z',second='2026-12-01T21:00:00Z';
function fixture(){
  const order={id:'a',order_no:1,customer_name:'اسم الزبون',delivered_at:first,owed_amount:'10.10',items_total:12,list_total:10.1,delivery_fee:4};
  const orders=[{...order,id:'b',order_no:2,owed_amount:null,items_total:2.15,list_total:2,delivered_at:second},order];
  const returns=[{...order,id:'c',order_no:3,delivered_at:first,status_at:second,status:'returned',captain_id:'c1',owed_amount:50}];
  const payments=[{id:'p',captain_id:'c1',created_at:second,amount:'20.00',note:'سري'}];
  const balance={captain_id:'c1',delivered_count:2,delivered_total:12.25,fees_total:8,paid_total:20,balance:-7.75,sales_total:14.15,list_total:12.10,variance:2.05};
  return ['c1',{orders,payments,balance},returns];
}
test('recorded liability survives pricing changes, fees and price variance stay outside the debt',()=>{
  const book=project(...fixture()),f=report(book);
  assert.deepEqual(f.rows.map(r=>r.amount),[1010,5000,215,-5000,-2000]);
  assert.deepEqual(f.rows.map(r=>r.after),[1010,6010,6225,1225,-775]);
  assert.equal(f.statement.fees,800);
  assert.equal(f.statement.variance,205);
  assert.equal(f.statement.netOwed,1225);
  assert.equal(f.statement.closing,-775);
  assert.doesNotMatch(JSON.stringify(f),/سري/);
});
test('return across Damascus midnight reverses its delivery once and carries the exact prior closing',()=>{
  const args=fixture();
  args[2].push({...args[2][0],id:'not-delivered',delivered_at:null});
  const book=project(...args);
  const prior=report(book,{to:'2026-12-01'}),current=report(book,{from:'2026-12-02',before:true});
  assert.equal(prior.statement.closing,6010);
  assert.equal(current.statement.opening,prior.statement.closing);
  assert.equal(current.rows[0].before,6010);
  assert.equal(current.statement.fees,0);
  assert.equal(current.statement.closing,-775);
  const empty=report(book,{from:'2026-12-03'});
  assert.equal(empty.rows.length,0);
  assert.equal(empty.statement.closing,-775);
});
test('partial extracts never present their subtotal as the account balance',()=>{
  const book=project(...fixture()),f=report(book,{kind:'returned',names:false});
  assert.equal(f.statement.account,-775);
  assert.equal(f.statement.net,-5000);
  assert.equal(f.statement.closing,null);
  assert.equal(f.rows[0].after,null);
  assert.doesNotMatch(JSON.stringify(f),/اسم الزبون/);
  assert.throws(()=>report(book,{from:'2026-12-04',to:'2026-12-01'}));
});
test('stop on duplicate, mistimed, incomplete or cross-account data and on aggregate drift',()=>{
  for(const change of [
    (d,r)=>r.push(r[0]),(d,r)=>r[0].status_at='2025-01-01',(d,r)=>r[0].captain_id='c2',
    d=>d.payments[0].captain_id='c2',d=>d.orders[0].items_total='2.151',d=>d.orders[0].status='cancelled',
    d=>d.balance.balance++,d=>d.balance.fees_total++,d=>d.balance.variance++,d=>d.balance.delivered_count++,
    d=>d.balance.captain_id='c2',d=>d.payments=[]
  ]){
    const args=fixture();change(args[1],args[2]);assert.throws(()=>project(...args));
  }
});

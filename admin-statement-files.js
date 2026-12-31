/* Every format uses the same already redacted statement. No remote rendering. */
globalThis.StatementFiles=(()=>{
  const num=n=>(Math.abs(n)/100).toLocaleString('en-US',{maximumFractionDigits:2});
  const signed=n=>(n<0?'−':n>0?'+':'')+num(n);
  const color=n=>n<0?'#ab1838':n>0?'#006440':'#49615f';
  const sign=n=>`<bdi dir="ltr" style="color:${color(n)};font-weight:800">${signed(n)}</bdi>`;
  const meta=f=>[f.title+' · كشف حساب '+f.name,(f.internal?'للإدارة فقط':'نسخة المسوّقة')+' · '+f.currency,f.scope,
    'الرصيد يشمل كامل الحساب · البيانات بتاريخ '+f.asOf,'استخراج '+f.issued+' · '+f.ref];
  const style=`.ms-doc{font:14px/1.6 Tahoma,Arial,sans-serif;color:#173b39;overflow-wrap:anywhere}
    .ms-doc header{display:block;position:static;background:#fff;color:#194940;padding:0 0 10px;height:auto;box-shadow:none}
    .ms-doc header div:first-child{font-size:19px;font-weight:bold}
    .ms-doc section{border-top:1px solid #d5e0de;padding:7px 0;break-inside:avoid}
    .ms-doc .line{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .ms-doc bdi{flex-shrink:0;font-size:16px}.ms-doc small{display:block;color:#465b5c}
    .ms-doc section:first-of-type{background:#edf6f2;font-weight:700;padding:10px}
    @page{size:A4;margin:13mm} @media print{body{margin:0}.ms-doc{font-size:12pt}.ms-doc section{print-color-adjust:exact}}`;
  const rowLabel=r=>r.orderNo?r.label+' #'+r.orderNo:r.label;
  const rowDetails=r=>r.customerName?['اسم الزبون · '+r.customerName,...r.details]:r.details;
  // Older archived documents keep their original layout and selected fields.
  const activity={profit:'ربح الطلب',payment:'دفعة استلمتِها',reversal:'إلغاء ربح الطلب',fee:'أجرة إرجاع',pending:'بانتظار التسليم',cancelled:'طلب ملغى',returned:'مرتجع دون خصم'};
  const balance=n=>(n<0?'−':'')+num(n);
  const movementDetails=r=>[
    ...(r.kind==='payment'?[r.label]:[]),
    ...(['fee','returned','cancelled'].includes(r.kind)?['ربح الطلب · 0']:[]),
    ...(r.before!=null?['الرصيد قبل الحركة · '+balance(r.before)]:[]),...r.details
  ];
  const sheetStyle=`
    .ms-doc.ms-simple{color:#173d39;line-height:1.5;font-family:Tahoma,Arial,sans-serif}
    .ms-simple .ms-brand,.ms-simple .ms-head,.ms-simple .ms-figure,.ms-simple .ms-caption,.ms-simple .ms-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
    .ms-simple .ms-brand{font-weight:bold;font-size:15px;color:#106057;margin-bottom:12px}
    .ms-simple .ms-head{padding:16px;border-radius:12px;background:#085b53;color:white;break-inside:avoid}
    .ms-simple .ms-head strong{font-size:21px;display:block}
    .ms-simple .ms-head bdi{font-size:24px;font-weight:bold}
    .ms-simple .ms-head span{font-size:13px;color:#e2f6ed}
    .ms-simple .ms-figure{border-bottom:1px solid #dbe8e4;padding:6px 0;break-inside:avoid}
    .ms-simple .ms-caption{padding:18px 0 9px;color:#315651;break-after:avoid}
    .ms-simple .ms-entry,.ms-simple .ms-labels{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr) minmax(0,1fr);gap:6px 12px;align-items:center}
    .ms-simple .ms-labels{background:#e7f3ef;font-weight:bold;padding:9px 10px;color:#19574e;break-after:avoid}
    .ms-simple .ms-entry,.ms-simple .ms-entry:first-of-type{padding:12px 10px;background:white;font-weight:400;border:0;border-bottom:1px solid #cfdfdb}
    .ms-simple .ms-entry:nth-of-type(even){background:#f6faf9}
    .ms-simple .ms-person{font-weight:bold;font-size:16px}
    .ms-simple .ms-person bdi{font-size:14px;color:#146a60;white-space:nowrap}
    .ms-simple .ms-person small,.ms-simple .ms-effect small,.ms-simple .ms-running small{font-size:12px;font-weight:400;margin-top:2px}
    .ms-simple .ms-running,.ms-simple .ms-effect,.ms-simple .ms-labels span:not(:first-child){text-align:left}
    .ms-simple .ms-running bdi{font-weight:bold}
    .ms-simple .ms-running small{display:none}
    .ms-simple .ms-extras{grid-column:1/-1;color:#48615e;font-size:13px}
    .ms-simple .ms-foot{padding:14px 0 0;color:#4a6561;font-size:12px;break-inside:avoid}
    .ms-simple .ms-foot bdi{font-size:inherit}
    .ms-simple.ms-no-after .ms-labels,.ms-simple.ms-no-after .ms-entry{grid-template-columns:1.65fr 1fr}
    .ms-simple .ms-order-col{display:none}
    @media screen and (max-width:760px){
      .ms-simple .ms-head{padding:12px}
      .ms-simple .ms-head>div{width:100%}
      .ms-simple .ms-labels{display:none}
      .ms-simple .ms-entry,.ms-simple .ms-entry:first-of-type,.ms-simple.ms-no-after .ms-entry{grid-template-columns:1fr auto;padding:12px 6px}
      .ms-simple .ms-running{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between}
      .ms-simple .ms-running small{display:block}
      .ms-simple .ms-running bdi{font-size:14px}
    }
    @media print, screen and (min-width:761px){
      .ms-simple.ms-orders .ms-entry,.ms-simple.ms-orders .ms-labels{grid-template-columns:1.7fr .8fr 1fr 1.2fr}
      .ms-simple.ms-orders.ms-no-after .ms-entry,.ms-simple.ms-orders.ms-no-after .ms-labels{grid-template-columns:1.7fr .8fr 1fr}
      .ms-simple .ms-order-col{display:block;text-align:left}
      .ms-simple .ms-person bdi,.ms-simple.ms-profits .ms-effect small{display:none}
    }
    @media print{.ms-simple,.ms-simple *{print-color-adjust:exact;-webkit-print-color-adjust:exact}
      .ms-simple .ms-entry,.ms-simple .ms-entry:first-of-type{padding:17px 12px}
      .ms-simple .ms-person,.ms-simple .ms-entry bdi,.ms-simple .ms-brand{font-size:15pt}
      .ms-simple .ms-person small,.ms-simple .ms-caption small,.ms-simple .ms-brand small,.ms-simple .ms-head span{font-size:11pt}
      .ms-simple .ms-brand{margin-bottom:18px}
      .ms-simple .ms-labels{padding:13px 12px}
      .ms-simple .ms-caption{padding:24px 0 14px}
      .ms-simple .ms-foot{font-size:10pt;padding-top:20px}
      .ms-simple .ms-head{padding:24px}.ms-simple .ms-head strong{font-size:20pt}.ms-simple .ms-head bdi{font-size:23pt}
    }`;
  function simpleHtml(f){
    const [[title,total],...summary]=f.totals;
    const after=f.rows.some(r=>r.after!=null);
    const orders=f.rows.some(r=>r.orderNo);
    const named=f.rows.every(r=>r.customerName);
    const onlyProfit=f.rows.every(r=>r.kind==='profit');
    return `<style>${style}${sheetStyle}</style><div class="ms-doc ms-simple ${orders?'ms-orders':''} ${onlyProfit?'ms-profits':''} ${after?'':'ms-no-after'}" dir="rtl">
      <div class="ms-brand">${esc(f.title)}<small>كشف حساب المسوّقة</small></div>
      <div class="ms-head"><div><span>المسوّقة</span><strong>${esc(f.name)}</strong></div>
        <div><span>${esc(title)} · كامل الحساب</span><strong><bdi dir="ltr">${num(total)}</bdi> ${esc(f.currency)}</strong></div></div>
      ${summary.map(([l,n])=>`<div class="ms-figure">${esc(l)}${sign(n)}</div>`).join('')}
      <div class="ms-caption"><b>${esc(f.scope)}</b><small>من الأقدم إلى الأحدث · ${esc(f.currency)}</small></div>
      ${f.rows.length?`<div class="ms-labels"><span>${named?'الزبون وتاريخ الحركة':'تفاصيل الحركة'}</span>${orders?'<span class="ms-order-col">رقم الطلب</span>':''}<span>${onlyProfit?'ربح الطلب':'التغيّر في الرصيد'}</span>${after?'<span>الرصيد بعد الحركة</span>':''}</div>`:'<p>لا توجد حركات مطابقة</p>'}
      ${f.rows.map(r=>{
        const extra=movementDetails(r);
        return `<section class="ms-entry">
          <div class="ms-person">${esc(r.customerName||(r.kind==='payment'?'دفعة على الحساب':r.orderNo?'طلب':activity[r.kind]))} ${r.orderNo?`<bdi dir="ltr">#${esc(r.orderNo)}</bdi>`:''}
            <small dir="ltr" style="text-align:right">${esc(r.when)}</small></div>
          ${orders?`<bdi class="ms-order-col" dir="ltr">${r.orderNo?'#'+esc(r.orderNo):'—'}</bdi>`:''}
          <div class="ms-effect">${sign(r.amount)}<small>${esc(activity[r.kind])}</small></div>
          ${after?`<div class="ms-running"><small>الرصيد بعد الحركة</small><bdi dir="ltr">${r.after==null?'—':balance(r.after)}</bdi></div>`:''}
          ${extra.length?`<div class="ms-extras">${extra.map(esc).join('<br>')}</div>`:''}
        </section>`;
      }).join('')}
      <div class="ms-foot"><span>بيانات الحساب بتاريخ <bdi dir="ltr">${esc(f.asOf)}</bdi></span><bdi dir="ltr">${esc(f.ref)}</bdi></div>
    </div>`;
  }
  function html(f){
    if(f.simple)return simpleHtml(f);
    return `<style>${style}</style><div class="ms-doc" dir="rtl"><header>${meta(f).map(l=>'<div>'+esc(l)+'</div>').join('')}</header>
      ${f.totals.map(([l,n])=>`<section class="line"><span>${esc(l)}</span>${sign(n)}</section>`).join('')}
      ${f.rows.map(r=>`<section><div class="line"><b>${esc(rowLabel(r))}</b>${sign(r.amount)}</div><small>${esc(r.when)}</small>
        ${rowDetails(r).map(d=>'<div>'+esc(d)+'</div>').join('')}</section>`).join('')}</div>`;
  }
  const bytes=s=>new TextEncoder().encode(s);
  // Store the OOXML parts without compression. UTF-8 strings are always literal cells.
  function archive(parts){
    const files=[],directory=[];
    let offset=0, size=0;
    const le=(n,len=4)=>Array.from({length:len},(_,i)=>(n>>>(8*i))&255);
    const short=n=>le(n,2);
    for(const [name,text] of Object.entries(parts)){
      const data=bytes(text),path=bytes(name);
      let crc=-1;
      for(const b of data){
        crc^=b;
        for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
      }
      const common=[20,0,0,0,0,0,0,0,33,0,...le(~crc),...le(data.length),...le(data.length),...short(path.length),0,0];
      const header=new Uint8Array([80,75,3,4,...common,...path]);
      const dir=new Uint8Array([80,75,1,2,20,0,...common,...Array(10).fill(0),...le(offset),...path]);
      files.push(header,data);directory.push(dir);offset+=header.length+data.length;size+=dir.length;
    }
    const count=short(directory.length);
    return [...files,...directory,new Uint8Array([80,75,5,6,0,0,0,0,...count,...count,...le(size),...le(offset),0,0])];
  }
  function table(f){
    if(f.simple){
      const onlyProfit=f.rows.every(r=>r.kind==='profit');
      const cols=[['when','تاريخ الحركة'],['orderNo','رقم الطلب'],['customerName','اسم الزبون'],['label','الحركة والمرجع'],
        ['orderProfit',onlyProfit?'ربح الطلب':'ربح الطلب أو إلغاؤه'],['amount','التغيّر في الرصيد'],['before','الرصيد قبل الحركة'],['after','الرصيد بعد الحركة']]
        .filter(([key])=>!(onlyProfit&&key==='amount')&&f.rows.some(r=>r[key]!=null));
      return [...meta(f).map(v=>[v]),...f.totals.map(([k,n])=>[k,n/100]),[],
        [...cols.map(([,title])=>title),'التفاصيل'],
        ...f.rows.map(r=>[...cols.map(([key])=>typeof r[key]==='number'?r[key]/100:r[key]??''),r.details.join(' · ')])];
    }
    const extra=[['orderNo','رقم الطلب'],['customerName','اسم الزبون']].filter(([key])=>f.rows.some(r=>r[key]!=null));
    return [...meta(f).map(v=>[v]),...f.totals.map(([k,n])=>[k,n/100]),[],
      ['الحركة والمرجع','تاريخ الحركة','الأثر','قبل الحركة','بعد الحركة','التفاصيل',...extra.map(([,title])=>title)],
      ...f.rows.map(r=>[r.label,r.when,r.amount/100,r.before==null?'':r.before/100,r.after==null?'':r.after/100,r.details.join(' · '),...extra.map(([key])=>r[key]??'')])];
  }
  function excel(f){
    const base='http://schemas.openxmlformats.org/',sheetNS=base+'spreadsheetml/2006/main',relNS=base+'officeDocument/2006/relationships';
    const rel=(type,path)=>`<Relationships xmlns="${base}package/2006/relationships"><Relationship Id="rId1" Type="${relNS}/${type}" Target="${path}"/></Relationships>`;
    const cells=table(f).map(row=>'<row>'+row.map(v=>typeof v==='number'?`<c s="1"><v>${v}</v></c>`:
      `<c t="inlineStr"><is><t>${esc(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'')}</t></is></c>`).join('')+'</row>').join('');
    return archive({
      '[Content_Types].xml':`<Types xmlns="${base}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
      '_rels/.rels':rel('officeDocument','xl/workbook.xml'),
      'xl/workbook.xml':`<workbook xmlns="${sheetNS}" xmlns:r="${relNS}"><sheets><sheet name="كشف الحساب" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels':rel('worksheet','worksheets/sheet1.xml').replace('</Relationships>',`<Relationship Id="rId2" Type="${relNS}/styles" Target="styles.xml"/></Relationships>`),
      'xl/styles.xml':`<styleSheet xmlns="${sheetNS}">
        <numFmts count="1"><numFmt numFmtId="164" formatCode="[Color10]&quot;+&quot;#,##0.00;[Red]&quot;-&quot;#,##0.00;0"/></numFmts>
        <fonts count="1"><font><sz val="12"/><name val="Arial"/></font></fonts>
        <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
        <borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
        <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
        <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      'xl/worksheets/sheet1.xml':`<worksheet xmlns="${sheetNS}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><cols><col min="1" max="1" width="56" customWidth="1"/><col min="2" max="5" width="25" customWidth="1"/><col min="6" max="6" width="90" customWidth="1"/><col min="7" max="8" width="32" customWidth="1"/><col min="9" max="9" width="65" customWidth="1"/></cols><sheetData>${cells}</sheetData></worksheet>`
    });
  }
  // Rasterize one mobile-width page at a time so Arabic glyph shaping is identical to the device.
  function pdf(f){
    const c=document.createElement('canvas'),W=400,H=566,scale=f.rows.length>80?2:3;
    c.width=W*scale;c.height=H*scale;
    const ctx=c.getContext('2d',{alpha:false});
    ctx.scale(scale,scale);
    const parts=[],offsets=[0],kids=[];
    let offset=0,y=0;
    const put=v=>{const b=typeof v==='string'?bytes(v):v;parts.push(b);offset+=b.length;};
    const obj=(n,...data)=>{offsets[n]=offset;put(n+' 0 obj\n');data.forEach(put);put('\nendobj\n');};
    put('%PDF-1.4\n');
    const ink='#153d39', muted='#445e60';
    function draw(text,right,top,size=12,fill=ink,bold=false,max=360,ltr=false){
      ctx.font=(bold?'bold ':'')+size+'px Arial,sans-serif';
      ctx.direction=ltr?'ltr':'rtl';ctx.textAlign=ltr?'left':'right';ctx.fillStyle=fill;
      ctx.fillText(text,right,top,max);
    }
    function start(){
      ctx.fillStyle='white';ctx.fillRect(0,0,W,H);
      ctx.fillStyle='#094f49';ctx.fillRect(0,0,W,44);
      draw('كشف حساب · '+f.name,380,28,16,'white',true,f.simple?293:360);
      if(f.simple)draw(f.currency,20,28,13,'white',true,60,true);
      draw(f.ref,20,552,10,muted,false,260,true);
      draw('صفحة '+(kids.length+1),380,552,10,muted);
      y=58;
    }
    function finish(){
      const data=Uint8Array.from(atob(c.toDataURL('image/jpeg',scale===3?.9:.82).split(',')[1]),ch=>ch.charCodeAt(0));
      const n=3+kids.length*3;
      kids.push(n+' 0 R');
      obj(n,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`);
      obj(n+1,`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`,data,'\nendstream');
      const command='q 595 0 0 842 0 0 cm /Im Do Q';
      obj(n+2,'<< /Length '+command.length+' >>\nstream\n'+command+'\nendstream');
    }
    const space=h=>{if(y+h>535){finish();start();}};
    function line(text){
      ctx.font='12px Arial,sans-serif';
      let buffer='';
      const flush=()=>{space(18);draw(buffer,377,y+12,12,muted);buffer='';y+=18;};
      for(const word of text.split(/(\s+)/)){
        if(buffer&&ctx.measureText(buffer+word).width>350)flush();
        if(ctx.measureText(word).width<=350)buffer+=word;
        else for(const ch of word){if(ctx.measureText(buffer+ch).width>350)flush();buffer+=ch;}
      }
      flush();
    }
    function entry(label,n,details=[]){
      space(30+Math.min(144,details.length*18));
      ctx.fillStyle=n<0?'#fff1f4':n>0?'#eaf8f1':'#f1f5f5';ctx.fillRect(16,y,368,25);
      draw(label,377,y+17,12,ink,true,215);draw(signed(n),22,y+17,15,color(n),true,128,true);y+=27;
      details.forEach(line);y+=3;
    }
    function simplePages(){
      const [[title,total],...summary]=f.totals;
      const after=f.rows.some(r=>r.after!=null);
      draw(f.title,378,y+11,13,ink,true,200);
      draw(f.asOf,22,y+11,11,muted,false,150,true);y+=23;
      ctx.fillStyle='#e7f5ef';ctx.fillRect(16,y,368,44);
      draw(title+' · كامل الحساب',375,y+27,13,ink,true,188);
      draw(num(total)+' '+f.currency,25,y+28,18,color(total),true,154,true);y+=51;
      for(const [label,n] of summary)entry(label,n);
      line(f.scope+' · من الأقدم إلى الأحدث');
      if(!f.rows.length)line('لا توجد حركات مطابقة');
      for(const r of f.rows){
        const more=movementDetails(r);
        const customer=r.customerName||(r.kind==='payment'?'دفعة على الحساب':r.orderNo?'طلب':activity[r.kind]);
        ctx.font='bold 14px Arial,sans-serif';
        const long=ctx.measureText(customer).width>206;
        space(59+Math.min(144,(more.length+Number(long))*18));
        ctx.fillStyle='#f2f7f6';ctx.fillRect(16,y,368,52);
        draw(long?'تفاصيل الطلب':customer,376,y+18,14,ink,true,208);
        draw((r.orderNo?'#'+r.orderNo+'   ·   ':'')+r.when,165,y+39,11,muted,false,210,true);
        draw(activity[r.kind],150,y+18,10,muted,false,60);
        draw(signed(r.amount),23,y+18,14,color(r.amount),true,65,true);
        if(after&&r.after!=null){
          draw('الرصيد بعدها',150,y+39,10,muted,false,62);
          draw(balance(r.after),23,y+39,12,ink,true,64,true);
        }
        y+=54;
        if(long)line(customer);
        more.forEach(line);y+=5;
      }
    }
    start();
    if(f.simple)simplePages();
    else{
      meta(f).forEach(line);y+=6;
      for(const [label,n] of f.totals)entry(label,n);
      for(const r of f.rows){
        const label=rowLabel(r),long=label.length>30;
        entry(long?label.split(' ')[0]+' للمسوّقة':label,r.amount,[r.when,...(long?[label]:[]),...rowDetails(r)]);
      }
    }
    finish();
    obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
    obj(2,'<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>');
    const xref=offset;
    put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    offsets.slice(1).forEach(pos=>put(String(pos).padStart(10,'0')+' 00000 n \n'));
    put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
    return parts;
  }
  function download(file){
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  async function output(f,mode){
    if(mode==='print'){
      const w=window.open('','_blank');if(!w){toast('اسمح بالنوافذ المنبثقة للطباعة','err');return false;}
      w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${f.ref}</title></head><body>${html(f)}</body></html>`);
      w.document.close();if(!pushClient.native?.embedded)w.print();return;
    }
    if(mode==='excel'){
      if(pushClient.native?.embedded){
        const csv=table(f).map(row=>row.map(v=>typeof v==='number'?v:'"'+String(v).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(',')).join('\r\n');
        if(JSON.stringify(csv).length>1050000){toast('الكشف كبير. اختر فترة أقصر أو افتحه في المتصفح.','err');return false;}
        return saveCsv(f.ref+'.csv','\uFEFF'+csv);
      }
      return download(new File(excel(f),f.ref+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    }
    if(f.internal&&mode==='share')return;
    const file=new File(pdf(f),f.ref+'.pdf',{type:'application/pdf'});
    if(mode==='share'){
      try{
        if(navigator.canShare?.({files:[file]}))return await navigator.share({files:[file],title:'كشف الحساب'});
      }catch(e){if(e.name==='AbortError')return false;}
      toast('احفظ الملف وأرفقه في واتساب من الهاتف');
    }
    download(file);
  }
  return {html,output};
})();

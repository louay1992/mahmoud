/* Every format uses the same already redacted statement. No remote rendering. */
globalThis.StatementFiles=(()=>{
  const num=n=>(Math.abs(n)/100).toLocaleString('en-US',{maximumFractionDigits:2});
  const signed=n=>(n<0?'−':n>0?'+':'')+num(n);
  const color=n=>n<0?'#ab1838':n>0?'#006440':'#49615f';
  const sign=n=>`<bdi dir="ltr" style="color:${color(n)};font-weight:800">${signed(n)}</bdi>`;
  const audience=f=>f.statement?.captain?'الكابتن':'المسوّقة';
  const meta=f=>[f.title+' · كشف حساب '+f.name,(f.internal?'للإدارة فقط':'نسخة '+audience(f))+' · '+f.currency,f.scope,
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
  const validLogo=v=>typeof v==='string'&&v.length<=200000&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(v);
  const ink='#163e39',muted='#4b6761',blue='#225da3',green='#00764f',red='#ac4133';
  const shade=r=>r.kind==='payment'?blue:r.amount<0?red:r.amount>0?green:muted;
  const activity={profit:'ربح الطلب',payment:'دفعة استلمتِها',reversal:'إلغاء ربح الطلب بعد الإرجاع',fee:'أجرة إرجاع',pending:'بانتظار التسليم',cancelled:'طلب ملغى',returned:'مرتجع دون خصم'};
  const balance=n=>(n<0?'−':'')+num(n);
  const labelFor=r=>r.activity||(r.kind==='profit'&&r.amount<0?'خسارة الطلب':activity[r.kind]);
  const caption=r=>r.kind==='payment'?'مرجع الدفعة '+r.paymentRef:
    [r.customerName,r.fee!=null&&r.kind==='delivery'?'توصيل '+balance(r.fee):'',...(['reversal','fee','returned'].includes(r.kind)?r.details.slice(0,1):[])].filter(Boolean).join(' · ');
  const extras=r=>[
    ...(r.before!=null?['الرصيد قبل الحركة · '+balance(r.before)]:[]),
    ...(r.kind==='returned'&&r.fee?['إلغاء أجرة التوصيل '+num(r.fee)+' من مجموع الأجور فقط']:[]),
    ...r.details.slice(['reversal','fee','returned'].includes(r.kind)?1:0)
  ];
  function summary(f){
    const a=f.statement,end=a.complete?a.closing:a.account;
    if(a.captain){
      const isolate=s=>'\u2066'+s+'\u2069';
      const title=a.complete?(end<0?'رصيد لك لدى الإدارة':end===0?'الحساب متوازن':'المتبقي عليك للإدارة'):'رصيد كامل الحساب الآن';
      const figures=a.complete?
        [['رصيد سابق',a.opening,ink],['صافي المطلوب',a.netOwed,a.netOwed<0?red:green],['دفعات سلّمتها',-a.paid,blue],['رصيد آخر الفترة',end,ink]]:
        [['صافي حركات الطلبات',a.netOwed,ink],['دفعات معروضة',-a.paid,blue],['صافي النتائج',a.net,ink]];
      const note=[];
      if(f.internal)note.push('نسخة للإدارة فقط · تتضمّن ملاحظات الدفعات');
      if(!a.complete)note.push('الأرقام أدناه تخصّ الحركات المختارة فقط.');
      if(a.deliveries||a.returns){
        note.push('التسليمات ('+a.deliveries+')  '+balance(a.charged)+'  ·  المرتجعات ('+a.returns+')  '+isolate(balance(a.reversed))+'  ·  صافي المطلوب '+balance(a.netOwed));
        note.push('صافي أجور التوصيل لك '+isolate(balance(a.fees))+' خارج المطلوب  ·  فرق الفعلي عن المثبّت '+isolate(signed(a.variance)));
      }
      if(a.complete&&end!==a.account)note.push('رصيد الحساب الآن '+balance(a.account)+' '+f.currency);
      const final=a.complete?'رصيدك في نهاية الفترة':'صافي الحركات المعروضة';
      return {title,end,figures,note,final,value:a.complete?end:a.net};
    }
    const title=a.complete?(end<0?'المبلغ المطلوب منكِ':end===0?'الحساب متوازن':'المبلغ المتبقّي لكِ'):'رصيد كامل الحساب الآن';
    const figures=a.complete?
      [['رصيد سابق',a.opening,ink],['صافي أرباحكِ',a.netProfit,a.netProfit<0?red:green],['دفعات استلمتِها',-a.paid,blue],['رصيد آخر الفترة',end,ink]]:
      [['صافي حركات الطلبات',a.netProfit,ink],['دفعات معروضة',-a.paid,blue],['صافي النتائج',a.net,ink]];
    const note=[];
    if(!a.complete)note.push(a.orders?'النتائج تخصّ آخر حركة لكل طلب معروض.':'النتائج المحددة لا تشمل بالضرورة كل حركات الحساب.');
    if(a.reversed||a.fees){
      const lines=['أرباح الطلبات '+balance(a.earned)];
      if(a.reversed)lines.push((a.reversed<0?'أرباح أُلغيت بعد الإرجاع ':'خسارة أُلغيت بعد الإرجاع ')+num(a.reversed));
      if(a.fees)lines.push('أجور إرجاع خُصمت '+num(a.fees));
      note.push(lines.join('  ·  '));
    }
    if(a.pending)note.push('أرباح معلّقة خارج رصيد الحساب '+balance(a.pending));
    if(a.complete&&end!==a.account)note.push('رصيد الحساب الآن '+balance(a.account)+' '+f.currency);
    const final=a.complete?'رصيدكِ في نهاية الفترة':a.orders?'صافي آخر حركة لكل طلب معروض':'صافي الحركات المعروضة';
    return {title,end,figures,note,final,value:a.complete?end:a.net};
  }
  function simpleHtml(f){
    const a=f.statement,{title,end,figures,note,final,value}=summary(f);
    const operators=a.complete?['','+ ','− ','= ']:['','− ','= '];
    const amount=n=>`<bdi dir="ltr">${balance(n)}</bdi>`;
    return `<div class="ms-doc ms-simple" dir="rtl">
      <div class="ms-brand">${validLogo(f.logo)?`<img src="${f.logo}" alt="شعار الشركة">`:''}${esc(f.title)}</div>
      <div class="ms-head"><div>كشف حساب ${audience(f)}<strong>${esc(f.name)}</strong></div>
        <div>${esc(title)}<strong>${amount(a.complete?Math.abs(end):end)} ${esc(f.currency)}</strong></div></div>
      <div class="ms-equation">${figures.map(([l,n,c],i)=>`<div><span>${operators[i]}${esc(l)}</span><strong style="color:${c}">${amount(n)}</strong></div>`).join('')}</div>
      ${note.map(t=>`<p class="ms-note">${esc(t)}</p>`).join('')}
      <div class="ms-caption"><b>${esc(f.scope)}</b><small>من الأقدم إلى الأحدث · ${esc(f.currency)}</small></div>
      ${f.rows.map(r=>`<section class="ms-entry" style="--accent:${shade(r)}">
        <div class="ms-person">${esc(labelFor(r))} ${r.orderNo?`<bdi dir="ltr">#${esc(r.orderNo)}</bdi>`:''}
          <small>${esc(caption(r))}</small><small><bdo dir="ltr">${esc(r.when)}</bdo></small></div>
        <div class="ms-effect"><bdi dir="ltr">${signed(r.amount)}</bdi></div>
        ${extras(r).map(t=>`<small class="ms-extras">${esc(t)}</small>`).join('')}
        ${r.after==null?'':`<div class="ms-running">رصيد الحساب بعدها ${amount(r.after)}</div>`}</section>`).join('')||'<p>لا توجد حركات مطابقة</p>'}
      <div class="ms-closing">${esc(final)} ${amount(value)} ${esc(f.currency)}</div>
      <div class="ms-foot">${esc(f.asOf)} · <bdi dir="ltr">${esc(f.ref)}</bdi></div></div>`;
  }
  // Print and the shareable PDF consume the same measured A4 pages.
  function pages(f){
    const a=f.statement,{title,end,figures,note,final,value}=summary(f);
    const measure=document.createElement('canvas').getContext('2d');
    const clean=t=>String(t).replace(/[\x00-\x1f\ufffe\uffff]/g,' ');
    function width(s,size,bold){
      measure.font=(bold?'bold ':'')+size+'px Arial,sans-serif';
      return measure.measureText(s).width;
    }
    function wrap(t,max,size=14){
      const lines=[];
      let line='';
      for(const word of clean(t).split(/\s+/)){
        if(line&&width(line+' '+word,size)>max){lines.push(line);line='';}
        if(width(word,size)>max){
          for(const ch of word){
            if(width(line+ch,size)>max){lines.push(line);line='';}
            line+=ch;
          }
        }else line+=(line?' ':'')+word;
      }
      if(line)lines.push(line);
      return lines;
    }
    const scopeLines=wrap(f.scope+(a.captain?'  ·  من الأقدم إلى الأحدث':''),665);
    // Keep the complete filter description even for unusually long product names.
    if(scopeLines.length>10)scopeLines.splice(9,Infinity,scopeLines.slice(9).join(' '));
    const notes=note.flatMap(t=>wrap(t,665));
    const firstHead=330+scopeLines.length*20+notes.length*22;
    const hasBalance=a.showBalance&&f.rows.some(r=>r.after!=null);
    const list=[];
    let carry=a.complete?a.opening:0;
    function next(){
      const page={start:carry,items:[],y:list.length?183:firstHead};
      list.push(page);return page;
    }
    let page=next();
    for(const row of f.rows){
      const details=wrap(caption(row),hasBalance?266:402);
      const lines=extras(row).flatMap(t=>wrap(t,655));
      const fullHeight=45+20*(Math.max(1,details.length)+lines.length);
      if(page.items.length&&page.y+fullHeight>983)page=next();
      let continuation=false;
      do{
        const cap=Math.floor((983-page.y-45)/20);
        if(cap<1||(!details.length&&lines.length&&cap<2)){page=next();continue;}
        // Keep the date and the vertical accent clear of full-width detail lines.
        const part=details.splice(0,cap),mainLines=Math.max(1,part.length);
        const other=lines.splice(0,cap-mainLines);
        const h=45+(mainLines+other.length)*20;
        page.items.push({row,part,other,y:page.y,h,continuation});
        if(!continuation){
          carry+=row.amount;
          if(a.complete&&row.after!=null&&row.after!==carry)throw Error('الرصيد بعد الحركة غير مطابق');
        }
        page.y+=h;continuation=true;
      }while(details.length||lines.length);
    }
    if(carry!==value)throw Error('رصيد الترحيل غير مطابق');
    return list.map((p,i)=>{
      let out='<svg xmlns="http://www.w3.org/2000/svg" width="1588" height="2246" viewBox="0 0 794 1123" font-family="Arial,sans-serif">';
      const rect=(x,y,w,h,fill,r=0)=>{out+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;};
      function text(str,x,y,max,size=14,fill=ink,bold=false,align='right',ltr=false){
        const s=clean(str),dir=ltr?'ltr':'rtl';
        const anchor=align==='middle'?'middle':(align==='left')===ltr?'start':'end';
        const fit=width(s,size,bold)>max?` textLength="${max}" lengthAdjust="spacingAndGlyphs"`:'';
        out+=`<text x="${x}" y="${y}" direction="${dir}" unicode-bidi="embed" text-anchor="${anchor}" font-size="${size}" font-weight="${bold?700:400}" fill="${fill}"${fit}>${esc(s)}</text>`;
      }
      const number=(s,x,y,w,size,c)=>text(s,x,y,w,size,c,true,'left',true);
      rect(0,0,794,1123,'#fff');
      const logo=validLogo(f.logo);
      if(logo)out+=`<image href="${f.logo}" x="650" y="18" width="97" height="42" preserveAspectRatio="xMaxYMid meet"/>`;
      text(f.title,logo?640:748,47,logo?326:424,17,ink,true);
      text('كشف حساب '+audience(f)+' · '+f.currency,46,47,255,15,muted,true,'left');
      if(!i){
        rect(45,68,704,107,'#074f49',15);
        text(audience(f),726,97,300,15,'#d7eee7');
        text(f.name,726,144,340,26,'white',true);
        text(title,68,97,300,15,'#d7eee7',false,'left');
        number((a.complete?num(end):balance(end))+' '+f.currency,68,146,293,33,'white');
        const step=704/figures.length;
        figures.forEach(([label,n,c],j)=>{
          const x=749-(j+.5)*step;
          if(j)text(j===figures.length-1?'=':j===figures.length-2?'−':'+',x+step/2,219,18,21,muted,false,'middle',true);
          text(label,x,204,step-20,15,ink,false,'middle');
          text(balance(n),x,233,step-24,21,c,true,'middle',true);
        });
        if(notes.length)rect(45,247,704,notes.length*22+9,'#eff6f3',7);
        notes.forEach((t,k)=>text(t,397,268+k*22,665,14,ink,false,'middle'));
        scopeLines.forEach((t,k)=>text(t,742,281+notes.length*22+k*20,675,14,muted,true));
      }else{
        text(f.name,747,83,405,19,ink,true);
        text('تابع حركات الحساب',46,83,240,15,muted,false,'left');
        rect(45,98,704,39,'#eaf5f1',6);
        text(a.complete?'رصيد منقول من الصفحة السابقة':'صافي النتائج المنقول من الصفحة السابقة',736,124,434,16,ink,true);
        number(balance(p.start),56,124,202,18,ink);
      }
      const top=(i?183:firstHead)-40;
      rect(45,top,704,39,'#e4f1ed',6);
      text('التاريخ',735,top+25,100,15,ink,true);
      text('تفاصيل الحركة',604,top+25,210,15,ink,true);
      const mx=hasBalance?198:57;
      text('المبلغ',mx,top+25,120,15,ink,true,'left');
      if(hasBalance)text('الرصيد بعدها',57,top+25,126,15,ink,true,'left');
      if(!p.items.length)text('لا توجد حركات مطابقة',736,p.y+36,625,16,muted);
      for(const {row:r,part,other,y,h,continuation} of p.items){
        const c=shade(r),[day,time]=r.when.split(' · ');
        rect(45,y+h-1,704,1,'#dce7e4');
        rect(612,y+12,3,h-24-other.length*20,c);
        text(day,736,y+26,109,15,ink,true,'right',true);
        text(time,736,y+47,105,13,muted,false,'right',true);
        const label=(continuation?'تابع · ':'')+labelFor(r)+(r.orderNo?' \u2066#'+r.orderNo+'\u2069':'');
        text(label,600,y+26,hasBalance?268:402,16,r.kind==='profit'&&r.amount>=0?ink:c,true);
        if(!continuation){
          number(signed(r.amount),mx,y+31,hasBalance?126:134,19,c);
          if(hasBalance)number(r.after==null?'—':balance(r.after),57,y+31,132,18,ink);
        }
        part.forEach((t,k)=>text(t,600,y+47+20*k,hasBalance?268:402,14,muted));
        other.forEach((t,k)=>text(t,734,y+47+20*(Math.max(1,part.length)+k),659,14,muted));
      }
      const last=i===list.length-1;
      const closing=last?final:a.complete?'رصيد مرحّل إلى الصفحة التالية':'صافي النتائج المرحّل إلى الصفحة التالية';
      const y=Math.min(995,Math.max(p.y+16, p.items.length?0:p.y+64));
      rect(45,y,704,51,'#e8f4ef',8);
      text(closing,734,y+32,429,17,ink,true);
      number(balance(last?value:list[i+1].start)+' '+f.currency,57,y+33,224,22,ink);
      rect(45,1059,704,1,'#dce7e4');
      text(f.asOf,747,1085,240,13,muted,false,'right',true);
      text('صفحة '+(i+1)+' من '+list.length,397,1085,130,14,ink,true,'middle');
      text(f.ref,46,1085,242,13,muted,false,'left',true);
      return out+'</svg>';
    });
  }
  function html(f){
    if(f.statement)return simpleHtml(f);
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
        ['fee','أجرة التوصيل للطلب'],['orderProfit',onlyProfit?'ربح الطلب':'ربح الطلب أو إلغاؤه'],['amount','التغيّر في الرصيد'],['before','الرصيد قبل الحركة'],['after','الرصيد بعد الحركة']]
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
  async function pdf(f){
    const c=document.createElement('canvas'),W=400,H=566,scale=f.rows.length>80?2:3;
    c.width=f.statement?1588:W*scale;c.height=f.statement?2246:H*scale;
    const ctx=c.getContext('2d',{alpha:false});
    if(!f.statement)ctx.scale(scale,scale);
    const parts=[],offsets=[0],kids=[];
    let offset=0,y=0;
    const put=v=>{const b=typeof v==='string'?bytes(v):v;parts.push(b);offset+=b.length;};
    const obj=(n,...data)=>{offsets[n]=offset;put(n+' 0 obj\n');data.forEach(put);put('\nendobj\n');};
    put('%PDF-1.4\n');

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
    if(f.statement){
      for(const svg of pages(f)){
        const image=new Image();
        const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
        try{
          image.src=url;await image.decode();
          ctx.drawImage(image,0,0,c.width,c.height);
          finish();
        }finally{URL.revokeObjectURL(url);}
      }
    }else{
      start();
      meta(f).forEach(line);y+=6;
      for(const [label,n] of f.totals)entry(label,n);
      for(const r of f.rows){
        const label=rowLabel(r),long=label.length>30;
        entry(long?label.split(' ')[0]+' للمسوّقة':label,r.amount,[r.when,...(long?[label]:[]),...rowDetails(r)]);
      }
      finish();
    }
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
      const body=f.statement?
        '<style>@page{size:A4;margin:0}body{margin:0}svg{display:block;width:100%;height:auto}svg+svg{break-before:page}@media print{svg{height:99vh}}</style>'+pages(f).join(''):html(f);
      w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${f.ref}</title></head><body>${body}</body></html>`);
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
    const file=new File(await pdf(f),f.ref+'.pdf',{type:'application/pdf'});
    if(mode==='share'){
      try{
        if(navigator.canShare?.({files:[file]}))return await navigator.share({files:[file],title:'كشف الحساب'});
      }catch(e){if(e.name==='AbortError')return false;}
      toast('احفظ الملف وأرفقه في واتساب من الهاتف');
    }
    download(file);
  }
  return {html,output,validLogo};
})();

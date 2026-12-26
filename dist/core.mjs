
export function parseCSV(input){
  input=input.replace(/^\uFEFF/,'');
  let first='',quoted=false;
  for(let i=0;i<input.length;i++){const ch=input[i];if(ch==='"'){if(quoted&&input[i+1]==='"'){i++;continue}quoted=!quoted;}else if(!quoted&&(ch==='\n'||ch==='\r'))break;else if(!quoted)first+=ch;}
  const counts=[',',';','\t'].map(d=>[d,first.split(d).length-1]).sort((a,b)=>b[1]-a[1]);const delim=counts[0][0];
  const raw=[];let row=[],field='',inQuote=false,closed=false;
  const emitField=()=>{row.push(field);field='';closed=false;};
  const emitRow=()=>{emitField(); if(row.some(x=>x.trim()!==''))raw.push(row);row=[];};
  for(let i=0;i<input.length;i++){let ch=input[i];
    if(inQuote){if(ch==='"'){if(input[i+1]==='"'){field+='"';i++;}else{inQuote=false;closed=true;}}else field+=ch;continue;}
    if(ch===delim){emitField();continue;}if(ch==='\r'||ch==='\n'){if(ch==='\r'&&input[i+1]==='\n')i++;emitRow();continue;}
    if(closed){if(ch===' '||ch==='\t')continue;throw Error('Unexpected text after a quoted field.');}
    if(ch==='"'){if(field!=='')throw Error('Unexpected quote in unquoted field.');inQuote=true;}else field+=ch;
  }
  if(inQuote)throw Error('Unclosed quoted field.');if(field.length||row.length||closed)emitRow();
  if(!raw.length)throw Error('CSV is empty.');
  const headers=raw.shift().map(x=>x.trim());if(headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error('Column names must be unique and non-empty.');
  if(raw.some(r=>r.length!==headers.length))throw Error('CSV has rows with a different number of columns from the header.');
  return {headers,rows:raw};
}
function tally(data,col){const m=new Map();let blank=0;for(const row of data.rows){let id=String(row[col]??'').trim();if(!id){blank++;continue;}m.set(id,(m.get(id)||0)+1);}return {m,blank};}
export function reconcile(a,ac,b,bc){
  let A=tally(a,ac),B=tally(b,bc),matched=0,missing=0,crmOnly=0,srcDup=0,crmDup=0,exceptions=[];
  for(const id of new Set([...A.m.keys(),...B.m.keys()])){const s=A.m.get(id)||0,c=B.m.get(id)||0,checks=[];
    if(s&&c)matched++;else if(s){missing++;checks.push('Missing in CRM export');}else{crmOnly++;checks.push('CRM only');}
    if(s>1){srcDup++;checks.push('Repeated source ID');}if(c>1){crmDup++;checks.push('Repeated CRM ID');}
    if(checks.length)exceptions.push({id,s,c,check:checks.join('; ')});
  }
  exceptions.sort((x,y)=>(y.s>0&&y.c===0)-(x.s>0&&x.c===0)||x.id.localeCompare(y.id));
  return {source:A.m.size,matched,missing,crmOnly,srcDup,crmDup,sourceBlank:A.blank,crmBlank:B.blank,exceptions};
}
export function safeCSV(v){let s=String(v);if(/^[\t\r\n ]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}

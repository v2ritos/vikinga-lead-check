// Offline protocol-shape adapters only. No authentication, requests or secrets.
const str=(x)=>typeof x==='string'?x.trim():'';
const timestamp=(x)=>must(x,'created_time').replace(/([+-]\d{2})(\d{2})$/,'$1:$2');
function must(x,name){if(!str(x))throw Error('Missing text '+name);return str(x)}
export function metaLead(raw,{tenant,pageId}) {
  const fields=Array.isArray(raw.field_data)?raw.field_data:[];
  const emails=fields.filter(f=>f.name==='email').flatMap(f=>Array.isArray(f.values)?f.values:[]);
  if(emails.length>1&&new Set(emails.map(x=>str(x).toLowerCase())).size!==1)throw Error('Ambiguous email');
  return {tenant:must(tenant,'tenant'),provider:'meta',account:must(pageId,'pageId'),formId:must(raw.form_id,'form_id'),leadId:must(raw.id,'id'),email:str(emails[0]),submittedAt:timestamp(raw.created_time)};
}
export function googleLead(raw,{tenant,accountId,submittedAt,verifiedRequest=false}) {
  // Verification must take place server-side; timestamp is explicitly a verified
  // submission timestamp, not arrival time. Do not infer either from a payload.
  if(verifiedRequest!==true)throw Error('Webhook origin not verified');
  if(typeof raw.is_test!=='boolean')throw Error('Missing explicit test indicator');
  const fields=Array.isArray(raw.user_column_data)?raw.user_column_data:[];
  const emails=fields.filter(f=>f.column_id==='EMAIL').map(f=>str(f.string_value));
  if(new Set(emails.map(x=>x.toLowerCase())).size>1)throw Error('Ambiguous email');
  // IDs are often int64 in Google schema; reject unsafe JSON numbers rather than corrupt IDs.
  function exactId(x){if(typeof x==='number'&&Number.isSafeInteger(x)&&x>=0)return String(x);return must(x,'form_id')}
  return {tenant:must(tenant,'tenant'),provider:'google',account:must(accountId,'accountId'),formId:exactId(raw.form_id),leadId:must(raw.lead_id,'lead_id'),email:emails[0]||'',submittedAt:must(submittedAt,'verified submission timestamp'),test:raw.is_test};
}
export function hubspotContact(raw,{tenant,crm}) {
  return {tenant:must(tenant,'tenant'),crm:must(crm,'CRM instance'),contactId:must(raw.id,'record id'),email:str(raw.properties?.email)};
}
export function salesforceContact(raw,{tenant,crm}) {
  // Keep Lead and Contact identifiers separate. Converted Lead linkage requires
  // explicit validation of ConvertedContactId and object access.
  const type=raw.attributes?.type;
  if(!['Lead','Contact'].includes(type))throw Error('Unexpected sObject type');
  return {tenant:must(tenant,'tenant'),crm:must(crm,'CRM instance'),contactId:type+':'+must(raw.Id,'Id'),email:str(raw.Email),convertedContactId:type==='Lead'&&raw.IsConverted===true?str(raw.ConvertedContactId):''};
}
// Pagination evidence must be provided by the authorized adapter in the future.
// Any error, cursor loop, partial response, or unconsumed next page is incomplete.
export function collectPages(pages) {
  let rows=[], seen=new Set(), expected=null;
  for(let i=0;i<pages.length;i++){
    const p=pages[i];
    if(p.cursor!==expected||p.ok!==true||p.partial===true||!Array.isArray(p.records)||!Object.hasOwn(p,'next')||seen.has(p.cursor))return {rows,complete:false};
    seen.add(p.cursor); rows=rows.concat(p.records);expected=p.next??null;
    if(expected===null)return {rows,complete:i===pages.length-1};
  }
  return {rows,complete:false};
}

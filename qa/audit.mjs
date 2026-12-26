// Experimental offline audit: no API calls, PII storage, merge or CRM writes.
function atom(x) { return typeof x === 'string' ? x.trim() : ''; }
function email(x) { const s = atom(x).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : ''; }
function at(x) { return typeof x === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(x) ? Date.parse(x) : NaN; }
function key(x) { const parts=[x.tenant,x.provider,x.account,x.leadId].map(atom);return parts.every(Boolean)?JSON.stringify(parts):null; }
function entityKey(x) { const parts=[x.tenant,x.crm,x.contactId].map(atom);return parts.every(Boolean)?JSON.stringify(parts):null; }
function scopeKey(x) { return JSON.stringify([x.tenant,x.provider,x.account].map(atom)); }
const add=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)};
const sameEvent=(a,b)=>atom(a.formId)===atom(b.formId)&&atom(a.email).toLowerCase()===atom(b.email).toLowerCase()&&at(a.submittedAt)===at(b.submittedAt);
function findEvidence(e, ledger, contacts) {
  const matches=ledger.filter(l=>key(l)===key(e));
  const distinct=new Set(matches.map(entityKey));
  if(matches.some(l=>!entityKey(l))||distinct.size>1) return {status:'conflicting_receipts',matches};
  if(matches.length) {
    const target=entityKey(matches[0]);
    const owned=contacts.filter(c=>entityKey(c)===target);
    if(owned.length!==1) return {status:'receipt_target_unverified',matches};
    return {status:'recorded',matches,contact:owned[0]};
  }
  return {status:'unrecorded',matches};
}
export function audit({events=[],contacts=[],ledger=[],scopes=[],now,graceMinutes=60}) {
  const cutoff=at(now),groups=new Map(),results=[];
  if(!Number.isFinite(cutoff)||!Number.isFinite(graceMinutes)||graceMinutes<0)throw Error('Explicit UTC/offset time and nonnegative grace required');
  const scopesByKey=new Map();
  for(const s of scopes) add(scopesByKey,scopeKey(s),s);
  const contactsByEmail=new Map();
  for(const c of contacts) if(entityKey(c)&&email(c.email)) add(contactsByEmail,JSON.stringify([atom(c.tenant),atom(c.crm),email(c.email)]),c);
  for(const e of events) {
    if(!key(e)||!Number.isFinite(at(e.submittedAt))||at(e.submittedAt)>cutoff){results.push({status:'invalid_source'});continue}
    if(e.test===true||e.spamConfirmed===true){results.push({key:key(e),status:'excluded_test_or_confirmed_spam'});continue}
    add(groups,key(e),e);
  }
  for(const [k,rows] of groups){
    const e=rows[0], scopesFor=scopesByKey.get(scopeKey(e))||[];
    const s=scopesFor.length===1?scopesFor[0]:null;
    const row={key:k,deliveries:rows.length,repeatDelivery:rows.length>1};
    if(rows.some(x=>!sameEvent(x,e))){results.push({...row,status:'conflicting_source_payload'});continue;}
    // Even a full contact export is not an event receipt ledger.
    const scopeOK=s&&s.sourceComplete===true&&s.crmComplete===true&&s.ledgerComplete===true&&atom(s.crm)&&
      Number.isFinite(at(s.from))&&Number.isFinite(at(s.through))&&at(s.from)<=at(e.submittedAt)&&at(s.through)>=cutoff&&at(s.from)<=at(s.through);
    // CRM identity must be scoped to the selected destination for this source.
    const localContacts=s?contacts.filter(c=>atom(c.tenant)===atom(e.tenant)&&atom(c.crm)===atom(s.crm)): [];
    const localLedger=s?ledger.filter(l=>atom(l.tenant)===atom(e.tenant)&&atom(l.crm)===atom(s.crm)): [];
    const known=s&&email(e.email)?contactsByEmail.get(JSON.stringify([atom(e.tenant),atom(s.crm),email(e.email)]))||[]:[];
    const candidates=[...new Set(known.map(entityKey))];
    const evidence=findEvidence(e,localLedger,localContacts);
    if(evidence.status==='recorded'){
      const c=evidence.contact, earlier=localLedger.filter(l=>key(l)!==k&&entityKey(l)===entityKey(c)&&Number.isFinite(at(l.submittedAt))&&at(l.submittedAt)<at(e.submittedAt));
      results.push({...row,status:'recorded',contactKey:entityKey(c),receiptCount:evidence.matches.length,
        possibleDuplicateContacts:candidates.length>1, priorInquiryCount:new Set(earlier.map(key).filter(Boolean)).size,
        repeatInquiry:earlier.length>0,patch:'none_preserve_inquiry_history'});continue;
    }
    if(evidence.status!=='unrecorded'){results.push({...row,status:evidence.status,patch:'manual_review_no_write'});continue;}
    if(!scopeOK){results.push({...row,status:'coverage_unverified',patch:'verify_permissions_scope_pagination_and_event_history'});continue;}
    if(cutoff-at(e.submittedAt)<graceMinutes*60000){results.push({...row,status:'within_grace',patch:'recheck_after_grace'});continue;}
    const status=candidates.length>1?'ambiguous_contact_candidates':candidates.length===1?'existing_contact_candidate_missing_receipt':'no_contact_candidate_missing_receipt';
    results.push({...row,status,possibleDuplicateContacts:candidates.length>1,candidateCount:candidates.length,
      patch:!email(e.email)?'review_identity_mapping':candidates.length>1?'manual_identity_review_no_merge':candidates.length===1?'verify_identity_then_attach_inquiry':'verify_source_and_contact_then_create_or_attach'});
  }
  return results;
}
// The intended patch invariant. Simulates appending a verified inquiry to a
// specifically selected existing contact. Does not simulate creation or consent.
export function simulateAttach({ledger,contacts,event,contact,approved,crm}) {
  if(approved!==true||event.test===true||event.spamConfirmed===true||!key(event)||!Number.isFinite(at(event.submittedAt)))throw Error('Eligible event and scoped approval required');
  const id=entityKey(contact);
  if(!id||atom(event.tenant)!==atom(contact.tenant)||atom(contact.crm)!==atom(crm)||contacts.filter(c=>entityKey(c)===id).length!==1)throw Error('Verified existing contact in selected CRM required');
  const localLedger=ledger.filter(l=>atom(l.crm)===atom(crm)&&atom(l.tenant)===atom(event.tenant));
  const existing=localLedger.filter(l=>key(l)===key(event));
  if(existing.length&&existing.some(l=>entityKey(l)!==id))throw Error('Conflicting receipt; no write');
  if(existing.length)return {ledger:[...ledger],changed:false};
  return {ledger:[...ledger,{tenant:atom(event.tenant),provider:atom(event.provider),account:atom(event.account),leadId:atom(event.leadId),crm:atom(crm),contactId:atom(contact.contactId),submittedAt:event.submittedAt}],changed:true};
}

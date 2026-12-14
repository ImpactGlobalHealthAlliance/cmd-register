/* ---------- a Leader Neighbor's own record, and "My own check" (build 0.59) ----------
   A Leader Neighbor is chosen from the Neighbor Group she visits, so her own household is on her list. Visiting herself is odd: she would ask
   herself for permission, show herself the counselling pages and agree small actions with herself. From this build:
     THE LINK. Her Trainer, her Promoter or the Administrator says which person in her households she is, or that she does not live in one of them.
       The link is a record of type "lm" with no location: {id:"self_"+her id, by: her id, own: person id | "none", d, setBy}. It belongs to the
       Leader Neighbor, so the server rules for landmarks cover it and no server update is needed. selfOf(ln) gives the person, as long as that
       person is alive and still in a household of her own group.
     MY OWN CHECK. When she opens a visit for herself, the visit form becomes "My own check" (F.self): the warning signs, the pregnancy and diagnosis
       questions, her own blood pressure, the medicine questions if she is in care, habits and waist when they are due. Left out: permission for
       visits, phone and messages, the pulse survey, the counselling pages and the small actions, the question about where the tablet is.
       In their place one optional line, "One thing I will do this month", which is kept as the commitment and asked about at her next check.
       The visit is saved with self:1 and the reading with src:"own". The rules for referral are those of any visit.
     HER TRAINER is the second pair of eyes: My Care Group lists the Leader Neighbors who are in care, whose last own reading was raised, who said
       that the medicine is not taken every day, or whose own check is late, and the form for a Care Group meeting names them. The Trainer can
       open the Leader Neighbor's record and do an ordinary visit. A raised reading of a person never diagnosed is on the Promoter's re-check
       list, like any other.
     ELSEWHERE. She is counted present at her own group lesson, is not on her own list of people to invite to a screening session, and Reports
       count the own checks and the self-measured readings. */
const selfRec=ln=>(S.lm||[]).find(l=>l.own&&!l.gone&&l.by===ln)||null;
const selfOf=ln=>{const r=selfRec(ln),p=r&&r.own!=="none"?IX.p[r.own]:null;return p&&alive(p)&&(IX.hh[p.hh]||{}).ln===ln?p:null;};
const isSelfP=p=>!!p&&!!IX.hh[p.hh]&&selfOf(IX.hh[p.hh].ln)===p;                 // this person is the Leader Neighbor of her own household's group
const selfMine=p=>{const w=me();return !!w&&w.role==="ln"&&!!p&&selfOf(w.id)===p;};   // this person is the user
function selfCan(ln){const w=me(),o=IX.w[ln];if(!w||!o||o.role!=="ln")return false;if(w.role==="admin")return true;if(w.role==="lnt")return o.lnt===w.id;if(w.role==="prom")return lnsOf(w).includes(ln);return false;}
const selfChip=p=>!isSelfP(p)?"":selfMine(p)?'<span class="chip info">This is your own record</span>':'<span class="chip info">Leader Neighbor of this Neighbor Group</span>';
/* The Register's advice after the readings is written for a worker about another person. In an own check the same advice is addressed to her. */
function selfTxt(t,dec){t=String(t||"").replace(" Praise the person.","").replace("The person goes to the health facility today. Help to arrange transport and call the Promoter.","Go to the health facility today. Ask someone to arrange transport, and call your Trainer or the Promoter.")
    .replace("She goes to the health facility today.","Go to the health facility today.").replace("so the person goes to the health facility today","so go to the health facility today").replace("Help to arrange transport and call the Promoter.","Ask someone to arrange transport, and call your Trainer or the Promoter.")
    .replace("no health worker has seen the person about them","no health worker has seen you about them").replace("This person declined a referral on ","You declined a referral on ").replace("Check again at the next visit, within one month.","Check again at your next check, within one month.").replace("Tell the Promoter today.","Tell your Trainer or the Promoter today.");
  return t+(dec&&dec.refer&&dec.urg!==1?" This referral is for you: go to the facility, and tell your Trainer.":"");}
/* the adults she could be: those of her own households, a person with her name first */
function selfCands(ln){const o=IX.w[ln],nm=(o.name||"").trim().toLowerCase();return (IX.lnH[ln]||[]).flatMap(h=>IX.hhP[h.id]||[]).filter(p=>alive(p)&&p.age>=18)
  .sort((a,b)=>(a.name.trim().toLowerCase()===nm?0:1)-(b.name.trim().toLowerCase()===nm?0:1)||(a.name<b.name?-1:a.name>b.name?1:0));}
function selfStart(ln){if(!selfCan(ln))return;const r=selfRec(ln);UI.F={ln,own:r?r.own:"",tried:false};UI.mode="selfset";render();}
function vSelfSet(){const F=UI.F,o=IX.w[F.ln],C=selfCands(F.ln),nm=(o.name||"").trim().toLowerCase(),same=C.filter(p=>p.name.trim().toLowerCase()===nm);
  let h='<button class="link" data-self="cancel">‹ Cancel</button><h1>Which person is '+esc(o.name)+"?</h1><p class='muted'>A Leader Neighbor is chosen from the Neighbor Group that she or he visits, and so is usually on the list of households. Say which person this Leader Neighbor is. The Register then gives a short own check in place of a home visit to oneself. The other members of the household are visited as before.</p>";
  h+='<div class="card">'+q("The Leader Neighbor's own record",'<select data-t="own" style="max-width:100%"><option value="">Select here</option>'+C.map(p=>'<option value="'+p.id+'"'+(F.own===p.id?" selected":"")+">"+esc(p.name+", "+p.age+", "+(p.sex==="F"?"woman":"man")+", household "+IX.hh[p.hh].no)+"</option>").join("")+'<option value="none"'+(F.own==="none"?" selected":"")+">Does not live in one of the group's households</option></select>",F.tried&&!F.own,same.length===1?"One adult in these households has the same name, and is first in the list. Check the age and the household before you choose.":same.length>1?same.length+" adults in these households have the same name. Check the age and the household.":"No adult in these households has exactly this name. Find the Leader Neighbor by the household.")+
    (F.tried&&!F.own?'<div class="note bad">Choose the record, or the last line of the list.</div>':"")+'<div class="row"><button class="pri tap" data-self="save">Save</button></div></div>';
  return h;}
function selfSave(){const F=UI.F,o=IX.w[F.ln],w=me();if(!o||!selfCan(F.ln))return;if(!F.own){F.tried=true;UI.keep=true;return render();}
  const id="self_"+F.ln,who=w.role==="admin"?"Administrator":w.name||"";let r=(S.lm||[]).find(x=>x.id===id);
  if(r)Object.assign(r,{own:F.own,d:TODAY,setBy:who,gone:0});else S.lm.push({id,by:F.ln,byName:o.name||"",role:"ln",own:F.own,d:TODAY,setBy:who});
  const p=F.own!=="none"&&IX.p[F.own];UI.note=[p?o.name+" is linked to the record of "+p.name+", household "+IX.hh[p.hh].no+". The Leader Neighbor's Today list now shows an own check in place of a home visit to "+selfPro(p).r+".":"Recorded: "+o.name+" does not live in one of the group's households.","good"];UI.F=null;UI.mode=null;render();}
/* one row for each Leader Neighbor: whose record she is */
function selfRows(L){return L.map((o,i)=>{const r=selfRec(o.id),p=selfOf(o.id);
  return '<div style="display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:12px 0;'+(i?"border-top:1px solid var(--line)":"padding-top:0")+'"><div style="flex:1 1 200px;min-width:170px"><b>'+esc(o.name)+'</b> <span class="small muted">Care Group '+o.cg+"</span><div>"+(p?"Own record: "+pLink(p)+' <span class="small muted">'+p.age+" years, household "+esc(IX.hh[p.hh].no)+"</span>":r&&r.own==="none"?'<span class="small muted">Does not live in one of the group\'s households</span>':r?'<span class="chip warn">The record is no longer in these households: choose again</span>':'<span class="chip warn">Not yet set</span>')+'</div></div><div class="row" style="margin:0">'+(selfCan(o.id)?'<button data-self="set" data-id="'+o.id+'">'+(r?"Change":"Set")+"</button>":"")+"</div></div>";}).join("");}
function selfLinkCard(L){if(!L.length)return"";const n=L.filter(o=>!selfRec(o.id)).length,body=selfRows(L)+"<p class='small muted'>The link gives a Leader Neighbor a short own check in place of a home visit to herself or himself.</p>";
  return L.length>10?'<details class="card"><summary style="cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center">Leader Neighbors\' own records: '+(L.length-n)+" of "+L.length+" set. Touch to see the list.</summary>"+body+"</details>":'<div class="card"><h3>Which person is each Leader Neighbor?</h3>'+(n?'<p class="small" style="margin-top:0"><b>'+n+" not yet set.</b></p>":"")+body+"</div>";}
/* what the Trainer should know about a Leader Neighbor's own health: [short, full] for each point; [] when nothing needs a word */
const selfPro=p=>p.sex==="F"?{s:"she",o:"her",p:"her",r:"herself"}:{s:"he",o:"him",p:"his",r:"himself"};
function selfFlags(o){const p=selfOf(o.id);if(!p)return[];const f=[],l=lastBP(p),lv=S.v.filter(v=>v.p===p.id&&v.kind!=="census").pop(),h=IX.hh[p.hh],g=selfPro(p);
  if(inCare(p))f.push(["in care","In care "+g.r+": ask how "+g.p+" own treatment is going."]);
  if(lv&&lv.med==="n")f.push(["medicine not taken every day","Said at "+g.p+" last check that the medicine is not taken every day."]);
  if(l&&elev(l)&&!openRef(p).length)f.push(["last reading raised","The last reading was raised ("+bpTxt(l)+" on "+fmtD(l.d)+(l.src==="own"?", measured by "+g.r:"")+"): take "+g.p+" blood pressure yourself."]);
  if(openRef(p).length)f.push(["open referral","Has an open referral: ask whether "+g.s+" has been to the facility."]);
  if(hhMonthly(h)&&diff(TODAY,mStart(CUR))>=24&&!S.v.some(v=>v.p===p.id&&mIdx(v.d)===CUR))f.push(["own check late","Has not done "+g.p+" own check this month."]);   // only in the last week of the month
  return f;}
function selfLntCard(w){const L=S.w.filter(x=>x.role==="ln"&&x.lnt===w.id&&(UI.area==="all"||!UI.area||UI.area===x.id||UI.area==="cg"+x.cg)),W=L.map(o=>[o,selfFlags(o)]).filter(x=>x[1].length);
  let h='<h2 class="rep">Your Leader Neighbors\' own health</h2>';
  if(W.length)h+='<div class="card"><p class="small muted" style="margin-top:0">Leader Neighbors check their own blood pressure in the Register, and you are the second pair of eyes. Have a private word with each of these at the next Care Group meeting. To take a Leader Neighbor\'s blood pressure yourself, open the record and touch Start visit.</p>'+W.map(([o,f],i)=>'<div style="padding:10px 0;'+(i?"border-top:1px solid var(--line)":"padding-top:0")+'"><b>'+esc(o.name)+'</b> <button class="link" data-pid="'+selfOf(o.id).id+'">Open the record</button><ul style="margin:4px 0 0;padding-left:20px">'+f.map(x=>"<li>"+esc(x[1])+"</li>").join("")+"</ul></div>").join("")+"</div>";
  return h+selfLinkCard(L);}
/* a line for the form that records a Care Group meeting */
function selfCgmNote(w){if(!w||w.role!=="lnt")return"";const W=S.w.filter(x=>x.role==="ln"&&x.lnt===w.id).map(o=>[o,selfFlags(o)]).filter(x=>x[1].length);
  return W.length?'<div class="note"><b>A private word with these Leader Neighbors about their own health:</b> '+W.map(([o,f])=>esc(o.name)+" ("+esc(f.map(x=>x[0]).join(", "))+")").join("; ")+". The details are on My Care Group, under Your Leader Neighbors' own health.</div>":"";}
/* Reports: own checks and self-measured readings */
function selfRep(ids){const r=me().role;if(r!=="lnt"&&r!=="prom"&&r!=="admin")return"";const L=[...ids].map(i=>IX.w[i]).filter(o=>o&&o.role==="ln");if(!L.length)return"";
  const P=L.map(o=>selfOf(o.id)).filter(Boolean);if(!L.some(o=>selfRec(o.id)))return"";const a=addD(TODAY,-90),own=S.v.filter(v=>v.self&&v.d>=a&&ids.has((IX.hh[v.hh]||{}).ln)),lo=P.filter(p=>{const l=lastBP(p);return l&&l.src==="own";});
  const row=(t,n)=>"<tr><td>"+t+"</td><td class='n'><b>"+n+"</b></td></tr>";
  return '<h2 class="rep">Leader Neighbors\' own checks</h2><div class="card">'+tbl(["","#Number"],[row("Leader Neighbors",L.length),row("Linked to their own record",P.length),row("Recorded as not living in one of their group's households",L.filter(o=>(selfRec(o.id)||{}).own==="none").length),row("Not yet set",L.filter(o=>!selfRec(o.id)).length),row("Own checks saved in the last 90 days",own.length),row("Leader Neighbors whose latest blood pressure reading is self-measured",lo.length),row("of these, raised",lo.filter(p=>elev(lastBP(p))).length)])+"<p class='small muted'>A self-measured reading is counted in the indicators above like any other reading. The last two rows say how many readings that concerns. An own check carries no location and is left out of \"Where visits were recorded\".</p></div>";}
/* example mode: a Leader Neighbor is linked where an adult in her own households has her name. Care Groups 3 and 7 and Leader Neighbor l20 are left
   as they were, because the training lessons use them. */
function exSelf(){if(S.lm.some(l=>l.own))return;const skip=new Set(["l20","l47","l48"]);
  for(const o of S.w.filter(w=>w.role==="ln"&&w.cg!==3&&w.cg!==7&&!skip.has(w.id))){const nm=o.name.trim().toLowerCase(),c=selfCands(o.id).filter(p=>p.name.trim().toLowerCase()===nm&&p.age<=75);
    if(c.length===1)S.lm.push({id:"self_"+o.id,by:o.id,byName:o.name,role:"ln",own:c[0].id,d:addD(CFG.start,-5),setBy:(IX.w[o.lnt]||{}).name||""});}}
if(typeof document!=="undefined")document.addEventListener("click",e=>{const b=e.target.closest("[data-self]");if(!b)return;const A=b.dataset.self;
  if(A==="set")return selfStart(b.dataset.id);
  if(A==="cancel"){UI.F=null;UI.mode=null;return render();}
  if(A==="save")return selfSave();});

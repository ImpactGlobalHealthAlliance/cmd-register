/* ---------- Messages to send (build 0.52) ----------
   Text messages and calls to patients, sent by hand from the sender's own phone or tablet (no SMS gateway).
   Only the Leader Neighbor Trainer, the Promoter (CHO) and clinic staff send, because their tablets connect often; a Leader Neighbor never does.
   Each sender's Messages tab lists what is due, with the wording ready: Text opens the messages app with the person's number and the text
   filled in (review, then Send); Call shows a short script and a Call now button.
   What is due:
     referrals made in the last 30 days and not yet seen at the clinic: emergency (urg 1) a check the next day (Promoter); prompt (urg 2) a reminder on day 1 and a check on
     day 4 (Promoter); routine (urg 3) a reminder on day 3 and a check on day 10 (Trainer). All stop as soon as the clinic records the visit,
     or the referral is closed. An emergency gets no reminder, because a text must never stand in for getting the person to care;
     a review or refill reminder 2 days before the review date the clinic entered (clinic);
     a notice that a nurse will come to re-check a raised reading within 7 days (Promoter);
     "your medicine is back in stock" when the clinic has it again and the person has not yet been told (Promoter);
     build 0.57: a reminder of the screening session at the person's Neighbor Group meeting, from the day before until the day itself (Trainer; meet.js).
   Rules: only people with a number who agreed to messages and are still in contact; at most two messages a person in 7 days; none between
   8 pm and 7 am; the wording the person chose (health or general); every message, call or skip kept on the person's record as p.ml.
   Settings (Administrator): CFG.msg = {on, rep, ab, abFrom}. rep: check-ins ask "Reply 1 if you went, 2 if not yet", and the sender records
   the answer, which becomes a follow-up entry on the referral. ab: households are split in two by a fixed rule on the household number;
   only one half receives messages, and Reports compares the halves.
   My introduction: each Trainer, Promoter and nurse records a short spoken introduction, kept for automated voice calls later. */
const MSG0={on:false,rep:false,ab:false,abFrom:null};
const msgCfg=()=>CFG.msg||(CFG.msg=Object.assign({},MSG0));
const msgOn=()=>!!msgCfg().on&&CFG.phone!==false;
const MSGROLE=["lnt","prom","clinic"];
const MSGK={rr:"Referral reminder",rc:"Referral check-in",rv:"Review or refill reminder",rk:"Re-check notice",st:"Medicine back in stock",sc:"Screening reminder"};
/* one key for each message on the list. Build 0.57: the person is part of the key. Before, two people with a review, a re-check or the same
   session on the same day shared a key, and Open, Text or Skip could act on the first of them. */
const msgKey=it=>it.k+"|"+it.p.id+"|"+(it.r?it.r.id:String(it.x||""));
/* the half a household falls in for the comparison: fixed by its id, so it never changes */
const msgArm=h=>{let x=0;for(const c of String(h.id))x=(x*31+c.charCodeAt(0))>>>0;return x%2?"m":"c";};
const msgGets=p=>{const h=IX.hh[p.hh];return msgOn()&&msgOk(p)&&(!msgCfg().ab||msgArm(h)==="m");};
const msgSent=(p,k,ref)=>(p.ml||[]).some(e=>e.k===k&&(e.r||"")===(ref||""));
const msgWeek=p=>(p.ml||[]).filter(e=>e.how!=="skip"&&diff(TODAY,e.d)<7);
const msgQuiet=()=>{const h=new Date().getHours();return h>=20||h<7;};
const msgFirst=n=>String(n||"").trim().split(/\s+/)[0];
const msgWhoAmI=()=>{const w=me();return w.role==="clinic"?"the Salvation Army clinic":w.name+", "+(w.role==="lnt"?"Leader Neighbor Trainer":"community health officer")+" with the Salvation Army health project";};
/* everything due for the signed-in sender */
function msgDue(){const w=me(),role=w.role,ids=new Set(lnsOf(w)),out=[];if(!msgOn()||!MSGROLE.includes(role))return out;
  for(const p of S.p){const h=IX.hh[p.hh];if(!h||!ids.has(h.ln)||!msgGets(p))continue;const ln=(IX.w[h.ln]||{}).name||"your Leader Neighbor";
    for(const r of openRef(p)){const dd=diff(TODAY,r.d),u=r.urg||3,own=u===3?"lnt":"prom";if(role!==own||dd>30)continue;   // older referrals are left to the referral follow-up list
      const chk=u===1?1:u===2?4:10,rem=u===1?null:u===2?1:3;
      if(dd>=chk&&!msgSent(p,"rc",r.id))out.push({p,k:"rc",r,ln,why:(u===1?"Emergency":u===2?"Prompt":"Routine")+" referral on "+fmtD(r.d)+" ("+dd+" days ago), not yet seen at the clinic"});
      else if(rem!=null&&dd>=rem&&dd<chk&&!msgSent(p,"rr",r.id))out.push({p,k:"rr",r,ln,why:(u===2?"Prompt":"Routine")+" referral on "+fmtD(r.d)+", not yet seen at the clinic"});}
    if(role==="clinic"&&p.review&&p.review>=TODAY&&diff(p.review,TODAY)<=2&&!msgSent(p,"rv",p.review))out.push({p,k:"rv",x:p.review,ln,why:"Review at the clinic on "+fmtD(p.review)});
    if(role==="prom"){const due=soonDue(p);if(due&&due>=TODAY&&!openRef(p).length&&!msgSent(p,"rk",due))out.push({p,k:"rk",x:due,ln,why:"Raised reading on "+fmtD(lastBP(p).d)+": re-check due by "+fmtD(due)});
      for(const v of S.v)if(v.p===p.id&&v.stk&&!stkClosed(v)){const f=stkLast(v);if(f&&f.st==="in"&&!f.told&&!msgSent(p,"st",v.id))out.push({p,k:"st",x:v.id,meds:(v.stk.meds||[]).join(", "),ln,why:"Medicine reported out of stock on "+fmtD(v.d)+" is now in stock"});}}}
  if(role==="lnt"&&typeof ssMsgs==="function")for(const it of ssMsgs(w))out.push(it);   // build 0.57: reminders for a screening session at a Neighbor Group meeting
  const o={rc:0,rr:1,st:2,rk:3,rv:4,sc:5};return out.sort((a,b)=>o[a.k]-o[b.k]||(a.r&&b.r?a.r.urg-b.r.urg:0));}
/* the wording: m.hl "g" keeps it general */
function msgText(it){const p=it.p,m=msgState(p),g=m&&m.hl==="g",rep=msgCfg().rep,hi="Hello "+msgFirst(p.name)+", this is "+msgWhoAmI()+". ",u=it.r&&it.r.urg,ln=it.ln;
  const T={rr:g?"Please remember the clinic visit you agreed with "+ln+". If something is stopping you, please call me.":ln+", your Leader Neighbor, asked you to go to the Salvation Army clinic about your health. The clinic is expecting you. Please go "+(u===2?"in the next few days":"this week")+". If something is stopping you, please call me.",
    rc:rep?(g?"Did you manage to make the visit you agreed with "+ln+"? Please reply 1 if yes, 2 if not yet.":"Did you manage to go to the Salvation Army clinic? Please reply 1 if you went, 2 if not yet."):
      (u===1?(g?"We hope you were able to make the visit "+ln+" asked you to make. If not, please go today.":"We hope you reached the clinic. If not, please go to the Salvation Army clinic today."):(g?"Please remember the visit you agreed with "+ln+", and call me if something is stopping you.":"The Salvation Army clinic is still expecting you. Please go as soon as you can, and call me if something is stopping you.")),
    rv:g?"Please remember your visit to the clinic on "+fmtD(it.x)+".":"Your next check at the Salvation Army clinic is on "+fmtD(it.x)+". Please bring your medicines and your clinic card.",
    rk:g?"A nurse from the project will visit you by "+fmtD(it.x)+". Please call me to arrange a time.":"Your blood pressure was higher than normal. A nurse from the project will come to check it again by "+fmtD(it.x)+". Please be at home if you can, or call me to arrange a time.",
    st:g?"What you were waiting for is now ready at the clinic. Please collect it soon.":(it.meds||"Your medicine")+" is now in stock at the Salvation Army clinic. Please collect it soon.",
    sc:it.ss?(()=>{const s=it.ss,when=(s.d===TODAY?"today":"tomorrow, "+dayName(s.d))+(tm(s.t)?" at "+tm(s.t):""),at=it.place?", at "+it.place:"";
      return g?"The neighbour group of "+ln+" meets "+when+at+". A nurse will be there. Please come.":"A nurse will be at the neighbour group meeting of "+ln+" "+when+at+". She will do a free finger test for blood sugar for every adult aged 35 or older. It takes a few minutes. Eat as normal. Please come.";})():""};
  return hi+T[it.k];}
/* build 0.57: each script is made only when asked for. Before, all were made at once, and Call failed for a review, a re-check or a stock message, which have no referral. */
function msgScript(it){const ln=it.ln,f={rr:()=>["Greet the person and say who you are.","Say that "+ln+" referred them to the clinic on "+fmtD(it.r.d)+", and that the clinic is expecting them.","Ask whether anything is stopping them: cost, transport, time, fear. Help them find a way, and agree on a day."],
  rc:()=>["Greet the person and say who you are.","Ask whether they went to the clinic after "+ln+" referred them on "+fmtD(it.r.d)+".","If not yet: ask what is stopping them and agree on a day. "+(it.r.urg===1?"This was an emergency referral: if there is any warning sign, they must go today.":"")],
  rv:()=>["Greet the person and say who you are.","Remind them of the clinic review on "+fmtD(it.x)+", and to bring their medicines and card."],
  rk:()=>["Greet the person and say who you are.","Say that the last reading was higher than normal, and that a nurse will come to check it again by "+fmtD(it.x)+".","Agree on a day and time."],
  st:()=>["Greet the person and say who you are.","Say that "+(it.meds||"the medicine")+" is now in stock at the clinic, and ask them to collect it soon."],
  sc:()=>it.ss?["Greet the person and say who you are.","Say that a nurse will be at the neighbour group meeting of "+ln+" "+(it.ss.d===TODAY?"today":"tomorrow")+(tm(it.ss.t)?" at "+tm(it.ss.t):"")+(it.place?", at "+it.place:"")+".","Say that she will do a free finger test for blood sugar, that it takes a few minutes, and that the person should eat as normal.","Ask whether they will come."]:[]};return f[it.k]?f[it.k]():[];}
function msgLog(p,it,how,res){p.ml=(p.ml||[]).concat([Object.assign({d:TODAY,t:Date.now(),k:it.k,by:UI.who,how},it.r?{r:it.r.id}:it.x?{r:String(it.x)}:{},res?{res}:{})]);}
/* the Messages tab */
function vMsgs(){const L=msgDue(),q=msgQuiet(),F=UI.mx||(UI.mx={});let o="<h1>Messages to send</h1>";
  if(UI.note){o+='<div class="note '+(UI.note[1]||"")+'">'+esc(UI.note[0])+"</div>";UI.note=null;}
  o+="<p class='muted'>Texts and calls to people who agreed to receive messages. Text opens your messages app with everything filled in: read it, then Send. Call shows what to say. Nothing is sent by the Register itself.</p>";
  if(q)o+='<div class="note warn">It is between 8 pm and 7 am. Send these after 7 in the morning.</div>';
  if(!L.length)o+='<div class="card"><p>Nothing to send today.</p></div>';
  for(const it of L){const p=it.p,h=IX.hh[p.hh],key=msgKey(it),open=F.key===key,wk=msgWeek(p).length,lim=wk>=2,pref=p.ph&&p.ph.pref;
    o+='<div class="card"><div class="row"><div class="grow"><h3 style="margin:0">'+esc(MSGK[it.k])+"</h3><h2 style='margin:4px 0'>"+esc(p.name)+' <span class="muted small">'+esc(h.no)+"</span></h2><p class='small'>"+esc(it.why)+". Leader Neighbor: "+esc(it.ln)+".</p><p class='small muted'>"+esc(phTxt(p))+(msgState(p).hl==="g"?" · general wording":"")+"</p></div>"+
      (open?"":'<button class="pri" data-mx="open" data-v="'+esc(key)+'">Open</button>')+"</div>";
    if(lim)o+='<div class="note">Two messages have already gone to this person in the last 7 days. Wait until '+fmtD(addD(msgWeek(p).map(e=>e.d).sort()[0],7))+".</div>";
    if(open){o+='<div class="row"><button class="'+(F.how==="text"?"pri":"")+'" data-mx="how" data-v="text"'+(lim||q?" disabled":"")+'>Text</button><button class="'+(F.how==="call"?"pri":"")+'" data-mx="how" data-v="call"'+(lim||q?" disabled":"")+'>Call</button><button data-mx="skip">Skip this one</button></div>'+(pref?"<p class='small muted'>Prefers: "+esc(PHPREF[pref])+(p.ph.lang?", in "+esc(p.ph.lang):"")+".</p>":"");
      if(F.how==="text")o+='<textarea id="mxbody" rows="5" style="width:100%">'+esc(F.body??msgText(it))+'</textarea><div class="row"><button class="pri" data-mx="send">Send</button></div>';
      if(F.how==="call")o+=say(msgScript(it).map(esc).join("<br>"))+'<p><b style="font-size:20px">'+esc(phShow(p.ph.n))+'</b></p><div class="row"><a class="btn pri" href="tel:'+esc(p.ph.n)+'" data-mx="dial">Call now</a></div>';
      if(F.sent||F.dialled){const ask=it.k==="rc"&&(msgCfg().rep||F.how==="call");
        o+=ask?'<div class="q"><label class="t">'+(F.how==="text"?"When the person replies, record the answer (open this again from the person's page if it comes later)":"What did the person say?")+'</label><div class="seg"><button data-mx="ans" data-v="went">1: Went</button><button data-mx="ans" data-v="not">2: Not yet</button>'+(F.how==="call"?'<button data-mx="ans" data-v="na">No answer</button>':'<button data-mx="ans" data-v="later">No reply yet</button>')+"</div></div>":
          F.how==="call"?'<div class="row"><button data-mx="res" data-v="spoke">We spoke</button><button data-mx="res" data-v="na">No answer</button></div>':"";}}
    o+="</div>";}
  if(MSGROLE.includes(me().role))o+=vIntro();
  return o;}
document.addEventListener("click",e=>{const el=e.target.closest("[data-mx]");if(!el)return;const d=el.dataset,F=UI.mx||(UI.mx={}),it=msgDue().find(x=>msgKey(x)===F.key);
  if(d.mx==="open"){UI.mx={key:d.v};UI.keep=true;return render();}
  if(!it)return;
  if(d.mx==="how"){F.how=d.v;F.sent=F.dialled=false;UI.keep=true;return render();}
  if(d.mx==="skip"){if(!confirm("Skip this message? It will not come back on the list."))return;msgLog(it.p,it,"skip");UI.mx={};UI.note=["Skipped.",""];return render();}
  if(d.mx==="send"){const b=$("#mxbody").value.trim();if(!b)return;F.body=b;F.sent=true;const done=!(it.k==="rc"&&msgCfg().rep);msgLog(it.p,it,"text",done?"sent":"waiting");
    if(done){UI.mx={};UI.note=["Recorded as sent to "+it.p.name+".","good"];}UI.keep=true;render();if(!window.SMSSIM)location.href="sms:"+it.p.ph.n+"?body="+encodeURIComponent(b);return;}   // SMSSIM: the training copy opens no messages app
  if(d.mx==="dial"){if(window.SMSSIM)e.preventDefault();F.dialled=true;setTimeout(()=>{UI.keep=true;render();},300);return;}
  if(d.mx==="res"){msgLog(it.p,it,"call",d.v);UI.mx={};UI.note=["Recorded.","good"];return render();}
  if(d.mx==="ans"){const p=it.p,last=(p.ml||[]).slice(-1)[0];
    if(d.v==="went"||d.v==="not"){const e={d:TODAY,t:Date.now(),by:UI.who,st:d.v,why:[],act:null,note:F.how==="text"?"Answer by text message ("+(d.v==="went"?"1":"2")+")":"Answer by phone"};it.r.fu=(it.r.fu||[]).concat([e]);}
    if(F.how==="text"&&last&&last.k===it.k&&last.res==="waiting")last.res=d.v;else msgLog(p,it,F.how,d.v);
    UI.mx={};UI.note=[d.v==="went"?"Kept on the referral: says they went. If the clinic has no record in 2 days, the Trainer follows it up.":d.v==="not"?"Kept on the referral: not yet. It stays on the Trainer's referral follow-up list.":"Recorded.","good"];return render();}});
/* a check-in sent by text whose answer has not come yet: recorded from the person's page */
function msgWaiting(p){return (p.ml||[]).filter(e=>e.k==="rc"&&e.res==="waiting"&&S.ref.some(r=>r.id===e.r&&refOpen(r)));}
function msgCard(p){if(!msgOn()||!alive(p))return"";const W=msgWaiting(p),L=(p.ml||[]).slice(-5).reverse();if(!W.length&&!L.length)return"";
  return '<div class="card"><h3>Messages and calls</h3>'+(W.length&&MSGROLE.includes(me().role)?'<div class="q"><label class="t">An answer to the check-in of '+fmtD(W[0].d)+' has not been recorded. Did the person reply?</label><div class="seg"><button data-mxw="went" data-id="'+p.id+'">1: Went</button><button data-mxw="not" data-id="'+p.id+'">2: Not yet</button><button data-mxw="none" data-id="'+p.id+'">No reply</button></div></div>':"")+
    tbl(["Date","Message","How","Result","By"],L.map(e=>"<tr><td>"+fmtD(e.d)+"</td><td>"+esc(MSGK[e.k]||e.k)+"</td><td>"+(e.how==="call"?"Call":e.how==="text"?"Text":"Skipped")+"</td><td>"+esc({went:"Went",not:"Not yet",na:"No answer",spoke:"Spoke",sent:"Sent",waiting:"Waiting for a reply",later:"Waiting for a reply",none:"No reply"}[e.res]||"")+"</td><td>"+esc((IX.w[e.by]||{}).name||"")+"</td></tr>"))+"</div>";}
document.addEventListener("click",e=>{const el=e.target.closest("[data-mxw]");if(!el)return;const p=IX.p[el.dataset.id],W=msgWaiting(p),v=el.dataset.mxw;if(!W.length)return;const e0=W[0],r=S.ref.find(x=>x.id===e0.r);
  e0.res=v;if(v!=="none")r.fu=(r.fu||[]).concat([{d:TODAY,t:Date.now(),by:UI.who,st:v,why:[],act:null,note:"Answer by text message ("+(v==="went"?"1":"2")+")"}]);UI.note=["Recorded.","good"];UI.keep=true;render();});
/* Settings (Administrator) */
function msgSettings(){const c=msgCfg(),sw=(k,on)=>'<div class="seg"><button data-mxs="'+k+'" data-v="1" class="'+(on?"on":"")+'">On</button><button data-mxs="'+k+'" data-v="0" class="'+(on?"":"on")+'">Off</button></div>';
  let o="<div class='card'><h3>Phone numbers and messages</h3>"+'<div class="q"><label class="t">Ask for phone numbers '+inf("Ask for phone numbers","On: at the census and at the first home visit, each adult who agrees is asked, with permission, for a phone number and whose phone it is. The person's page shows it, and Reports counts the numbers recorded.","Off: no phone questions anywhere, and Messages is off too. Numbers already recorded are kept, but not shown. Some countries may choose not to collect phone numbers.")+"</label>"+sw("phone",CFG.phone!==false)+"</div>";
  if(CFG.phone===false)return o+"</div>";
  o+='<div class="q"><label class="t">Messages enabled '+inf("Messages enabled","When this is on, the Leader Neighbor Trainers, the Promoters and clinic staff each get a Messages tab listing the texts and calls that are due: reminders and check-ins about referrals not yet seen at the clinic, review reminders, re-check notices and medicine back in stock. The phone question also asks whether the person agrees to receive messages, how they prefer to be contacted and in which language.","Messages go only to people who gave a number and agreed to receive messages, at most two in 7 days, never between 8 pm and 7 am. Each is sent from the sender's own phone: the Register fills in the number and the words.","Off: no Messages tab, and the phone question asks only for the number. People asked while it was off are asked about messages at their next home visit, once it is switched on.")+"</label>"+sw("on",c.on)+"</div>";
  if(c.on){o+='<div class="q"><label class="t">Ask people to answer referral check-ins (1 = went, 2 = not yet) '+inf("Answers to check-ins","When this is on, the check-in about a referral ends with: Reply 1 if you went, 2 if not yet. The sender records the answer with one tap, and it becomes a follow-up entry on the referral.","When it is off, the check-in is only a reminder that the clinic is still expecting the person. On a call, the sender always asks and records the answer.","A reply costs the person one ordinary text message.")+"</label>"+sw("rep",c.rep)+"</div>"+
      '<div class="q"><label class="t">Compare: messages to half the households (A/B test) '+inf("A/B test","When this is on, the households are split into two halves by a fixed rule on the household number, so each stays in the same half for the whole period, and family members are always in the same half. Only one half receives messages.","Reports then compares the halves on what the clinic records: the share of referrals seen at the clinic, and how fast; and reviews attended. The answers to check-ins are not used for the comparison, because only one half can give them.","About 150 referrals in each half are needed to detect a rise from 60% to 75% seen. If the results may be published, ethics approval is needed first.")+"</label>"+sw("ab",c.ab)+(c.ab&&c.abFrom?"<p class='small muted'>Comparing since "+fmtD(c.abFrom)+".</p>":"")+"</div>";}
  return o+"</div>";}
document.addEventListener("click",e=>{const el=e.target.closest("[data-mxs]");if(!el||me().role!=="admin")return;const c=msgCfg(),k=el.dataset.mxs,v=el.dataset.v==="1";
  if(k==="phone"){CFG.phone=v;UI.keep=true;return render();}
  if(k==="ab"&&v&&!c.ab)c.abFrom=TODAY;c[k]=v;UI.keep=true;render();});
/* Reports: what was sent, and the A/B comparison */
function msgRep(ids){if(!msgOn())return"";const P=S.p.filter(p=>ids.has((IX.hh[p.hh]||{}).ln)),M=P.flatMap(p=>(p.ml||[]).map(e=>Object.assign({p},e)));
  const c=(f)=>M.filter(f).length;let o='<div class="card"><h3>Messages and calls</h3>'+tbl(["Message","#Texts","#Calls","#Skipped","#Answered: went","#Answered: not yet"],Object.keys(MSGK).map(k=>"<tr><td>"+MSGK[k]+"</td><td class='n'>"+c(e=>e.k===k&&e.how==="text")+"</td><td class='n'>"+c(e=>e.k===k&&e.how==="call")+"</td><td class='n'>"+c(e=>e.k===k&&e.how==="skip")+"</td><td class='n'>"+c(e=>e.k===k&&e.res==="went")+"</td><td class='n'>"+c(e=>e.k===k&&e.res==="not")+"</td></tr>"))+"</div>";
  const cf=msgCfg();if(!cf.ab||!cf.abFrom)return o;
  const pc=(a,n)=>{if(!n)return"–";const p=a/n,z=1.96,d=1+z*z/n,ce=(p+z*z/(2*n))/d,hw=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return Math.round(100*p)+"% <span class='small muted'>("+Math.round(100*(ce-hw))+"–"+Math.round(100*(ce+hw))+")</span>";};
  const arm={m:[],c:[]};for(const r of S.ref){const p=IX.p[r.p];if(!p||!ids.has((IX.hh[p.hh]||{}).ln)||r.d<cf.abFrom||!msgOk(p))continue;arm[msgArm(IX.hh[p.hh])].push(r);}
  const old=a=>a.filter(r=>diff(TODAY,r.d)>=14),seen14=a=>old(a).filter(r=>r.seen&&diff(r.seen,r.d)<=14).length,seenAll=a=>a.filter(r=>r.seen).length,med=a=>{const x=a.filter(r=>r.seen).map(r=>diff(r.seen,r.d)).sort((a,b)=>a-b);return x.length?x[Math.floor(x.length/2)]:"–";};
  const rv={m:[0,0],c:[0,0]};for(const p of P){if(!p.review||p.review<cf.abFrom||diff(TODAY,p.review)<7||!msgOk(p))continue;const a=msgArm(IX.hh[p.hh]),seen=p.bp.some(b=>b.src==="clinic"&&Math.abs(diff(b.d,p.review))<=7)||p.glu.some(g=>g.by==="cl"&&Math.abs(diff(g.d,p.review))<=7);rv[a][1]++;if(seen)rv[a][0]++;}
  const pd=(a,b,n1,n2)=>{if(!n1||!n2)return"–";const p1=a/n1,p2=b/n2,se=Math.sqrt(p1*(1-p1)/n1+p2*(1-p2)/n2),dd=p1-p2;return (dd>=0?"+":"")+Math.round(100*dd)+" points <span class='small muted'>("+Math.round(100*(dd-1.96*se))+" to "+Math.round(100*(dd+1.96*se))+")</span>";};
  o+='<div class="card"><h3>A/B test: households that receive messages and those that do not</h3><p class="small muted">Since '+fmtD(cf.abFrom)+'. People who gave a number and agreed to messages, in each half. Outcomes come from the clinic\'s own records in both halves. Percentages with 95% confidence intervals.</p>'+
    tbl(["","#Receive messages","#No messages","#Difference"],[
      "<tr><td>Referrals</td><td class='n'>"+arm.m.length+"</td><td class='n'>"+arm.c.length+"</td><td></td></tr>",
      "<tr><td>Seen at the clinic within 14 days (referrals at least 14 days old)</td><td class='n'>"+pc(seen14(arm.m),old(arm.m).length)+"</td><td class='n'>"+pc(seen14(arm.c),old(arm.c).length)+"</td><td class='n'>"+pd(seen14(arm.m),seen14(arm.c),old(arm.m).length,old(arm.c).length)+"</td></tr>",
      "<tr><td>Seen at the clinic at all</td><td class='n'>"+pc(seenAll(arm.m),arm.m.length)+"</td><td class='n'>"+pc(seenAll(arm.c),arm.c.length)+"</td><td class='n'>"+pd(seenAll(arm.m),seenAll(arm.c),arm.m.length,arm.c.length)+"</td></tr>",
      "<tr><td>Median days from referral to the clinic</td><td class='n'>"+med(arm.m)+"</td><td class='n'>"+med(arm.c)+"</td><td></td></tr>",
      "<tr><td>Reviews attended (clinic reading within 7 days of the date)</td><td class='n'>"+pc(rv.m[0],rv.m[1])+"</td><td class='n'>"+pc(rv.c[0],rv.c[1])+"</td><td class='n'>"+pd(rv.m[0],rv.c[0],rv.m[1],rv.c[1])+"</td></tr>"])+
    '<p class="small muted">About 150 referrals in each half are needed to detect a rise from 60% to 75% seen (5% significance, 80% power). Until then, read the differences with care.</p></div>';
  return o;}
/* My introduction: a short recording by each Trainer, Promoter and nurse, kept for automated voice calls later */
const INTRO={rec:null,chunks:[],url:null,busy:false,msg:""};
function introGet(){const w=me();try{return JSON.parse(localStorage.getItem("cmd-intro-"+w.id)||"null");}catch(e){return null;}}
function vIntro(){const w=me(),cur=introGet();
  return '<div class="card"><h3>My introduction '+inf("My introduction","When messages are later sent by automated voice call, each call will start with the sender's own voice saying who she is. Record it once here; you can listen to it and record it again at any time.","Speak clearly, in a quiet place, for no more than 15 seconds.")+'</h3>'+
    say("Hello, this is "+esc(w.role==="clinic"?"[your name], a nurse at the Salvation Army clinic":w.name+", "+(w.role==="lnt"?"Leader Neighbor Trainer":"community health officer")+" with the Salvation Army health project")+". I am calling about your health.")+
    (cur?'<p class="small muted">Recorded '+fmtD(cur.d)+(cur.lang?", in "+esc(cur.lang):"")+'.</p><audio controls src="'+cur.data+'" style="width:100%"></audio>':'<p class="small muted">Not recorded yet.</p>')+
    (INTRO.url?'<p class="small">New recording: listen, then keep it or record again.</p><audio controls src="'+INTRO.url+'" style="width:100%"></audio>':"")+
    '<div class="q"><label class="t">Language of this recording</label>'+'<div class="seg">'+PHLANG.slice(0,5).map(l=>'<button data-ilang="'+l+'" class="'+(INTRO.lang===l?"on":"")+'">'+l+"</button>").join("")+"</div></div>"+
    '<div class="row">'+(INTRO.busy?'<button class="pri" data-intro="stop">Stop</button><span class="chip warn">Recording…</span>':'<button class="pri" data-intro="rec">'+(cur||INTRO.url?"Record again":"Record")+"</button>")+(INTRO.url&&!INTRO.busy?'<button data-intro="keep">Keep this recording</button>':"")+"</div>"+(INTRO.msg?'<p class="small" style="color:#a33">'+esc(INTRO.msg)+"</p>":"")+"</div>";}
document.addEventListener("click",async e=>{const el=e.target.closest("[data-intro],[data-ilang]");if(!el)return;const d=el.dataset;
  if(d.ilang){INTRO.lang=d.ilang;UI.keep=true;return render();}
  if(d.intro==="rec"){INTRO.msg="";if(!navigator.mediaDevices||!window.MediaRecorder){INTRO.msg="This tablet cannot record here. Try Chrome on the tablet.";UI.keep=true;return render();}
    try{const s=await navigator.mediaDevices.getUserMedia({audio:true});INTRO.chunks=[];const r=new MediaRecorder(s);INTRO.rec=r;r.ondataavailable=x=>INTRO.chunks.push(x.data);
      r.onstop=()=>{s.getTracks().forEach(t=>t.stop());const b=new Blob(INTRO.chunks,{type:r.mimeType||"audio/webm"});INTRO.blob=b;INTRO.url=URL.createObjectURL(b);INTRO.busy=false;UI.keep=true;render();};
      r.start();INTRO.busy=true;setTimeout(()=>{if(INTRO.rec&&INTRO.rec.state==="recording")INTRO.rec.stop();},15000);}catch(x){INTRO.msg="The microphone could not be used. Allow it for this app and try again.";}UI.keep=true;return render();}
  if(d.intro==="stop"){if(INTRO.rec&&INTRO.rec.state==="recording")INTRO.rec.stop();return;}
  if(d.intro==="keep"){if(!INTRO.lang){INTRO.msg="Choose the language of the recording first.";UI.keep=true;return render();}const fr=new FileReader();fr.onload=async()=>{const rec={d:TODAY,lang:INTRO.lang,data:fr.result};
      try{localStorage.setItem("cmd-intro-"+me().id,JSON.stringify(rec));}catch(x){}
      if(live()){try{const r=await rpc("cmd_voice_put",{p_token:L.auth.token,p_lang:INTRO.lang,p_data:fr.result});if(!r||!r.ok)throw 0;}catch(x){INTRO.msg="Kept on this tablet. It could not be sent to the server; it will be sent at the next connection.";localStorage.setItem("cmd-intro-wait-"+me().id,"1");}}
      INTRO.url=null;INTRO.blob=null;UI.note=["Your introduction is kept.","good"];UI.keep=true;render();};fr.readAsDataURL(INTRO.blob);}});
/* a recording that could not be sent is tried again whenever the tablet syncs */
async function introRetry(){if(!live())return;const w=me();if(!w||localStorage.getItem("cmd-intro-wait-"+w.id)!=="1")return;const cur=introGet();if(!cur)return;
  try{const r=await rpc("cmd_voice_put",{p_token:L.auth.token,p_lang:cur.lang,p_data:cur.data});if(r&&r.ok)localStorage.removeItem("cmd-intro-wait-"+w.id);}catch(x){}}
/* example data: messages switched on, and a little history so that the tab, the person pages and the report have something to show */
function msgExample(){CFG.msg={on:true,rep:false,ab:false,abFrom:null};let i=0;
  for(const r of S.ref){const p=IX.p[r.p];if(!p||!msgOk(p)||diff(TODAY,r.d)<5)continue;i++;const lnt=(IX.w[(IX.hh[p.hh]||{}).ln]||{}).lnt,prom=S.w.find(w=>w.role==="prom");const by=r.urg===3?lnt:(prom||{}).id;
    p.ml=(p.ml||[]).concat([{d:addD(r.d,r.urg===3?3:1),t:i,k:r.urg===1?"rc":"rr",r:r.id,by,how:i%4===0?"call":"text",res:i%4===0?"spoke":"sent"}]);}}

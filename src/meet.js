/* ---------- meeting places and screening sessions (build 0.57) ----------
   MEETING PLACES. Each Neighbor Group has one meeting place (where the Leader Neighbor teaches her monthly lesson) and each Care Group
   has one (where the Trainer meets her Leader Neighbors). A meeting place is a record of type "lm", like a landmark, with mp:"ng" or mp:"cg".
   It belongs to the worker whose group meets there (by = the Leader Neighbor, or the Trainer), so the server rules for landmarks
   already cover it and no server update is needed:
     who sets or changes it: the Leader Neighbor (her own), her Trainer, her Promoter, the Administrator; for a Care Group, the Trainer,
                             her Promoter, the Administrator.
     who sees it:            a Leader Neighbor sees her own and her Care Group's; a Trainer hers and those of her Leader Neighbors;
                             a Promoter those under her; the Administrator and the clinic all.
   Three ways to mark the place: standing there (GPS), touching the map, or choosing a household or a landmark. A short description is
   required. The date and time of the next meeting are kept with the place (next:{d,t}). When the place changes, the old one is kept in hist.
   The id is "mp_" + the owner's id, so that two tablets that set the same group's place write the same record.

   SCREENING SESSIONS. Every adult aged 35 or older with no diabetes diagnosis and no fingerstick result is tested by the Promoter at the
   monthly meeting of the person's own Neighbor Group. A session is a record of type "lm" with ss:1 and no location, owned by the Leader
   Neighbor (by) and written only by the Promoter: {d, t, made, prom, promName, st:"plan"|"done"|"off", sum, closed}.
     Promoter: plans sessions on the Screening day tab, opens the session on the day, closes it afterwards.
     Leader Neighbor: sees the notice at her next sync, with the people to invite in person and what to say. She writes nothing to the session.
     Trainer: gets a task to phone the Leader Neighbor when her tablet has not connected since the session was planned. "I have told her"
              is a record of its own (ack: session id, owned by the Trainer), so that it can never overwrite a change by the Promoter.
              From the day before until the day itself, her Messages tab lists a reminder text for each invited person who agreed to messages.
   After a session, those who did not come stay on the list. SSCATCH or more left: the Promoter plans a second session at the next month's meeting. */
const MPFAR=500,SSCATCH=8,MPTY=13;
const tm=t=>{if(!t||!/^\d\d:\d\d/.test(t))return"";const h=+t.slice(0,2);return ((h+11)%12+1)+":"+t.slice(3,5)+(h<12?" am":" pm");};
const dayName=d=>["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][new Date(d+"T12:00:00Z").getUTCDay()];
const whenTxt=(d,t)=>dayName(d)+" "+fmtD(d)+(tm(t)?" at "+tm(t):"");
const inDays=d=>{const n=diff(d,TODAY);return n===0?"today":n===1?"tomorrow":n>1?"in "+n+" days":n===-1?"yesterday":(-n)+" days ago";};

/* ----- meeting places ----- */
const mpAll=()=>(S.lm||[]).filter(l=>l.mp&&!l.gone&&l.gps);
const mpOf=id=>mpAll().find(l=>l.by===id)||null;
const mpWhose=o=>!o?"":o.role==="lnt"?"Care Group "+o.cg:"Neighbor Group of "+o.name;
const mpNext=l=>l&&l.next&&l.next.d&&l.next.d>=TODAY?l.next:null;
function mpCan(id){const w=me(),o=IX.w[id];if(!w||!o||!["ln","lnt"].includes(o.role))return false;if(w.role==="admin")return true;if(w.id===id)return true;
  if(w.role==="lnt")return o.role==="ln"&&o.lnt===w.id;
  if(w.role==="prom")return o.role==="ln"?lnsOf(w).includes(id):(!live()||o.prom===w.id);
  return false;}
/* the workers whose meeting place the user may see: [Trainers, Leader Neighbors] */
function mpOwners(){const w=me();if(!w)return[[],[]];const r=w.role,T=S.w.filter(x=>x.role==="lnt"),L=S.w.filter(x=>x.role==="ln");
  if(r==="admin"||r==="clinic")return[T,L];if(r==="ln")return[T.filter(t=>t.id===w.lnt),[w]];if(r==="lnt")return[[w],L.filter(l=>l.lnt===w.id)];
  if(r==="prom"){const ids=new Set(lnsOf(w));return[T.filter(t=>!live()||t.prom===w.id),L.filter(l=>ids.has(l.id))];}return[[],[]];}
function mpInArea(o){const w=me();if(!w||w.role==="ln"||!UI.area||UI.area==="all")return true;if(o.role==="ln")return scope().has(o.id);
  return UI.area==="cg"+o.cg||!!(IX.w[UI.area]&&IX.w[UI.area].lnt===o.id);}
function mpVis(){const O=mpOwners(),ids=new Set(O[0].concat(O[1]).filter(mpInArea).map(o=>o.id));return mpAll().filter(l=>ids.has(l.by));}
const mpHh=id=>{const o=IX.w[id];if(!o)return[];const ids=o.role==="lnt"?S.w.filter(x=>x.role==="ln"&&x.lnt===id).map(x=>x.id):[id];return ids.flatMap(i=>IX.lnH[i]||[]).filter(h=>h.cen&&h.cen.gps);};
/* metres from the nearest household of a Neighbor Group, when that is more than MPFAR; 0 otherwise */
function mpFar(id,g){const o=IX.w[id];if(!o||o.role!=="ln"||!g)return 0;const hs=mpHh(id);if(!hs.length)return 0;let best=1e12;
  for(const h of hs){const p=bdM(h.cen.gps.lat,h.cen.gps.lon,g.lat,g.lon),d=Math.hypot(p[0],p[1]);if(d<best)best=d;}return best>MPFAR+(g.acc||0)?Math.round(best/10)*10:0;}
/* points for the map: [kind, name, x, y, id] */
function mpPts(M){const xy=g=>[Math.round((g.lon-M.bbox[1])*1e5),Math.round((g.lat-M.bbox[0])*1e5)],F=UI.F,form=UI.mode==="mp"&&F,out=[];
  for(const l of mpVis()){if(form&&F.moved&&l.by===F.own)continue;const p=xy(l.gps);out.push([l.mp,l.name,p[0],p[1],l.id]);}
  if(form&&F.moved&&F.gps){const p=xy(F.gps);out.push(["new","New place",p[0],p[1],"new"]);}return out;}
function mpMark(c,x,y,kind,r){r=r||10;c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath();
  c.fillStyle=kind==="new"?"#ffd400":kind==="cg"?"#5b2a86":"#0b5d6b";c.fill();c.lineWidth=r<8?1:2;c.strokeStyle=kind==="new"?"#111":"#fff";c.stroke();if(r<8)return;
  c.fillStyle=kind==="new"?"#111":"#fff";c.textAlign="center";c.textBaseline="middle";c.font="700 10px system-ui,sans-serif";c.fillText(kind==="cg"?"C":kind==="ng"?"N":"+",x,y+.5);c.textAlign="left";c.textBaseline="alphabetic";}
const mpLegend=()=>mpVis().length?'<div class="row"><span class="lg"><i style="background:#0b5d6b;transform:rotate(45deg) scale(.8)"></i>N: meeting place of a Neighbor Group</span><span class="lg"><i style="background:#5b2a86;transform:rotate(45deg) scale(.8)"></i>C: meeting place of a Care Group</span></div>':"";
const mpNextTxt=l=>{const n=mpNext(l);return n?whenTxt(n.d,n.t):"";};
function mpInfo(id){const l=mpAll().find(x=>x.id===id),o=l&&IX.w[l.by];if(!l||!o)return"";const n=mpNext(l);
  return '<div class="card"><h3>'+(l.mp==="cg"?"Care Group meeting place":"Neighbor Group meeting place")+"</h3><h2>"+esc(mpWhose(o))+"</h2><p>"+esc(l.name)+"</p><p class='small'>"+(n?"Next meeting: <b>"+esc(whenTxt(n.d,n.t))+"</b> ("+inDays(n.d)+").":"The date of the next meeting has not been set.")+"</p><p class='small muted'>Set on "+fmtD(l.d)+(l.setBy?" by "+esc(l.setBy):"")+"."+(l.hist&&l.hist.length?" Before that: "+l.hist.slice(-3).map(x=>esc(x.name)+" ("+fmtD(x.from)+" to "+fmtD(x.to)+")").join("; ")+".":"")+'</p><div class="row">'+(mpCan(o.id)?'<button class="pri" data-mp="set" data-id="'+o.id+'">Change the place or the date</button>':"")+'<a class="btnlink" href="'+mapsUrl(l.gps)+'" target="_blank" rel="noopener">Open in a maps app</a></div></div>';}
/* one row of a meeting-place table */
function mpRow(o,i){const l=mpOf(o.id),n=mpNext(l),can=mpCan(o.id);
  return '<div style="display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:12px 0;'+(i?"border-top:1px solid var(--line)":"padding-top:0")+'"><div style="flex:1 1 200px;min-width:170px">'+(o.role==="lnt"?"<b>Care Group "+o.cg+'</b> <span class="small muted">Trainer: '+esc(o.name)+"</span>":"<b>"+esc(o.name)+'</b> <span class="small muted">Neighbor Group, Care Group '+o.cg+"</span>")+"<div>"+(l?esc(l.name):'<span class="chip warn">Meeting place not set</span>')+"</div>"+(l?'<div class="small muted">Next meeting: '+(n?esc(whenTxt(n.d,n.t)):"not set")+"</div>":"")+'</div><div class="row" style="margin:0">'+(l?'<button data-mp="show" data-id="'+l.id+'">Show</button>':"")+(can?'<button data-mp="set" data-id="'+o.id+'">'+(l?"Change":"Set")+"</button>":"")+"</div></div>";}
function mpTable(owners){return owners.map(mpRow).join("");}
/* Map page: every meeting place the user may see */
function mpCard(){const w=me();if(!w||!["ln","lnt","prom","admin","clinic"].includes(w.role))return"";const O=mpOwners(),own=O[0].concat(O[1]).filter(mpInArea);if(!own.length)return"";
  const set=own.filter(o=>mpOf(o.id)).length,body=mpTable(own)+'<p class="small muted">On the map a meeting place is a diamond: N for a Neighbor Group, C for a Care Group. Touch the diamond to see the place, the next meeting and the way there.'+(w.role==="ln"?" You set the place of your own Neighbor Group. Your Trainer sets the Care Group place.":w.role==="clinic"?"":" Set shows a form with three ways to mark the place: standing there, touching the map, or choosing a household or a landmark.")+"</p>";
  return own.length>10?'<details class="card"><summary style="cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center">Meeting places: '+set+" of "+own.length+" set. Touch to see the list.</summary>"+body+"</details>":'<div class="card"><h3>Meeting places</h3>'+body+"</div>";}
const mpNoteHtml=()=>{if(!UI.note)return"";const n=UI.note;UI.note=null;return '<div class="note '+(n[1]||"")+'">'+esc(n[0])+"</div>";};
/* Leader Neighbor: where and when her group meets (Group lesson page), and one line for the Today page */
function mpLnCard(w){const l=mpOf(w.id),n=mpNext(l),cg=mpOf(w.lnt),cn=mpNext(cg);
  let h='<div class="card"><h3>Where and when your group meets</h3>';
  if(l)h+="<p><b>"+esc(l.name)+"</b></p><p class='small'>"+(n?"Next meeting: <b>"+esc(whenTxt(n.d,n.t))+"</b> ("+inDays(n.d)+").":'<span class="chip warn">Next meeting: date not set</span> Set it, so that your Trainer and the nurse know when to come.')+'</p><div class="row"><button class="'+(n?"":"pri")+'" data-mp="set" data-id="'+w.id+'">Change the place or the date</button><button data-mp="show" data-id="'+l.id+'">Show on the map</button></div>';
  else h+='<div class="note warn">The meeting place of your Neighbor Group has not been set yet. Set it, so that your Trainer and the nurse can find your group.</div><div class="row"><button class="pri" data-mp="set" data-id="'+w.id+'">Set the meeting place</button></div>';
  if(cg)h+='<p class="small" style="margin-top:12px"><b>Care Group meetings with your Trainer:</b> '+esc(cg.name)+"."+(cn?" Next: "+esc(whenTxt(cn.d,cn.t))+".":"")+'</p><div class="row"><button data-mp="show" data-id="'+cg.id+'">Show on the map</button><a class="btnlink" href="'+mapsUrl(cg.gps)+'" target="_blank" rel="noopener">Open in a maps app</a></div>';
  return h+"</div>";}
function mpLnLine(w){const l=mpOf(w.id),n=mpNext(l);return '<p class="small">'+(l?"Meeting place: <b>"+esc(l.name)+"</b>. "+(n?"Next meeting: "+esc(whenTxt(n.d,n.t))+".":"Next meeting: date not set."):"Meeting place: not set yet.")+' <button class="link" data-tab="group">'+(l&&n?"Change":"Set it")+"</button></p>";}
/* Trainer: her Care Group's place and those of her Leader Neighbors (My Care Group page) */
function mpLntCard(w){const L=S.w.filter(x=>x.role==="ln"&&x.lnt===w.id&&mpInArea(x)),miss=L.filter(l=>!mpOf(l.id)).length;
  return '<h2 class="rep">Meeting places</h2><div class="card"><p class="small muted" style="margin-top:0">Where your Care Group meets, and where each Leader Neighbor gathers her Neighbor Group. The nurse uses these places and dates to plan the screening sessions.'+(miss?" <b>"+miss+" Neighbor Group"+(miss===1?" has":"s have")+" no meeting place yet.</b>":"")+"</p>"+mpTable([w].concat(L))+"</div>";}
/* the form */
function mpStart(own){if(!mpCan(own))return;const l=mpOf(own),n=mpNext(l);
  UI.F={own,way:null,gps:l?l.gps:null,src:l?l.gps.src||"":"",name:l?l.name:"",nd:n?n.d:"",nt:n?n.t||"":(l&&l.next&&l.next.t)||"",pick:"",busy:false,msg:"",tried:false,moved:false};UI.mode="mp";render();}
function mpAgain(){if(UI.mode==="mp"){UI.keep=true;render();}}
function mpLocate(){const F=UI.F;if(!F||UI.mode!=="mp")return;const again=()=>{if(UI.F===F)mpAgain();};
  if(!navigator.geolocation){F.msg="This tablet cannot give a location. Choose one of the other two ways.";return again();}
  F.busy=true;F.msg="";again();
  navigator.geolocation.getCurrentPosition(p=>{F.busy=false;F.gps={lat:+p.coords.latitude.toFixed(6),lon:+p.coords.longitude.toFixed(6),acc:Math.round(p.coords.accuracy),t:Date.now(),src:"gps"};F.moved=true;again();},
    e=>{F.busy=false;F.msg=e.code===1?"Location is switched off for this app. Allow it in the tablet's settings, or choose one of the other two ways.":"No location found. Step outside, away from walls and roofs, and try again, or choose one of the other two ways.";again();},
    {enableHighAccuracy:true,timeout:30000,maximumAge:0});}
function mpMapPick(best,pt){const F=UI.F,M=MAPS.cur;if(!F||UI.mode!=="mp"||!M||!pt)return;const h=best&&IX.hh[best];
  if(h&&h.cen&&h.cen.gps){F.gps={lat:h.cen.gps.lat,lon:h.cen.gps.lon,acc:Math.round(h.cen.gps.acc||0),t:Date.now(),src:"hh",hh:h.id};if(!(F.name||"").trim())F.name="House of "+h.head;}
  else F.gps={lat:+(M.bbox[0]+pt[1]/1e5).toFixed(6),lon:+(M.bbox[1]+pt[0]/1e5).toFixed(6),acc:0,t:Date.now(),src:"map"};
  F.moved=true;mpAgain();}
function vMp(){const F=UI.F,o=IX.w[F.own],l=mpOf(F.own),cg=o.role==="lnt",M=MAPS.cur,far=F.gps&&F.moved?mpFar(F.own,F.gps):0,miss=k=>F.tried&&k,nm=(F.name||"").replace(/\s+/g," ").trim();
  let h='<button class="link" data-mp="cancel">‹ Cancel</button><h1>'+(cg?"Meeting place of Care Group "+o.cg:"Meeting place of the Neighbor Group of "+esc(o.name))+"</h1><p class='muted'>"+(cg?"The place where the Trainer meets her Leader Neighbors twice a month.":"The place where this Neighbor Group gathers for its monthly lesson. The nurse comes to this place for the screening session.")+"</p>";
  if(l)h+='<div class="note">Now: <b>'+esc(l.name)+"</b>. Set on "+fmtD(l.d)+(l.setBy?" by "+esc(l.setBy):"")+".</div>";
  h+='<div class="card"><div class="q'+(miss(!F.gps)?" miss":"")+'"><label class="t">'+(l?"Has the place changed? If so, choose one way to mark the new place. If not, leave these three buttons.":"Where is it? Choose one way to mark the place.")+'</label><div class="seg">'+[["gps","I am standing here"],["map","Touch the place on the map"],["pick","Choose a household or a landmark"]].map(x=>'<button data-mp="way" data-v="'+x[0]+'" class="'+(F.way===x[0]?"on":"")+'">'+x[1]+"</button>").join("")+"</div>";
  if(F.way==="gps")h+=(F.busy?'<div class="note">Finding your location… Stay where you are.</div>':"")+(F.msg?'<div class="note warn">'+esc(F.msg)+"</div>":"")+(!F.busy?'<div class="row"><button data-mp="gps">'+(F.moved&&F.gps&&F.gps.src==="gps"?"Try again":"Find my location")+"</button></div>":"");
  if(F.way==="map"){if(M){const hs=mpHh(F.own),items=hs.map(x=>({id:x.id,lat:x.cen.gps.lat,lon:x.cen.gps.lon,fill:"#9aa3a0"}));if(MV.mpmap&&MV.mpmap.key!==F.own)delete MV.mpmap;
      h+=todo("Touch the map at the meeting place. If the group meets at a house, touch that house (a grey square). Touch again to move the mark.")+mapBox("mpmap","48vh");
      setTimeout(()=>{mapMount("mpmap",M,items,mpMapPick);if(MV.mpmap){MV.mpmap.key=F.own;MV.mpmap.ov=typeof ngOverlay==="function"?ngOverlay():null;MV.mpmap.sel=null;}},0);}
    else if(MAPS.err)h+='<div class="note bad">The map could not be loaded. Connect to the internet once, or choose one of the other two ways.</div>';
    else{mapLoad(()=>{if(UI.mode==="mp")mpAgain();});h+='<div class="note">Loading the map…</div>';}}
  if(F.way==="pick"){const hs=mpHh(F.own).slice().sort((a,b)=>String(a.no).localeCompare(String(b.no),undefined,{numeric:true})),L=lmList().slice().sort((a,b)=>a.name.localeCompare(b.name));
    h+='<p><select id="mp_pick" style="max-width:100%"><option value="">Select here</option>'+(L.length?'<optgroup label="Landmarks">'+L.map(x=>'<option value="lm:'+x.id+'"'+(F.pick==="lm:"+x.id?" selected":"")+">"+esc(x.name)+"</option>").join("")+"</optgroup>":"")+'<optgroup label="Households">'+hs.map(x=>'<option value="hh:'+x.id+'"'+(F.pick==="hh:"+x.id?" selected":"")+">"+esc(x.no+" "+x.head+(x.cen.lm?" ("+x.cen.lm+")":""))+"</option>").join("")+"</optgroup></select></p>";}
  if(F.gps&&F.moved)h+='<div class="note '+(far?"warn":"good")+'">'+(far?"This place is about "+far+" m from the nearest household of this Neighbor Group. Check that the mark is in the right place. You can still save it.":"The place is marked"+(F.gps.src==="gps"?", accurate to about "+F.gps.acc+" m"+(F.gps.acc>CZ.poor?". That is poor: step away from walls and roofs and tap Try again":""):F.gps.src==="hh"?" at the house of "+esc((IX.hh[F.gps.hh]||{}).head||""):F.gps.src==="lm"?" at the landmark":" where you touched the map")+".")+"</div>";
  h+="</div>"+q("Describe the place, so that a visitor can find it",'<input data-t="name" maxlength="80" placeholder="For example: Auntie Ama\'s compound, under the mango tree" value="'+esc(F.name||"")+'" style="width:100%">',miss(nm.length<3))+
    (l&&F.moved&&nm===l.name?'<div class="note warn">The mark has moved. Check that these words still describe the new place.</div>':"")+
    q(cg?"Date of the next Care Group meeting":"Date of the next group meeting",'<input type="date" data-t="nd" min="'+TODAY+'" value="'+esc(F.nd||"")+'">',miss(!!F.nd&&F.nd<TODAY||(!F.nd&&!!F.nt)),cg?"Leave empty if it is not yet agreed.":"The nurse plans her screening session from this date. Leave empty if it is not yet agreed, and come back here when it is.")+
    q("Time it starts",'<input type="time" data-t="nt" value="'+esc(F.nt||"")+'">',false)+
    (F.tried?'<div class="note bad">'+(!F.gps?"Mark the place first, in one of the three ways. ":"")+(nm.length<3?"Write a few words that describe the place. ":"")+(F.nd&&F.nd<TODAY?"The date of the next meeting has passed: choose a later date, or clear it. ":"")+(!F.nd&&F.nt?"A time needs a date. ":"")+"</div>":"")+
    '<div class="row"><button class="pri tap" data-mp="save">Save the meeting place</button></div></div>';
  return h;}
function mpSave(){const F=UI.F,o=IX.w[F.own];if(!o||!mpCan(F.own))return;const name=(F.name||"").replace(/\s+/g," ").trim();
  if(!F.gps||name.length<3||(F.nd&&F.nd<TODAY)||(!F.nd&&F.nt)){F.tried=true;UI.keep=true;return render();}
  const w=me(),who=w.role==="admin"?"Administrator":w.name||"",next=F.nd?{d:F.nd,t:F.nt||""}:null,id="mp_"+F.own;let l=S.lm.find(x=>x.id===id);
  if(l&&!l.gone&&l.gps){const moved=l.name!==name||l.gps.lat!==F.gps.lat||l.gps.lon!==F.gps.lon;
    if(moved){l.hist=(l.hist||[]).concat([{name:l.name,gps:l.gps,from:l.d,to:TODAY,by:l.setBy||""}]).slice(-10);l.name=name.slice(0,80);l.gps=F.gps;l.d=TODAY;l.setBy=who;}
    if(next)l.next=next;else delete l.next;}
  else{const rec={id,by:F.own,byName:o.name||"",role:o.role,mp:o.role==="lnt"?"cg":"ng",name:name.slice(0,80),ty:MPTY,gps:F.gps,d:TODAY,setBy:who};if(next)rec.next=next;
    if(l)Object.assign(l,rec,{gone:0});else S.lm.push(rec);}
  UI.note=["Saved: "+mpWhose(o)+" meets at "+name+"."+(next?" Next meeting: "+whenTxt(next.d,next.t)+".":""),"good"];UI.F=null;UI.mode=null;render();}
/* show a meeting place on the map page */
function mpFocus(M,st,items){const id=UI.mpFocus;UI.mpFocus=null;const l=id&&mpAll().find(x=>x.id===id);if(!l||!M||!st)return;mapPrep(M);st.cx=(l.gps.lon-M.bbox[1])*1e5*M._kx;st.cy=(l.gps.lat-M.bbox[0])*1e5;st.k=Math.max(st.k,2.2);st.sel=null;
  const cv=document.getElementById("cmap");if(cv){mapDraw(cv,M,items||[],null);cv.scrollIntoView({block:"center"});}const el=$("#mapinfo");if(el)el.innerHTML=mpInfo(id);}

/* ----- screening sessions ----- */
const ssAll=()=>(S.lm||[]).filter(l=>l.ss&&!l.gone);
const ssOf=ln=>ssAll().filter(s=>s.by===ln).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
const ssPlan=ln=>ssOf(ln).find(s=>s.st==="plan")||null;
const ssLast=ln=>ssOf(ln).filter(s=>s.st==="done").pop()||null;
const ssPeople=ln=>(IX.lnH[ln]||[]).flatMap(h=>IX.hhP[h.id]||[]).filter(alive);
const ssElig=ln=>ssPeople(ln).filter(p=>p.age>=35&&!p.dm.dx);
const ssTodo=ln=>ssElig(ln).filter(p=>!fingers(p).length);
const ssInv=ln=>{const me_=selfOf(ln);return ssTodo(ln).filter(p=>conVis(p)&&p!==me_);};   // build 0.59: the Leader Neighbor does not invite herself   // those the Leader Neighbor invites: a person who declined home visits is not visited for this either, and is still tested if she comes
/* Priority (build 0.58). Everyone on the list is tested. A person is Priority with a raised diabetes risk score (the score that also decides
   monthly visits), or a parent, brother or sister with diabetes, or when a health worker once said that the sugar was high (the two census questions).
   Priority decides only the order of the lists and who is followed up first after a session. The reminder texts are the same for everyone. */
const ssPri=p=>riskHigh(p)||p.fam===true||p.prevSugar===true;
const ssPriWhy=p=>[riskHigh(p)?"raised risk score":"",p.fam===true?"family history":"",p.prevSugar===true?"sugar was high before":""].filter(Boolean).join(", ");
const priChip=p=>ssPri(p)?' <span class="chip warn">Priority</span>':"";
const priN=ps=>ps.filter(ssPri).length;
const PRITXT="Priority: a raised diabetes risk score, a parent, brother or sister with diabetes, or a health worker once said that the person's sugar was high.";
/* everyone with no fingerstick result, Priority first (the list People not yet tested) */
const scrList=()=>{const ps=inScope().filter(p=>p.age>=35&&!p.dm.dx&&!fingers(p).length);return ps.filter(ssPri).concat(ps.filter(p=>!ssPri(p)));};
const ssTested=s=>ssPeople(s.by).filter(p=>fingers(p).some(g=>g.d===s.d));
const ssKey=s=>s.d+"|"+(s.t||"");
const ssAck=s=>(S.lm||[]).some(l=>l.ack===s.id&&!l.gone&&l.for===ssKey(s));
const ssSeen=s=>{const o=IX.w[s.by];return !!(o&&o.sync&&String(o.sync).slice(0,10)>s.made);};   // her tablet connected on a later day than the day the session was planned
function ssCounts(s){const T=ssTested(s),on=p=>fingers(p).filter(g=>g.d===s.d),refs=p=>S.ref.filter(r=>r.p===p.id&&r.d===s.d&&/^glu/.test(r.code));
  return {tested:T.length,raised:T.filter(p=>on(p).some(gluPos)).length,ref:T.filter(p=>refs(p).length||on(p).some(gluPos)).length,urg:T.filter(p=>refs(p).some(r=>r.urg<3)).length,left:ssTodo(s.by).length};}
const ssInfo=()=>inf("How screening sessions work",
  "<b>Who is tested.</b> Every adult aged 35 or older who has no diabetes diagnosis and no fingerstick result. The test is done at the monthly meeting of the person's own Neighbor Group, at the group's meeting place, so that nobody has far to walk.",
  "<b>Priority.</b> Everyone on the list is tested. Some people carry the label Priority: a raised diabetes risk score, a parent, brother or sister with diabetes, or a health worker once said that their sugar was high. They are listed first, the Leader Neighbor invites them first, and one who does not come is followed up first. The reminder texts are the same for everyone.",
  "<b>Planning.</b> The list shows each Neighbor Group with its meeting place, the date of its next meeting and the number of people not yet tested. Touch Plan a session for the meetings you will attend. Two or three sessions a week cover all the groups in about four to five months. The meeting place and the date come from the Leader Neighbor or her Trainer; where they are missing, ask the Trainer.",
  "<b>What the Register does when you plan a session.</b> (1) The Leader Neighbor sees a notice on her Today page the next time her tablet connects, with the names of the people to invite and what to say. (2) A Leader Neighbor's tablet connects only about twice a month, so until it has connected her Trainer has a task to phone her. (3) From the day before the session until the day itself, the Trainer's Messages tab lists a reminder text for each invited person who agreed to receive messages. The Trainer sends these from her own phone. This needs Messages to be switched on in Settings.",
  "<b>Personal invitations.</b> The Leader Neighbor invites each person face to face before the day. A text alone brings fewer people. She says that the test is free, takes a few minutes, is done by a nurse, and that people should eat as normal.",
  "<b>On the day.</b> Touch Open the session. The page lists only that group's people who are not yet tested, with a count of those tested so far. Members of the group's cohort are tested one at a time during the lesson. The invited neighbours come for the last half hour. Ask about danger signs before each test. The rules for referral are the same as for any fingerstick. If you come on another day than planned, change the date of the session first.",
  "<b>Afterwards.</b> Touch Close the session. The Register keeps the numbers tested, raised, sent to the clinic and not present. People who did not come stay on the list, and the Leader Neighbor reminds them. If "+SSCATCH+" or more are left, plan a second session at the group's meeting the following month. If fewer are left, test them when you are next with that group, from People not yet tested. A Priority person who did not come is followed up whatever the number left: the list of groups shows how many, and the Leader Neighbor is asked to visit them first.");
/* one row of a fingerstick table: the same boxes as before build 0.57, so that saveFinger() reads them */
const fsRow=(p,second)=>"<tr><td>"+pLink(p)+'<div class="small muted">'+p.age+" years</div></td><td>"+second+"</td><td>"+num("fs_"+p.id,"","mmol/L",100)+'<div class="small" id="fse_'+p.id+'" style="color:var(--bad);font-weight:700"></div></td><td><input type="checkbox" id="ff_'+p.id+'" style="min-height:0"></td><td><input type="checkbox" id="fx_'+p.id+'" style="min-height:0"></td><td><button data-act="finger" data-id="'+p.id+'" id="fsb_'+p.id+'">Save</button></td></tr>';
const ssRow=(p,tag)=>'<div style="display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:12px 0;border-top:1px solid var(--line)"><div style="flex:1 1 170px;min-width:150px">'+pLink(p)+'<div class="small muted">'+p.age+" years · "+esc(String((IX.hh[p.hh]||{}).no||""))+"</div>"+tag+'</div><div class="row" style="margin:0">'+num("fs_"+p.id,"","mmol/L",100)+'<label class="row"><input type="checkbox" id="ff_'+p.id+'" style="min-height:0"> Fasting</label><label class="row"><input type="checkbox" id="fx_'+p.id+'" style="min-height:0"> Danger sign</label><button data-act="finger" data-id="'+p.id+'" id="fsb_'+p.id+'">Save</button></div><div class="small" id="fse_'+p.id+'" style="flex-basis:100%;color:var(--bad);font-weight:700"></div></div>';
const ssToldTxt=s=>ssSeen(s)?"Her tablet has connected since you planned this, so she has the notice.":ssAck(s)?"Her Trainer has told her.":"Her tablet has not connected since you planned this. Her Trainer has a task to phone her.";
/* Promoter: the sessions she has planned, and every Neighbor Group */
function ssRota(){const w=me(),ids=[...scope()].filter(i=>IX.w[i]&&IX.w[i].role==="ln"),R=ids.map(i=>{const o=IX.w[i],mp=mpOf(i);const T=ssTodo(i);return{o,mp,nx:mpNext(mp),todo:T.length,pri:priN(T),pl:ssPlan(i),ls:ssLast(i)};});
  const el=ids.reduce((a,i)=>a+ssElig(i).length,0),un=R.reduce((a,r)=>a+r.todo,0),P=R.filter(r=>r.pl).sort((a,b)=>a.pl.d<b.pl.d?-1:1),wk=P.filter(r=>r.pl.d>=TODAY&&diff(r.pl.d,TODAY)<7).length;
  let o="<p class='muted'>Adults aged 35 or older with no diabetes diagnosis: "+el+". Tested by fingerstick: "+(el-un)+" ("+(pct(el-un,el)??0)+"%). Not yet tested: "+un+", in "+R.filter(r=>r.todo).length+" of "+R.length+" Neighbor Groups; "+R.reduce((a,r)=>a+r.pri,0)+" of them Priority. Each group is tested at its own monthly meeting.</p>";
  o+='<h2 class="rep">Your sessions</h2>';
  if(!P.length)o+='<div class="note">No session is planned. Choose a Neighbor Group in the list below and touch Plan a session.</div>';
  for(const r of P){const s=r.pl,late=s.d<TODAY,now=s.d===TODAY,c=late?ssCounts(s):null;
    o+='<div class="card task p'+(now?1:late?2:3)+'"><div class="row"><div class="grow"><h3>'+(now?"Today":late?"Planned for "+fmtD(s.d)+": not closed":inDays(s.d).replace(/^./,x=>x.toUpperCase()))+"</h3><h2>Neighbor Group of "+esc(r.o.name)+' <span class="muted small">Care Group '+r.o.cg+"</span></h2><p class='small'>"+esc(whenTxt(s.d,s.t))+". "+(r.mp?"Place: "+esc(r.mp.name)+".":"<b>No meeting place has been set.</b>")+" "+(late?c.tested+" tested on that day.":r.todo+" to test"+(r.pri?", "+r.pri+" of them Priority":"")+".")+"</p>"+(late?"":"<p class='small muted'>"+ssToldTxt(s)+"</p>")+'</div><div style="display:flex;flex-direction:column;gap:6px">'+
      (now?'<button class="pri" style="white-space:nowrap" data-mp="ssopen" data-id="'+s.id+'">Open the session</button>':"")+(late?'<button class="pri" style="white-space:nowrap" data-mp="ssopen" data-id="'+s.id+'">Open to close it</button>':"")+'<button style="white-space:nowrap" data-mp="ssedit" data-id="'+s.id+'">Change the date</button><button style="white-space:nowrap" data-mp="ssoff" data-id="'+s.id+'">Cancel it</button></div></div></div>';}
  o+="<p class='small muted'>Sessions planned for the next 7 days: "+wk+". Two or three a week cover all "+R.length+" groups in about four to five months.</p>";
  const ord=R.slice().sort((a,b)=>(a.pl?0:1)-(b.pl?0:1)||(a.pl&&b.pl?(a.pl.d<b.pl.d?-1:1):0)||b.todo-a.todo||(a.o.name<b.o.name?-1:1)),show=UI.all?ord:ord.slice(0,15);
  o+='<h2 class="rep">Neighbor Groups</h2><div class="card">'+show.map((r,i)=>{const s=r.pl,ls=r.ls;
    return '<div style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;padding:12px 0;'+(i?"border-top:1px solid var(--line)":"padding-top:0")+'"><div style="flex:1 1 190px;min-width:160px"><b>'+esc(r.o.name)+'</b> <span class="small muted">Care Group '+r.o.cg+'</span><div class="small">'+(r.mp?esc(r.mp.name):'<span class="chip warn">Meeting place not set</span>')+'</div><div class="small muted">Next meeting: '+(r.nx?esc(whenTxt(r.nx.d,r.nx.t)):"not set")+'</div></div><div style="flex:0 0 78px;text-align:center"><div style="font-size:24px;font-weight:800;line-height:1.1">'+r.todo+'</div><div class="small muted">not yet tested</div>'+(r.pri?'<div class="small" style="font-weight:700;color:var(--warn)">'+r.pri+" Priority</div>":"")+'</div><div style="flex:1 1 150px">'+
      (s?'<span class="chip info">Session planned: '+esc(fmtD(s.d))+"</span>":ls?'<div class="small">Session held '+fmtD(ls.d)+": "+(ls.sum?ls.sum.tested:0)+" tested</div>"+(r.todo>=SSCATCH?'<span class="chip warn">Plan a second session</span>':r.todo?'<div class="small muted">Fewer than '+SSCATCH+" left: test them when you are next with this group</div>":"")+(r.pri?'<div><span class="chip warn">'+r.pri+" Priority left: follow up</span></div>":""):r.todo?"":'<span class="chip good">All tested</span>')+
      (!s&&r.todo?'<div style="margin-top:6px"><button data-mp="ssnew" data-id="'+r.o.id+'">Plan a session</button></div>':"")+"</div></div>";}).join("")+(ord.length>15&&!UI.all?'<button data-act="all">Show all '+ord.length+"</button>":"")+"</div>";
  return o;}
/* the form to plan a session, or to change its date */
function ssStart(ln,id){const w=me();if(!w||w.role!=="prom"||!IX.w[ln])return;const s=id?ssAll().find(x=>x.id===id):null,n0=mpNext(mpOf(ln)),nx=n0&&ssOf(ln).some(x=>x.d===n0.d&&x.st!=="plan")?null:n0;
  UI.F={ln,id:s?s.id:null,d:s?s.d:nx?nx.d:"",t:s?s.t||"":nx?nx.t||"":"",tried:false};UI.mode="ssnew";render();}
function vSsNew(){const F=UI.F,o=IX.w[F.ln],mp=mpOf(F.ln),nx=mpNext(mp),todo=ssTodo(F.ln),co=new Set(conCohort(IX.lnH[F.ln]||[]).map(p=>p.id)),inCo=todo.filter(p=>co.has(p.id)).length,dec=todo.filter(p=>!co.has(p.id)&&!conVis(p)).length,miss=k=>F.tried&&k,bad=!F.d||F.d<TODAY;
  let h='<button class="link" data-mp="cancel">‹ Cancel</button><h1>'+(F.id?"Change the date of the session":"Plan a screening session")+"</h1><p class='muted'>Neighbor Group of "+esc(o.name)+", Care Group "+o.cg+".</p>";
  h+='<div class="card"><p><b>Meeting place:</b> '+(mp?esc(mp.name)+'</p><div class="row"><a class="btnlink" href="'+mapsUrl(mp.gps)+'" target="_blank" rel="noopener">Open in a maps app</a></div>':'<span class="chip warn">not set</span> Ask the Trainer or the Leader Neighbor where the group meets, then set it.</p><div class="row"><button data-mp="set" data-id="'+o.id+'">Set the meeting place</button></div>')+
    "<p><b>Next meeting</b>, as the Leader Neighbor or her Trainer entered it: "+(nx?esc(whenTxt(nx.d,nx.t)):"not set")+".</p><p><b>People not yet tested:</b> "+todo.length+(priN(todo)?", "+priN(todo)+" of them Priority":"")+". "+inCo+" in the group's cohort, who come to the meeting anyway, and "+(todo.filter(p=>!co.has(p.id)&&conVis(p)).length)+" neighbours to invite."+(dec?" "+dec+" declined home visits, so the Leader Neighbor does not invite "+(dec===1?"this person":"them")+"; test "+(dec===1?"the person if she or he comes":"them if they come")+".":"")+"</p><p><b>Leader Neighbor's tablet:</b> "+esc(syncTxt(o)||"no connection recorded")+".</p></div>";
  h+='<div class="card">'+q("Date of the session: the day of the group's meeting",'<input type="date" data-t="d" min="'+TODAY+'" value="'+esc(F.d||"")+'">',miss(bad))+q("Time the meeting starts",'<input type="time" data-t="t" value="'+esc(F.t||"")+'">',false,"The time goes into the notice for the Leader Neighbor and into the reminder texts.")+
    (F.tried&&bad?'<div class="note bad">Choose the date of the session: today or later.</div>':"")+'<div class="note">When you save, the Leader Neighbor is told at her next connection. Until then her Trainer has a task to phone her. From the day before, the Trainer\'s Messages tab lists the reminder texts.</div><div class="row"><button class="pri tap" data-mp="sssave">'+(F.id?"Save the new date":"Save the session")+"</button></div></div>";
  return h;}
function ssSave(){const F=UI.F,w=me(),o=IX.w[F.ln];if(!o||w.role!=="prom")return;if(!F.d||F.d<TODAY){F.tried=true;UI.keep=true;return render();}
  const s=F.id&&ssAll().find(x=>x.id===F.id);
  if(s){s.d=F.d;s.t=F.t||"";s.made=TODAY;}
  else S.lm.push({id:uid("ss"),by:F.ln,byName:o.name||"",role:"ln",ss:1,d:F.d,t:F.t||"",made:TODAY,prom:w.id,promName:w.name||"",st:"plan"});
  UI.note=["Session "+(s?"moved to ":"planned for ")+whenTxt(F.d,F.t)+", Neighbor Group of "+o.name+". The Leader Neighbor is told at her next connection, and her Trainer is asked to phone her.","good"];UI.F=null;UI.mode=null;UI.tab="screen";UI.scv="rota";render();}
/* the session itself */
function vSs(){const s=ssAll().find(x=>x.id===UI.ss);if(!s||!IX.w[s.by]){UI.mode=null;return vScreen();}
  const o=IX.w[s.by],mp=mpOf(s.by),co=new Set(conCohort(IX.lnH[s.by]||[]).map(p=>p.id)),hn=p=>String((IX.hh[p.hh]||{}).no||""),c=ssCounts(s),done=s.st==="done";
  const todo=ssTodo(s.by).sort((a,b)=>(co.has(a.id)?0:1)-(co.has(b.id)?0:1)||(ssPri(a)?0:1)-(ssPri(b)?0:1)||hn(a).localeCompare(hn(b),undefined,{numeric:true})||(a.name<b.name?-1:1)),T=ssTested(s);
  let h='<button class="link" data-mp="cancel">‹ Screening day</button><h1>Screening session '+ssInfo()+"</h1><p class='muted'>Neighbor Group of "+esc(o.name)+", Care Group "+o.cg+". "+esc(whenTxt(s.d,s.t))+"."+(mp?" Place: "+esc(mp.name)+".":"")+"</p>";
  h+=mpNoteHtml();
  h+='<div class="grid"><div class="card"><h3>Tested '+(s.d===TODAY?"today":"on "+fmtD(s.d))+'</h3><div class="big" id="ss_n">'+c.tested+'</div></div><div class="card"><h3>'+(done?"Did not come":"Still to test")+'</h3><div class="big">'+(done&&s.sum?s.sum.no:c.left)+'</div></div><div class="card"><h3>Raised</h3><div class="big">'+c.raised+'</div></div><div class="card"><h3>Sent to the clinic</h3><div class="big">'+c.ref+"</div>"+(c.urg?'<p class="small" style="color:var(--bad);font-weight:700">'+c.urg+" urgent</p>":"")+"</div></div>";
  if(done)h+='<div class="note good">This session was closed on '+fmtD(s.closed||s.d)+". "+(c.left?c.left+" people of this group are still not tested. "+(c.left>=SSCATCH?"Plan a second session at the group's next meeting.":"Test them when you are next with this group, from People not yet tested."):"Everyone in this group has been tested.")+"</div>";
  else{h+='<div class="note warn"><b>Before each test, ask about danger signs: vomiting, belly pain, drowsy or confused, or deep fast breathing.</b> '+gluRule()+"</div>";
    if(s.d!==TODAY)h+='<div class="note warn">This session was planned for '+fmtD(s.d)+". A result saved now is dated today and is not counted in this session. Close the session, or go back and change its date to today.</div>";
    h+='<div class="card"><h3>To test: '+todo.length+"</h3>"+(todo.length?"<p class='small muted' style='margin-top:0'>Members of the group's cohort first: test them one at a time during the lesson. The invited neighbours come for the last half hour. In each part, Priority people come first"+(priN(todo)?" ("+priN(todo)+" still to test)":"")+". "+PRITXT+"</p>"+todo.map(p=>ssRow(p,(co.has(p.id)?'<span class="chip info">In the cohort</span>':'<span class="chip">Invited neighbour</span>')+priChip(p)+(ssPri(p)?'<div class="small muted">'+esc(ssPriWhy(p))+"</div>":""))).join(""):"<p>Everyone in this group has been tested.</p>")+"</div>";}
  if(T.length)h+='<div class="card"><h3>Tested '+(s.d===TODAY?"today":"on "+fmtD(s.d))+": "+T.length+"</h3>"+tbl(["Person","#mmol/L","Result"],T.map(p=>{const g=fingers(p).filter(x=>x.d===s.d).pop(),r=S.ref.filter(x=>x.p===p.id&&x.d===s.d&&/^glu/.test(x.code)).sort((a,b)=>a.urg-b.urg)[0];
    return "<tr><td>"+pLink(p)+"</td><td class='n'><b>"+g.v+"</b>"+(g.fast?' <span class="small muted">fasting</span>':"")+"</td><td>"+(r&&r.urg<3?'<span class="chip bad">'+(r.urg===1?"Emergency referral":"Referred: within days")+"</span>":r||gluPos(g)?'<span class="chip warn">'+(gluPos(g)?"Raised":"Low")+': clinic</span>'+(r?"":'<div class="small muted">Already has an open referral</div>'):'<span class="chip good">Normal</span>')+"</td></tr>";}))+"</div>";
  if(!done)h+='<div class="card"><h3>When the session is over</h3><p class="small muted" style="margin-top:0">Closing keeps the numbers of this session. People who did not come stay on the list of people not yet tested.</p><div class="row"><button class="pri" data-mp="ssclose" data-id="'+s.id+'">Close the session</button></div></div>';
  return h;}
function ssClose(id){const s=ssAll().find(x=>x.id===id),w=me();if(!s||s.st!=="plan"||w.role!=="prom")return;const c=ssCounts(s),pl=priN(ssTodo(s.by));
  if(!confirm("Close this session? "+c.tested+" tested, "+c.left+" did not come."))return;
  s.st="done";s.closed=TODAY;s.sum={tested:c.tested,raised:c.raised,ref:c.ref,urg:c.urg,no:c.left,pri:pl};
  UI.note=["Session closed, Neighbor Group of "+IX.w[s.by].name+": "+c.tested+" tested, "+c.raised+" raised, "+c.ref+" sent to the clinic, "+c.left+" did not come."+(c.left>=SSCATCH?" Plan a second session at the group's next meeting.":c.left?" Test the "+c.left+" who are left when you are next with this group.":"")+(pl?" "+pl+" of those who did not come "+(pl===1?"is":"are")+" Priority: follow "+(pl===1?"this person":"them")+" up first.":""),"good"];UI.mode=null;UI.tab="screen";UI.scv="rota";render();}
/* Leader Neighbor: the notice, and the people to invite */
function ssLnCard(w){let h="";const s=ssPlan(w.id);
  if(s&&s.d>=TODAY){const mp=mpOf(w.id),n=ssInv(w.id).length;
    h+='<div class="card task p1"><h3>Screening at your group meeting</h3><h2>The nurse comes '+(s.d===TODAY?"today":s.d===addD(TODAY,1)?"tomorrow":"on "+esc(dayName(s.d)+" "+fmtD(s.d)))+(tm(s.t)?" at "+tm(s.t):"")+"</h2><p>"+(mp?"Place: "+esc(mp.name)+". ":"")+n+" adult"+(n===1?"":"s")+" aged 35 or older in your households "+(n===1?"has":"have")+" no blood sugar test yet. Invite each one in person before the day."+(priN(ssInv(w.id))?" "+priN(ssInv(w.id))+" carry the label Priority: invite them first.":"")+'</p><div class="row"><button class="pri" data-mp="ssinv">See whom to invite</button></div></div>';}
  const ls=ssLast(w.id);if(ls&&diff(TODAY,ls.closed||ls.d)<=35&&!(s&&s.d>=TODAY)){const L0=ssTodo(w.id),left=L0.filter(ssPri).concat(L0.filter(p=>!ssPri(p))),pl=priN(left);
    h+='<div class="card task p'+(left.length?2:3)+'"><h3>Screening at your group meeting on '+fmtD(ls.d)+"</h3><p>"+(ls.sum?ls.sum.tested:0)+" tested. "+(left.length?left.length+" not yet tested: "+left.slice(0,12).map(p=>esc(p.name)).join(", ")+(left.length>12?" and others":"")+". "+(left.length>=SSCATCH?"The nurse will come again to your meeting next month. Ask each of them to come.":"Tell each of them that the nurse will test them when she is next with your group.")+(pl?" <b>Visit these "+pl+" first (Priority): "+left.filter(ssPri).map(p=>esc(p.name)).join(", ")+".</b>":""):"Everyone aged 35 or older in your households has now been tested.")+"</p></div>";}
  return h;}
function vSsInv(){const w=me(),s=ssPlan(w.id),mp=mpOf(w.id),inv=ssInv(w.id),nd=ssTodo(w.id).length-inv.length,co=new Set(conCohort(IX.lnH[w.id]||[]).map(p=>p.id));
  let h='<button class="link" data-mp="cancel">‹ Back</button><h1>Whom to invite</h1>';if(!s)return h+'<div class="note">No screening session is planned for your group.</div>';
  h+="<p class='muted'>The nurse comes to your group meeting "+esc(whenTxt(s.d,s.t))+(mp?", at "+esc(mp.name):"")+". "+inv.length+" to invite.</p>";
  h+=todo("Visit each household in the list before the day and invite each person yourself. People in your cohort are tested during the lesson. Ask the other neighbours to come for the last half hour of the meeting. Households with a person marked Priority come first in the list: visit them first.");
  h+=say("The nurse is coming to our group meeting "+esc(s.d===TODAY?"today":"on "+dayName(s.d)+" "+fmtD(s.d))+(tm(s.t)?" at "+tm(s.t):"")+(mp?", at "+esc(mp.name):"")+". She will test the blood sugar of every adult aged 35 or older, with a small prick of the finger. It is free and takes a few minutes. You do not need to fast: eat as normal. Will you come?");
  const by={};for(const p of inv)(by[p.hh]=by[p.hh]||[]).push(p);const hp=x=>by[x.id].some(ssPri)?0:1,hs=Object.keys(by).map(i=>IX.hh[i]).filter(Boolean).sort((a,b)=>hp(a)-hp(b)||String(a.no).localeCompare(String(b.no),undefined,{numeric:true}));
  h+='<div class="card">'+(hs.length?tbl(["Household","People to invite",""],hs.map(x=>"<tr><td><b>"+esc(x.head)+'</b> <span class="small muted">'+esc(x.no)+"</span>"+(x.cen&&x.cen.lm?'<div class="small muted">'+esc(x.cen.lm)+"</div>":"")+"</td><td>"+by[x.id].map(p=>esc(p.name)+" ("+p.age+")"+(co.has(p.id)?' <span class="chip info">cohort</span>':"")+priChip(p)).join("<br>")+'</td><td style="text-align:right"><button data-hh="'+x.id+'">Open</button></td></tr>')):"<p>Everyone aged 35 or older in your households has been tested.</p>")+(nd?"<p class='small muted'>"+nd+" "+(nd===1?"person who has":"people who have")+" declined home visits "+(nd===1?"is":"are")+" not in this list.</p>":"")+"</div>";
  return h;}
/* Trainer: the sessions in her Care Group, and the Leader Neighbors to phone */
function ssLntCard(w){const L=S.w.filter(x=>x.role==="ln"&&x.lnt===w.id),P=L.map(l=>ssPlan(l.id)).filter(s=>s&&s.d>=TODAY).sort((a,b)=>a.d<b.d?-1:1);if(!P.length)return"";
  let h='<h2 class="rep">Screening sessions in your Care Group</h2>';
  for(const s of P){if(ssSeen(s)||ssAck(s))continue;const o=IX.w[s.by],mp=mpOf(o.id),n=ssInv(o.id).length;
    h+='<div class="card task p1"><div class="row"><div class="grow"><h3>Phone a Leader Neighbor</h3><h2>'+esc(o.name)+"</h2><p class='small'>The nurse comes to her group meeting "+esc(whenTxt(s.d,s.t))+(mp?", at "+esc(mp.name):"")+". Her tablet has not connected since the session was planned"+(syncTxt(o)?" ("+esc(syncTxt(o))+")":"")+". Tell her the day and the time, and ask her to invite in person the "+n+" adult"+(n===1?"":"s")+' aged 35 or older in her households who have no blood sugar test yet'+(priN(ssInv(o.id))?", starting with the "+priN(ssInv(o.id))+" marked Priority":"")+'.</p></div><button class="pri" style="white-space:nowrap" data-mp="ssack" data-id="'+s.id+'">I have told her</button></div></div>';}
  const due=msgOn()?ssMsgs(w).length:0;
  h+='<div class="card">'+tbl(["Leader Neighbor and session","#To invite","Does she know?"],P.map(s=>{const o=IX.w[s.by],mp=mpOf(o.id);return "<tr><td><b>"+esc(o.name)+'</b><div class="small">'+esc(whenTxt(s.d,s.t))+" ("+inDays(s.d)+')</div><div class="small muted">'+(mp?esc(mp.name):"Meeting place not set")+"</div></td><td class='n'>"+ssInv(o.id).length+"</td><td>"+(ssSeen(s)?'<span class="chip good">Her tablet has it</span>':ssAck(s)?'<span class="chip good">You told her</span>':'<span class="chip warn">Phone her</span>')+"</td></tr>";}))+
    "<p class='small muted'>The nurse tests every adult aged 35 or older who has no blood sugar test, at the meeting of the person's own Neighbor Group. The Leader Neighbor invites each person face to face. "+(msgOn()?"From the day before a session, your Messages tab lists a reminder text for each invited person who agreed to messages."+(due?" <b>"+due+" to send now.</b>":""):"Reminder texts are listed on a Messages tab when the Administrator switches Messages on.")+"</p></div>";
  return h;}
/* reminder texts for the Trainer's Messages tab: from the day before the session until the day itself */
function ssMsgs(w){const out=[];if(!w||w.role!=="lnt")return out;
  for(const l of S.w.filter(x=>x.role==="ln"&&x.lnt===w.id)){const s=ssPlan(l.id);if(!s||(s.d!==TODAY&&s.d!==addD(TODAY,1)))continue;const mp=mpOf(l.id);
    for(const p of ssInv(l.id))if(msgGets(p)&&!msgSent(p,"sc",s.id))out.push({p,k:"sc",x:s.id,ss:s,place:mp?mp.name:"",ln:l.name,why:"Screening at the group meeting "+(s.d===TODAY?"today":"tomorrow")+(tm(s.t)?" at "+tm(s.t):"")});}
  return out;}
/* Reports: fingerstick screening by group, and test strips used */
function ssReport(ids){const L=[...ids].map(i=>IX.w[i]).filter(o=>o&&o.role==="ln");if(!L.length)return"";const r=me().role,byCg=r==="admin"||r==="prom"||r==="clinic";
  const row=(label,ls)=>{const el=ls.reduce((a,o)=>a+ssElig(o.id).length,0),un=ls.reduce((a,o)=>a+ssTodo(o.id).length,0),held=ls.reduce((a,o)=>a+ssOf(o.id).filter(s=>s.st==="done").length,0),p=pct(el-un,el);
    return "<tr><td>"+label+"</td><td class='n'>"+el+"</td><td class='n'>"+(el-un)+"</td><td class='n'><b"+(p!=null&&p<CFG.targets.tested?' style="color:var(--bad)"':"")+">"+(p==null?"":p+"%")+"</b></td><td class='n'>"+un+"</td><td class='n'>"+held+"</td></tr>";};
  const cgs=[...new Set(L.map(o=>o.cg))].sort((a,b)=>a-b),rows=(byCg&&cgs.length>1?cgs.map(c=>row("Care Group "+c,L.filter(o=>o.cg===c))):L.map(o=>row(esc(o.name),[o]))).concat(L.length>1?[row("<b>All</b>",L)]:[]);
  let o='<div class="card"><h3>Fingerstick screening at Neighbor Group meetings</h3>'+tbl([byCg&&cgs.length>1?"Care Group":"Neighbor Group","#Adults 35 or older with no diabetes diagnosis","#Tested by fingerstick","#%","#Not yet tested","#Sessions held"],rows)+"<p class='small muted'>Target: "+CFG.targets.tested+"% tested. A session is counted when the Promoter has closed it.</p>";
  {const E=L.flatMap(x=>ssElig(x.id)),P=E.filter(ssPri),Q=E.filter(p=>!ssPri(p)),t=ps=>ps.filter(p=>fingers(p).length).length;
    o+='<div class="tblwrap"><table>'+barHead+bar("Priority people tested by fingerstick",t(P),P.length,CFG.targets.tested,PRITXT)+bar("All others tested by fingerstick",t(Q),Q.length,CFG.targets.tested)+"</table></div>";}
  if(byCg&&(!UI.area||UI.area==="all")&&CFG.scr){const n=S.p.map(p=>fingers(p).length),first=n.filter(x=>x>0).length,again=n.reduce((a,x)=>a+Math.max(0,x-1),0);
    o+='<div class="tblwrap"><table>'+barHead+bar("Test strips used for a first test",first,CFG.scr.first,0,"Budget: one test for 95% of adults aged 35 or older")+bar("Test strips used for a repeat test",again,CFG.scr.again,0,"Budget for repeat tests")+"</table></div><p class='small muted'>One strip is counted for each fingerstick result on the register. Strips spoiled or used for control solution are not counted here.</p>";}
  return o+"</div>";}
/* example mode: a meeting place for every Care Group and for most Neighbor Groups; two Neighbor Groups not yet screened, with a session today and one tomorrow */
function exMeet(){if(S.lm.some(l=>l.mp||l.ss))return;const cen=hs=>({lat:hs.reduce((t,h)=>t+h.cen.gps.lat,0)/hs.length,lon:hs.reduce((t,h)=>t+h.cen.gps.lon,0)/hs.length});
  const near=(hs,c)=>hs.slice().sort((a,b)=>Math.hypot(a.cen.gps.lat-c.lat,a.cen.gps.lon-c.lon)-Math.hypot(b.cen.gps.lat-c.lat,b.cen.gps.lon-c.lon))[Math.floor(hs.length*.3)];
  const T=["15:00","16:00","16:30","17:00"],SPOT=["under the mango tree","in the yard","on the veranda","beside the borehole","in the shade by the gate"],m1=mStart(CUR+1),set=addD(CFG.start,-10);
  S.w.filter(w=>w.role==="lnt").forEach((t,i)=>{const hs=mpHh(t.id);if(!hs.length)return;const c=cen(hs);let d=addD(mStart(CUR),18);if(d<TODAY)d=addD(m1,4);
    S.lm.push({id:"mp_"+t.id,by:t.id,byName:t.name,role:"lnt",mp:"cg",name:"Care Group "+t.cg+" meeting site (example)",ty:MPTY,gps:{lat:+c.lat.toFixed(6),lon:+c.lon.toFixed(6),acc:6,t:0,src:"gps"},d:set,setBy:t.name,next:{d,t:"09:00"}});});
  const fresh=["l47","l48"];
  S.w.filter(w=>w.role==="ln").forEach((l,i)=>{if(["l5","l23","l40"].includes(l.id))return;const hs=mpHh(l.id);if(!hs.length)return;const h=near(hs,cen(hs)),k=fresh.indexOf(l.id);   // a house a little way from the middle of the group, so that the mark does not sit under the group's name
    S.lm.push({id:"mp_"+l.id,by:l.id,byName:l.name,role:"ln",mp:"ng",name:"House of "+h.head+", "+SPOT[i%SPOT.length]+" (example)",ty:MPTY,gps:{lat:h.cen.gps.lat,lon:h.cen.gps.lon,acc:Math.round(h.cen.gps.acc||6),t:0,src:"hh",hh:h.id},d:set,setBy:l.name,next:{d:k>=0?addD(TODAY,k):addD(m1,2+(i*5)%11),t:T[i%T.length]}});});
  // two Neighbor Groups that the Promoter has not yet screened: the fingerstick results of people with a normal result and no referral are taken out
  for(const id of fresh){const o=IX.w[id];if(!o)continue;
    for(const p of ssPeople(id))if(p.age>=35&&!p.dm.dx&&!p.dm.ruledOut&&fingers(p).length&&!labs(p).length&&!fingers(p).some(gluPos)&&!S.ref.some(r=>r.p===p.id&&/^glu/.test(r.code)))p.glu=p.glu.filter(g=>g.t!=="finger");
    const i=S.gm.findIndex(g=>g.ln===id&&g.m===CUR&&g.kind!=="cg");if(i>=0)S.gm.splice(i,1);   // their meeting of this month is the one the nurse comes to
    const t=IX.w[o.lnt],pr=t&&IX.w[t.prom],k=fresh.indexOf(id),mp=mpOf(id);
    S.lm.push({id:"ss_e"+k,by:id,byName:o.name,role:"ln",ss:1,d:addD(TODAY,k),t:mp&&mp.next?mp.next.t:"16:00",made:addD(TODAY,k?-2:-6),prom:pr?pr.id:"pr2",promName:pr?pr.name:"",st:"plan"});}}
if(typeof document!=="undefined"){
  document.addEventListener("change",e=>{const el=e.target,F=UI.F;if(el.id!=="mp_pick"||!F||UI.mode!=="mp")return;F.pick=el.value;const k=el.value.slice(0,2),id=el.value.slice(3);
    if(k==="hh"){const h=IX.hh[id];if(h&&h.cen&&h.cen.gps){F.gps={lat:h.cen.gps.lat,lon:h.cen.gps.lon,acc:Math.round(h.cen.gps.acc||0),t:Date.now(),src:"hh",hh:h.id};F.moved=true;if(!(F.name||"").trim())F.name="House of "+h.head;}}
    if(k==="lm"){const l=S.lm.find(x=>x.id===id);if(l&&l.gps){F.gps={lat:l.gps.lat,lon:l.gps.lon,acc:Math.round(l.gps.acc||0),t:Date.now(),src:"lm",lm:l.id};F.moved=true;if(!(F.name||"").trim())F.name=l.name;}}
    mpAgain();});
  document.addEventListener("click",e=>{const b=e.target.closest("[data-mp]");if(!b)return;const A=b.dataset.mp,id=b.dataset.id,F=UI.F;
    if(A==="set")return mpStart(id);
    if(A==="cancel"){const m=UI.mode;UI.F=null;UI.mode=null;if(m==="ss"||m==="ssnew"){UI.tab="screen";}return render();}
    if(A==="way"){if(!F||UI.mode!=="mp")return;F.way=b.dataset.v;F.msg="";mpAgain();if(F.way==="gps")mpLocate();return;}
    if(A==="gps")return mpLocate();
    if(A==="save")return mpSave();
    if(A==="show"){UI.mpFocus=id;UI.tab="cmap";UI.mode=null;UI.F=null;return render();}
    if(A==="scv"){UI.scv=b.dataset.v;UI.all=false;return render();}
    if(A==="ssnew")return ssStart(id,null);
    if(A==="ssedit"){const s=ssAll().find(x=>x.id===id);return s&&ssStart(s.by,s.id);}
    if(A==="sssave")return ssSave();
    if(A==="ssoff"){const s=ssAll().find(x=>x.id===id);if(!s||me().role!=="prom"||!confirm("Cancel the session of "+fmtD(s.d)+" for the Neighbor Group of "+IX.w[s.by].name+"?"))return;s.st="off";s.closed=TODAY;UI.note=["Session cancelled.",""];return render();}
    if(A==="ssopen"){UI.ss=id;UI.F=null;UI.mode="ss";return render();}
    if(A==="ssclose")return ssClose(id);
    if(A==="ssinv"){UI.F=null;UI.mode="ssinv";return render();}
    if(A==="ssack"){const s=ssAll().find(x=>x.id===id),w=me();if(!s||w.role!=="lnt")return;const aid="sa_"+s.id;let a=S.lm.find(x=>x.id===aid);
      if(a)Object.assign(a,{for:ssKey(s),d:TODAY,gone:0});else S.lm.push({id:aid,by:w.id,byName:w.name||"",role:"lnt",ack:s.id,for:ssKey(s),d:TODAY});
      UI.note=["Recorded: you have told "+IX.w[s.by].name+"."];UI.keep=true;return render();}});}

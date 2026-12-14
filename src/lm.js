/* ---------- landmarks added by the workers (build 0.43) ----------
   Many maps have few landmarks. A worker who stands at a clinic, a school or a meeting site taps Add a landmark, and the Register
   keeps the place with a name and a kind. Each landmark is a record (type "lm") that belongs to the worker who added it:
     who may add: Administrator, Survey supervisor and Enumerator anywhere; a Promoter, a Trainer or a Leader Neighbor
                  within LMNEAR metres of a household of her own area.
     who sees it: the worker who added it; those above (her Trainer, her Promoter; the Administrator, the Survey supervisor and the clinic see all);
                  and those below (everyone sees the Administrator's and the Survey supervisor's; a Promoter's reach her Trainers and their
                  Leader Neighbors; a Trainer's reach her Leader Neighbors, for example the Care Group meeting site).
     who removes: the worker who added it; a Trainer or Promoter also those of the workers under her; the Administrator any.
   A removed landmark is kept as a record marked gone, so that the removal reaches the other tablets. */
const LMNEAR=500,LMOTHER=17;
const lmLab=ty=>PLAB[ty]||"Other landmark",lmMark=ty=>PMARK[ty]||"L";
/* the workers above w, nearest first, and the workers below w */
function lmAbove(w){const o=[];if(!w)return o;if(w.role==="ln"&&w.lnt){o.push(w.lnt);const t=IX.w[w.lnt];if(t&&t.prom)o.push(t.prom);}if(w.role==="lnt"&&w.prom)o.push(w.prom);return o;}
function lmBelow(w){if(!w)return [];if(w.role==="lnt")return S.w.filter(x=>x.role==="ln"&&x.lnt===w.id).map(x=>x.id);
  if(w.role==="prom"){const ts=S.w.filter(x=>x.role==="lnt"&&x.prom===w.id).map(x=>x.id);return ts.concat(S.w.filter(x=>x.role==="ln"&&ts.includes(x.lnt)).map(x=>x.id));}return [];}
function lmSees(l){const w=me();if(!w||w.role==="tr")return false;if(l.by===w.id||["admin","sup","clinic"].includes(w.role))return true;
  if(l.role==="admin"||l.role==="sup")return true;return lmAbove(w).includes(l.by)||lmBelow(w).includes(l.by);}
function lmCanRemove(l){const w=me();return !!w&&(l.by===w.id||w.role==="admin"||lmBelow(w).includes(l.by));}
const lmCanAdd=()=>{const w=me();return !!w&&["admin","sup","enum","prom","lnt","ln"].includes(w.role);};
const lmList=()=>(S.lm||[]).filter(l=>!l.gone&&l.gps&&!l.mp&&lmSees(l));   // build 0.57: a meeting place (mp) has its own list and its own mark
function lmPts(M){return lmList().map(l=>[l.ty,l.name,Math.round((l.gps.lon-M.bbox[1])*1e5),Math.round((l.gps.lat-M.bbox[0])*1e5),l.id]);}
/* is this place inside the area the worker is responsible for? Returns "" or the reason why not. */
function lmArea(g){const w=me(),r=w.role;if(!["prom","lnt","ln"].includes(r))return "";
  const ids=new Set(r==="ln"?[w.id]:lmBelow(w).concat([w.id])),hs=S.hh.filter(h=>ids.has(h.ln)&&h.cen&&h.cen.gps);if(!hs.length)return "";
  let best=1e12;for(const h of hs){const p=bdM(h.cen.gps.lat,h.cen.gps.lon,g.lat,g.lon),d=Math.hypot(p[0],p[1]);if(d<best)best=d;}
  return best<=LMNEAR+(g.acc||0)?"":"This place is about "+Math.round(best/10)*10+" m from the nearest household "+(r==="ln"?"of yours":r==="lnt"?"of your Care Group":"of your Care Groups")+". A landmark is added by the person responsible for that area: "+(r==="ln"?"ask your Trainer.":"ask the Administrator.");}
function lmAgain(){if(UI.tab==="cmap"&&!UI.mode){const y=window.scrollY;render();window.scrollTo(0,y);}}
function lmLocate(){const F=UI.lm;if(!F)return;const again=()=>{if(UI.lm===F)lmAgain();};
  if(!navigator.geolocation){F.msg="This tablet cannot give a location, so a landmark cannot be added from it.";return again();}
  F.busy=true;F.msg="";again();
  navigator.geolocation.getCurrentPosition(p=>{F.busy=false;const g={lat:+p.coords.latitude.toFixed(6),lon:+p.coords.longitude.toFixed(6),acc:Math.round(p.coords.accuracy),t:Date.now()};if(!F.gps||g.acc<=F.gps.acc)F.gps=g;again();},
    e=>{F.busy=false;F.msg=e.code===1?"Location is switched off for this app. Allow it in the tablet's settings, then try again.":"No location found. Step outside, away from walls and roofs, and try again.";again();},
    {enableHighAccuracy:true,timeout:30000,maximumAge:0});}
function lmForm(){const F=UI.lm,g=F.gps,why=g?lmArea(g):"";
  let h='<div class="card" id="lmform"><h3>Add a landmark</h3>'+todo("Stand at the landmark: at its door or gate. The Register records where you are standing.");
  if(F.busy)h+='<div class="note">Finding your location… Stay where you are.</div>';
  else if(g)h+='<div class="note '+(why?"bad":g.acc>CZ.poor?"warn":"good")+'">'+(why?esc(why):"Location found, accurate to about "+g.acc+" m."+(g.acc>CZ.poor?" That is poor. Step away from walls and roofs and tap Try again.":""))+"</div>";
  if(F.msg)h+='<div class="note warn">'+esc(F.msg)+"</div>";
  h+='<p><label>Name of the landmark<br><input id="lm_name" maxlength="60" placeholder="For example: St. Mark\'s School" value="'+esc(F.name||"")+'" style="width:100%"></label></p>'+
    '<p><label>What kind of place is it?<br><select id="lm_ty"><option value="">Select here</option>'+PLAB.map((x,i)=>[x,i]).concat([["Other landmark",LMOTHER]]).map(o=>'<option value="'+o[1]+'"'+(F.ty===o[1]?" selected":"")+">"+esc(o[0])+"</option>").join("")+"</select></label></p>"+
    (F.need?'<div class="note warn">'+esc(F.need)+"</div>":"")+
    '<div class="row"><button class="pri" data-lm="save"'+(g&&!why&&!F.busy?"":" disabled")+'>Save the landmark</button><button data-lm="gps"'+(F.busy?" disabled":"")+">"+(g?"Try again":"Find my location")+'</button><button data-lm="cancel">Cancel</button></div></div>';
  return h;}
function lmCard(){const L=lmList(),can=lmCanAdd(),F=UI.lm;if(!can&&!L.length)return "";
  let h="";if(F)h+=lmForm();
  h+='<div class="card"><h3>Landmarks added by workers</h3>'+(L.length?'<table><tr><th>Landmark</th><th>Kind</th><th>Added by</th><th></th></tr>'+L.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(l=>"<tr><td><b>"+esc(l.name)+"</b></td><td>"+esc(lmLab(l.ty))+"</td><td>"+esc(l.byName||"")+'<div class="small muted">'+esc(l.d||"")+'</div></td><td style="white-space:nowrap;text-align:right"><button data-lm="show" data-id="'+l.id+'">Show</button>'+(lmCanRemove(l)?' <button data-lm="del" data-id="'+l.id+'">Remove</button>':"")+"</td></tr>").join("")+"</table>":'<p class="muted">None yet.</p>')+
    (can&&!F?'<div class="row"><button class="pri" data-lm="add">Add a landmark</button></div><p class="small muted">For a clinic, school, church, mosque, market, meeting site or other place that people know and that the map does not show. '+({admin:"You can add one anywhere.",sup:"You can add one anywhere.",enum:"You can add one anywhere you work.",prom:"You can add one in the area of your Care Groups.",lnt:"You can add one in your Care Group area.",ln:"You can add one near your own households."})[me().role]+" On the map it has an orange ring.</p>":"")+"</div>";
  return h;}
function lmStart(){UI.lm={gps:null,busy:false,msg:"",name:"",ty:null,need:""};if(UI.tab!=="cmap"||UI.mode){UI.tab="cmap";UI.mode=null;UI.F=null;render();}else lmAgain();lmLocate();setTimeout(()=>{const e=document.getElementById("lmform");if(e)e.scrollIntoView({block:"start"});},60);}
/* example mode: a few landmarks, so that the map shows how they look */
function exLm(){if(S.lm.length)return;const at=(ids,dx,dy)=>{const hs=S.hh.filter(h=>ids.includes(h.ln)&&h.cen&&h.cen.gps);if(!hs.length)return null;return {lat:+(hs.reduce((t,h)=>t+h.cen.gps.lat,0)/hs.length+dy).toFixed(6),lon:+(hs.reduce((t,h)=>t+h.cen.gps.lon,0)/hs.length+dx).toFixed(6),acc:6,t:0};};
  const W=id=>IX.w[id]||S.w.find(w=>w.id===id),lns=t=>S.w.filter(w=>w.role==="ln"&&w.lnt===t).map(w=>w.id);
  [null,["l1",["l1"],.0003,.0002,"Borehole by the lane (example)",12],["adm",lns("t2"),0,0,"Salvation Army clinic (example)",4],["adm",lns("t3"),.0003,-.0002,"Primary school (example)",3]]
    .forEach((x,i)=>{if(!x)return;const w=W(x[0]),g=w&&at(x[1],x[2],x[3]);if(g)S.lm.push({id:"lm_e"+i,by:w.id,byName:w.role==="admin"?"Administrator":w.name,role:w.role,name:x[4],ty:x[5],gps:g,d:TODAY});});}
if(typeof document!=="undefined"){
  document.addEventListener("input",e=>{const F=UI.lm;if(!F)return;if(e.target.id==="lm_name")F.name=e.target.value;if(e.target.id==="lm_ty")F.ty=e.target.value===""?null:+e.target.value;});
  document.addEventListener("click",e=>{const b=e.target.closest("[data-lm]");if(!b)return;const A=b.dataset.lm,F=UI.lm;
    if(A==="add"){if(lmCanAdd())lmStart();return;}
    if(A==="cancel"){UI.lm=null;return lmAgain();}
    if(A==="gps")return lmLocate();
    if(A==="save"){if(!F||!F.gps||!lmCanAdd()||lmArea(F.gps))return;const name=(F.name||"").replace(/\s+/g," ").trim();
      if(name.length<2||F.ty===null){F.need=name.length<2?"Type the name of the landmark.":"Choose what kind of place it is.";return lmAgain();}
      const w=me();S.lm.push({id:uid("lm"),by:w.id,byName:w.role==="admin"?"Administrator":w.name||"",role:w.role,name:name.slice(0,60),ty:F.ty,gps:F.gps,d:TODAY});
      UI.lm=null;UI.note=["The landmark "+name+" is on the map.","good"];return lmAgain();}
    if(A==="show"){const l=S.lm.find(x=>x.id===b.dataset.id),M=MAPS.cur,st=MV.cmap;if(!l||!M||!st)return;mapPrep(M);st.cx=(l.gps.lon-M.bbox[1])*1e5*M._kx;st.cy=(l.gps.lat-M.bbox[0])*1e5;st.k=Math.max(st.k,2.2);render();const cv=document.getElementById("cmap");if(cv)cv.scrollIntoView({block:"center"});return;}
    if(A==="del"){const l=S.lm.find(x=>x.id===b.dataset.id);if(!l||!lmCanRemove(l)||!confirm("Remove the landmark "+l.name+" from the map?"))return;l.gone=1;return lmAgain();}});}

/* Pulse surveys (build 0.44): one question with two to four answers, written by the Administrator in Settings.
   During the dates chosen, the Leader Neighbor asks it of each person in care (high blood pressure, diabetes, or another
   condition the visit follows) at a home visit, once for each person, right after the warning signs and the blood pressure.
   It is never shown when the visit finds an emergency: nothing slows a referral.
   OFF unless the Administrator turns on "Pulse surveys enabled". The questions travel with the other settings (CFG.pulse);
   the answer is kept on the visit as v.pz = {id, a}, where a is the number of the answer or "na" (not asked, or declined). */
CFG.pulse=CFG.pulse||{on:false,list:[]};
const PZNA="Not asked, or declined to answer";
const pzOn=()=>!!(CFG.pulse&&CFG.pulse.on);
const pzList=()=>(CFG.pulse&&CFG.pulse.list)||[];
const pzState=z=>z.from>TODAY?"wait":z.to<TODAY?"done":"run";
const pzNow=()=>pzOn()?pzList().filter(z=>pzState(z)==="run").sort((a,b)=>a.from<b.from?1:-1)[0]||null:null;
const pzPick=(p,z)=>!z.n||(kHash(p.id+"|"+z.id)%10000)/10000<(z.frac||0);
const pzAnswers=z=>S.v.filter(v=>v.pz&&v.pz.id===z.id);
const pzAsked=(p,z)=>S.v.some(v=>v.p===p.id&&v.pz&&v.pz.id===z.id);
/* The question for this visit, or null. */
function pzFor(F,st,p){if(F.kind==="prom"||F.self||!st.care)return null;   /* build 0.59: never in a Leader Neighbor's own check */const z=pzNow();return z&&pzPick(p,z)&&!pzAsked(p,z)?z:null;}
function pzCard(F,st,p,miss){const z=pzFor(F,st,p);if(!z)return "";const lab=t=>ptr(t)||t;
  return '<div class="card"><h3>A question from the project</h3><div class="q'+(miss(!F.pz)?" miss":"")+'"><label class="t">'+pT(z.q)+'</label><p class="small muted">Read the question and the answers aloud as they are written. Touch the answer the person gives. Do not suggest an answer.</p>'+
    seg("pz",z.opts.map((t,i)=>[String(i),lab(t)]).concat([["na",PZNA]]),F.pz)+"</div></div>";}

/* ---------- Settings (Administrator) ---------- */
function pzDraft(){if(!UI.PZ){const f=addD(TODAY,21);UI.PZ={q:"",o:["","","",""],from:f,to:addD(f,29),who:"all",n:"",err:""};}return UI.PZ;}
const pzElig=()=>S.p.filter(p=>alive(p)&&(p.htn.dx||p.dm.dx)).length;
function pzTablets(z){const L=S.w.filter(w=>w.role==="ln");return [L.filter(w=>w.sync&&String(w.sync)>=String(z.set)).length,L.length];}
function pzSettings(){const on=pzOn();
  let o="<div class='card'><h3>Pulse surveys</h3>"+'<div class="q"><label class="t">Pulse surveys enabled '+inf("Pulse surveys","A pulse survey is one question with two to four answers, which you write here. During the dates you choose, each Leader Neighbor asks it at the home visit of every person with high blood pressure or diabetes, once for each person. It comes after the warning signs and the blood pressure, and is left out when the visit finds an emergency.","Use it for a quick reading on one matter: whether the clinic had the medicine, how long people waited, whether the group lesson was useful.","On: this card shows the place to write a question, and the Reports page shows the answers. Off: no question is asked on any tablet and the results are hidden; the answers already given are kept.","Because the Leader Neighbor asks the question herself, answers about her own work tend to be favourable. For those, rely on the KPC survey.")+'</label><p class="small muted">One question with two to four answers, asked at home visits during the dates you choose.</p>'+
    '<div class="seg"><button data-pzon="1" class="'+(on?"on":"")+'">On</button><button data-pzon="0" class="'+(on?"":"on")+'">Off</button></div></div>';
  if(!on)return o+"</div>";
  const L=pzList().slice().sort((a,b)=>a.from<b.from?1:-1);
  for(const z of L){const s=pzState(z),A=pzAnswers(z),t=pzTablets(z);
    o+='<div class="note'+(s==="run"?" good":"")+'"><p><span class="chip '+(s==="run"?"good":s==="wait"?"warn":"")+'">'+(s==="run"?"Being asked until "+fmtD(z.to):s==="wait"?"Starts on "+fmtD(z.from)+", until "+fmtD(z.to):"Ended on "+fmtD(z.to))+"</span></p><p><b>"+esc(z.q)+"</b></p><p class='small'>"+z.opts.map(esc).join(" · ")+"</p>"+
      "<p class='small muted'>"+(z.n?"Asked of a sample of about "+z.n+" people.":"Asked of every person in care who is visited.")+" "+A.length+" answer"+(A.length===1?"":"s")+" received so far."+(s!=="done"?" "+t[0]+" of "+t[1]+" Leader Neighbors' tablets have connected since you sent it out, and so have the question.":"")+"</p>"+
      (s==="run"?'<div class="row"><button data-pzend="'+z.id+'">End it today</button></div>':s==="wait"?'<div class="row"><button data-pzdel="'+z.id+'">Remove it</button></div>':"")+"</div>";}
  const D=pzDraft(),soon=D.from&&D.from<addD(TODAY,14);
  o+="<h3 style='margin-top:14px'>A new question</h3>"+(D.err?'<div class="note bad">'+esc(D.err)+"</div>":"")+
    '<div class="q"><label class="t">The question, as the Leader Neighbor will read it aloud</label><input data-pzf="q" value="'+esc(D.q)+'" maxlength="200" placeholder="For example: The last time you went to the clinic for your medicine, did you get all of it?" style="width:100%"></div>'+
    '<div class="q"><label class="t">The answers (two to four)</label>'+[0,1,2,3].map(i=>'<input data-pzf="o'+i+'" value="'+esc(D.o[i])+'" maxlength="60" placeholder="Answer '+(i+1)+(i>1?" (optional)":"")+'" style="width:100%;margin-bottom:6px">').join("")+'<p class="small muted">The Register adds a last choice by itself: "'+PZNA+'".</p></div>'+
    '<div class="row"><label>First day <input type="date" data-pzf="from" value="'+esc(D.from)+'"></label><label>Last day <input type="date" data-pzf="to" value="'+esc(D.to)+'"></label>'+inf("First day and last day","The question is asked at home visits from the first day to the last day, both included. A month is usual, since each person in care is visited once a month.","A tablet shows the question only after it has connected and received it. Send the question out two to three weeks before the first day.")+"</div>"+
    '<p class="small '+(soon?"":"muted")+'" id="pzsoon">'+(soon?"<b>The first day is less than 14 days away.</b> ":"")+"The Leader Neighbors' tablets connect about twice a month, so send a question out two to three weeks before its first day. A tablet that has not connected since then does not show the question.</p>"+
    '<div class="q"><label class="t">Who is asked '+inf("Who is asked","<b>Every person in care who is visited:</b> each person with high blood pressure or diabetes who has a home visit during the dates is asked once. Best for most questions.","<b>A sample:</b> the Register chooses about the number of people you write, by chance, across all Leader Neighbors, and only they are asked. Use it to take less time in visits. About 100 answers is enough for a rough figure for the whole project; comparing Care Groups needs far more.")+'</label><div class="seg"><button data-pzwho="all" class="'+(D.who==="all"?"on":"")+'">Every person in care who is visited</button><button data-pzwho="n" class="'+(D.who==="n"?"on":"")+'">A sample</button></div>'+
      (D.who==="n"?'<div class="row"><label>About how many people? <input type="number" data-pzf="n" value="'+esc(D.n)+'" style="width:100px"></label><span class="small muted">'+pzElig()+" people have high blood pressure or diabetes on the register today. The Register chooses by chance, and the number answered will be lower, because not everyone is visited or at home.</span></div>":"")+"</div>"+
    '<div class="row"><button class="pri" data-pzadd="1">Send the question out</button></div><p class="small muted">Once a question has been sent out, its words and answers cannot be changed, so that every person hears the same question. One question is asked at a time.</p>';
  return o+"</div>";}
function pzAdd(){const D=pzDraft(),q=D.q.trim(),o=D.o.map(x=>x.trim()).filter(Boolean),n=Math.floor(+D.n||0),el=pzElig();
  D.err=!q?"Write the question.":o.length<2?"Write at least two answers.":new Set(o.map(x=>x.toLowerCase())).size<o.length?"Two answers are the same.":!D.from||!D.to?"Choose the first and the last day.":D.to<D.from?"The last day is before the first day.":D.to<TODAY?"The last day has already passed.":
    pzList().some(z=>!(z.to<D.from||z.from>D.to))?"Another question is asked during these dates. One question is asked at a time: choose dates after it ends, or end it first.":D.who==="n"&&n<1?"Write how many people to ask.":"";
  if(D.err)return;
  CFG.pulse.list=pzList().concat([{id:uid("pz"),q,opts:o,from:D.from,to:D.to,n:D.who==="n"?n:0,frac:D.who==="n"?Math.min(1,n/Math.max(1,el)):1,set:new Date().toISOString(),by:UI.who}]);UI.PZ=null;}
if(typeof document!=="undefined"){
  document.addEventListener("click",e=>{const el=e.target.closest("[data-pzon],[data-pzwho],[data-pzadd],[data-pzend],[data-pzdel]");if(!el||me().role!=="admin")return;const d=el.dataset;
    if("pzon" in d)CFG.pulse=Object.assign({list:[]},CFG.pulse,{on:d.pzon==="1"});
    else if("pzwho" in d)pzDraft().who=d.pzwho;
    else if("pzadd" in d)pzAdd();
    else if("pzend" in d){const z=pzList().find(x=>x.id===d.pzend);if(z&&confirm("End this question today? The Leader Neighbors stop asking it after their tablets next connect. The answers already given are kept."))CFG.pulse.list=pzList().map(x=>x.id===z.id?Object.assign({},x,{to:addD(TODAY,-1)<x.from?x.from:addD(TODAY,-1)}):x);}
    else if("pzdel" in d){if(confirm("Remove this question? It has not started yet."))CFG.pulse.list=pzList().filter(x=>x.id!==d.pzdel);}
    UI.keep=true;render();});
  document.addEventListener("input",e=>{const k=e.target.dataset&&e.target.dataset.pzf;if(!k)return;const D=pzDraft(),v=e.target.value;if(/^o\d$/.test(k))D.o[+k[1]]=v;else D[k]=v;});
  document.addEventListener("change",e=>{const k=e.target.dataset&&e.target.dataset.pzf;if(k==="from"||k==="to"){UI.keep=true;render();}});}

/* ---------- Reports ---------- */
function pzReport(ids){if(!pzOn())return "";const L=pzList().filter(z=>pzState(z)!=="wait").sort((a,b)=>a.from<b.from?1:-1);if(!L.length)return "";
  let o='<h2 class="rep">Pulse survey</h2>';
  for(const z of L){const V=pzAnswers(z).filter(v=>IX.hh[v.hh]&&ids.has(IX.hh[v.hh].ln)),A=V.filter(v=>v.pz.a!=="na"),na=V.length-A.length,cnt=i=>A.filter(v=>v.pz.a===i).length;
    o+='<div class="card"><h3>'+esc(z.q)+'</h3><p class="small muted">'+(pzState(z)==="run"?"Being asked from "+fmtD(z.from)+" to "+fmtD(z.to):"Asked from "+fmtD(z.from)+" to "+fmtD(z.to))+", at home visits to people in care"+(z.n?", a sample of about "+z.n:"")+".</p>";
    if(!V.length){o+='<p class="muted">No answer has arrived yet.</p></div>';continue;}
    o+='<div class="tblwrap"><table><tr><th>Answer</th><th class="n">Number</th><th class="n">Out of</th><th class="n">%</th><th></th><th class="n"></th></tr>'+z.opts.map((t,i)=>bar(t,cnt(i),A.length,0)).join("")+"</table></div>"+
      '<p class="small muted">'+A.length+" people answered."+(na?" "+na+" more were not asked, or declined to answer.":"")+(A.length<30?" With fewer than about 30 answers, a percentage can change a great deal with a few more answers.":"")+"</p>";
    const cgs=[...new Set(A.map(v=>(IX.w[IX.hh[v.hh].ln]||{}).cg).filter(x=>x!=null))].sort((a,b)=>a-b);
    if(cgs.length>1)o+=tbl(["Care Group"].concat(z.opts.map(t=>"#"+t),["#Answers"]),cgs.map(g=>{const G=A.filter(v=>(IX.w[IX.hh[v.hh].ln]||{}).cg===g);return "<tr><td>Care Group "+g+"</td>"+z.opts.map((t,i)=>"<td class='n'>"+(pct(G.filter(v=>v.pz.a===i).length,G.length)??0)+"%</td>").join("")+"<td class='n'>"+G.length+"</td></tr>";}));
    o+='<p class="small muted">The Leader Neighbor asks the question herself. Answers about her own work may be more favourable than what people think; the KPC survey gives an independent figure.</p></div>';}
  return o;}

/* ---------- example data: one question, asked during the current month ---------- */
function pzSeed(){const R=rng(1204),from=addD(CFG.start,Math.round(CUR*MLEN)),z={id:"pz1",q:"The last time you went to the clinic for your medicine, did you get all of it?",opts:["Yes, all of it","Some of it","None of it","I have not been since your last visit"],from,to:addD(from,29),n:0,frac:1,set:addD(from,-20)+"T09:00:00Z",by:"adm"};
  CFG.pulse={on:true,list:[z]};const seen=new Set();
  for(const v of S.v){if(v.kind!=="home"||v.d<z.from||v.d>z.to||seen.has(v.p))continue;const p=IX.p[v.p];if(!p||!(p.htn.dx||p.dm.dx))continue;seen.add(v.p);
    const r=R(),g=((IX.w[IX.hh[v.hh].ln]||{}).cg===2)?.12:0;v.pz={id:z.id,a:R()<.04?"na":r<.6-g?0:r<.82-g/2?1:r<.9?2:3};}}

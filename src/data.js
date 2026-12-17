"use strict";
/* CMD Register: home visit register and counselling for hypertension and diabetes.
   Ghana CBIO+ demonstration (The Salvation Army and IGHA). Example mode keeps everything on the device; live mode (live.js) stores records on the tablet and syncs them with Supabase. */
/* ---------- helpers ---------- */
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const TODAY=iso(new Date());
const dn=s=>Math.round(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))/864e5);
const addD=(s,n)=>{const d=new Date(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))+Math.round(n)*864e5);return d.toISOString().slice(0,10)};
const diff=(a,b)=>dn(a)-dn(b);
const pct=(n,d)=>d?Math.round(100*n/d):null;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const fmtD=s=>{if(!s)return"";const m=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];return +s.slice(8,10)+" "+m[+s.slice(5,7)-1]+" "+s.slice(0,4)};
let SEQ=0;var LIVE=false;   // live mode: records go to the server, so ids must not collide between tablets
const uid=p=>p+(LIVE?"_"+Date.now().toString(36)+Math.random().toString(36).slice(2,7):"")+(++SEQ);

/* ---------- settings ---------- */
const MLEN=30.4375;
const CFG={country:"Ghana",
  // The example programme is in its 8th month of home visits, in the second half of the month.
  start:addD(TODAY,-236),
  noRefer:30,
  declineWait:90,           // days: no new routine referral after a referral is closed as declined, unless the person is now willing (project decision, 23 Nov 2026)               // days: no new routine referral for a person seen at the facility this recently
  recheck:120,              // days: adults 35+ with a normal reading, and households with no patient (3 visits a year)
  // Blood pressure rules: section 4.4 of the demonstration narrative (version 7).
  bp:{hi:[140,90],prompt:[180,110],pregEmerg:[160,110],soon:[160,100]},
  soonDays:7,               // days: a first reading of 160/100 or more in a person never diagnosed is re-checked within this time (build 0.32; for clinical review)
  // Blood glucose, mmol/L and HbA1c %: WHO diagnostic values. For clinical review before field use.
  glu:{fast:7.0,rand:11.1,a1c:6.5,a1cGoal:7.0,fastGoal:7.0,
       emerg:18.0,     // fingerstick at or above this, with or without symptoms: same-day referral
       sick:11.1,      // at or above this WITH a danger sign (vomiting, belly pain, drowsy or confused, deep fast breathing): same-day referral (2024 ADA/EASD hyperglycaemic crises report: DKA possible from 11.1 mmol/L)
       low:3.9,        // below this: low blood sugar, give sugar now (ADA level 1: below 3.9 mmol/L, 70 mg/dL)
       vlow:3.0},      // below this: very low (ADA level 2): give sugar now and refer the same day   // fingerstick at or above this: same-day referral. Draft, from the 18 mmol/L level in WHO HEARTS-D (2020). For clinical review.
  waist:{M:94,F:80},        // cm; raised waist (IDF values used for sub-Saharan Africa). Draft.
  // African Diabetes Risk Score (Mayige 2014; derived in Tanzania, Senegal and Guinea): age, waist and hypertension.
  // Coefficients and cut-off as published for the South African Diabetes Prevention Programme. The cut-off needs a local check.
  adrs:{b0:-11.012,age:.045,waist:.048,htn:.649,cut:3.5},   // cut-off raised from the published 1.46 to keep each Leader Neighbor's cohort near 12 (project decision, 20 Nov 2026)
  targets:{screened:95,aware:70,linked:70,adherent:70,controlled:55,tested:95,dmLinked:70,active:50},
  // Fingerstick test strips in the Ghana demonstration budget: a first test for 95% of 1,365 adults aged 35 or older, and repeat tests (build 0.57)
  scr:{first:1297,again:233},
  // Modelled events averted. Relative risk per 10 mmHg lower systolic pressure: Ettehad et al., Lancet 2016;387:957-67.
  // Yearly rates without the fall in pressure are planning assumptions. Replace them with local figures.
  model:{rrCvd:.80,rrCvdLo:.77,rrCvdHi:.83,rrDeath:.87,rrDeathLo:.84,rrDeathHi:.91,cvdRate:1.5,deathRate:2.0},
  };
CFG.census=addD(CFG.start,-75);
/* Units for typing height, waist and weight: "metric" (cm, kg) or "us" (feet and inches, pounds). Records are always stored in cm and kg. */
CFG.units="metric";
const imp=()=>CFG.units==="us",inCm=x=>Math.round(x*2.54*10)/10,lbKg=x=>Math.round(x*0.45359237*10)/10;
const mIdx=d=>Math.floor(diff(d,CFG.start)/MLEN);            // 0 = first month of home visits
const mStart=m=>addD(CFG.start,m*MLEN);
let CUR=clamp(mIdx(TODAY),0,11);
/* Live mode: the administrator sets the date home visits started (Settings). */
function setStart(d){CFG.start=d;CFG.census=addD(d,-75);CUR=clamp(mIdx(TODAY),0,11);}

/* ---------- the 12 monthly group lessons ---------- */
const LESSONS=[
 ["Two quiet conditions and the Four Helpers","Say why a person who feels well still needs to be checked. Name the four daily actions that control both conditions. Choose the Helper to work on first.","Our group agreement; hand signs for the Four Helpers","f_helpers"],
 ["What is high blood pressure?","Explain that high blood pressure usually has no signs. Name the organs it harms.","Water sachet demonstration of pressure","n_bp"],
 ["What is diabetes?","Recognise the signs of high blood sugar. Have the blood-sugar test when the nurse comes to the group meeting. Show any sore on the foot to a health worker early.","Picture cards: signs of high sugar","d_signs"],
 ["Know your numbers","Know the two blood pressure numbers and the sugar number. Keep a record card. Know your own target.","Reading two numbers; making a record card","n_card"],
 ["Less salt, and hidden salt","Use no more than one level teaspoon of salt per person per day. Add salt at the end. Keep salt off the table. Limit seasoning cubes, koobi, momoni, tinned and packaged foods.","Measuring the household's daily salt","k_salt"],
 ["Less sugar, more water","Replace minerals, malt and sweetened drinks with water. Cut sugar in tea and porridge.","Spooning out the sugar in one bottle","k_drinks"],
 ["The healthy plate","Fill half the plate with vegetables. Serve smaller portions of kenkey, banku, fufu and rice. Eat two fruits a day and beans most days. Use about one tablespoon of oil per person per day.","Building a plate; planning a week of low-cost stews","k_plate"],
 ["Move more and keep a healthy weight","Walk briskly or do other activity for 30 minutes on at least five days a week. Sit less. Take small steps to lose weight if overweight.","Walking together; chair exercises","w_weight"],
 ["Alcohol, tobacco, stress and sleep","Drink less or no alcohol. Stop smoking. Use slow breathing. Keep a sleep routine. Share worries with someone trusted.","Counting the weekly cost; slow breathing practice","s_stress"],
 ["Medicine every day and every clinic visit","Take medicines every day, including when feeling well. Tie the dose to a daily routine. Keep every review visit. Keep NHIS active.","Making a personal medicine routine; packing the clinic bag","m_routine"],
 ["Low sugar, high sugar and emergencies","Treat low blood sugar at once with sugar. Never skip meals when on diabetes medicine. Recognise the signs of stroke and heart attack. Call 112 and go to hospital at once.","Low-sugar role play; stroke signs role play","e_plan"],
 ["Family support and staying on track","Have eyes, urine and feet checked as the health worker advises. Make a household plan. Eat the same healthy food together. Continue meeting as a group.","Check-up calendar; family pledge","f_family"]];

/* ---------- the Care Group flipcharts (build 0.36) ----------
   One page per lesson on the flipchart site. The Register links to them; it does not hold them.
   The lesson for the month is the programme month (1 to 12, then round again), unless the Trainer has chosen another for her Care Group this month. */
let FLIPBASE="../cbio-cmd-flipcharts/";   // build 0.63: relative, so each copy of the Register (tdavismph.github.io or impactglobalhealthalliance.github.io) opens the flipcharts on its own site
const FLIPS=["lesson-01-two-quiet-conditions","lesson-02-high-blood-pressure","lesson-03-diabetes","lesson-04-know-your-numbers","lesson-05-less-salt","lesson-06-less-sugar","lesson-07-healthy-plate","lesson-08-move-more","lesson-09-alcohol-tobacco-stress-sleep","lesson-10-medicine-every-day","lesson-11-emergencies","lesson-12-family-support"].map(f=>f+".html");
const FLIPINTRO=[["A","Your work as a Leader Neighbor","lesson-a-leader-neighbor-work.html"],["B","How to use the lessons and help people change","lesson-b-using-the-lessons.html"]];
const GM=()=>S.gm.filter(g=>!g.plan&&g.kind!=="cg");
/* Care Group meetings (build 0.37): the Trainer meets her Leader Neighbors twice a month and records who came.
   Kept with the group-meeting records: {kind:"cg", ln:<the Trainer>, m, d, who:[Leader Neighbor ids], of, refs:"y"|"n"}. */
const CGPER=2;                                            // Care Group meetings expected in a month
const CGM=()=>S.gm.filter(g=>g.kind==="cg");
const cgmOf=t=>CGM().filter(g=>g.ln===t).sort((a,b)=>a.d<b.d?1:-1);
function cgAtt(l){const M=CGM().filter(g=>g.ln===l.lnt&&(!l.since||g.d>=l.since));return[M.filter(g=>g.who.includes(l.id)).length,M.length];}
/* Neighbor Group meetings: did this person come? Only meetings whose record lists names count. */
function ngAtt(p){const h=IX.hh[p.hh],M=GM().filter(g=>g.ln===h.ln&&g.who&&(!p.reg||g.d>=p.reg));return[M.filter(g=>g.who.includes(p.name)).length,M.length];}
function missedLesson(p){if(!(inCare(p)||atRisk(p))||!conGrp(p)||isSelfP(p))return null;   // build 0.59: the Leader Neighbor is present at her own lesson
  const h=IX.hh[p.hh],g=GM().find(g=>g.ln===h.ln&&g.m===CUR);return g&&g.who&&!g.who.includes(p.name)?g:null;}                       // group meetings held (a record with plan:true is a Trainer's choice of lesson, not a meeting)
const lessonDefault=()=>((mIdx(TODAY)%12)+12)%12;
function lessonNow(lnId){const g=S.gm.filter(g=>g.plan&&g.ln===lnId&&g.m===CUR).pop();return g&&LESSONS[g.lesson]?g.lesson:lessonDefault();}

/* ---------- home-visit counselling pages ----------
   Each page: icon, title, the question the Leader Neighbor asks, the messages, and commitments to choose from.
   Draft text from the Care Group module outline. For clinical review and pre-testing before field use. */
const PAGES={
 m_forget:["pill","Medicine: \"I forget\"","What do you do at the same time every day, without fail?",["The medicine works only on the days you take it.","Tie it to something you do every day: brushing your teeth, the morning meal, evening prayers.","Keep the medicine where you will see it at that time.","Ask one person at home to remind you."],["Take my medicine with the morning meal every day","Keep my medicine beside my toothbrush","A family member reminds me each day"]],
 m_well:["heart","Medicine: \"I feel well\"","How do you feel on the days you take the medicine, and on the days you do not?",["High blood pressure and diabetes are quiet. Most people feel no sign while the harm goes on.","You feel well because the medicine is working.","When the medicine stops, the pressure or the sugar rises again within days.","Only the health worker decides to change or stop a medicine."],["Take my medicine every day, also when I feel well","Go back to the facility this week to restart my medicine"]],
 m_side:["clinic","Medicine: it makes me feel unwell","What do you feel after you take the medicine?",["Some medicines cause problems such as swollen feet, a cough, dizziness or passing urine often.","Do not stop the medicine on your own, and do not skip it on travel or prayer days. Ask the health worker which time of day is best to take it.","Tell the health worker what you feel. There are other medicines that can be tried.","Some people worry that the medicine affects married life. Speak to the health worker in private: not every medicine does this, and another can be tried.","I will write a referral so that they know why you are coming."],["Go to the facility this week and say what I feel","Keep taking the medicine until I am seen"]],
 m_out:["card","Medicine: I could not pay for it","What were you asked to pay for, and how much?",["With an active NHIS card, medicines for BP and sugar are covered at the facility.","If the NHIS card has expired, renew it now. I can show you how.","If you were asked to pay for a medicine, tell me which one. I will tell the Promoter.","Do not take the medicine on some days only, to make it last. Go back to the facility and explain.","Put a little money aside each week for transport."],["Renew my NHIS card this week","Tell the health worker that I cannot pay for this medicine","Save for transport every week"]],
 m_stock:["card","Medicine: the facility did not have it","Which medicine was missing, and when did you last try to collect it?",["This is not your doing. I will report it to the Promoter, who will check with the facility.","I will bring you the answer as soon as I have it.","Keep taking the medicines that you do have, every day.","Do not use herbs or another person's medicine in its place.","If a warning sign appears, go to the facility at once."],["Collect my medicine as soon as I hear that it has arrived","Keep taking my other medicines every day"]],
 m_many:["pill","Many medicines","Tell me about each medicine. Which one is hardest to keep up with?",["Each medicine does a different job. Do not leave one out on your own.","Take all your medicines to the facility and ask the health worker to go through them with you.","Ask whether some can be taken together at one time of day, or as one combined tablet. The health worker decides.","I will write a referral so that they know why you are coming."],["Take all my medicines to the facility this week and ask about each one","Take every medicine as written until I am seen"]],
 m_read:["pill","Knowing which medicine, and when","Who at home can help you with your medicines?",["Ask the health worker or the pharmacist to mark each pack: a sun for the morning, a moon for the evening.","Keep the morning medicines and the evening medicines in two separate places.","Choose one person at home who knows the medicines and checks them with you.","Take all your medicines to every clinic visit, and ask to be shown again."],["Ask for my packs to be marked at my next clinic visit","A family member checks my medicines with me each day"]],
 m_herbs:["leaf","Medicine, herbs and prayer","Besides the medicine from the health facility, what else do you take or do for your BP or sugar?",["Prayer gives strength. Pray, and also take the medicine.","Herbs do not replace the medicine. Some herbs harm the kidneys or change how the medicine works.","Tell the health worker about every herb or mixture you take.","Keep taking the prescribed medicine every day."],["Take my prescribed medicine every day, and keep praying","Tell the health worker about the herbs I use"]],
 m_other:["pill","Medicine: another reason","What makes it hard to take the medicine every day?",["The medicine protects the heart, the brain, the kidneys and the eyes.","Whatever the difficulty, the health worker can help to find a way.","Do not stop on your own. Go back to the facility and explain."],["Go back to the facility this week","Take my medicine every day"]],
 m_routine:["pill","My medicine routine","Show me where you keep your medicine, and tell me when you take it.",["Take the medicine at the same time every day.","Take it also when you feel well, when you fast, and when you travel.","Go for more medicine one week before it finishes.","Food, movement and medicine work together. Keep up the healthy habits while you take the medicine.","Carry your medicines and your record card to every clinic visit, and know the date of your next review."],["Take my medicine at the same time every day","Collect my medicine before it finishes","Put my next review date where the family can see it"]],
 c_review:["calendar","A missed clinic review","What stood in the way of going for your review?",["The review visit is where the health worker checks whether the medicine is working.","Go even when you feel well, and even when medicine remains.","Someone from the corps can go with you if you wish.","Let us choose the day now."],["Go for my review on the day we chose","Go with a companion"]],
 c_between:["cuff","Checking between clinic visits","Where do you have your BP or sugar checked between clinic visits, and what do you do with the result?",["I will check your blood pressure at every visit and write it on your card.","Show the card to the health worker at each review.","If I find a high reading, I will refer you. Please go."],["Keep my record card and take it to every review"]],
 r_raised:["cuff","A raised reading today","Has anyone told you before that your blood pressure was high?",["Your reading is raised today. One reading does not show that you have a condition.","Pressure goes up with worry, pain, coffee or a rushed day.","I will check again at my next visit, within one month.","If it is raised again, I will refer you to the facility to be sure."],["Be at home for the re-check","Rest for five minutes before the next check"]],
 r_raised7:["cuff","A high reading today","Has anyone told you before that your blood pressure was high?",["Your reading is high today. One reading does not show that you have a condition, but this one needs a second check soon.","I will come back within 7 days to check again.","If it is raised again, I will refer you to the facility.","If you get a severe headache, chest pain, weakness on one side or trouble speaking before then, go to the facility at once."],["Be at home for the re-check within 7 days","Go to the facility at once if a warning sign appears"]],
 n_bp:["cuff","What high blood pressure does","Why does a person who feels well still need a check?",["High blood pressure usually has no signs.","Over years it harms the brain, the heart, the kidneys and the eyes.","The only way to know is to measure.","Every adult aged 35 or older in this house should be checked."],["Every adult in this house has a check this year"]],
 n_card:["card","Know your numbers","May we look at your record card together?",["Blood pressure has two numbers. For most adults the aim is below 140 over 90.","Your health worker may give you your own target.","Write each reading on the card with the date.","A person with diabetes also has a sugar number. Ask the health worker for yours."],["Keep my record card in one place","Ask the health worker for my target"]],
 d_signs:["drop","Signs of high blood sugar","Have you noticed great thirst, passing urine often, tiredness, or a sore that is slow to heal?",["Many people with diabetes have no signs for years.","Signs include great thirst, passing urine often, tiredness, blurred sight, and sores that heal slowly.","A small blood test from the finger shows the sugar level.","Every adult aged 35 or older should have the test when the nurse comes to the group meeting."],["Have the blood-sugar test when the nurse comes to the group meeting"]],
 d_test:["drop","Not yet tested for sugar","Have you ever had your blood sugar tested?",["The nurse does a finger test when she comes to our group meeting.","It takes a few minutes.","Every adult aged 35 or older should have it.","I will tell you the day she comes."],["Come to the group meeting on the day the nurse comes"]],
 d_feet:["foot","Foot check","May we look at your feet together?",["Diabetes can take away feeling in the feet, so a sore may not hurt.","Check and wash your feet every day, and dry between the toes.","Never walk barefoot. Check inside your shoes before you put them on.","Show any sore, blister or dark spot to a health worker the same day."],["Check my feet every evening","Never walk barefoot","A family member checks the soles of my feet each week"]],
 d_low:["drop","When blood sugar is too low","When you felt shaky or sweaty, what did you do?",["Diabetes medicine can take the sugar too low, most often after a missed meal.","Signs: shaking, sweating, hunger, confusion.","Take sugar at once: about three teaspoons of sugar in water, or a sweet drink. Then eat a meal.","Never skip meals when you take diabetes medicine. Tell the health worker that it happened."],["Never skip a meal","Keep sugar or a sweet drink within reach","Tell the health worker at my next visit"]],
 k_salt:["salt","Kitchen: hidden salt","Which seasonings and salted foods went into yesterday's main meal?",["Most of our salt goes in during cooking: salt, seasoning cubes, koobi, momoni, tinned fish and tomato paste.","Use one cube where you used two, and half the salt. Flavour with onion, ginger, garlic, pepper and herbs.","One level teaspoon of salt per person per day is enough, from all sources.","Keep salt off the table. A low-sodium salt is not safe for everyone: ask the health worker before you use one."],["Use half the seasoning cubes in our stew","Keep salt off the table","Cook with onion, ginger and garlic for flavour"]],
 k_drinks:["bottle","Drinks","What did you drink yesterday?",["One bottle of minerals or malt holds many spoons of sugar.","Sweet drinks raise the sugar in the blood and add weight.","Water is the best drink. Keep drinking water within reach.","Cut the sugar in tea and porridge by half, then by half again."],["Replace one sweet drink a day with water","Take tea and porridge with half the sugar"]],
 k_plate:["plate","Yesterday's plate, and oil","What was on your plate at yesterday's main meal, and how was it cooked?",["Eat fruit every day: an orange, a banana, or a slice of pawpaw or mango.","Fill half the plate with vegetables, and eat beans often.","Take a smaller portion of kenkey, banku, fufu or rice: about the size of your fist.","Use about one tablespoon of oil per person per day. Boil, grill or steam more often than you fry. Skim oil from soup."],["Eat a fruit every day","Half of my plate is vegetables at the main meal","Serve a fist-sized portion of banku, kenkey or rice","Skim the oil from our soup"]],
 w_weight:["scale","Weight and waist","Would you like to work on your weight?",["A large waist raises the risk of both conditions.","Small steps work: smaller portions, fewer sweet drinks, a walk every day.","Avoid slimming teas and crash diets.","We can measure again in three months."],["Walk for 30 minutes on five days a week","Take a smaller portion at the evening meal"]],
 a_move:["walk","Move more every day","On how many days last week did you walk briskly or work your body for 30 minutes?",["Thirty minutes of brisk walking on at least five days a week lowers pressure and sugar.","It can be three walks of ten minutes.","Sit less: stand up and move every hour.","Walk with a neighbour or a family member."],["Walk for 30 minutes on five days a week","Walk with a neighbour"]],
 t_tobacco:["nosmoke","Alcohol and tobacco","Does anyone in this house smoke, or drink alcohol on most days?",["Smoking damages the blood vessels and greatly raises the risk of stroke and heart attack.","Smoke also harms the family. Keep smoke away from the house.","Less alcohol means lower pressure. Have days with none.","The money saved in one week can buy vegetables for the house."],["Have alcohol-free days each week","Keep all smoke out of the house","Ask the health worker for help to stop smoking"]],
 s_stress:["moon","Stress and sleep","How have you been sleeping, and what has been on your mind?",["Worry and poor sleep raise the pressure and make it harder to care for yourself.","Slow breathing helps: breathe in for four counts and out for six, for five minutes.","Keep the same time for sleep each night.","Share your worries with someone you trust."],["Do slow breathing for five minutes each evening","Go to bed at the same time each night"]],
 e_plan:["phone","Household emergency plan","If someone in this house suddenly could not speak or lift an arm, what would you do?",["Signs of stroke: a drooping face, a weak arm or leg on one side, trouble speaking, sudden confusion.","Sometimes these signs go away after a few minutes. That is a warning: a full stroke may follow. Go to hospital the same day, even if the person feels well again.","Signs of heart attack: heavy chest pain, breathlessness, sweating.","Call 112 and go to hospital at once. Do not wait, and do not give herbs first.","Decide now: who calls, which hospital, how to get there, and where the NHIS cards are kept."],["Make our household emergency plan today","Keep NHIS cards and transport money in one known place"]],
 e_plan_s:["phone","Household emergency plan: for stroke and heart attack survivors","If someone in this house suddenly could not speak or lift an arm, what would you do?",["Having had one stroke or heart attack is the strongest warning of another.","Ask family members to join this part of the visit.","Signs of stroke: a drooping face, a weak arm or leg on one side, trouble speaking, sudden confusion.","Sometimes these signs go away after a few minutes. That is a warning: a full stroke may follow. Go to hospital the same day, even if the person feels well again.","Signs of heart attack: heavy chest pain, breathlessness, sweating.","Call 112 and go to hospital at once. Do not wait, and do not give herbs first.","Decide now: who calls, which hospital, how to get there, and where the NHIS cards are kept."],["Make our household emergency plan today","Keep NHIS cards and transport money in one known place"]],
 f_helpers:["hands","The Four Helpers","Which of the Four Helpers is hardest for you?",["Check your numbers.","Eat well and move more.","Take your medicine every day.","Help each other at home."],["Work on one Helper this month","A family member helps me with it"]],
 f_family:["family","Family support","What will each person here do to help?",["The whole household eats the same healthy food.","Family members remind and encourage. They do not scold.","Go to the clinic together when you can.","With the Four Helpers, a person with these conditions can live long and well."],["Each family member names one way to help","We eat the same healthy food together"]]};
const PREV_TOPICS=["k_salt","k_plate","k_drinks","t_tobacco"];   // screening visits: one topic not yet covered. "Move more" (a_move) joins the list only for a person who reports fewer than 3 active days (Ghana STEPS 2023: 9.9% of adults fall short of the WHO activity level)
const prevTopics=inactive=>inactive?PREV_TOPICS.concat("a_move"):PREV_TOPICS;
const WARN=["Severe headache","Chest pain","Breathlessness","Sudden change in sight","Weakness or numbness on one side","Drooping face","Trouble speaking","Confusion"];
/* Reasons offered in the visit (build 0.32). A short list for the common reasons; anything else is written in the box (v.whyTxt). */
const WHY={forget:["I forget","m_forget"],well:["I feel well, or my reading was normal","m_well"],side:["It makes me feel unwell","m_side"],pay:["I could not pay for it","m_out"],stock:["The facility or pharmacy did not have it","m_stock"],many:["Too many medicines, or not sure when to take each","m_many"],herbs:["I use herbs or prayer instead","m_herbs"],other:["Another reason (write it below)","m_other"]};
const WHY_OLD={out:"It ran out, or the cost"};   // offered up to build 0.31.6; kept so that earlier records still read correctly
const whyLbl=k=>WHY[k]?WHY[k][0].replace(" (write it below)",""):WHY_OLD[k]||k;
/* Medicine reported out of stock (build 0.32). The report rides on the visit record: v.stk={meds:[...],fu:[{d,by,st,date,note,told}]}.
   The Promoter checks with the facility and adds an entry; the Leader Neighbor passes the answer on and marks it as told. */
const STKST={in:"In stock now",date:"Expected by a date",clin:"Not expected: the clinician has been asked what the person should do",has:"The person already has the medicine"};
const stkLast=v=>v.stk&&v.stk.fu&&v.stk.fu.length?v.stk.fu[v.stk.fu.length-1]:null;
function stkClosed(v){const f=stkLast(v);if(f&&(f.st==="has"||(f.st==="in"&&f.told)))return true;return S.v.some(x=>x.p===v.p&&x.d>v.d&&x.medHome&&x.med==="y");}
const stkOpen=()=>S.v.filter(v=>v.stk&&IX.p[v.p]&&alive(IX.p[v.p])&&!stkClosed(v));
const stkForProm=v=>{const f=stkLast(v);return !f||f.st==="clin"||(f.st==="date"&&f.date<=TODAY);};   // the Promoter has something to do
const stkToTell=v=>{const f=stkLast(v);return !!f&&f.st!=="has"&&!f.told;};                               // the Leader Neighbor has an answer to pass on
/* How soon a report that a medicine is out of stock must reach the Promoter (build 0.38; for clinical review).
   Insulin: today, since going without it can become dangerous within a day or two. A stroke or heart attack survivor: 2 days. Other medicines: 3 days. */
const stkDays=(p,v)=>(v&&v.stk&&v.stk.meds||[]).concat(allMeds(p)).some(m=>/insulin/i.test(m))?0:isSurv(p)?2:3;
const stkFirst=p=>isSurv(p)||allMeds(p).some(m=>/insulin/i.test(m));                                     // survivors and people on insulin come first
function stkMsg(v){const f=stkLast(v),p=IX.p[v.p],m=(v.stk.meds||[]).join(", ")||"the medicine";if(!f)return"";
  return "Tell "+p.name+": "+(f.st==="in"?m+" is at the facility now. Please collect it.":f.st==="date"?m+" is expected at the facility by "+fmtD(f.date)+".":"the facility does not expect "+m+" soon. The clinician has been asked what to do. Go to the facility if you have none left.")+(f.note?" Note from the Promoter: "+f.note:"");}
const MEDS=["Calcium-channel blocker (for example amlodipine)","ACE inhibitor or ARB (for example lisinopril, losartan)","Thiazide-type diuretic","Beta-blocker","Metformin","Sulfonylurea (for example glibenclamide, gliclazide)","Insulin","Statin","Aspirin","Other"];
const EVENTS=["Stroke","Heart attack","Hospital admission for BP or sugar","Foot ulcer","Amputation"];
const CAUSES=["Stroke","Heart attack or sudden collapse","Heart failure","Kidney failure","Diabetes complication","Other illness","Injury","Not known"];

/* ---------- data ---------- */
const S={w:[],hh:[],p:[],v:[],ref:[],gm:[],q:[],ev:[],hv:[],k:[],ks:[],lm:[]};   // k, ks: KPC survey interviews and sampled households (kpc.js)   // hv: confidential ART support records (HIV module)
const IX={};
function index(){IX.w=Object.fromEntries(S.w.map(x=>[x.id,x]));IX.hh=Object.fromEntries(S.hh.map(x=>[x.id,x]));IX.p=Object.fromEntries(S.p.map(x=>[x.id,x]));
  IX.hv=Object.fromEntries(S.hv.filter(x=>!x.hidden).map(x=>[x.p,x]));
  IX.hhP={};for(const p of S.p)(IX.hhP[p.hh]=IX.hhP[p.hh]||[]).push(p);IX.lnH={};for(const h of S.hh)(IX.lnH[h.ln]=IX.lnH[h.ln]||[]).push(h);}

/* ---------- status rules ---------- */
const elev=r=>r&&(r.s>=CFG.bp.hi[0]||r.di>=CFG.bp.hi[1]);   // r.di is the lower reading (r.d is the date: fixed in build 0.32)
const lastBP=p=>p.bp[p.bp.length-1];
const elevDays=p=>new Set(p.bp.filter(elev).map(r=>r.d)).size;
const alive=p=>!p.death&&!p.out;
const isPatient=p=>p.htn.dx||p.dm.dx;
/* Stroke and heart attack survivors (secondary prevention). p.cvd={st,mi,d}: st and mi are true, false, or absent when not yet asked.
   Set by the two history questions in the visit, or by recording a Stroke or Heart attack event. A survivor is followed like a patient. */
const isSurv=p=>!!(p.cvd&&(p.cvd.st||p.cvd.mi));
const survTxt=p=>p.cvd&&p.cvd.st&&p.cvd.mi?"Stroke and heart attack survivor":p.cvd&&p.cvd.st?"Stroke survivor":"Heart attack survivor";
const inCare=p=>isPatient(p)||isSurv(p)||onTB(p)||artLn(p);   // onTB and artLn: optional modules (modules.js)
const SURVMED=["Statin","Aspirin"];
const PIMG={e_plan_s:"e_plan",m_read:"m_many",r_raised7:"r_raised"};
/* Pages whose picture is the one shown in the group lesson (build 0.36): page -> flipchart picture number. Drafts: not yet pre-tested or clinically reviewed. */
const PGROUP={m_routine:"10.1A",m_forget:"10.2B",m_well:"10.2A",m_side:"10.2C",m_out:"10.3C",c_review:"10.3A",d_feet:"12.2C",d_low:"11.2B",k_salt:"5.3A",k_drinks:"6.2A",k_plate:"7.2A",w_weight:"8.3A",a_move:"8.2A",t_tobacco:"9.2A",s_stress:"9.3A",e_plan:"11.3A",e_plan_s:"11.3A",f_family:"12.3B"};   // pages that share another page's picture
const fingers=p=>p.glu.filter(g=>g.t==="finger");
const labs=p=>p.glu.filter(g=>g.t!=="finger");
const gluPos=g=>g.t==="a1c"?g.v>=CFG.glu.a1c:g.t==="finger"&&!g.fast?g.v>=CFG.glu.rand:g.v>=CFG.glu.fast;
const screenPos=p=>!p.dm.dx&&!p.dm.ruledOut&&fingers(p).some(gluPos);
function riskScore(p){if(!p.waist)return null;const A=CFG.adrs,h=p.htn.dx||elev(lastBP(p))?1:0;return 100/(1+Math.exp(-(A.b0+A.age*p.age+A.waist*p.waist+A.htn*h)));}
const riskHigh=p=>{const r=riskScore(p);return r!=null&&r>CFG.adrs.cut;};
/* "i" button: touch it to read about the African Diabetes Risk Score. With a person, it also shows that person's own figures. */
/* A small round "i" that opens an explanation in place. Used in Settings wherever a switch, slider or number is not clear from its name. */
const inf=(title,...ps)=>'<details class="inf"><summary aria-label="About: '+esc(title)+'" title="What is this?">i</summary><div class="infbox"><h4>'+esc(title)+"</h4>"+ps.map(x=>"<p>"+x+"</p>").join("")+"</div></details>";
function adrsInfo(p){const A=CFG.adrs,w=x=>imp()?(x/2.54).toFixed(1)+" inches":Math.round(x)+" cm",sc=(age,wa,h)=>100/(1+Math.exp(-(A.b0+A.age*age+A.waist*wa+A.htn*h)));let own="";
  if(p&&p.waist){const h=p.htn.dx||elev(lastBP(p));own="<p><b>"+esc(p.name)+" scores "+riskScore(p).toFixed(1)+".</b> Age "+p.age+", waist "+w(p.waist)+", high blood pressure: "+(h?"yes":"no")+".</p>";}
  return '<details class="inf"><summary aria-label="About the African Diabetes Risk Score" title="About this score">i</summary><div class="infbox"><h4>African Diabetes Risk Score</h4>'+own+
    "<p>A way to estimate, without a blood test, how likely it is that an adult has diabetes and does not know it.</p>"+
    "<p>It uses three things: age, waist measurement, and whether the person has high blood pressure (told by a health worker, or a raised reading). Being older, having a larger waist and having high blood pressure each raise the score.</p>"+
    "<p>The score runs from 0 to 100. A person aged 50 with a waist of "+w(95)+" and no high blood pressure scores about "+sc(50,95,0).toFixed(1)+". A person aged 65 with a waist of "+w(110)+" and high blood pressure scores about "+sc(65,110,1).toFixed(1)+".</p>"+
    "<p>In this project a score above "+A.cut+" counts as raised. A raised score is not a diagnosis. An adult aged 35 or older with a raised score is visited every month, and the blood sugar test shows whether the person has diabetes.</p>"+
    "<p class='small muted'>The score was developed from surveys in Tanzania, Senegal and Guinea (Mayige, 2014) and is used in South Africa. It has not yet been checked in Ghana.</p></div></details>";}
function raisedOnce(p){const l=lastBP(p);return !p.htn.dx&&!p.htn.ruledOut&&elev(l);}
const soonDue=p=>{const l=lastBP(p);return raisedOnce(p)&&elevDays(p)<2&&(l.s>=CFG.bp.soon[0]||l.di>=CFG.bp.soon[1])?addD(l.d,CFG.soonDays):null;};
/* Build 0.64: who re-checks a raised reading of a person never diagnosed (working rule of 17 Dec 2026, for clinical review in Ghana).
   CFG.bp.soon (160/100) or more: the Promoter, straight after the census or within CFG.soonDays days of a home visit.
   Raised but below that: the Leader Neighbor, at her next home visit (for a census reading, her first visit). */
const promBand=p=>{const l=lastBP(p);return !!l&&(l.s>=CFG.bp.soon[0]||l.di>=CFG.bp.soon[1]);};
const atRisk=p=>alive(p)&&!isPatient(p)&&(raisedOnce(p)||screenPos(p)||(p.age>=35&&riskHigh(p)));
/* Build 0.48: every pregnant woman is followed each month, and for six weeks after the pregnancy ends, whatever her age and her last reading.
   High blood pressure in pregnancy can appear within weeks and is a leading cause of death of mothers. p.pregD: when the pregnancy was first recorded; p.pregEnd: when a visit first recorded that it had ended. */
const PREGPOST=42;
const pregPost=p=>!p.preg&&!!p.pregEnd&&diff(TODAY,p.pregEnd)<=PREGPOST,pregTrack=p=>p.sex==="F"&&(!!p.preg||pregPost(p));
const hhMonthly=h=>(IX.hhP[h.id]||[]).some(p=>alive(p)&&conVis(p)&&(inCare(p)||atRisk(p)||pregTrack(p)));
function htnLabel(p){if(p.htn.dx)return p.htn.rx?["On BP treatment","info"]:["BP diagnosed, not on treatment","bad"];
  if(p.htn.ruledOut&&!elev(lastBP(p)))return["BP normal at clinic","good"];
  if(!p.bp.length)return p.age>=35?["BP not checked","warn"]:null;
  if(elev(lastBP(p)))return elevDays(p)>=2?["BP raised twice: refer","bad"]:["BP raised once: re-check","warn"];return["BP normal","good"];}
function dmLabel(p){if(p.dm.dx)return p.dm.rx?["On diabetes treatment","info"]:["Diabetes diagnosed, not on treatment","bad"];
  if(screenPos(p))return["Sugar screen raised: needs clinic test","bad"];if(fingers(p).length||labs(p).length)return["Sugar normal","good"];return p.age>=35?["Sugar not tested","warn"]:null;}
/* Date the person was last seen at the facility, if within CFG.noRefer days before `on`. */
function seenRecently(p,on){on=on||TODAY;const ds=S.ref.filter(r=>r.p===p.id&&r.seen&&rOn(r)).map(r=>r.seen).concat((p.bp||[]).filter(r=>r.src==="clinic").map(r=>r.d),(p.glu||[]).filter(g=>g.by==="cl").map(g=>g.d)).filter(d=>d<=on&&diff(on,d)<=CFG.noRefer).sort();return ds.pop()||null;}
/* Referral follow-up. A referral stays open until the clinic records the person as seen (r.seen),
   or a Trainer or Promoter closes it (r.closed={d,by,how,note}). r.fu is the history of follow-up entries. */
const FUST={not:"Not yet gone",went:"Went, but the clinic has not recorded it",other:"Went to another facility",wont:"Will not go"};
const FUWHY={cost:"Cost of the visit, tests or medicines",transport:"Transport or distance",time:"No time (work, or caring for others)",well:"Feels well",fear:"Fear of the result or of the facility",
  nhis:"NHIS not active",herbs:"Prefers herbs or prayer",wait:"Long waits or poor treatment at the facility",family:"A family member does not agree",forgot:"Forgot, or did not understand the referral",other:"Other"};
const FUACT={ret:"Return visit",comp:"Return visit with SA companion",other:"Other"};
const CLOSED={declined:"Declined",elsewhere:"Seen elsewhere"};
const FUPAGE={well:"m_well",herbs:"m_herbs"};
const refOpen=r=>!r.seen&&!r.closed;
const lastFu=r=>r.fu&&r.fu.length?r.fu[r.fu.length-1]:null;
const openRef=p=>S.ref.filter(r=>r.p===p.id&&refOpen(r)&&rOn(r));
/* Date a referral for this person was closed as declined, if within CFG.declineWait days before `on`. */
function declinedRecently(p,on){on=on||TODAY;return S.ref.filter(r=>r.p===p.id&&r.closed&&r.closed.how==="declined"&&r.closed.d<=on&&diff(on,r.closed.d)<=CFG.declineWait).map(r=>r.closed.d).sort().pop()||null;}
/* What to do with a reading (narrative 4.4). warn = list of warning signs present. */
function decide(p,s,d,warn,preg,medNo,on){on=on||TODAY;
  const hi=s>=140||d>=90;
  if(warn&&warn.length)return{urg:1,code:"emerg",t:"Emergency. Warning sign present. The person goes to the health facility today. Help to arrange transport and call the Promoter.",refer:1};
  if(preg&&(s>=160||d>=110))return{urg:1,code:"emerg",t:"Emergency. Pregnant with 160 over 110 or more. She goes to the health facility today.",refer:1};
  if(preg&&hi)return{urg:2,code:"preg",t:"Refer now. In pregnancy, one raised reading is enough.",refer:1};
  if(s>=180||d>=110)return{urg:2,code:"prompt",t:"Refer promptly. 180 over 110 or more with no warning sign: to be seen at the facility within days. Tell the Promoter today.",refer:1};
  const seen=seenRecently(p,on);
  if(seen&&((p.htn.dx&&(hi||medNo))||(!p.htn.dx&&hi&&p.bp.some(r=>elev(r)&&r.d!==on))))return{urg:0,code:"recent",t:(hi?"The reading is raised":"The medicine is not being taken")+", but the person was seen at the facility on "+fmtD(seen)+". No new referral within "+CFG.noRefer+" days. Counsel today and check again at the next visit."};
  // After a referral closed as declined: no new routine referral for CFG.declineWait days, unless the person is now willing (asked in the visit).
  const dcl=!S.ref.some(r=>r.p===p.id&&refOpen(r))&&declinedRecently(p,on),hold=r=>dcl?{urg:0,code:"declined",was:r.code,t:"This person declined a referral on "+fmtD(dcl)+". No new routine referral within "+CFG.declineWait+" days of that date, unless the person is now willing to go. Counsel today, and ask."}:r;
  if(p.htn.dx&&(hi||medNo))return hold({urg:3,code:"relink",t:"Refer back to the facility. "+(hi?"The reading is raised":"The medicine is not being taken")+" in a person already diagnosed. No second reading is needed.",refer:1});
  if(s==null)return null;
  if(!p.htn.dx&&hi){const before=p.bp.some(r=>elev(r)&&r.d!==on);
    return before?hold({urg:3,code:"confirm",t:"Refer to the facility for confirmation and treatment. The reading is raised on a second day.",refer:1}):(s>=CFG.bp.soon[0]||d>=CFG.bp.soon[1])?{urg:0,code:"recheck",soon:1,t:"High today: "+CFG.bp.soon[0]+" over "+CFG.bp.soon[1]+" or more. One reading does not show a condition, but this one needs a second check soon. Check again within "+CFG.soonDays+" days."}:{urg:0,code:"recheck",t:"Raised today. One reading does not show a condition. Check again at the next visit, within one month."};}
  return{urg:0,code:"ok",t:"Below 140 over 90. Praise the person."+(p.htn.dx?" Continue the medicine.":" Check again in about four months.")};}
const REASON={emerg:"Emergency",preg:"Raised BP in pregnancy",prompt:"BP 180/110 or more",relink:"Back to care (diagnosed)",confirm:"BP raised twice: confirm",glu:"Sugar screen raised: confirm",gluhi:"Very high blood sugar",gluill:"High sugar with danger signs",glulo:"Low blood sugar",gluvlo:"Very low blood sugar",side:"Medicine side effects",many:"Medicine review: many medicines",survmed:"Survivor: medicine review",tia:"Stroke signs that passed",chestp:"Chest pain or breathlessness that passed",headp:"Severe headache that passed, BP raised",feet:"Foot sore"};

/* ---------- example data (fictitious) ---------- */
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function build(){
  const R=rng(20261120),N=(m,sd)=>{let u=0;for(let i=0;i<6;i++)u+=R();return m+sd*(u-3)*1.414},pick=a=>a[Math.floor(R()*a.length)];
  const FN=["Ama","Akosua","Abena","Adwoa","Yaa","Afia","Esi","Efua","Akua","Araba","Naa","Dede","Korkor","Mawusi","Dzifa","Fati","Amina","Hawa","Mariama","Rukaya","Comfort","Grace","Mercy","Patience","Gifty","Joyce","Vida","Felicia"];
  const MN=["Kofi","Kwame","Kwabena","Kwaku","Yaw","Kojo","Kwesi","Nii","Tetteh","Kodzo","Selorm","Ibrahim","Abdulai","Issah","Musah","Emmanuel","Samuel","Daniel","Isaac","Joseph","Ebenezer","Francis","Richard"];
  const SN=["Mensah","Owusu","Boateng","Asante","Osei","Appiah","Agyeman","Addo","Lamptey","Quaye","Tetteh","Nartey","Ofori","Darko","Amoah","Ansah","Acheampong","Adjei","Agbeko","Dogbe","Abubakar","Mohammed","Alhassan","Yakubu","Annan","Quartey","Sarpong","Frimpong","Donkor","Baah"];
  const nm=sex=>pick(sex==="F"?FN:MN)+" "+pick(SN);
  S.w.push({id:"adm",role:"admin",name:"Administrator"},{id:"cl",role:"clinic",name:"Clinic staff, Salvation Army facility (example)"});
  for(let i=1;i<=2;i++)S.w.push({id:"pr"+i,role:"prom",name:nm("F")});
  for(let i=1;i<=7;i++)S.w.push({id:"t"+i,role:"lnt",name:nm(R()<.8?"F":"M"),prom:i<=4?"pr1":"pr2",cg:i});
  for(let i=1;i<=48;i++){const t=Math.min(7,Math.ceil(i/7));S.w.push({id:"l"+i,role:"ln",name:nm(R()<.7?"F":"M"),lnt:"t"+t,cg:t,q:i%11===5?.55:.74+R()*.23});}
  const LN=S.w.filter(w=>w.role==="ln");let hn=0;
  for(const ln of LN){const n=+ln.id.slice(1)<=16?27:26;
    for(let k=0;k<n;k++){hn++;const h={id:"h"+hn,ln:ln.id,no:"CG"+ln.cg+"-"+String(hn).padStart(4,"0"),nhis:R()<.68,topics:[]};S.hh.push(h);
      const u=R(),na=u<.2?1:u<.7?2:u<.92?3:4;
      for(let j=0;j<na;j++){const sex=j===0?(R()<.55?"F":"M"):(R()<.5?"F":"M"),old=R()<.495;let age;
        if(old){const a=R();age=a<.4?35+Math.floor(R()*10):a<.68?45+Math.floor(R()*10):a<.86?55+Math.floor(R()*10):65+Math.floor(R()*20);}else age=18+Math.floor(R()*17);
        const pH=age<35?.06:age<45?.22:age<55?.37:age<65?.5:.6,pD=age<35?.015:age<45?.06:age<55?.10:age<65?.14:.16;
        const H=R()<pH,D=R()<pD,p={id:"p"+(S.p.length+1),hh:h.id,name:nm(sex),sex,age,bp:[],glu:[],htn:{},dm:{},meds:[],
          fam:R()<.18,inactive:R()<.5,prevSugar:D&&R()<.3,waist:Math.round(N(sex==="F"?88:86,11)+(D?6:0)),tob:R()<(sex==="M"?.09:.01),
          _t:{H,D,s:H?Math.max(141,N(158,13)):Math.min(137,N(121,9)),d:H?N(95,8):N(77,6),eff:Math.max(5,N(17,7)),away:R()<.045,ad:.35+R()*.35,g:D?Math.max(9.5,N(13.5,3)):Math.max(3.9,N(5.6,.9)),n:0}};
        if(j===0)h.head=p.name;
        if(H&&age>=30&&R()<.48){p.htn.dx=true;p.htn.src="self";p.htn.base=true;if(R()<.6){p.htn.rx=true;p.htn.rxStart=addD(CFG.census,-200-R()*900);p.meds=[MEDS[0]];}}
        if(D&&age>=30&&R()<.5){p.dm.dx=true;p.dm.src="self";p.dm.base=true;if(R()<.75){p.dm.rx=true;p.dm.rxStart=addD(CFG.census,-200-R()*900);p.meds=p.meds.concat(MEDS[4]);}}
        if(sex==="F"&&age<42&&R()<.05)p.preg=true;
        S.p.push(p);}}}
  index();
  // deaths and events since the census (rare)
  for(const p of S.p){if(p.age<35)continue;const risk=(p._t.H||p._t.D)?.013:.004;
    if(R()<risk){const c=(p._t.H||p._t.D)?pick([0,0,1,2,4,5,5,7]):pick([5,5,5,6,7]);p.death={d:addD(CFG.census,30+R()*(diff(TODAY,CFG.census)-35)),cause:CAUSES[c]};}
    else if(p._t.H&&R()<.007)S.ev.push({id:uid("e"),p:p.id,d:addD(CFG.start,R()*230),type:EVENTS[0]});
    else if((p._t.H||p._t.D)&&R()<.012)S.ev.push({id:uid("e"),p:p.id,d:addD(CFG.start,R()*230),type:EVENTS[2]});
    else if(p._t.D&&R()<.03)S.ev.push({id:uid("e"),p:p.id,d:addD(CFG.start,R()*230),type:EVENTS[3]});}
  const live=(p,d)=>!p.death||p.death.d>d;
  const taking=p=>p._t.tk!==false;
  const read=(p,d)=>{let s=p._t.s,di=p._t.d;if(p.htn.rx&&taking(p)){const ramp=clamp(diff(d,p.htn.rxStart)/60,0.2,1);s-=p._t.eff*ramp;di-=p._t.eff*.5*ramp;}
    return{s:Math.round(s+N(0,6)),d:Math.round(di+N(0,4))};};
  function refer(p,d,by,code,urg){if(S.ref.some(r=>r.p===p.id&&refOpen(r)))return;const r={id:uid("r"),p:p.id,d,by,code,urg};S.ref.push(r);
    const u=R(),delay=urg===1?(u<.95?R()*1.2:null):urg===2?(u<.85?1+R()*5:null):(u<.6?4+R()*22:null);if(delay==null)return;const seen=addD(d,delay);if(seen>TODAY)return;
    r.seen=seen;clinic(p,seen,code);}
  function clinic(p,d,code){pushBP(p,d,"cl","clinic");
    if(code==="glu"){const v=p._t.D?Math.max(6.6,N(8.6,1.4)):N(5.5,.35);p.glu.push({d,t:"a1c",v:+v.toFixed(1),by:"cl"});
      if(v>=CFG.glu.a1c){p.dm={dx:true,src:"clinic",dxDate:d,rx:true,rxStart:d};p.meds=p.meds.concat(MEDS[4]);}else p.dm.ruledOut=d;return;}
    if(p.htn.dx){p.htn.rx=true;if(!p.htn.rxStart||!taking(p))p.htn.rxStart=p.htn.rxStart||d;p._t.tk=true;p._t.ad=Math.min(.92,p._t.ad+.15);p._t.eff+=3;if(!p.meds.length)p.meds=[MEDS[0]];}
    else if(p._t.H){p.htn={dx:true,src:"clinic",dxDate:d,rx:true,rxStart:d};p._t.tk=true;p.meds=p.meds.concat(R()<.3?[MEDS[0],MEDS[2]]:[MEDS[0]]);}
    else p.htn.ruledOut=d;
    p.review=addD(d,R()<.5?30:60);}
  // fix the reading shape: {d:date,s,di}
  const pushBP=(p,d,by,src)=>{const r=read(p,d);const o={d,s:r.s,di:r.d,by,src};p.bp.push(o);return o;};
  // census
  for(const h of S.hh){const d=addD(CFG.census,R()*50);h.census=d;h.last=d;
    for(const p of IX.hhP[h.id]){if(!live(p,d))continue;if(!p._t.away&&(p.age>=35?R()<.96:R()<.25))pushBP(p,d,h.ln,"census");
      if(p.age>=35)p.hab=[{d,salt:R()<.62,drinks:R()<.55?(R()<.5?1:2):0,act:R()<.34?5+Math.floor(R()*3):Math.floor(R()*5),tob:p.tob}];}}
  // fingerstick screening days run by the Promoters in the first months
  for(const p of S.p){if(p.age<35)continue;const cg=IX.w[IX.hh[p.hh].ln].cg,d=addD(CFG.start,10+cg*11+R()*25);if(!live(p,d)||p._t.away||R()>.92)continue;
    const treated=p.dm.rx,v=treated?Math.max(4.5,N(9.5,3)):p._t.g+N(0,1);p.glu.push({d,t:"finger",fast:false,v:+Math.max(3.2,v).toFixed(1),by:cg<=4?"pr1":"pr2"});
    p._t.gd=d;}
  // month by month: group meetings and home visits
  for(let m=0;m<=CUR;m++){const ms=mStart(m);
    // sugar referrals raised at the screening day fall in their month
    for(const p of S.p){if(p._t.gd&&mIdx(p._t.gd)===m&&screenPos(p))refer(p,p._t.gd,"pr",  "glu",3);}
    for(const ln of LN){const hs=IX.lnH[ln.id],cohort=hs.flatMap(h=>IX.hhP[h.id]).filter(p=>live(p,ms)&&(isPatient(p)||atRisk(p))).length;
      const gd=addD(ms,2+R()*11);if(gd<=TODAY&&R()<ln.q+.05&&cohort)S.gm.push({id:uid("g"),ln:ln.id,m,d:gd,lesson:m,att:Math.max(2,Math.round(cohort*(.5+R()*.4))),cohort});
      for(const h of hs){const monthly=hhMonthly(h);let d=addD(ms,15+R()*14);
        if(monthly){if(R()>ln.q*(m===CUR?.62:1))continue;}else{if(diff(d,h.last)<CFG.recheck||R()>ln.q*.85*(m===CUR?.6:1))continue;}
        if(d>TODAY){if(m<CUR)continue;d=addD(TODAY,-Math.floor(R()*8));if(d<addD(ms,15))continue;}
        visitSim(h,d,ln,monthly,m);}}
    // clinic follow-up tests for people on diabetes treatment
    for(const p of S.p){if(p.dm.rx&&!p._t.fu&&live(p,ms)&&diff(ms,p.dm.rxStart)>110&&R()<.12){p._t.fu=1;const d=addD(ms,R()*25);if(d<=TODAY)p.glu.push({d,t:"a1c",v:+Math.max(5.6,N(7.3,1.1)).toFixed(1),by:"cl"});}}}
  function visitSim(h,d,ln,monthly,m){h.last=d;let any=false;
    for(const p of IX.hhP[h.id]){if(!live(p,d)||p._t.away||R()<.14)continue;const l=lastBP(p),due=isPatient(p)||(p.age>=35&&(!l||elev(l)||diff(d,l.d)>=CFG.recheck));if(!due&&p.age<35)continue;
      const v={id:uid("v"),d,hh:h.id,p:p.id,by:ln.id,kind:monthly?"home":"screen",warn:[],pages:[]};any=true;p._t.n++;
      for(const r of S.ref)if(r.p===p.id&&!r.seen&&diff(d,r.d)>20&&R()<.22){r.seen=addD(d,-1-Math.floor(R()*6));clinic(p,r.seen,r.code);}
      const onMed=(p.htn.dx&&p.htn.rx)||(p.dm.dx&&p.dm.rx);let medNo=false;
      if(isPatient(p)){if(onMed){const a=Math.min(.93,p._t.ad+.035*p._t.n);p._t.tk=R()<a;v.med=p._t.tk?"y":"n";if(!p._t.tk){medNo=true;v.why=pick(["forget","forget","forget","well","well","pay","stock","side","herbs","many"]);v.pages.push(WHY[v.why][1]);}}
        else{v.med="n";medNo=true;v.why=pick(["well","well","pay","herbs","side"]);v.pages.push(WHY[v.why][1]);}
        v.medHome=!medNo||R()<.4;v.nhis=h.nhis||R()<.3;if(v.nhis)h.nhis=true;}
      if(due){const r=pushBP(p,d,ln.id,"visit");v.s=r.s;v.di=r.di;
        if(p._t.H&&R()<.004)v.warn=[WARN[Math.floor(R()*3)]];const dec=decide(p,r.s,r.di,v.warn,p.preg,medNo&&p.htn.dx&&v.why!=="stock",d);if(dec){v.act=dec.code;if(dec.refer)refer(p,d,ln.id,dec.code,dec.urg);else if(dec.code==="recheck")v.pages.push(dec.soon?"r_raised7":"r_raised");}}
      else if(medNo&&v.why!=="stock"&&p.dm.dx&&!p.dm.rx&&!seenRecently(p,d))refer(p,d,ln.id,"relink",3);
      if(!v.pages.length)v.pages.push(monthly?LESSONS[m][3]:(PREV_TOPICS.find(t=>!h.topics.includes(t))||PREV_TOPICS[0]));
      if(!monthly&&!h.topics.includes(v.pages[0]))h.topics.push(v.pages[0]);
      v.commit=PAGES[v.pages[0]][4][0];if(p._t.n>1)v.kept=R()<.6;
      if(p.age>=35&&p.hab&&p._t.n%3===0){const b=p.hab[0];p.hab.push({d,salt:b.salt&&R()<.6,drinks:b.drinks&&R()<.65?b.drinks:0,act:Math.min(7,b.act+Math.floor(R()*3)),tob:b.tob&&R()<.9});p.inactive=p.hab[p.hab.length-1].act<3;}
      S.v.push(v);}
    return any;}
  // Trainers observe Leader Neighbors on both checklists every 6 months; Promoters observe Trainers on the group checklist every 3 months.
  const obs=(w,kind,d,by,skill)=>{const a={};for(const it of QIV[kind].items){const cond=/^(If |For a |Where |Optional)/.test(it[2]);a[it[0]]=R()<(cond?.35:.04)?2:R()<skill?1:0;}
    const r={};for(const x of QIV[kind].ratings)r[x[0]]=clamp(Math.round(skill*10+N(0,1)),3,10);S.q.push({id:uid("q"),wid:w.id,kind,by,d,a,r,score:qScore(a).score});return qScore(a).score;};
  for(const ln of LN)for(const kind of ["home","group"]){if(R()<.14)continue;let d=addD(CFG.start,20+R()*110),k=0;
    while(d<=TODAY&&k<3){const sc=obs(ln,kind,d,ln.lnt,clamp(ln.q-.06+k*.07+(kind==="group"?-.03:0),.3,.97));k++;d=addD(d,sc<70?QFU+R()*20:183+R()*15);}}
  for(const t of S.w.filter(w=>w.role==="lnt")){let d=addD(CFG.start,25+R()*40),k=0;while(d<=TODAY&&k<4){obs(t,"group",d,t.prom,clamp(.78+R()*.14+k*.02,.5,.97));k++;d=addD(d,91+R()*25);}}
  for(const p of S.p)p.bp=p.bp.filter(r=>r.s!=null).sort((a,b)=>a.d<b.d?-1:1);
  // The household followed in the training video: Yaw Darko, whose treatment started three weeks ago, and his wife Adwoa.
  // Leader Neighbor Akosua Asante (Care Group 3) and Promoter Hawa Alhassan.
  IX.w.pr1.name="Hawa Alhassan";const ak=IX.w.l20;ak.name="Akosua Asante";
  const vh=IX.lnH.l20.find(h=>hhMonthly(h)&&mIdx(h.last)!==CUR)||IX.lnH.l20[0],old=new Set(IX.hhP[vh.id].map(p=>p.id));
  S.p=S.p.filter(p=>!old.has(p.id));S.v=S.v.filter(v=>!old.has(v.p));S.ref=S.ref.filter(r=>!old.has(r.p));S.ev=S.ev.filter(e=>!old.has(e.p));
  const d1=addD(TODAY,-176),d2=addD(TODAY,-52),d3=addD(TODAY,-21),cen=vh.census;
  const yaw={id:"pYaw",hh:vh.id,name:"Yaw Darko",sex:"M",age:54,waist:92,fam:false,inactive:false,tob:false,meds:[MEDS[0]],review:addD(d3,30),
    htn:{dx:true,src:"clinic",dxDate:d3,rx:true,rxStart:d3},dm:{},glu:[{d:addD(CFG.start,45),t:"finger",fast:false,v:5.4,by:"pr1"}],
    bp:[{d:cen,s:136,di:86,by:"l20",src:"census"},{d:d1,s:152,di:94,by:"l20",src:"visit"},{d:d2,s:156,di:96,by:"l20",src:"visit"},{d:d3,s:160,di:98,by:"cl",src:"clinic"}],
    hab:[{d:cen,salt:true,drinks:1,act:5,tob:false}],_t:{H:true,D:false,s:158,d:96,eff:18,ad:.5,g:5.4,n:2}};
  const adw={id:"pAdwoa",hh:vh.id,name:"Adwoa Darko",sex:"F",age:49,waist:84,fam:false,inactive:false,tob:false,meds:[],htn:{},dm:{},
    glu:[{d:addD(CFG.start,45),t:"finger",fast:false,v:5.1,by:"pr1"}],bp:[{d:cen,s:124,di:80,by:"l20",src:"census"},{d:d1,s:126,di:78,by:"l20",src:"visit"}],
    hab:[{d:cen,salt:true,drinks:1,act:4,tob:false}],_t:{H:false,D:false,s:124,d:79,eff:0,ad:.5,g:5.1,n:1}};
  S.p.push(yaw,adw);vh.head="Yaw Darko";vh.nhis=true;vh.last=d2;vh.topics=["k_salt"];
  S.v.push({id:uid("v"),d:d1,hh:vh.id,p:"pYaw",by:"l20",kind:"screen",warn:[],pages:["r_raised"],s:152,di:94,act:"recheck",commit:PAGES.r_raised[4][0]},
    {id:uid("v"),d:d1,hh:vh.id,p:"pAdwoa",by:"l20",kind:"screen",warn:[],pages:["k_salt"],s:126,di:78,act:"ok",commit:PAGES.k_salt[4][1]},
    {id:uid("v"),d:d2,hh:vh.id,p:"pYaw",by:"l20",kind:"home",warn:[],pages:["r_raised"],s:156,di:96,act:"confirm",commit:PAGES.r_raised[4][0]});
  S.ref.push({id:uid("r"),p:"pYaw",d:d2,by:"l20",code:"confirm",urg:3,seen:d3});
  // Example follow-up entries and closures for referrals. A separate random sequence, so that the rest of the example data is unchanged.
  {index();const Q=rng(20261123),wpick=o=>{const ks=Object.keys(o);let x=Q()*ks.reduce((a,k)=>a+o[k],0);for(const k of ks){x-=o[k];if(x<0)return k;}return ks[0];};let tn=0;
   const WW={cost:3,transport:2,time:3,well:4,fear:2,nhis:2,herbs:2,wait:1,family:1,forgot:1,other:1},whys=()=>{const a=[wpick(WW)];if(Q()<.35){const b=wpick(WW);if(b!==a[0])a.push(b);}return a;};
   for(const r of S.ref){const p=IX.p[r.p];if(!p||r.p==="pYaw")continue;const ln=IX.hh[p.hh].ln,lnt=IX.w[ln].lnt,end=r.seen||TODAY,span=diff(end,r.d);if(span<9)continue;
     if(r.seen){if(span>16&&Q()<.5)r.fu=[{d:addD(r.d,7+Q()*(span-9)),t:++tn,by:ln,st:"not",why:whys(),act:wpick({ret:6,comp:3,other:1}),note:""}];continue;}
     if(Q()<.12)continue;   // some open referrals have no follow-up yet
     r.fu=[];let d=addD(r.d,6+Q()*10);
     while(d<=TODAY&&r.fu.length<3){const st=wpick(r.fu.length?{not:5,went:1,other:1.5,wont:3}:{not:6.5,went:1,other:1,wont:1.5});
       r.fu.push({d,t:++tn,by:Q()<.8?ln:lnt,st,why:st==="not"||st==="wont"?whys():[],act:st==="not"?wpick({ret:6,comp:3,other:1}):st==="wont"&&Q()<.5?"other":null,note:""});
       if(st!=="not")break;d=addD(d,14+Q()*16);}
     const f=lastFu(r);if(!f)continue;const cd=addD(f.d,2+Q()*9);if(cd>TODAY)continue;
     if(f.st==="wont"&&Q()<.7)r.closed={d:cd,by:lnt,how:"declined",note:""};else if(f.st==="other"&&Q()<.75)r.closed={d:cd,by:Q()<.7?lnt:IX.w[lnt].prom,how:"elsewhere",note:""};}}
  // Example stroke and heart attack survivors. Added after the simulation, without drawing random numbers, so the rest of the example data is unchanged.
  {index();const flag=(p,k,d)=>{p.cvd=Object.assign({st:false,mi:false},p.cvd,{[k]:true,d:p.cvd&&p.cvd.d||d});},add=(p,ms)=>{for(const m of ms)if(!p.meds.includes(m))p.meds.push(m);};
   for(const e of S.ev){const p=IX.p[e.p];if(p&&(e.type===EVENTS[0]||e.type===EVENTS[1]))flag(p,e.type===EVENTS[0]?"st":"mi",e.d);}
   const mine=id=>(IX.lnH[id]||[]).filter(h=>h.id!==vh.id).flatMap(h=>IX.hhP[h.id]||[]).filter(p=>alive(p)&&!p.cvd&&!p.preg);
   // Akosua Asante's area: one survivor with neither condition (heart attack, on a statin and aspirin), one with hypertension and both medicines, one with hypertension and neither
   const a=mine("l20"),free=a.filter(p=>!isPatient(p)&&!atRisk(p)&&p.age>=50&&!openRef(p).length&&mIdx(IX.hh[p.hh].last)!==CUR)[0]||a.filter(p=>!isPatient(p)&&p.age>=45)[0];
   if(free){flag(free,"mi",free.bp.length?free.bp[0].d:CFG.census);add(free,[MEDS[7],MEDS[8]]);}
   const tr=a.filter(p=>p.htn.rx&&p.age>=50&&p!==free);if(tr[0]){flag(tr[0],"st",tr[0].bp[0]?tr[0].bp[0].d:CFG.census);add(tr[0],[MEDS[7],MEDS[8]]);}if(tr[1])flag(tr[1],"st",tr[1].bp[0]?tr[1].bp[0].d:CFG.census);
   // elsewhere: in every fourth Leader Neighbor's area, the oldest person on BP treatment, and in every eighth an older adult with neither condition
   LN.forEach((ln,i)=>{if(ln.id==="l20"||i%4!==1)return;const b=mine(ln.id),t=b.filter(p=>p.htn.rx&&p.age>=55).sort((x,y)=>y.age-x.age)[0];
     if(t){flag(t,i%8===1?"st":"mi",t.bp[0]?t.bp[0].d:CFG.census);if(i%12!==1)add(t,i%8===1?[MEDS[7],MEDS[8]]:[MEDS[7]]);}
     if(i%8===5){const f=b.filter(p=>!isPatient(p)&&p.age>=60)[0];if(f){flag(f,"st",f.bp[0]?f.bp[0].d:CFG.census);add(f,[MEDS[8]]);}}});}
  // out-of-stock reports: each example visit with that reason carries one; those more than twelve days old were answered by the Promoter and passed on
  for(const v of S.v)if(v.why==="stock"){const p=IX.p[v.p],w=IX.w[v.by],pr=w&&IX.w[w.lnt]?IX.w[w.lnt].prom:"pr1";v.stk={meds:p.meds.slice(0,1)};
    if(diff(TODAY,v.d)>12)v.stk.fu=[{d:addD(v.d,2),by:pr,st:"in",told:addD(v.d,4)}];}
  czSeed();index();modSeed();index();exGps();exLm();exPlan();exBound();index();kpcSeed();index();kpcSeedT();pzSeed();
  /* When each example tablet last connected (build 0.38): Leader Neighbors at one of the last two Care Group meetings, a few longer ago. Its own random sequence. */
  {const B=rng(1201);for(const w of S.w){const r=B(),d=w.role==="ln"?(r<.08?17+Math.floor(B()*9):r<.55?3:11):w.role==="enum"||w.role==="sup"?null:Math.floor(B()*2);if(d!=null){w.sync=addD(TODAY,-d)+"T10:00:00Z";w.wait=0;}}}
  /* Attendance (build 0.37). Uses its own random sequence and runs last, so the rest of the example data is unchanged.
     Names for each Neighbor Group meeting already counted, and two Care Group meetings a month for each Trainer. */
  {const A=rng(1130);for(const g of GM())if(!g.who){const co=(IX.lnH[g.ln]||[]).filter(hhMonthly).flatMap(h=>IX.hhP[h.id].filter(p=>alive(p)&&(inCare(p)||atRisk(p)))).map(p=>({n:p.name,k:A()})).sort((x,y)=>x.k-y.k);g.who=co.slice(0,Math.min(g.att,co.length)).map(x=>x.n);g.att=g.who.length;if(g.m===CUR)g.cohort=co.length;}
   for(const t of S.w.filter(w=>w.role==="lnt")){const L=S.w.filter(w=>w.role==="ln"&&w.lnt===t.id);for(let m=0;m<=CUR;m++)for(const day of[4,18]){const d=addD(mStart(m),day);if(d>TODAY||!L.length)continue;
     S.gm.push({id:"cg_"+t.id+"_"+m+"_"+day,kind:"cg",ln:t.id,m,d,who:L.filter(()=>A()<.88).map(l=>l.id),of:L.length,refs:A()<.9?"y":"n",by:t.id});}}}
  index();conExample();phExample();msgExample();locExample();
  if(!GM().some(g=>g.ln==="l20"&&g.m===CUR)){index();const n=IX.lnH.l20.flatMap(h=>IX.hhP[h.id]).filter(p=>alive(p)&&(inCare(p)||atRisk(p))).length;S.gm.push({id:uid("g"),ln:"l20",m:CUR,d:addD(mStart(CUR),6),lesson:CUR,att:Math.max(2,n-2),cohort:n});}
  index();exMeet();exSelf();   // build 0.57: meeting places and screening sessions (meet.js). Last, so that the rest of the example data is unchanged
}

# CBIO Cardiometabolic Disease Register (CMD Register)

A home visit register with built-in counselling pages for hypertension and diabetes (cardiometabolic disease, CMD). It is written for the Salvation Army and Impact Global Health Alliance (IGHA) demonstration of the census-based, impact-oriented approach with Care Groups (CBIO+) in urban Ghana.

**Ghana work plan (Gantt chart):** https://tdavismph.github.io/cmd-register/docs/ghana-workplan.html (source `docs/ghana-workplan.html`). The interactive schedule for the Ghana demonstration, February 2027 to July 2028, with bars coloured by cadre and an "i" on each row for details. Edit this file to change the plan; the link always shows the current version.

**Service worker fix (sw.js, no new build number):** the service worker now handles only the app's own page. Before, opening another page at this address while online (such as the work plan or `docs/map-area-guide.html`) stored that page as the app's offline `index.html`.

**New in build 0.49: where visits are recorded.** No SQL. While a Leader Neighbor, Trainer or Promoter has a visit form open the tablet reads its location, and the visit keeps the reading (`v.gps`), the distance from the household's census location and the times the form was opened and saved (`v.gl`). When Save is touched more than 100 m from the house (the accuracy of both readings is added first), the worker chooses: at the home, met elsewhere, entering a visit made earlier, or go back without saving. An emergency visit is never held up. The Reports page (Trainer, Promoter, Administrator) counts visits by worker for the last 90 days and lists households for spot checks, including visits to three or more households saved from one place and forms open for under a minute. Code in `src/loc.js`. Limits: a location can be faked on an Android device, and a worker at the house can still invent answers.

**New in build 0.50.** No SQL. With the example data the Register no longer reads the tablet's real location (no permission is asked, and a learner far from the example households is not questioned at every visit); the training lesson on this subject sets `window.LOCSIM` to stand in for a reading far from the house. On the Reports page, "Where visits were recorded" shows one row for each Care Group when all Care Groups are chosen, and one row for each worker when one is chosen.

**New in build 0.51: phone number and consent to messages.** No SQL. At the census, each adult who answers Yes is asked, with permission, for a phone number and whose phone it is (own, shared, no phone, prefers not to give one); then, as a separate question, whether the person agrees to receive occasional messages from the project, and if so whether the messages may mention blood pressure or sugar or must stay general (because others may read a shared phone). The same questions come at the first home visit of a person who agrees to visits or group meetings and has nothing on record. The number is kept as `p.ph` ({st, n, d, by}, stored as +233 and nine digits); the message answer is a consent line `{k:"msg", a, hl}` in `p.con`, so its history shows in the Consent record. The person's page has a Phone and messages card (Leader Neighbor, Trainer, Promoter, clinic staff and Administrator may change it), and Reports has a Phone numbers and messages table. Nothing is sent yet. A person who declined or stopped visits keeps no number on a Leader Neighbor's or Trainer's tablet (the server already sends them the name and consent lines only). `window.PHASK=false` turns the questions off for older training lessons.

**New in build 0.54: catching up on message consent.** No SQL. A person who gave a phone number while Messages was off was never asked about messages. Once Messages is on, that person's next home visit (not an emergency) shows a short card, Messages: not asked yet, with the message question, the wording choice and, if missing, the contact preference and language. The answers are optional; left empty, the card comes back at the next visit.

**New in build 0.53: Settings switches for phone numbers and messages.** No SQL. Settings → Phone numbers and messages now starts with "Ask for phone numbers" (on unless switched off): off removes every phone question, the Phone and messages card, its report and the Messages tab. While "Messages enabled" is off, the phone question asks only for the number (not about messages, contact preference or language). The practice copy of the training sets `window.SMSSIM` so that it opens no messages or phone app. Training lessons 2.4e, E.5, 3.8 and 5.12 teach the new screens.

**New in build 0.52: messages to patients.** SQL: `server/update-0.52.sql`. The phone question also asks how the person prefers to be contacted (text, call or either) and in which language. With Settings → Messages enabled, the Leader Neighbor Trainer, the Promoter and clinic staff get a Messages tab listing the texts and calls due: referral reminders and check-ins (emergency: a check the next day; prompt: reminder day 1, check day 4, by the Promoter; routine: reminder day 3, check day 10, by the Trainer; referrals of the last 30 days only; all stop when the clinic records the visit), review reminders 2 days ahead (clinic), re-check notices (Promoter) and medicine back in stock (Promoter). Text opens the messages app with the number and wording filled in; Call shows a script and a Call now button. At most two messages a person in 7 days, none between 8 pm and 7 am, general wording where the person chose it. Each message, call or skip is kept on the person (`p.ml`); answers to check-ins become follow-up entries on the referral. Settings also has "Ask people to answer referral check-ins (1 = went, 2 = not yet)" (off by default) and "Compare: messages to half the households (A/B test)", which splits households by a fixed rule on the household id and adds a comparison to Reports. Each Trainer, Promoter and clinic account can record a short spoken introduction (My introduction, on the Messages tab), kept for automated calls later (`cmd_voice`).

**New in build 0.55.** No SQL. On every map, Care Group and Neighbor Group areas are trimmed to the boundary of the project area once it is closed, so an area drawn around households near the edge no longer reaches outside it.

**New in build 0.56.** No SQL. Fingerstick blood sugar (the person's page and the Screening day list): ticking Fasting or Danger sign keeps the reading box where it was on the screen. On a phone the tick closed the keyboard and the page then moved, leaving the reading hidden under the tabs. The Save button now repeats what is being saved ("Save 7.4 mmol/L, fasting"), and Save with no reading, or one outside 1 to 40 mmol/L, says so (it did nothing, without a message).

**New in build 0.57.** No SQL: meeting places and screening sessions are kept as landmark records (type `lm`) with extra fields, which the server rules of build 0.43 already cover (checked on the live server: the Promoter and the Trainer may write a record that belongs to a Leader Neighbor under them).

*Meeting places.* Each Neighbor Group has one meeting place and each Care Group has one (`src/meet.js`). The Leader Neighbor or her Trainer sets the Neighbor Group place; the Trainer sets the Care Group place; the Promoter and the Administrator can set either. Three ways to mark it: standing there (GPS), touching the map (a touch on a house takes that house), or choosing a household or a landmark from a list. A short description is required, and the date and time of the next meeting are kept with the place. Changing the place keeps the old one with its dates. A Neighbor Group place more than 500 m from the group's nearest household gives a warning and can still be saved. On every map a meeting place is a diamond (N or C); touching it shows the place, the next meeting and a link to a maps app. The Leader Neighbor sees her place on Today and on Group lesson, with her Care Group's; the Trainer has a Meeting places list on My Care Group; the Map page lists every place the user may see.

*Screening at the Neighbor Group meeting.* Every adult aged 35 or older with no diabetes diagnosis and no fingerstick result is tested at the monthly meeting of the person's own group. The Promoter's Screening day tab now opens on **Sessions at group meetings**: every Neighbor Group with its meeting place, next meeting and number not yet tested, and a Plan a session button. An **i** beside the page title explains how sessions are organised and what the Register does. When a session is planned, the Leader Neighbor sees a notice on Today at her next sync, with the people to invite by household and what to say; until her tablet has connected, her Trainer has a task to phone her ("I have told her" is a record of its own, so it cannot overwrite a change by the Promoter); and from the day before the session until the day itself the Trainer's Messages tab lists a reminder text for each invited person who agreed to messages (new message kind `sc`). On the day the Promoter opens the session and sees only that group's people not yet tested, cohort members first, with running counts; the reading, Fasting, Danger sign and referral rules are unchanged. Closing the session keeps the numbers tested, raised, sent to the clinic and not present. Eight or more left: the list asks for a second session at the next month's meeting. **People not yet tested**, the second view of the tab, is the list of every such person as before. Reports, section 2, has a table of fingerstick coverage by Care Group or Neighbor Group with sessions held, and test strips used against the budget (`CFG.scr`: 1,297 first tests, 233 repeat tests).

*Wording.* The counselling pages "Not yet tested for sugar" and "Signs of high blood sugar" and group lesson 3 no longer speak of a screening day: the nurse comes to the group meeting. Five lines changed, so their Hausa and Twi drafts are new and not yet reviewed, and any correction made to the old lines on the Translations tab no longer applies.

*Fixes found on the way.* Messages: Call failed (the page stopped responding to that button) for a review reminder, a re-check notice or a stock message, because the call script for a referral was built for every kind of message. Messages: two people with a review, a re-check or a session on the same day shared one key, so Open, Text or Skip could act on the first of them; the person is now part of the key.

*Example data.* Every Care Group and all but three Neighbor Groups have a meeting place. Two Neighbor Groups of Care Group 7 are shown as not yet screened, with a session today and one tomorrow. The example landmark "Care Group 1 meeting site" is now that Care Group's meeting place.

*Older builds.* A tablet still on build 0.56 or earlier shows a meeting place as a landmark named by its description and ignores sessions.

**New in build 0.58.** No SQL.

*Priority at screening.* Testing stays universal. A person not yet tested carries the label **Priority** with a raised diabetes risk score (`riskHigh`, the score that also decides monthly visits), a parent, brother or sister with diabetes (`p.fam`), or when a health worker once said that the sugar was high (`p.prevSugar`); `ssPri()` in `src/meet.js`. Until this build the two census questions were recorded and used by no rule. The label decides order and follow-up only: Priority people come first in each part of a session's list (cohort, then invited neighbours), in People not yet tested, and on the Leader Neighbor's list of households to invite; the list of Neighbor Groups shows how many Priority people are left, with "Priority left: follow up" after a session whatever the number; the Leader Neighbor's card after a session names the Priority people to visit first; Reports show fingerstick coverage for Priority people and for all others. The reminder texts are the same for everyone. A person with no waist measurement and no answer to the two questions cannot be Priority.

*Pregnancy.* Since build 0.48 a pregnancy recorded at the census or at a visit puts the household on the monthly list for a blood pressure check, until six weeks after the pregnancy ends. New: a card **Pregnancy** on the health record of every woman under 50 (Leader Neighbor, Trainer, Promoter), with **Record that she is pregnant**, for a pregnancy learned of outside a visit, and the rule stated on that card and under "Is she pregnant?" on the visit form. The end of a pregnancy is still recorded at a visit.

**New in build 0.59: a Leader Neighbor's own record, and "My own check".** No SQL. A Leader Neighbor is chosen from the Neighbor Group she or he visits, so the Leader Neighbor's own household is on the list, and a home visit to oneself made little sense. Code in `src/self.js`.

*The link.* The Trainer (My Care Group), the Promoter (Quality) or the Administrator (Workers) says which person in the Leader Neighbor's households the Leader Neighbor is, or that the Leader Neighbor does not live in one of them. An adult with the same name comes first in the list. The link is a record of type `lm` with no location (`own`: the person's id, or `"none"`), owned by the Leader Neighbor, so the server rules of build 0.43 cover it.

*My own check.* On the Leader Neighbor's own card the button Start visit becomes **My own check**. The form keeps the warning signs, the pregnancy and diagnosis questions, the blood pressure (self-measured), the medicine questions when in care, and habits and waist when they are due. It leaves out permission for visits, phone and messages, the pulse survey, "show me which medicine", the counselling pages, the small actions and the question about where the tablet is. In their place is one optional line, **One thing I will do this month**, kept as the commitment and asked about at the next check. The Register's advice after the readings is addressed to the Leader Neighbor. The visit is saved with `self:1` and the reading with `src:"own"`; the referral rules are unchanged. On Today, the task for the own household is called **Your own check** when nobody else in it is visited; otherwise it keeps its name and its last line says to do the own check and to visit the others as usual. Other household members are visited exactly as before.

*The Trainer as second pair of eyes.* My Care Group has **Your Leader Neighbors' own health**: a Leader Neighbor who is in care, said that the medicine is not taken every day, had a raised last reading, has an open referral, or has done no own check by the last week of the month. The form for a Care Group meeting names them. The Trainer opens the record and does an ordinary visit to take the blood pressure. A raised reading of a person never diagnosed is on the Promoter's re-check list, like any other.

*Elsewhere.* The Leader Neighbor is counted present at the own group lesson and is not in the list to tick; is not on the own list of people to invite to a screening session (the nurse still tests her or him); Reports have **Leader Neighbors' own checks** (links set, own checks in 90 days, latest readings that are self-measured and how many are raised). A self-measured reading counts in the indicators like any other. An own check carries no location and is left out of "Where visits were recorded".

*Example data.* The example Leader Neighbors live in their own groups under their own names. They are linked, except in Care Groups 3 and 7 and for the Leader Neighbor of lesson 2.1, which the training lessons use as they were.

Build 0.59. The app opens on a welcome screen with two choices:

**New in build 0.42.2: more landmarks on the map.** No SQL. A map fetched from now on also shows pharmacies, fuel stations, police stations, bus and lorry stations, water points, community centres, football fields, hotels and guest houses, and supermarkets, where OpenStreetMap has them. A map saved earlier (and the built-in map) keeps its old landmarks until the Administrator fetches the area again. The screen Choose a new map area has a button that copies the lines to paste into overpass-turbo, and the Instructions (PDF) were updated.

**New in build 0.46: Step 1 asks about warning signs "right now, or at any time since I last visited".** No SQL. Replaces the separate question added in 0.45.

- The question reads "Right now, or at any time since I last visited, have you had any of these?" ("in the past month" at a first visit). If any sign is ticked, "Is any of these happening now?" Yes, or not yet answered, is an emergency as before. No: "When did it begin?" (in the last 7 days, or longer ago) and "Has a health worker seen the person about it since then?"
- Draft rules for a sign that has passed and has not been seen, for review by clinical staff in Ghana: stroke signs, emergency if in the last 7 days, otherwise prompt referral; chest pain or breathlessness, prompt if in the last 7 days, otherwise routine; a severe headache alone, routine referral if in the last 7 days and today's reading is 140/90 or more, otherwise none. Already seen: no new referral. Whenever a sign has passed, the household emergency plan page opens first in Step 4. Referral reasons: "Stroke signs that passed", "Chest pain or breathlessness that passed", "Severe headache that passed, BP raised". The visit stores the passed signs as `wpast`.
- The QIVC home-visit item on warning signs now reads "now or since the last visit".

**New in build 0.45: signs of a stroke that went away (a transient ischaemic attack, TIA).** No SQL.

- **In the home visit (replaced in 0.46):** after "None of these" under Step 1, the Leader Neighbor asked whether, since the last visit (in the past month at a first visit), the person has had any stroke sign that came suddenly and then went away. If Yes: when it began (in the last 7 days, or longer ago) and whether a health worker has seen the person about it since. Not yet seen and in the last 7 days: emergency, same day (the visit is shortened as for a warning sign). Not yet seen and longer ago: prompt referral, within days. Already seen: no new referral, and the household emergency plan page opens first in Step 4. Referral reason: "Stroke signs that passed". These are draft rules for review by clinical staff in Ghana, and are listed in Settings.
- **Counselling pages:** both household emergency plan pages have a new line: signs that go away after a few minutes are a warning, and the person goes to hospital the same day. The Hausa and Twi drafts do not yet have this line, so it shows in English until the Translator adds it.
- **KPC survey:** three knowledge questions (C7 to C9): the signs of a stroke (not read out), what the family should do first, and what to do when the signs go away. Three new indicators: names at least two signs of a stroke; would take the person to hospital at once; knows that signs that pass still need care the same day.

**New in build 0.44: pulse surveys, and an "i" beside the settings that need explaining.**

- **Pulse surveys enabled (Settings, Administrator):** off unless turned on. When on, the Administrator writes one question with two to four answers, its first and last day, and whether every person in care or a sample of about N people is asked. One question is asked at a time, and its words cannot be changed once it is sent out.
- **In the home visit:** during those dates the Leader Neighbor sees the card "A question from the project" after the blood pressure, for each person with high blood pressure or diabetes, once for each person. The answers start unanswered, and the last choice is always "Not asked, or declined to answer". The card is not shown when the visit finds an emergency.
- **Lead time:** tablets that connect about twice a month receive a question only at their next sync, so Settings asks for two to three weeks' notice and shows how many Leader Neighbors' tablets have connected since the question was sent out.
- **Reports (Administrator, Promoters):** each answer with its number and percentage, and the percentages by Care Group.
- **Translations:** the question and its answers appear on the Translations tab as "Pulse survey questions", so the Translator can write them in Hausa, Twi, Ewe or Ga.
- **"i" buttons in Settings:** beside the baseline KPC switch, the interviews slider, the two numbers behind the sampling interval, Draw the sample, the modelled events averted, and the pulse survey switch and choices.
- No server change: the questions travel with the other settings, and each answer is part of its visit record (`v.pz`).

**New in build 0.43: landmarks added by workers.** Run `server/update-0.43.sql` once; until then a landmark stays on the tablet where it was added. On the Map page, and on the Census page of an Enumerator, **Add a landmark** records the place where the worker is standing, with a name and a kind (the kinds that a fetched map shows, or "Other landmark"). On the map it has an orange ring and its name. The Administrator, the Survey supervisor and an Enumerator add one anywhere; a Promoter, a Trainer and a Leader Neighbor within 500 m of a household of her own area. A landmark is seen by the worker who added it, by those above her (her Trainer, her Promoter, the Administrator, the Survey supervisor and the clinic) and by those below (everyone sees the Administrator's and the Survey supervisor's; a Promoter's reach her Trainers and their Leader Neighbors; a Trainer's reach her Leader Neighbors, for example the Care Group meeting site). The worker who added it removes it; a Trainer or Promoter also those of the workers under her, and the Administrator any. Landmarks are records of a new type (`lm`). The example data has four.

**New in build 0.42: a Translator, and translations kept on the server.** Run `server/update-0.42.sql` once. A new kind of worker, the Translator, is added by the Administrator on the Workers page. The Translator (and the Administrator) has a Translations tab: for Hausa, Twi, Ewe and Ga it lists every line of the counselling pages and small actions (289 lines) in English with a box for the translation, page by page. A change is saved when the box is left, is kept on the server with the name of the person and the date, and reaches every tablet at its next sync; with no connection it waits on the tablet. Each language has two switches: **On/Off** (whether the workers can choose it; Ewe and Ga start Off, and while Off only the Translator and the Administrator can preview it) and **Reviewed** (removes the "draft" label). An emptied box brings back the built-in draft. Two Translators working on different lines or languages do not overwrite each other, because a tablet sends only the changed lines. A Translator receives no household, person, visit or survey record. Buttons, menus, the visit form and the reports are not yet translatable and stay in English.

**New in build 0.41: languages for the counselling pages.** No SQL. The Counselling pages tab and Step 4 of the home visit carry a language choice: English, Hausa (draft) and Twi (draft). Ewe and Ga are listed as not yet available. Only the counselling pages and the small actions change; the English is shown in small letters under each line, and a visit always stores the English text of a commitment. The Hausa and Twi word lists were drafted without a native speaker and are marked as not yet reviewed. The word lists are in `src/tr.js` (`TRX`); a language is added by putting its word list there.

**New in build 0.40: the Survey supervisor's map stays complete.** Run `server/update-0.40.sql` once. A household given to a Leader Neighbor no longer leaves the Survey supervisor's map: she keeps its square, with its place, house number, head's name and census status only (the server sends her nothing else from its record). The example's main boundary is now uneven, as a walked boundary would be. Build 0.39.1 and 0.39.2 added the IGHA and CBIO-IGH logos to the bar that heads every page.

**New in build 0.39: the boundary of the project area.** Run `server/update-0.39.sql` once.

- On the Census map, the Survey supervisor or the Administrator marks points along the edge of the area where the project works: by GPS while walking it ("Mark a point where I am standing"), or by touching the map. The points are joined in the order they are added. Once the boundary is closed, a new point goes into the nearest stretch of the line. A point is removed by touching it and then "Remove this point". A project may have several areas. The code is in `src/bound.js`.
- The boundary shows as a red line on every map (a broken line until it is closed). Each tablet fetches it at every sync, so the Enumerator pairs can go on recording households while it is being set.
- Once a boundary is closed, an Enumerator who records a house more than 15 m outside it is told that the house appears to be outside the project area and to check with the supervisor. The house can still be recorded.
- The supervisor's page lists the households outside the boundary. Each is dealt with by moving the boundary or by marking the house "Not in the project" (its record is kept, its square gets a cross, and it is left out when the Neighbor Groups are first set). These marks are stored with the boundary, because a Survey supervisor cannot change household records.
- "Buildings not yet visited" counts the map's buildings inside the boundary with no census record within 15 m, and can show them as orange dots.
- If two people change the boundary at the same moment, the server keeps the first change and the second person is told.
- Tested with the stand-in server in `/sqltest`: GPS points, map points, closing, the Enumerator's warning, a change made offline and sent later, and the two-editor case. Not tested on a real tablet or against the live Supabase project.

**New in build 0.38: working with a connection only twice a month.** Run `server/update-0.38.sql` once.

- **Connect soon:** when a tablet holds an urgent item that has not been sent (an emergency referral, a referral to be seen within days, or a report that a medicine is out of stock), a red card on every page says by which day to connect to Wi-Fi, lists the people, and says to phone if that is not possible. Sending is automatic once the Register is open with a connection.
- **Out-of-stock reports** are due at the Promoter today for insulin, within 2 days for a stroke or heart attack survivor, and within 3 days otherwise (for clinical review).
- **Tablet last connected:** shown for each Leader Neighbor on My Care Group, for each Trainer to the Promoter, on the Workers page, and on a person's page, where a note says that newer visits and referrals may not have arrived yet.

**New in build 0.37.2: flipcharts without a connection.** When the tablet has a connection, the Register switches on the flipchart site's own storage, which keeps all fourteen flipcharts on the tablet (about 23 MB). After that, "Open this month's flipchart" works with no connection. This relies on the Register and the flipcharts being published under the same web address (tdavismph.github.io).

**New in build 0.37: attendance.**

- **Care Group meetings:** the Trainer records each of her two monthly meetings with her Leader Neighbors on My Care Group: the date, who came, and whether the open referrals were reviewed. Each Leader Neighbor's attendance shows in her row; the Promoter sees each Trainer's meetings and attendance; Reports section 8 gives meetings held this month and Leader Neighbors' attendance.
- **Neighbor Group lessons:** the names ticked by the Leader Neighbor are now used. A person who missed the month's lesson is named on the Today list and under Step 4 of the home visit, and each person's page shows lessons attended.
- No server change.

**New in build 0.36: the flipcharts and their pictures.**

- **This month's flipchart:** a button on the Leader Neighbor's Today card and Group lesson tab, and at the foot of the Trainer's My Care Group page, opens the Care Group flipchart for the month's lesson as its own page (https://tdavismph.github.io/cbio-cmd-flipcharts/). Under it is a list of all fourteen flipcharts. A flipchart that is not on that site yet is shown as "not available yet"; with no connection the Register says that a connection is needed.
- **Which lesson:** the programme month (1 to 12, then round again). The Trainer can choose another lesson for her Care Group for the current month; the choice reaches her Leader Neighbors at their next sync and also sets the page that follows up the group lesson in a home visit.
- **Pictures:** seventeen counselling pages now carry the picture shown in the group lesson on the same topic, marked "Picture from group lesson". The images are held in `img/`, so they work offline. They are drafts: not yet pre-tested or clinically reviewed.
- No server change.

**New in build 0.35: medicine barriers.**

- **Reasons for missing medicine:** a short list of seven, with a write-in box for anything else. Several can be ticked.
- **Out of stock:** when the only reason is that the facility or pharmacy had none, no referral is made for the missed medicine. The report goes to the Promoter's "Out of stock" page; the Promoter records the dispensary's answer, and the Leader Neighbor passes it on from the Today list. Reports are counted by medicine and month.
- **An observed check:** the visit asks the person to show which medicine is taken, and when (at the first visit with medicine in the house, and again when the clinic changes the medicines).
- **A first reading of 160/100 or more** in a person never diagnosed is re-checked within 7 days, not one month.
- **Blood pressure prompt:** caffeine, tobacco, an empty bladder and no talking are added (2026 ISH guideline for Africa). Counselling pages revised against that guideline and the Ghana STEPS 2023 report.
- No server change: the out-of-stock report travels inside the visit record.

**New in build 0.34: the Survey supervisor.** A new role for the person who supervises the Enumerator pairs. She sees three things and records nothing: the KPC survey tab (every interview, and the quality check by pair), the Census progress page, and the census map without the colours for conditions. The Administrator adds her on the Workers page. The Promoters no longer have the KPC survey tab, because a Promoter should not supervise a survey that measures her own Care Groups; they still see the results on the Reports page. Each sampled household now carries a copy of the respondent's name and household number, so that the supervisor can read interviews from later rounds without receiving the households of the Leader Neighbors.

- **Server:** run `server/update-0.34.sql` in the Supabase project `cmd-register`. Until it is run, a Survey supervisor cannot be added.

**New in build 0.33: seeing, printing and supervising the KPC.**

- **KPC form (Enumerators)** and **View the questionnaire (Administrator, Promoters):** the whole questionnaire on one page, with every skip rule written out ("Ask if G1 = Yes"), and a button that prints it as a blank paper form.
- **KPC survey tab (Administrator, Promoters):** every interview can be opened and read, with the time spent in each section.
- **Quality check by pair:** interviews done, refused and still to do; shortest, average and longest interview; most interviews in one day; share of readings ending in 0; and the number of flagged interviews. An interview is flagged when it took under 15 minutes, when a section of four or more questions averaged under 4 seconds a question, when the three readings and the waist took under 4 minutes, when all twelve statements got the same answer, when the three readings were identical, or when it started before the pair's previous interview ended. The thresholds are in `KQT` in `src/kpcq.js`.
- The tablet now records when each interview started and ended and the seconds spent in each section. Interviews saved under build 0.32 have no times and are not flagged for speed.
- No server change: the times travel inside the interview record.

**New in build 0.32: the KPC survey.** KPC stands for Knowledge, Practice and Coverage. It is an independent survey by the census Enumerators of one adult aged 35 to 79 in each sampled household, chosen at random by the app. The questionnaire (about 32 to 36 minutes) follows "CBIO+ CMD Register KPC: proposed 40-minute questionnaire" (28 November 2026): WHO STEPS and GPAQ items on tobacco, alcohol, diet, physical activity and the history of raised blood pressure and diabetes; care for diagnosed conditions; knowledge questions and twelve true-or-false statements on common beliefs (answered True, False or Don't know); three blood pressure readings and the waist. There is no blood sugar test.
- **Baseline during the census.** When the Administrator turns it on in Settings, every nth completed census household with an adult aged 35 to 79 is chosen (counted for each census pair from a different starting point), and the interview opens as soon as the census record is saved. The interval comes from the number of interviews wanted (a slider, 300 by default), the households expected in the census and the share with an adult aged 35 to 79. At the baseline the census blood pressure readings can be used.
- **Later rounds.** Up to four dates in Settings. "Draw the sample" chooses households at random from the Register and shares them among the census pairs, who see them under "KPC interviews to do", with the landmark and a link that opens the location in a maps app.
- **Report.** On the Reports page of the Administrator and the Promoters: each indicator by round with its 95% confidence interval (Wilson method), and, for blood pressure checked in the past 12 months, control on treatment and daily medicine-taking, the figure from home-visit records for the same 12 months, flagged when it falls outside the interval. A second table shows each true-or-false statement by round.
- **Independence.** Leader Neighbors, Trainers and the clinic never receive KPC records. A reading of 180/110 or more at a KPC interview makes a referral, as at the census.
- **Server:** run `server/update-0.32.sql` in the Supabase project `cmd-register`.

**Correction in build 0.32.** The test for a raised reading compared the lower blood pressure number with the date of the reading, so a reading such as 130/95 counted as normal. It now uses the lower number. Report figures for control fall as a result (in the example data, "On BP treatment and controlled" moved from 51% to 38%).

- **Try it with example data.** Every person and result is fictitious. Nothing is sent to a server, and records entered are lost when the page is closed.
- **Sign in.** Workers sign in with a sign-in name and PIN. Records are kept on the tablet (so they survive closing the app and work offline) and are sent to the project's Supabase database whenever there is a connection. Use test data only until the hosting location and data protection requirements are settled and the security has been independently reviewed.

## Who uses it

| Role | What the role does in the app |
| --- | --- |
| Leader Neighbor | Sees the day's due list, runs the home visit (checks and counselling in one flow), records the monthly group lesson |
| Leader Neighbor Trainer | Follows the work of the Leader Neighbors in one Care Group and observes home visits with a quality checklist |
| Promoter (CHO) | Enters fingerstick blood-sugar results, repeats raised blood pressure readings, follows referrals |
| Clinic | Sees the referral list and enters confirmation, laboratory results (fasting venous glucose or HbA1c), diagnosis, medicines and the next review date |
| Administrator | Reads the reports, adds workers and their PINs, and sets the programme start date and the settings |

## Rules built in

The blood pressure and referral rules follow section 4.4 of the demonstration narrative (version 7). The blood-sugar values are the WHO diagnostic values. The counselling text is a draft taken from the Care Group module outline. All of it needs review by clinical staff in Ghana and pre-testing before field use.

### Referral follow-up (from build 0.18)

A referral stays open until the clinic records the person as seen, or a Trainer or a Promoter closes it as **declined** or **seen elsewhere** (self-reported). A Leader Neighbor cannot close a referral.

- A follow-up entry records what has happened (not yet gone; went, but the clinic has not recorded it; went to another facility; will not go), the reasons for not going (several may be chosen), and the action agreed (return visit, companion from the corps, other) with a short note. Every entry is kept.
- A Leader Neighbor adds an entry from the due-list task or during a home visit, where it is required when the person has an open referral. A Trainer or a Promoter adds one from the Referrals list.
- After a referral is closed as declined, a raised reading creates no new routine referral for 90 days (`CFG.declineWait`), unless the person says in the visit that he or she is now willing to go. A warning sign, or a reading in the emergency or prompt range, always creates a new referral, whatever happened to an earlier one.
- Report section 5 separates seen at the Salvation Army facility, seen elsewhere, declined and still open, and lists the reasons given for not going.

### Stroke and heart attack survivors (from build 0.21)

- Step 2 of every home visit asks two history questions: "Has a health worker ever told you that you had a stroke?" and "Has a health worker ever told you that you had a heart attack?". Both start unanswered and must be answered. Once answered they show as "on record"; the Leader Neighbor can tap "Change the stroke and heart attack answers" at a later visit.
- A yes to either makes the person a survivor (`p.cvd = {st, mi, d}`). Recording a Stroke or Heart attack event sets the same flag.
- A survivor is followed like a person with a diagnosis: the household is on monthly visits, the person is in the Leader Neighbor's group-lesson cohort, and the medicine question is asked at every visit.
- When the answer to "taking the medicine every day?" is No, the visit asks "Which ones are being missed?" from the medicines on the clinic's record (for every person, survivor or not). The answer is saved with the visit (`v.missed`).
- The survivor version of the Household emergency plan page (`e_plan_s`) is shown at the first visit made while the person is flagged and at every third visit after. It comes after referral and medicine pages and counts toward the limit of three pages, so it waits for the next visit when those fill the limit.
- Reports, section 4: survivors identified, survivors with a statin or aspirin recorded as prescribed, and survivors taking all their medicines every day.
- From build 0.22: a survivor who says the medicine is not taken every day, or who has no medicine on the clinic's record and has not been seen at the facility since being flagged, gets a routine referral ("Survivor: medicine review"). The 30-day and 90-day limits on routine referrals apply, and none is added while another referral is open.
- Leader Neighbors do not advise starting aspirin or any other medicine. No server change is needed for this build.

### The census (from build 0.23)

The census is done once, before Care Groups are formed, by temporary Enumerators working in pairs. Each pair has one sign-in name and one tablet (the administrator adds pairs on the Workers page). The census screens are green and marked CENSUS, with one step per screen, the words to say in yellow boxes and the actions in blue boxes.

- **At the door:** the location (with its accuracy in metres), a description of the place, and the outcome: an adult is home and can talk, an adult is home but cannot talk now, the only adult home is too ill or unable to answer, no language in common (the language is recorded in `h.cen.lang`), only children are home, nobody home, refused, or vacant. All but the first and the last two go to the call-back list (`h.cen.why`).
- **Household:** head, phone, NHIS, the number of children under 18, and every adult aged 18 or older (name, sex, age, home now or out).
- **Each adult aged 35 or older who is home:** history of hypertension, diabetes, stroke and heart attack (and whether medicine is taken), pregnancy for women under 50, the two diabetes family-history questions, two blood pressure readings (a third if they differ by more than 10), height and waist. Adults under 35 get the hypertension and diabetes questions only, and the rest if either answer is yes.
- **Warning signs** are asked only when the reading is 180/110 or more. A referral is made at the census only for a warning sign, 180/110 or more, or raised pressure in pregnancy. Other raised readings wait for the Leader Neighbor's re-check.
- **Call-backs:** a house with nobody home stays on the pair's call-back list. An adult aged 35 or older who is out gets one call-back, and is then left for the Leader Neighbor.
- **Numbering:** each household gets a census number when it is saved (`C-` + three characters for the pair + a running number). The Care Group part is added when households are given to Leader Neighbors.
- **Data:** `h.cen = {st, d, by, gps:{lat,lon,acc}, lm, ph, kids, tries, cbTime}`; a census household has `h.ln` set to the Enumerator's id. People get `p.cen`, `p.ht`, `p.waist`, and the census reading in `p.bp` with `src:"census"` and the raw readings in `raw`. A person already on treatment at the census has `rxPre:true`, and the census date stands in for the unknown start date.
- **Administrator:** the Census tab shows progress by pair (completed, call-backs, refusals, location quality, share of readings ending in 0) and the counts needed to plan Care Groups. Census referrals appear on the clinic's and the administrator's Referrals lists.
- **Re-checks (from build 0.25):** a person with a raised reading at the census appears on the Promoters' "BP re-checks" list, with the house description and phone number, so that a Promoter can take the second reading in the weeks after the census. A second raised reading creates the referral. The server sends Promoters the census households, people, visits and referrals for this (run `server/update-0.25.sql`).
- **Units (from build 0.25):** the administrator chooses in Settings whether height, waist and weight are typed in centimetres and kilograms (the default) or in feet, inches and pounds (`CFG.units`, synced). Records are always stored in cm and kg.
- **Census map (from build 0.26):** the Administrator and the Promoters have a "Census map" tab, and each Enumerator pair a "Map" tab for its own households. Households are small squares on a background of buildings and roads: green (censused, no patient), blue (hypertension), red (diabetes), purple (both), grey (vacant), and an empty box for a house visited but not completed. Enumerators see only completed or not. Nothing about TB or HIV is shown. The code is in `src/map.js`; the built-in background for Nima and Mamobi is `map/default.js` (about 0.7 MB, loaded only when a map is opened).
- **Neighbor Groups and Care Group areas (from build 0.31):** on the Administrator's "Neighbor Groups" page the app proposes the Neighbor Groups (the neighbouring households one Leader Neighbor visits) from the census locations, balanced by adults aged 35 or older or by households, and draws an outline round each. "Set Neighbor Groups" pressed again gives another proposal; a single household can be moved to the group next door; "Fix Neighbor Groups" keeps them. The Neighbor Groups are then grouped into Care Group areas, one for each Trainer, by "Suggest areas" or by touching groups on the map and pressing "Assign LNT", each area with a boundary colour, and fixed with "Fix Care Group Boundaries". Each group's Leader Neighbor is then recorded from the adults aged 35 or older living in it. A fixed step can be changed only after the Administrator enters the sign-in PIN again (in example mode, the word "example"); before a change is saved the page states which households would move to a different Leader Neighbor, and each change is logged with who made it and when. Leader Neighbors and Trainers add later households with "Add a household": the location (from the tablet, or by touching the map) decides the Neighbor Group, a Leader Neighbor's additions wait for the Trainer to confirm, and anything outside the Trainer's area goes to the Administrator. Live mode needs `server/update-0.31.sql`.
- **Census map area (from build 0.27):** in the "Census map area" section the Administrator can replace the background: draw a rectangle on an online map (at most about 25 square kilometres), fetch buildings and roads from OpenStreetMap through the Overpass API (`overpass-api.de`, then `overpass.private.coffee`), check the preview, and use it. A GeoJSON file from overpass-turbo.eu can be uploaded instead. "Restore default map" brings back the built-in one. The trimmed map is stored in Supabase in pieces and each tablet downloads it once at its next sync (`server/update-0.27.sql`). Household locations are never changed. The illustrated guide is `docs/map-area-guide.pdf` (source: `docs/map-area-guide.html`). The code is in `src/maparea.js`; the chooser uses the Leaflet library kept in `lib/`.
- **Household map for Leader Neighbors and Trainers (from build 0.28):** a Leader Neighbor has a Map tab showing her own households on the map, and a Trainer sees the households of her Care Group, with a selector for one Leader Neighbor. Squares are coloured by visit schedule (monthly, or screening about three times a year), never by condition. Tapping a square shows the head of household, the house number, the description written at the census and the accuracy of the location, with buttons to open the household or to open the place in a maps app (which needs internet). Each household page has a "Where this house is" card with a small map. In the example data every household now has a census location on a real building in Nima, grouped so that each Leader Neighbor's households are neighbours.
- **Street names and landmarks (from build 0.29):** every map shows street names and landmarks as the user zooms in: mosques, churches, schools, clinics and hospitals, banks, markets and public toilets, each with a letter in a circle and its name where OpenStreetMap has one. They are part of the map file, so they work offline. The built-in map has 974 named road segments and 187 landmarks. A new map area fetched or uploaded by the Administrator includes the same kinds of landmark; a map saved before build 0.29 shows street names but no landmarks until it is fetched again. Map drawing is also much faster from this build.
- Map data is © OpenStreetMap contributors, under the Open Database Licence; the credit is shown on every map view.
- Census households are not in the reports until they are given to Leader Neighbors. The forming of Care Groups comes in a later build.
- **Server:** run `server/update-0.23.sql` once. It adds the Enumerator role and limits each pair to the households, people and referrals it entered.

### Optional modules: TB and HIV (from build 0.24)

Two switches in Settings (administrator only), both OFF by default and synced with the other settings (`CFG.mods`). With a module off, the app shows and asks nothing of it. Records already collected are kept and return when it is switched on. All module text is a draft for review, not yet pre-tested or clinically reviewed. The code is in `src/modules.js`.

**TB module**
- Step 1 of a home visit asks the four symptom questions (cough, fever, night sweats, weight loss) of every adult, unless the person was asked in the last 90 days, has an open TB referral or is on TB treatment.
- Any symptom creates a `tb` referral (to be seen within days), followed in the usual referral loop.
- The clinic entry records the test result, the treatment start date and the outcome (`p.tb = {asked, sym, posD, test, rx:{start,out}, contacts}`).
- A person on TB treatment is followed like a patient: monthly visits, the medicine question, reasons and their pages, and a question on whether the people in the house have been checked.
- Three counselling pages, two QIVC steps and a report section.

**HIV module**
- Once a year a Leader Neighbor or Trainer asks each adult, in private, whether they had an HIV test in the last 12 months (`p.hq = {d, ans, off}`). "Not asked today: we were not alone" records nothing, so the question returns at the next visit.
- For "no" or "never", the page is shown and a referral is offered (`hivtest`). No result is asked for, recorded or shown anywhere in the app.
- Support for a person on ART exists only when the person tells a worker and agrees to its being recorded, or the clinic enrols the person with consent. It is a separate record (`S.hv`, type `hv`: `{p, art, src, lnOk, consent}`).
- Who sees it: the clinic, Promoters and the Trainer. A Leader Neighbor sees it only with `lnOk`; the server sends her tablet an empty placeholder otherwise. The Administrator sees counts only.
- Neutral wording wherever a family member could read the screen: "medicine support" on the Due list, "Clinic medicine (private)" in the visit, "Test at the facility" for the referral. HIV pages and commitments are not shown in a person's visit history.
- Report: counts only, for the whole programme, shown to the Administrator and the clinic.
- **Server:** run `server/update-0.24.sql` once (after 0.18 and 0.23). It is needed only for the ART support record; the switches and the TB module work without it.

## The server (live mode)

The design is the same as the CBIO+ Home Visit Register's. The app never reads or writes tables directly: every table has Row Level Security switched on with no policies, and the app calls functions (in `server/setup.sql`) that check the worker's session and limit each role to its own records.

| Role | Sees and writes |
| --- | --- |
| Leader Neighbor | Her own households, the adults in them, their visits, referrals and events, and her group meetings |
| Leader Neighbor Trainer | Everything in her Care Group, and QIVCs of her Leader Neighbors |
| Promoter (CHO) | The Care Groups of her Trainers: readings, fingerstick results, referrals and QIVCs |
| Clinic | Everything: confirmations, laboratory results, medicines, referrals and events (not households) |
| Administrator | Everything, plus workers and settings |

When the clinic and a Leader Neighbor change the same person's record before syncing, both sets of blood pressure, blood sugar and habit readings are kept; other fields come from the newer copy. A referral changed on two tablets keeps every follow-up entry from both. On the server, only the clinic or the administrator can mark a referral as seen at the facility, and only a Trainer, a Promoter or the administrator can close one.

A project set up before build 0.18 needs [`server/update-0.18.sql`](server/update-0.18.sql) run once in the SQL Editor. It replaces two functions and changes no table.

### Setting up (once)

1. In Supabase, create a project (for example `cmd-register`). Open **SQL Editor**, paste the whole of [`server/setup.sql`](server/setup.sql) and run it. It can be run again safely.
2. Put the project URL and publishable key in `src/live.js` (`SERVER`), run `build.sh`, and change `VERSION` in `sw.js`.
3. Open the app, choose **First-time setup (administrator only)** and create the administrator. This works once.
4. As administrator, set the date home visits started (Settings), then add workers (Workers): Promoters first, then Trainers (each starts a Care Group), then Leader Neighbors, and clinic users.

### Keeping the database awake

Supabase pauses a Free Plan project after about 7 days without database activity. The workflow in `.github/workflows/keepalive.yml` calls the small `cmd_ping` function every 3 days, using the address and key in `src/live.js`. Run it by hand from the Actions tab (Keep the database awake, then Run workflow). GitHub turns off scheduled workflows in a repository with no commits for 60 days and sends an email first; turning it back on is one click. A paid Supabase plan is never paused and also has daily backups.

## Files

- `index.html` is the whole app. It is built from the files in `src/` by `build.sh`: `data.js` (rules and example data), `qivc.js` (quality checklists), `ui.js` (screens) and `live.js` (sign-in, storage on the tablet and sync).
- `server/setup.sql` sets up the Supabase database.
- `sw.js` and `manifest.webmanifest` let a tablet keep the app for use without a connection.

Change `VERSION` in `sw.js` whenever `index.html` changes, so tablets fetch the new files.

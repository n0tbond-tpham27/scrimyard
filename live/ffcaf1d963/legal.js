var x=Object.defineProperty;var B=(a,r)=>{for(var d in r)x(a,d,{get:r[d],enumerable:!0})};var _={};B(_,{LEGAL_PAGES:()=>f,UPDATED:()=>L,mountLegal:()=>U});import{m1_0 as m,m1_1 as t,m1_2 as Y,m1_3 as ae,m1_4 as re,m1_5 as se,m1_6 as ie}from"./boot.js";import{m9_0 as R,m9_1 as le,m9_2 as de,m9_3 as ce,m9_4 as ue,m9_5 as me,m9_6 as pe,m9_7 as ye,m9_8 as fe,m9_9 as ge,m9_a as be}from"./core.js";import{mg_0 as ve,mg_1 as Ie,mg_2 as Oe,mg_3 as F,mg_4 as Ee,mg_5 as Se,mg_6 as ke,mg_7 as Ae,mg_8 as Re,mg_9 as Ne,mg_a as Le,mg_b as Ce}from"./core.js";import{ma_0 as u,ma_1 as Ye,ma_2 as h,ma_3 as l}from"./core.js";import{mj_0 as He,mj_1 as Ue,mj_2 as _e,mj_3 as Ge,mj_4 as xe,mj_5 as N,mj_6 as P,mj_7 as H}from"./core.js";var L="23 December 2026",M="biobuzz-drive",y=()=>t("em",{},"FIRST"),e=(...a)=>t("p",{},a),i=(...a)=>t("ul",{},a.filter(Boolean).map(r=>t("li",{},r))),o=(a,...r)=>t("section",{},t("h3",{},a),r),c=(a,r)=>t("a",{href:a,target:"_blank",rel:"noopener noreferrer"},r),E=()=>u?l?t("p",{class:"lg-contact"},"Open an issue on ",c(u,"our GitHub page"),". Everyone can read issues, so leave private details out."):t("p",{class:"lg-contact"},"Write to ",/^https:\/\//.test(u)?c(u,u):t("a",{href:"mailto:"+u},u),"."):t("p",{class:"lg-contact"},"Contact details will be added before public release."),j=a=>[e("Scrimyard is a free driving simulator for practice and fun. Play fair, treat people well, and do not treat it as a referee. By using it you agree to these terms."),o("What this is",e("A browser game made by FTC team 36789 Lambda Robotics, students in Vietnam. It lets you drive FTC robots on a copy of the 2026-27 BIOBUZZ field. There is nothing to buy"+(h?".":" and no account to make in the game.")),e("It is unofficial. ",y()," did not make, check or approve it, and neither did the other teams and companies whose robots appear in it.")),o("Who can use it",e("Anyone can play alone. If you are a minor, and the law where you live asks for it, get the OK of a parent, guardian or teacher first."),e(h?"Online play runs on the server that sent you this page. The person or team who runs it decides who may join, and their school or event rules apply too.":l?"This version is single-player: you play alone or with and against AI drivers.":"Online rooms run on the site that hosts this page, so everyone in a room needs to meet that site’s age limit. If you are younger, play against the AI instead.")),!l&&o("Fair play and chat",e("In online rooms you agree to:"),i("be kind: no insults, threats, harassment, hate or sexual content","keep private details out of names and chat, both yours and other people’s","use a name that does not pretend to be another person, team or official","leave the software of other players and the service alone: no flooding, breaking in or modified clients"),h?[e("If someone behaves badly, mute them, leave the room, or report them. Reports go to whoever runs this server. Nobody watches rooms live, so tell an adult or the organiser if something is urgent."),e("In ranked matches, leaving early or not showing up can cost you the match, and leaving during a match counts as a loss.")]:e("Nobody moderates the rooms. If someone behaves badly, leave the room and open a new one that is not listed. The person who shares this page can also withdraw access to it.")),o("Robots and trademarks",e("Each robot design belongs to the team or company that made it. Names and trademarks belong to their owners. Playing the game gives you no rights to any of them, so ask the owner before you reuse a design. ",a("credits","See who made what"),"."),e("Is one of these robots yours? ",a("owners","Ask for a correction or removal"),".")),o("Accuracy",e("We work to match the real field, robots and rules, and some numbers are still estimates. The garage lists which ones. The game’s scores and penalties are not rulings."),i("For rules, use the official Competition Manual, the official Q&A and the referees at your event.","Do not use the game to decide whether a real robot is safe, legal or strong enough. Test the real robot, with people around who know how.")),o("No warranty",e("The game comes as it is. It may have bugs, change, lose saved results or go offline, and we do not promise that it will suit your purpose.")),o("Our responsibility",e("This is a free student project. As far as the law allows, we are not responsible for losses that come from using the game or relying on its results. Nothing here removes rights that the law gives you or limits responsibility that the law does not let us limit.")),o("Changes",e("We may change the game or these terms. The date at the top of this page shows the latest change. If you do not agree with a change, stop using the game.")),o("Contact",E())],V=()=>[o("Online play on this server",e("Opening the Online screen makes a driver for you on this server. It keeps:"),i("a random ID, the driver name and team number you chose, and your region if you set one","a scrambled copy of the key that signs you in, and of your passphrase if you set one","your ratings, matches and results, with the times you played","replays: the stick and button inputs of every driver in a match","reports that players send about names, messages or play"),e("It does not ask for an email address or real name, and it does not keep chat. It uses your network address while you are connected, to stop flooding, and does not write it down. A company that hosts the server may log it.")),o("What others can see",e("Other drivers see your name, number, robot, rating and results. People in your room also see your messages and how you drive. Rankings are open to everyone on this server.")),o("Add your robot form",e("If you send a robot, this server keeps your answers: the team, the links, the credit, where to write to you, and your notes. Only the people who run the server read them. They delete them when you ask.")),o("Delete your driver",e("Open Online, then the Driver tab, and choose to delete your driver. Your name, ratings and key are removed. Matches you played stay in other people’s history without your name.")),o("Who runs this server",e("Whoever started it: a team, a school or an event. Ask them about the data it holds. On an ordinary Wi-Fi address that starts with http, someone on the same network could read what is sent, so do not use a passphrase that you use anywhere else."))],q=()=>{let a=t("p",{class:"lg-status",role:"status"}),r=t("div",{class:"lg-act"}),d=()=>{r.replaceChildren(m("Yes, delete it all",g),m("Keep it",p)),a.textContent="This deletes your settings, controls, match history, ranked rating, drill records, licence, unlocked looks, ghosts, replays, driving numbers, current event and online name."+(h?" It also removes the key that signs you in to this server, so delete your driver on the Driver tab first if you want that gone too.":"")+" It cannot be undone.",r.lastChild.focus()},p=n=>{r.replaceChildren(m("Delete saved data",d)),a.textContent="",n&&r.firstChild.focus()},g=async()=>{await import("./shared.js").then(n=>n.n3h).then(n=>n.wipe()).catch(()=>{});try{Object.keys(localStorage).filter(n=>n.startsWith(M)).forEach(n=>localStorage.removeItem(n))}catch{p(),a.textContent="This browser does not let the game save anything, so there is nothing to delete.";return}location.reload()};return p(),[e(h?"The game has no ads, analytics or cookies of its own. What you do alone stays in your browser. Online play keeps a driver, your ratings and your matches on the server that sent you this page.":l?"The game has no accounts, ads, analytics or cookies of its own. What it saves stays in your browser.":"The game has no accounts, ads, analytics or cookies of its own. What it saves stays in your browser. Online rooms share what you do with the other people in the room."),o("Saved on your device",e("The game uses your browser’s local storage for:"),i("settings, controls, your last match setup, chosen robot and the team number you typed","your last 50 matches, best results and drill records","replays of your last 30 matches and of those you marked: where robots and balls were, the score, and how you moved the drive and turn sticks","for “Your driving”: about 40 numbers on how you drove in each of your last 60 matches, such as speed, stops and ways, and a rough map of where you were","for the match analysis: where all robots drove and shot in your last 8 matches, and a few numbers for each of your last 60","your ranked matches, ratings and seasons, and the inputs you gave in the last five ranked matches","your driver licence, feats, robot goals and looks","results of the daily drill, daily match and weekly cup, and ghosts, which are recordings of where a robot drove","for playing together on one device: the robots, sides, numbers and keys you chose last, and best times of the races","how long you have been driving, so that it can suggest a break after about an hour","the event you are playing, if you started one",!l&&"the name you typed for online rooms, and whether you list your room",h&&"a key that signs you in to this server on this device"),e(h?"Your settings, records and licence are not sent to the server. If":"None of this is sent to us. If your browser blocks storage, the game still works and forgets these when you close it."),e("A ghost code, a ranked proof, a replay or another saved file leaves your device only if you copy, save or share it. A ghost code holds the path, the robot, the drill, the result and the team number you typed. A ranked proof holds the robots, the score and what you did with the sticks and buttons. A shared replay holds the robots, their paths, the score and the team number you typed, but no names, no date and nothing about your sticks. Videos and pictures of a replay are made on your device."),l&&e("Your browser also keeps a copy of the game’s own files, so that the next visit starts faster, in most browsers even without a connection.")),o("Delete it",e("You can delete everything the game saved here. The game then reloads with fresh settings. Clearing this site’s data in your browser does the same."),r,a),...h?V():l?[o("The site that hosts this page",e("The game is hosted on GitHub Pages. GitHub, Inc. sees visits, and says it logs visitors’ IP addresses for security. It has its own privacy statement."),e(c("https://docs.github.com/site-policy/privacy-policies/github-privacy-statement","GitHub privacy statement"))),o("Add your robot",e("The form sends nothing by itself. If you choose to post your robot on GitHub, your post and your GitHub name are public there."))]:[o("Online rooms",e("Only if you use online play, these go through the host’s servers to the people in your room:"),i("the name you typed","your robot, AUTO routine, seat, and whether you are ready","your driving inputs, and the match itself from the player who hosts it","your chat messages","an ID that the host makes for you, so that you can get your robot back if you reconnect. It is not your name or email address"),e("If you list your room, everyone who has this page open can see its code, your room name and how many people are driving. The game does not save chat or matches from rooms on a server, but people in the room can copy or record what they see. Do not share private details.")),o("The site that hosts this page",e("Like any web host, the site that hosts this page sees visits, and it has its own terms and privacy policy."))],!h&&o("Fonts",e("The page asks Google Fonts for its two typefaces. If your browser loads them, Google receives your IP address and browser details. ",c("https://developers.google.com/fonts/faq/privacy","Google Fonts and privacy"))),o("Children",e("The game never asks for a real name, age, email address, photo or location. "+(l?"The only thing it asks about you is a team number, and that is optional.":"The two things you can type about yourself are a team number and a room name, and both are optional. Please do not put a child’s full name in either.")),e(h?"If you are a minor, ask a parent, guardian or teacher before you play online here. If":(l?"":"Online rooms are for people who meet the host’s age limit. ")+"If you think a child has shared private details with us, contact us and we will delete anything we hold.")),o("Selling data",e("We do not sell personal data, and we do not share it for advertising.")),o("Questions",E())]};var z={vespa:"Shown with permission from FTC Team 19705 WXYZ, whose published CAD is the original source.","wxyz-ri3d":"Shown with permission from FTC Team 19705 WXYZ, whose published CAD is the original source."},K=a=>t("li",{},t("b",{},a.name),t("span",{},N(a).who),t("span",{},F(a)?"Robot of Lambda Robotics. Its CAD is not published.":z[a.id]||a.source?.licence||"Published by its maker. We have not recorded a licence for it."),t("span",{class:"lg-links"},N(a).links.map(([r,d])=>t("a",{class:"lg-src",href:d,target:"_blank",rel:"noopener noreferrer","aria-label":`${r} for ${a.name}`},Y("link",20),r)))),v=(a,r)=>t("details",{},t("summary",{},a),t("div",{class:"lg-lic"},r.trim().split(/\n\s*\n/).map(d=>t("p",{},d.replace(/\s+/g," ").trim())))),X=a=>[e("This game exists because teams and companies share their work. Thank you to all of them."),o("Not affiliated",e("Scrimyard is not affiliated with or endorsed by ",y(),", its sponsors, AndyMark, goBILDA, SWYFT Robotics or any team shown here, apart from Lambda Robotics, which makes it."),e(y(),"®, ",y(),"® Tech Challenge and BIOBUZZ™ are trademarks of For Inspiration and Recognition of Science and Technology (",y(),"). Other names belong to their owners.")),o("Robots",e("We made a lighter model of each robot for the browser, from its published files unless noted, and added our own estimates where the maker gives no number. Any mistakes in that are ours."),t("ul",{class:"lg-bots"},R().map(K)),e("Something wrong? ",a("owners","Tell us"),".")),o("Field",e("The field model is converted from the official BIOBUZZ field CAD (AndyMark am-5850), which ",y()," publishes for teams. Rules and point values follow the Competition Manual."),e(c("https://ftc-resources.firstinspires.org/ftc/field/field-cad-step","Official field CAD"))),o("Software",t("ul",{class:"lg-bots"},t("li",{},t("b",{},"three.js"),t("span",{},"Draws the 3D view. MIT License, © 2010-2026 three.js authors.")),t("li",{},t("b",{},"Rapier"),t("span",{},"Runs the physics. Apache License 2.0, © 2020 Dimforge EURL.")),t("li",{},t("b",{},"meshoptimizer decoder"),t("span",{},"Comes with three.js. MIT License, © 2016-2026 Arseny Kapoulkine.")),t("li",{},t("b",{},"SDL_GameControllerDB"),t("span",{},"Button layouts of controllers, shortened and changed for this game. zlib License, © 1997-2025 Sam Lantinga."),c("https://github.com/mdqinc/SDL_GameControllerDB","Project page")))),o("Sound",e("The game makes every sound and the background music itself; nothing is a recording. When each match signal sounds follows the Competition Manual, but the signals are our own versions, not the ones played at official events. The bugle call at the start is ours too, in the manner of the old cavalry calls.")),o("Fonts",e("Served by Google Fonts under the SIL Open Font License 1.1."),t("ul",{class:"lg-bots"},t("li",{},t("b",{},"Gasoek One"),t("span",{},"© 2022 The Gasoek Project Authors"),c("https://github.com/JAMO-TYPEFACE/Gasoek","Project page")),t("li",{},t("b",{},"Barlow Semi Condensed"),t("span",{},"© 2017 The Barlow Project Authors"),c("https://github.com/jpt/barlow","Project page"))),e(c("https://openfontlicense.org","Open Font License"))),o("Full licence texts",v("three.js: MIT License",I.three),v("meshoptimizer: MIT License",I.meshopt),v("Rapier: Apache License 2.0",I.rapier),v("SDL_GameControllerDB: zlib License",I.sdl),R().some(r=>r.id==="mona-shores")&&v("Mona Shores repository: FTC SDK licence",I.ftcsdk))],Z=a=>[e("If your team or company made a robot in this game, you decide whether it stays. Ask us to correct it, change the credit or take it out."),o("What to send",i("the robot’s name as the garage shows it","your team number or company, and your role there","what you want: a correction, a different credit, a newer model, or removal","for a correction, the right number or a link to the right file","a way for us to check that you speak for the team, such as a message from the team’s public account or address"),e("You do not need to give a reason for a removal. If you are a student, a coach or mentor can write for you.")),o("What we do",i("Removal: once we know that the request comes from the owner, we take the robot out as soon as we can and publish the game without it. We do not argue about it.","Correction: we fix the credit or number, or tell you why we think it is right.","If a request takes time to check, we hide the robot while we do."),e("A page that somebody already has open keeps the old version until it reloads.")),o("Add your robot",e("You are welcome to send a robot that is not here yet. Fill in the form with a link to a STEP or GLB file, and tell us how you want to be credited. Only send work that your team may share."),t("div",{class:"lg-act"},m("Add your robot",()=>P(O,()=>O.legal("owners")),{cls:"go",ic:"wrench"}),m("See all teams",()=>H(O)))),o("Other rights",e("The same way works for a trademark, a picture or any other work of yours in the game. ",a("credits","See the credits"),".")),o("Where to write",E())],J=a=>[t("p",{class:"lg-draft"},"Draft. No tournament is planned yet, and these rules can change until one is announced."),e("These rules are for tournaments and other organised matches in Scrimyard. The ",a("terms","terms of use")," apply too."),o("Conduct",i("Show Gracious Professionalism: compete hard and treat everyone with respect.","No harassment, hate, threats or sexual content, in chat, names or streams.","Win and lose politely, and help newcomers.","Tell the organiser if somebody makes you or another player feel unsafe. They act on it first and sort out the match later.")),o("Entering",i("Each event says who can enter, by when, and on what devices.","Players must meet the age limit of the service that hosts the rooms.","Where that service allows minors, they take part only with the OK of a parent, guardian or teacher.","One person, one entry. Use the same name all event.")),o("Fair matches",i("Use the public version of the game with nothing changed in it.","No macros or scripts that drive for you. Remapped keys, any controller and accessibility tools are fine.","Drive AUTO with a routine, not by hand.","No deliberate disconnects, and no agreed results.","If you find a bug that gives an advantage, report it and do not use it.")),o("Results",e("One player’s computer runs each online match, and the game cannot prove that a result is genuine. So for matches that count:"),i("a neutral person hosts the room where possible","both sides take a screenshot of the results screen","the organiser’s record is the final one")),o("Disputes",i("Raise a problem before the next match starts, or within 15 minutes after the last one.","Say what happened and send your screenshot or recording.","An organiser who is not on either side decides, and gives a short reason.","If the connection fails before the end, replay the match unless both sides agree on a result.")),o("Penalties",e("Depending on how serious it is: a warning, a replay, a lost match, or removal from the event. You hear why, and you can ask once for a second organiser to look at it.")),o("Streaming and recording",i("The organiser says before entry whether matches are streamed or recorded, and where.","Your room name and chat can appear on a stream. Voice and camera are always optional, and only used with your consent.","For a minor, a parent or guardian gives that consent in writing.","You can ask for your name or voice to be taken out later. The organiser does that where they control the video.")),o("Prizes",e("Any prizes, and their conditions, are announced before entry opens. Entry is free unless the announcement says otherwise.")),o("Contact",E())],f=[{id:"terms",name:"Terms",title:"Terms of use",build:j},{id:"privacy",name:"Privacy",title:"Privacy",build:q},{id:"credits",name:"Credits",title:"Credits and licences",build:X},{id:"owners",name:"Robot owners",title:"Robot owners",build:Z},{id:"community",name:"Community rules",title:"Community rules",build:J}].filter(a=>!(l&&a.id==="community")),O,Q,$=()=>Q||=new Promise(a=>{let r=t("link",{rel:"stylesheet",href:new URL("./legal.css",import.meta.url).href});r.onload=r.onerror=a,document.head.append(r)});function U(a,r,d="terms",{onBack:p=()=>r.go("menu")}={}){O=r,$(),a.classList.add("screen","legal");let g=t("h2",{tabindex:"-1"}),n=t("p",{class:"lg-date"},"Last changed "+L),C=t("div",{class:"lg-text"}),S=t("div",{class:"lg-doc scroll",tabindex:"0",role:"region","aria-label":"Page text"},t("article",{},n,C)),D=t("nav",{class:"lg-nav","aria-label":"Terms and credits"},f.map(s=>t("button",{type:"button","data-id":s.id,onclick:()=>b(s.id)},s.title))),k=t("select",{class:"lg-pick","aria-label":"Page",onchange:()=>b(k.value,!1)},f.map(s=>t("option",{value:s.id},s.title))),G=(s,A)=>t("button",{type:"button",class:"lg-link",onclick:()=>b(s)},A);function b(s,A=!0){let w=f.find(T=>T.id===s)||f[0];g.textContent=w.title,k.value=w.id,S.setAttribute("aria-label",w.title);for(let T of D.children)T.dataset.id===w.id?T.setAttribute("aria-current","page"):T.removeAttribute("aria-current");C.replaceChildren(...w.build(G).flat(3).filter(Boolean)),S.scrollTop=0,A&&g.focus({preventScroll:!0})}let W=s=>{s.key==="Escape"&&(s.stopPropagation(),p())};return a.addEventListener("keydown",W),a.replaceChildren(t("header",{class:"topbar"},m("Back",p,{ic:"back",cls:"flat"}),g),D,k,S),b(d,!1),{show:b,unmount(){a.removeEventListener("keydown",W),a.replaceChildren(),a.classList.remove("screen","legal")}}}var I={sdl:`
Copyright (C) 1997-2025 Sam Lantinga <slouken@libsdl.org>
  
This software is provided 'as-is', without any express or implied
warranty.  In no event will the authors be held liable for any damages
arising from the use of this software.

Permission is granted to anyone to use this software for any purpose,
including commercial applications, and to alter it and redistribute it
freely, subject to the following restrictions:
  
1. The origin of this software must not be misrepresented; you must not
   claim that you wrote the original software. If you use this software
   in a product, an acknowledgment in the product documentation would be
   appreciated but is not required. 
2. Altered source versions must be plainly marked as such, and must not be
   misrepresented as being the original software.
3. This notice may not be removed or altered from any source distribution.
`,three:`
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
`,meshopt:`
MIT License

Copyright (c) 2016-2026 Arseny Kapoulkine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`,rapier:`
Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright 2020 Dimforge EURL

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
`,ftcsdk:`
Copyright (c) 2014-2022 FIRST.  All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted (subject to the limitations in the disclaimer below) provided that
the following conditions are met:

Redistributions of source code must retain the above copyright notice, this list
of conditions and the following disclaimer.

Redistributions in binary form must reproduce the above copyright notice, this
list of conditions and the following disclaimer in the documentation and/or
other materials provided with the distribution.

Neither the name of FIRST nor the names of its contributors
may be used to endorse or promote products derived from this software without
specific prior written permission.

NO EXPRESS OR IMPLIED LICENSES TO ANY PARTY'S PATENT RIGHTS ARE GRANTED BY THIS
LICENSE. THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS
IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
`};export{f as m46_0,L as m46_1,U as m46_2,_ as n46};
//# sourceMappingURL=legal.js.map

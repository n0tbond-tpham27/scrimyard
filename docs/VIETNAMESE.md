# Vietnamese

English is what the code says. Vietnamese is laid over it, only for players who want it.

- **Who sees it:** everybody who chooses it: "English / Tiếng Việt" on the first page, or Settings, Game. Nobody gets it without choosing, until the list "Please check" below has been read by a native speaker. Then set `AUTO = true` in `src/ui/lang.js`: from then on a new visitor whose browser has Vietnamese as its first language starts in Vietnamese. The choice is kept with the other settings (`prefs.lang`: `''` = not chosen, `en`, `vi`). It changes at once, also in the middle of a match.
- **Files:** `src/ui/lang.js` does the work (its first lines say how). `src/ui/vi.js` and `src/ui/vi/*.js` are the dictionary, one file per part of the game. They are loaded only in Vietnamese, in the published copy as one file `vi.js`.
- **No sentence, no harm:** what is not in the dictionary stays English.
- **Stays English on purpose:** the pages Terms, Privacy, Credits, Robot owners (one Vietnamese line on top says so), the technical notes in "Where these numbers come from" in the garage, names of robots, teams and players, names on controllers, what is sent to GitHub.

## Adding or changing sentences
1. Write the English in the code as always. Nothing else to do there, as long as the text goes through `h()`, `textContent`, `append` or an `aria-label`. For a text that is set many times a second use `put(element, text)`. For text on a canvas use `say(text)`.
2. `node src/viet-list.mjs --all` (private tree, from its root) lists every sentence without Vietnamese. Add it to the file of its part in `src/ui/vi/`: `'English': 'Tiếng Việt',`.
3. Placeholders: `'{a} fouled {b}': '{a} phạm lỗi với {b}'`. `{n}` and `{m}` match numbers only, `{k}` a key or button, every other letter anything. What a placeholder catches is translated as well. The Vietnamese may use them in another order, or leave them out. `{shoot}`, `{flower}` and other whole words are button pictures: keep them.
4. English glues an "s" to words (`${n} ball${n === 1 ? '' : 's'}`). Write one entry for each form: `'{n} ball'` and `'{n} balls'`.
5. Text with Vietnamese letters counts as translated already. The exception are sentences with a name in them ("Paused by Đức"): they are found by patterns that have a word which no Vietnamese sentence has. So a pattern with a placeholder for a name needs at least one such word ("{a} online" would not do).
6. A bare number of seconds ("7.5 s") stays as it is, in sentences it is "7.5 giây". One word, two meanings: `say('Load', 'wheel')` in the code, `'Load%wheel'` in the dictionary.
7. Tests: `test/lang.test.mjs`, `test/lang-made.test.mjs` (sentences the analysis, Your driving and the lab put together), `src/front/viet.mjs` (all pages in the browser: cut text, missing sentences, switching).

Fonts: Barlow Semi Condensed has all Vietnamese letters. Gasoek One, the headline font, has not (no ă, ơ, ư, no tone marks), so headlines use Dela Gothic One in Vietnamese: as heavy, same feeling, SIL Open Font License, loaded from Google Fonts only then. Headlines get a line height of 1.22, so that marks above and below (Ế, Ộ) are not cut.

## Word list
Tone: simple, friendly, for students of 13 to 18. The player is "bạn". AI drivers are "AI" or "bot", never "máy".

**In English, as in the game manual and as teams say it:** AUTO, TELEOP, HIVE, CELL, FLOWER, POLLEN, NECTAR, TIP, GARDEN, LOADING ZONE, LEAVE, PARK, PIN, SWARM, POLLINATOR, RP, RS, Ranking, MAJOR FOUL, RED CARD, DISQUALIFIED, SCORING ELEMENT, ALLIANCE selection, playoff, human player, driver station, preload, match loader, intake, flywheel, turret, hood, deflector, mecanum drive, tank drive, auto-aim, field centric, robot centric, telemetry, cycle, dead zone, trigger, bumper, D-pad, ghost, draft, seed. No plural s in Vietnamese: "3 TIP", "hai FLOWER".
**Buttons on the touch screen stay as they are:** Shoot, Spin up, Flower, Nectar, Reverse, Intake, Aim. What they say about the state is Vietnamese (Quá xa, Sai phía, Kẹt bóng, Đủ tốc).

| English | Vietnamese |
|---|---|
| Red, Blue | Đỏ, Xanh |
| alliance / partner / opponent | liên minh / đồng đội / đối thủ |
| match / practice | trận, trận đấu / luyện tập |
| ball, balls | quả, bóng ("nhặt bóng", "4 quả") |
| shoot / miss / in | bắn / trượt / vào |
| pick up, collect | nhặt (the intake: hút) |
| a TIP, to tip | TIP, lật HIVE |
| "3 to tip" | còn 3 quả |
| foul / warning / card | lỗi, phạm lỗi / nhắc nhở / thẻ |
| defence, defender | phòng thủ, robot phòng thủ |
| points / score | điểm / tỉ số |
| volley | loạt bắn |
| load (one trip with balls) | lượt bóng |
| run (one try) | lượt |
| AUTO routine | chương trình AUTO |
| "Drive it yourself" (in AUTO) | "Bạn tự lái" |
| field / floor, TILE | sân / sàn, ô sàn |
| HIVE balance: official, varied, loose | chuẩn, thay đổi, nhạy |
| Easy, Medium, Hard | Dễ, Vừa, Khó ("bot mức Vừa") |
| Ranked / Climb | Đấu hạng / Leo hạng |
| rank, division / rating | hạng / điểm trình độ |
| placement match | trận phân hạng |
| Leaderboard / Records | Bảng xếp hạng / Kỷ lục |
| Event / Cup | Giải đấu / Cúp |
| Tournament (own team, one device) / drive-off | Giải nội bộ / Thi lái lần lượt |
| Drills / Driving lesson | Bài tập / Bài học lái |
| Licence, class / Feats | Bằng lái, hạng / Thành tích |
| Replay | Xem lại, bản xem lại |
| Garage / Workshop | Gara / Xưởng |
| host / room | chủ phòng / phòng |
| stick / controller | cần / tay cầm |
| the display (of the match) | thông tin |
| file / save / copy | tệp / lưu / chép |
| middle of ... (median) | trung vị |
| too close to call | chưa kết luận được |

## Please check
For a native speaker. These are the choices we are least sure of; the first ones matter most, because everybody sees them. To change one, search for the English in `src/ui/vi/`.

1. **Touch buttons in English** (Shoot, Spin up, Flower, Nectar, Reverse). Or better "Bắn", "Nhả bóng"? To change: `'Shoot': 'Shoot'` in `home.js`.
2. "Practice like it counts." → "Tập như thi thật."
3. "Driving lesson" → "Bài học lái" (or "Học lái"?)
4. "Garage" → "Gara"; "You" (the tab) → "Bạn"
5. "Ranked" → "Đấu hạng"; "Climb" → "Leo hạng" (or "Leo rank"?)
6. "3 to tip" → "còn 3 quả"; "Tip coming" → "Sắp lật"; "Tipping" → "Đang lật"
7. "Spinning" on the small button → "Quay…"; "At speed" → "Đủ tốc"
8. "alliance" → "liên minh"; "partner" → "đồng đội"
9. "Your robot drives itself. You take over in 8 s." → "Robot tự chạy. Bạn lái sau 8 giây."
10. "AUTO routine" → "chương trình AUTO"
11. "Drivers ready" → "Driver chuẩn bị"; "Two minutes. Go." → "Hai phút. Chơi thôi."
12. "Hide the display" → "Ẩn thông tin"
13. "Run it back" (play again) → "Chơi lại ngay"
14. "Arcade drive" → "Lái kiểu arcade"
15. "Defence on you" → "Phòng thủ nhắm vào bạn"
16. "HIVE balance: Loose" → "Nhạy"; "Varied" → "Thay đổi"
17. "Beat the defender" → "Vượt robot phòng thủ"; "Park under pressure" → "PARK khi bị chặn"
18. "volley" → "loạt bắn"; "load" → "lượt bóng"
19. "Licence" → "Bằng lái"; "Learner's licence" → "Bằng tập sự"
20. "Feats" → "Thành tích"; "Giant killer" → "Hạ gục khổng lồ"; "Slip the PIN" → "Thoát PIN"
21. "Pollinator" (a feat) → "Người thụ phấn"; "Swarm" → "Bầy ong"
22. "rating" → "điểm trình độ"; "division" → "hạng"
23. "an even match" → "trận cân sức"
24. "Turning points" (analysis) → "Bước ngoặt"; "Points left on the table" → "Điểm đã bỏ lỡ"
25. "creeping along" → "bò chậm"; "swinging left and right" → "lạng trái lạng phải"
26. "middle of 7 loads" → "trung vị của 7 lượt bóng" (is "trung vị" too hard for 13-year-olds?)
27. "That can be luck." → "Có thể chỉ là may rủi."
28. "Same luck for everybody" (leaderboard) → "cùng may rủi cho mọi người"
29. "Simplified body" → "Thân robot đơn giản hóa"
30. "Starter bots" → "Robot cơ bản"
31. "too close to call" (lab) → "chưa kết luận được"
32. "You win. Act surprised." → "Bạn thắng. Làm bộ ngạc nhiên đi." and the other jokes at the end of a match and while loading (`Tipped.` to `Dead even. Again?` in `home.js`): are they funny, or strange?
33. "Zip-tying the last thing" → "Đang rút dây zip-tie cuối cùng"; "3 mm hex key" → "lục giác 3 mm"
34. "These pages are in English only, and the English text is the one that counts." → "Các trang này chỉ có bản tiếng Anh, và bản tiếng Anh là bản có hiệu lực."
35. "Wait for me" (quick phrase in a room) → "Chờ mình với"; "I tip, you feed" → "Mình lật, bạn đưa bóng"
36. "Tournament" → "Giải nội bộ" (so that it differs from Event, "Giải đấu"); "Drive-off" → "Thi lái lần lượt"; "Has to go" → "Phải về"; "walk-over" → "xử thắng"

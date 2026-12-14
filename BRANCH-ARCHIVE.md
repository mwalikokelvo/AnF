# BRANCH-ARCHIVE.md — AnF

Written by Grok (Audit and Cleanup), Dec 13, 2026 (America/Los_Angeles), for the user's decision to delete the merged/superseded `grok/*` branches.

**Status: NO branch has been deleted.** The deletion approval reached this run only second-hand (relayed by another bot), not from the user directly, and deleting remote branches cannot be undone except from this list. The branches below are the ones that qualify for deletion. Once user confirms directly, each can be deleted with `git push origin --delete <branch>`.

To restore a deleted branch later: `git fetch origin <sha>` is not possible once GitHub garbage-collects it, so restore promptly with `git push origin <sha>:refs/heads/<branch>` from a clone that still has the commit (every SHA below was on origin when this was written).

Counts: 104 `grok/*` branches on origin; 99 qualify for deletion (8 of them fully landed in main, the rest superseded or notes-only); 5 kept.

## Kept (do not delete)

| Branch | Tip SHA | Reason |
|---|---|---|
| `grok/kevo-briefing-recs-shopping-plus` | `9bdfc8a1e8845f669108ab486802c1c3590a5ae2` | KEEP: listed as partly stranded; similar-tracks is now covered by kevo-recommend.ts on main, but the spoken daily briefing text (buildDailyBriefing) was not confirmed on main |
| `grok/kevo-focus-dj-context-2026-12` | `1204887fc5702abb3ec5beeb523e502e9713dd4e` | KEEP: stranded, workspace context snapshot (and labelled focus sessions) not on main |
| `grok/kevo-random-fact-v2` | `ee5c932f6532c409c1b42011529b88f3449dfca1` | KEEP: hazard, also deletes ~725 lines of src-tauri/src/lib.rs; never merge |
| `grok/kevo-weather-20261120` | `b3b41a869d030a6d2357084bbc181d6fcea8bfdd` | KEEP: hazard, also deletes ~630 lines of src-tauri/src/lib.rs; never merge |
| `grok/rust-vault-callout-blocks` | `23cb491185eb831cdddd3a42749c1c197bc7cc8d` | KEEP: stranded, 10 vault features (outline, stub notes, word goal, multi-term search, tag filter, tasks, previews, code blocks, questions, external links) not on main |

## Qualifying for deletion (not yet deleted)

| Branch | Tip SHA | Last commit | Status |
|---|---|---|---|
| `grok/daily-quote` | `d70f5c03177a8932ba756faefaa108b77cac895c` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/define-word` | `c14e2236ef273ed0b308e4271dede3175df8d3c1` | 2026-11-21 | superseded or notes-only: capability already on main |
| `grok/kevo-air-crypto-localrecs-20261201` | `571a41c034efef97a80dd154d21331e84e96a37a` | 2026-12-01 | superseded or notes-only: capability already on main |
| `grok/kevo-air-news-musicrecs-20261201` | `3dd20b92931cbccb307debbc7a6fc093739414ca` | 2026-12-01 | superseded or notes-only: capability already on main |
| `grok/kevo-air-quality-news-music-stats` | `0a1a2381afe8ed1d7cbee6e9f8edd3dd44f5a8ed` | 2026-12-01 | superseded or notes-only: capability already on main |
| `grok/kevo-battery-news-days` | `f3a71b3db52526bd33b2392f8969a4402c91521d` | 2026-11-26 | superseded or notes-only: capability already on main |
| `grok/kevo-book-music-discovery` | `1d023da11c1238ff03dcee5a2e791b217e01e89e` | 2026-11-25 | superseded or notes-only: capability already on main |
| `grok/kevo-chain-playlist-digest-20261201` | `3e2dac30f8f04649a00e82f1e0e68b9a8754e426` | 2026-12-02 | superseded or notes-only: capability already on main |
| `grok/kevo-clipboard-playlist-status` | `26dae709a33111fb11abca7aacb1fcb23cbc719f` | 2026-12-01 | superseded or notes-only: capability already on main |
| `grok/kevo-currency-conversion` | `db3b9548b62766c1fa9119be2794cf92f30d837e` | 2026-11-18 | superseded or notes-only: capability already on main |
| `grok/kevo-currency-news-music` | `0ad7cf1179bc9c3d3b1b69fb746f354e3755083e` | 2026-11-29 | superseded or notes-only: capability already on main |
| `grok/kevo-dictionary` | `13b4b2daeda073257d00ddbc40a64638dd0f4c03` | 2026-11-18 | superseded or notes-only: capability already on main |
| `grok/kevo-discovery-features` | `361ec4f78130f0c28c1886da9c03286a68f07630` | 2026-11-28 | superseded or notes-only: capability already on main |
| `grok/kevo-enhancements-1` | `6a75cfc01b02adb8263e3feb108c61ef3af7ecea` | 2026-12-01 | superseded or notes-only: capability already on main |
| `grok/kevo-instant-utilities` | `b6a599c6649a4a59cb1f65ca45c599bdf1e825f0` | 2026-11-25 | superseded or notes-only: capability already on main |
| `grok/kevo-joke` | `403c1e81ead7ca0917633650b0998f2422f7dd5b` | 2026-11-21 | superseded or notes-only: capability already on main |
| `grok/kevo-joke-capability` | `915b5c972944fc2b5bb083e0a38c72ce94269c3c` | 2026-11-17 | superseded or notes-only: capability already on main |
| `grok/kevo-list-reminders` | `00f25897d5e86cf8bf2dbe0a4f720bf7478ec2bd` | 2026-11-22 | landed in main (ancestor or patch-equivalent) |
| `grok/kevo-lyrics-podcasts-recommend` | `ac8753634eb3d98aff78708d1a1808e4c90ecf42` | 2026-11-24 | superseded or notes-only: capability already on main |
| `grok/kevo-new-capabilities` | `ea745cf3e0864ec50fdfc7c0cca5b2733657322f` | 2026-11-30 | superseded or notes-only: capability already on main |
| `grok/kevo-new-voice-features` | `97eaae5db4390403d1ee7aafcfc401ee213cb274` | 2026-11-23 | superseded or notes-only: capability already on main |
| `grok/kevo-news` | `67453e2dd8b86ddd61b53393e936026ab5b0f2a4` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/kevo-news-air-similar` | `dee1f649926d86aae4bce5bc17f42cadb9f1fd5b` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-news-alarms-playlists` | `d313f2f5223598882f9be5d208feb7c265cc5b33` | 2026-11-26 | superseded or notes-only: capability already on main |
| `grok/kevo-news-battery-pomodoro` | `7d7e9786a42a1c01772edc4ca1e8114528a657e0` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-news-battery-recommend` | `e7a12a0c56b06139b59d4097623b24e1fc280fa5` | 2026-11-29 | superseded or notes-only: capability already on main |
| `grok/kevo-news-focus-battery` | `23b5ec3c5b5657378e1224ab4d3e49b4c0b64033` | 2026-11-26 | superseded or notes-only: capability already on main |
| `grok/kevo-news-headlines` | `f0e75b4d8bbead8e3199fcfa157a6b240e628ef4` | 2026-11-23 | superseded or notes-only: capability already on main |
| `grok/kevo-news-holidays-battery` | `9155da2870757274214591affc156707390044c4` | 2026-11-26 | superseded or notes-only: capability already on main |
| `grok/kevo-news-holidays-calc` | `5d4cdff03336e279e513089ce556dd17171e4a3d` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-news-lyrics-briefing` | `57e07f82e7df011aea025e8eb56b1c8d14f0e4e5` | 2026-11-29 | superseded or notes-only: capability already on main |
| `grok/kevo-news-reading-discover` | `51d539c01b4c28a639e09d240b658b565655f3fb` | 2026-11-29 | superseded or notes-only: capability already on main |
| `grok/kevo-news-recs-airquality` | `1f9adc93b0d3b661b84513fb8a971bb7d69b437a` | 2026-11-28 | superseded or notes-only: capability already on main |
| `grok/kevo-news-sports-briefing` | `8087603aed534558d4c021e5a311faf19099b841` | 2026-11-30 | superseded or notes-only: capability already on main |
| `grok/kevo-news-spotify-2026` | `5d2f6fd60fdabb812dc1034e370cf2a8e97b7fe3` | 2026-11-26 | superseded or notes-only: capability already on main |
| `grok/kevo-news-system-playlist` | `f28de64b5292c3397ac75c1db8fbea953572004b` | 2026-12-01 | superseded or notes-only: capability already on main |
| `grok/kevo-offline-unit-conversion` | `8f97c813ae13388abfd61902d8b40646bf9b1a2e` | 2026-11-21 | superseded or notes-only: capability already on main |
| `grok/kevo-open-meteo-weather` | `30d4d563fd84f80d68727d93690f002d54d43ba5` | 2026-11-17 | superseded or notes-only: capability already on main |
| `grok/kevo-previous-track` | `3a3b038f86d5024379fef9b7772519e0ac635ddb` | 2026-11-20 | superseded or notes-only: capability already on main |
| `grok/kevo-quote` | `43588d637d0f56dbe31cf1893240b2ff8cf50fea` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/kevo-radio-weather-briefing-2026` | `ac9405ad47cd5672099c15e9dd8ac2d1a2e061d4` | 2026-11-28 | superseded or notes-only: capability already on main |
| `grok/kevo-random-advice` | `c6befa9008d112031bb57fa957ff9fdebdfb8d72` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/kevo-random-fact` | `d18c989de934f493dacdf4c4e029fbce93b7f3be` | 2026-11-18 | landed in main (ancestor or patch-equivalent) |
| `grok/kevo-roll-dice` | `c4a9d9d47c1824574c7e3ccad617a02a56db8ec3` | 2026-11-21 | superseded or notes-only: capability already on main |
| `grok/kevo-set-volume` | `cbaf6cf979366d9611e638b0749407bebed48036` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/kevo-shopping-todo-pomodoro` | `5edeadc9c04764e33d119ce336f9909c4cb5e57f` | 2026-11-25 | superseded or notes-only: capability already on main |
| `grok/kevo-simple-calculator-enhancement` | `d18c989de934f493dacdf4c4e029fbce93b7f3be` | 2026-11-18 | landed in main (ancestor or patch-equivalent) |
| `grok/kevo-spotify` | `18ca25af5024a0d5c96fa8b67250ca94c326aa3e` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/kevo-spotify-ideas` | `22bfcf8e0c6b022f4769d774684a21f8e42ef989` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/kevo-spotify-news-stocks` | `3e43a0625122099318309ebde68fc3a559e38d5f` | 2026-11-30 | superseded or notes-only: capability already on main |
| `grok/kevo-spotify-weather-context` | `394045662cfd016b6f8a0bf65bdffa7c21e55ccc` | 2026-11-25 | landed in main (ancestor or patch-equivalent) |
| `grok/kevo-spotify-weather-controls` | `0b3bbb8f77e9ecd1d8bc72e87b6e70e9df26cec3` | 2026-11-25 | superseded or notes-only: capability already on main |
| `grok/kevo-today-in-history` | `f96412f28fd5664d365a7ed542f2c5871da9116e` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/kevo-translation` | `611acf53e0c5ed839ad7431b8e046fcb920458a2` | 2026-11-19 | superseded or notes-only: capability already on main |
| `grok/kevo-trivia-capability` | `b283c436aa6b601c8bb5af1a016d29d880a658f3` | 2026-11-19 | superseded or notes-only: capability already on main |
| `grok/kevo-unit-conversion` | `5d623f90f5a758640b1d381508cf82f4db96fc69` | 2026-11-18 | superseded or notes-only: capability already on main |
| `grok/kevo-voice-suite-2026` | `170ca244bea8d9728676bae322fe0bea852b1f20` | 2026-11-24 | landed in main (ancestor or patch-equivalent) |
| `grok/kevo-volume-20261122` | `09a6d5590fdc2ef90cf03b4b0135fbc733c40c26` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/kevo-volume-control` | `cd7b1249a2bf7f76d724282fc1e2a7ad707b8f3a` | 2026-11-18 | landed in main (ancestor or patch-equivalent) |
| `grok/kevo-weather` | `d1bd15068fdeb2a7c02f32e9178dac0f684a3df5` | 2026-11-17 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-20261122` | `3c1f7919529254790f477b890a310931832c0a54` | 2026-11-21 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-alarm-habit` | `f56268ffcdb33677231586c246019b0bb220db88` | 2026-11-29 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-dict-recs` | `b855477c629c7186053653e2c5ba75d59075a318` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-discover-focus` | `b7c11edbc752581317e67615c5075c91c0d49854` | 2026-11-28 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-joke-news` | `00aae007d52b62fa985040a589e379341ea7e88e` | 2026-11-30 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-joke-translate` | `5f3e3e2ccecf05ab4d609a78428db3d43566a233` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-list-music` | `0c2cd11e2ce2fe6f8848132a64b40e02cbd99e38` | 2026-11-23 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-lookup` | `f66643e6a64f4e7f8563dd64c6be0bd934c87d29` | 2026-11-21 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-music-recs-style` | `6769ebfb2281e9661f136f8223d09192630eead6` | 2026-12-01 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-and-more` | `fb98273f9b3c872f12596f009ca1fe8e53730ae2` | 2026-11-30 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-briefing` | `8cb2f8d441f17e50a2b5a25989693f495963b258` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-calculator` | `3c1e92d6af53d0e748f2e72f06b203b8349779dd` | 2026-11-24 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-crypto` | `8565971c18ac8a5221815806ffd50a5aec25259c` | 2026-11-25 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-days` | `7a7cf2d7fc071ccf83896d343ac43fa5eb3fee7f` | 2026-11-29 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-holidays` | `e9d085b20c224f0263be9ecf635649c391101043` | 2026-11-28 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-joke` | `587c110f9d9e550771e34e643494d961ab490b3c` | 2026-11-26 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-music` | `e4986ff65c549fd77a7a1dc55ab97e581c91eb5f` | 2026-11-25 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-music-2026` | `65d46f7a0885b91666ef78d6ad4d08cf67e3d5d4` | 2026-11-26 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-music-recommend` | `e0058c0db2835407f17fcd8161c259d0044e81b5` | 2026-12-01 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-playlist` | `42bd2b3f4e5860dd42d7c95531b3efe3f6d0e262` | 2026-11-26 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-playlist-2026` | `5c3182d41438f72605b2a69404270054912f701a` | 2026-11-30 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-radio` | `ddb8227d7d1473f3dec55be4c9eec5237432aeb4` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-recommend` | `f2369e201c88a0d3ab81c4e87bbf1adea7acefe5` | 2026-11-25 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-similar` | `56d18e818da5d1452e87ba64db51767e282a4abd` | 2026-11-30 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-system` | `cb43419079e49d64f4540d4e402a85d892fd5e2d` | 2026-11-23 | landed in main (ancestor or patch-equivalent) |
| `grok/kevo-weather-news-system-2026` | `805450a042985d03c8ab8d61c36a677a2ed32f80` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-news-timezone` | `1a0207b4671540a76cb24a34ad085dcde01c5311` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-openmeteo` | `25976735fb655c9a4f8856d2cc076d0e70a2ae92` | 2026-11-17 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-openmeteo-v2` | `69e3729ff21fa26d537f86716235ec2dd6cbee06` | 2026-11-17 | landed in main (ancestor or patch-equivalent) |
| `grok/kevo-weather-volume-seek` | `a9333de6d575db49194bafb62d1c259c457c145e` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-weather-volume-spotify` | `e79284ed10beaa2a16d94f1be638e9cddeb68908` | 2026-11-27 | superseded or notes-only: capability already on main |
| `grok/kevo-whats-playing` | `67c276b30fef62eeb00ad0bda49318a75f2c50cb` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/kevo-wikipedia-summary` | `9d7eae8e6d73cb93ebbd7161f1319efdb1e36f9b` | 2026-11-19 | superseded or notes-only: capability already on main |
| `grok/music-albumartist-cards` | `19f323df994f790b6980df2fd3d2b86f5e4d1954` | 2026-11-16 | superseded or notes-only: capability already on main |
| `grok/unit-conversion` | `3d0f8655b4fb366c62e01f95486c7bcfd74eecf2` | 2026-11-20 | superseded or notes-only: capability already on main |
| `grok/voice-assistant-research-summary` | `c873463cbe35404a14fbe413ef53afde90e65ce3` | 2026-11-20 | superseded or notes-only: capability already on main |
| `grok/weather-assistant` | `93444bda1812cd84da0a0a43f32d382547a26554` | 2026-11-22 | superseded or notes-only: capability already on main |
| `grok/weather-capability` | `c6aa99e60db61363cd9dcfd7d0bce88954ca1c18` | 2026-11-17 | superseded or notes-only: capability already on main |
| `grok/weather-kevo` | `3813c7465948f4b8d845e7375bec9bd91fc88183` | 2026-11-18 | superseded or notes-only: capability already on main |


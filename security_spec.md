# Security Specification — SquareEight Online Chess

## Phase 1: Data Invariants
1. **Identity & Verification**: Every read/write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Profile Isolation**: `/users/{userId}` stores only `{ uid, nickname, updatedAt }` (zero PII) and is readable/writable strictly by `request.auth.uid == userId`. No `list` queries are allowed on `/users`.
3. **Challenge Creation**: A `ChessGame` created at `/chessGames/{gameId}` must set `id == gameId`, `hostUid == request.auth.uid`, `guestUid == ''`, `status == 'open'`, `ply == 0`, `moves.size() == 0`, `createdAt == request.time`, and `updatedAt == request.time`.
4. **Join Transition**: Only a signed-in user different from `hostUid` can join an `'open'` room, atomically setting `guestUid == request.auth.uid`, filling the open `whiteUid` or `blackUid`, and advancing `status` to `'active'`.
5. **Turn-Enforced Moves**: Only the UID matching `existing().turn` (`whiteUid` or `blackUid`) can submit a move while `status == 'active'`, incrementing `ply` by exactly `1`.
6. **Terminal State Locking**: Once `status` becomes `'finished'` or `'aborted'`, no further updates are permitted.
7. **Secure List Queries**: `allow list` on `/chessGames`, `/poolGames`, and `/driftRooms` explicitly checks `resource.data` (`visibility == 'public' && status == 'open'`, participant UID, or zero-DB-read `isEmailAdmin()`).
8. **Termination & Admin Override**: Verified admins (`email_verified == true` matching owner emails `anadas.2013marokko@gmail.com` / `ananasdermehr@gmail.com` or `/admins/{uid}`) can inspect, abort, or delete stale multiplayer rooms across all games, while regular participants cannot alter finished rooms.
9. **Global Config Write Lock**: `/arcadeConfig/global` is readable by signed-in players for live banners/toggles, never listable, and writable strictly by verified admins (`isAdmin()`).
10. **Admin Roster Integrity**: `/admins/{userId}` can only be listed, created, updated, or deleted by the verified owner emails; users cannot self-promote.
11. **Live Presence Privacy**: `/onlinePresence/{userId}` contains zero PII, can only be written for `request.auth.uid == userId` with `lastSeenAt == request.time`, and can only be listed by verified owner admin (`isEmailAdmin()`).
12. **Multiplayer Moderation Enforcement**: `/bannedUsers/{userId}` can only be read by its subject UID or verified admins and modified strictly by verified admins; banned players and global `multiplayerFrozen` lockouts are rejected server-side on room creation and join actions across `/chessGames`, `/poolGames`, and `/driftRooms`.
13. **Targeted Player Alerts**: `/playerAlerts/{alertId}` can only be created/deleted by verified admins (`allow update: if false`), and players can only list/get alerts addressed to `request.auth.uid` or channel-wide `''`.
14. **Report Inbox Ownership**: Players can submit `/feedbackReports/{reportId}` only with `reporterUid == request.auth.uid` and `status == 'open'`, read only their own reports, and cannot change report status or tamper with others' submissions; verified admins can triage status or delete reports.
15. **Immutable Admin Audit Log**: `/adminAuditLogs/{logId}` is readable only by verified admins, append-only (`actorUid == request.auth.uid`, `createdAt == request.time`), and forbids all updates and deletes.

## Phase 2: "Dirty Dozen+" Adversarial Payloads
1. **Unauthenticated create**: `auth = null` attempting `create /chessGames/ROOM01` -> `PERMISSION_DENIED`.
2. **Unverified email write**: `email_verified = false` creating `/chessGames/ROOM02` -> `PERMISSION_DENIED`.
3. **Identity spoofing on create**: `auth.uid = 'userA'` writing `hostUid: 'userB'` -> `PERMISSION_DENIED`.
4. **Shadow/ghost field injection**: Including extra field `isAdmin: true` on `/chessGames/ROOM03` -> `PERMISSION_DENIED`.
5. **Client timestamp forgery**: Setting `createdAt` to an arbitrary past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
6. **ID poisoning**: Document ID longer than 32 chars or containing invalid symbols (`../bad$id`) -> `PERMISSION_DENIED`.
7. **Host self-join**: `hostUid == request.auth.uid` attempting `Join` action -> `PERMISSION_DENIED`.
8. **Out-of-turn move**: Black player submitting a move when `existing().turn == 'w'` -> `PERMISSION_DENIED`.
9. **Double-move / ply jump**: Setting `ply: existing().ply + 2` -> `PERMISSION_DENIED`.
10. **Post-finish tampering**: Attempting to alter `winner` or `fen` when `existing().status == 'finished'` -> `PERMISSION_DENIED`.
11. **Non-participant draw/resign**: Third-party `userC` attempting `Finish` or `DrawOffer` on someone else's match -> `PERMISSION_DENIED`.
12. **Blanket private link scraping**: `list /chessGames` without matching `public+open` or participant UID -> `PERMISSION_DENIED`.
13. **Anonymous or non-admin config edit**: Anonymous or non-admin user attempting `setDoc /arcadeConfig/global` -> `PERMISSION_DENIED`.
14. **Spoofed unverified admin email**: Token with `email == owner` but `email_verified: false` writing `/arcadeConfig/global` -> `PERMISSION_DENIED`.
15. **Self-promotion in `/admins`**: Non-owner creating `/admins/{myUid}` -> `PERMISSION_DENIED`.
16. **Oversized config payload**: Writing `bannerMessage` > 220 chars or `xpMultiplier` > 5 -> `PERMISSION_DENIED`.
17. **Presence scraping / spoofing**: Non-admin listing `/onlinePresence` or writing another user's `/onlinePresence/{otherUid}` -> `PERMISSION_DENIED`.
18. **Out-of-bounds update timer**: Writing `updateCountdownSeconds: 9999` or negative duration to `/arcadeConfig/global` -> `PERMISSION_DENIED`.
19. **Banned user room creation/join**: Player with active `/bannedUsers/{uid}` record attempting `create /chessGames/ROOM06` -> `PERMISSION_DENIED`.
20. **Non-admin alert forgery**: Non-admin user creating `/playerAlerts/ALERT01` -> `PERMISSION_DENIED`.
21. **Report status tampering**: Reporter updating `status: 'resolved'` on their own `/feedbackReports/REP01` -> `PERMISSION_DENIED`.
22. **Private alert snooping**: `userA` reading `playerAlerts/ALERT02` targeted at `userB` -> `PERMISSION_DENIED`.
23. **Audit log tampering**: Admin or player attempting `update` or `delete` on `/adminAuditLogs/LOG01` -> `PERMISSION_DENIED`.
24. **Sketch secret snooping**: Non-drawer guesser reading or listing `/sketchRooms/{roomId}/drawerSecret/current` -> `PERMISSION_DENIED`.
25. **Sketch out-of-turn stroke forgery**: Guesser attempting to create a stroke in `/sketchRooms/{roomId}/strokes/{strokeId}` -> `PERMISSION_DENIED`.
26. **Sketch score spike tampering**: Participant updating their `/sketchRooms/{roomId}/players/{uid}` score by > 2000 in a single write -> `PERMISSION_DENIED`.
27. **Leaderboard identity spoofing**: User `userA` creating or updating `/leaderboards/userB` or setting `uid: 'userB'` -> `PERMISSION_DENIED`.
28. **Leaderboard score overflow / shadow field**: Writing `xp: 9999999999`, negative score, non-public `visibility: 'private'`, or extra shadow field `isAdmin: true` on `/leaderboards/{uid}` -> `PERMISSION_DENIED`.
29. **Leaderboard guest/accountType spoofing**: Anonymous guest writing `accountType: 'google'` on `/leaderboards/{uid}` -> `PERMISSION_DENIED`.
30. **Stat override non-admin forgery**: Non-admin user creating or reading another player's `/statOverrides/{otherUid}` -> `PERMISSION_DENIED`.
31. **Public Staff Badge Integrity**: `/staffBadges/{userId}` exposes zero PII (`uid`, `role`, `roleName`, `color`, `visibility: 'public'`, `updatedAt`), is readable by authorized players so staff badges display site-wide, and can only be written or deleted by verified admins/owners (`isEmailAdmin()` or verified `/admins/{uid}` member without self-promoting `moderator` -> `owner`).
32. **Staff badge spoofing by regular player**: Non-admin user creating `/staffBadges/{myUid}` -> `PERMISSION_DENIED`.
33. **Staff badge owner-role escalation by moderator**: Moderator attempting to write `role: 'owner'` to `/staffBadges/{myUid}` -> `PERMISSION_DENIED`.

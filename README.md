# Referee Appointment Display

![How to install the app and load an appointments file](guide/install-and-load-guide.png)

Shows the referee appointments on the referee-room TV, and lets the supervisor fix names on the laptop.

Works in **Microsoft Edge** or **Google Chrome**, on Windows or Mac. No internet is needed and nothing needs installing.

## Installing it (once per laptop)

**Recommended: install from the web.** Open https://chrisclaytonref.github.io/referee-display/ in Google Chrome, then click **Install app** at the bottom of the venue list (or the install icon in Edge's address bar). It then opens from the Start menu or a desktop icon like any other program, works with no internet, and updates itself: when a new version is out, a green **Update now** message appears at the top. The internet is only needed for the first install and to pick up updates.

**No internet at all?** Download the [offline zip](https://github.com/chrisclaytonref/referee-display/releases/download/offline/Referee-Appointment-Display-offline.zip) on a laptop that has internet, copy it across, right-click it, choose **Extract All…**, and double-click `index.html`. This copy doesn't update itself: download it again for a new version.

**Moving to a new laptop, or from the zip to the installed app?** Click **Export** under *Settings* at the bottom of the venue list on the old copy, then **Import** on the new one. This carries across remembered names, problem teams, walkovers, removed games and shot clocks, and adds to anything already there.

## Using it on the night

1. **Open the program.** Double-click `index.html` in this folder. If it opens in a different browser, right-click it → *Open with* → *Microsoft Edge*.
2. **Load the appointments.** Click **Load file** and choose the `.xlsx` export, or drag the file onto the window. Next time you open the program, a **Reopen …** button opens the same file in one click (Chrome and Edge, installed or web version; the browser may ask you to allow it).
   Both refbook exports work: the older one (a row per game) and the newer **Daily Grid** (a sheet per venue, with a block of rows for each time and a column per court). They show the same on the editor and TV. Saving a Daily Grid writes the names back into the same grid, so it still looks like refbook's file. The Daily Grid's date is taken from its top row (the date in its file name is just when it was exported), and its cut-short division (e.g. "Wedn") isn't shown.
3. **Pick your venue** from the list down the left. The program remembers it for next time. To give the games more room, hide the list with the button at the top left (beside the venue name), and click it again to bring the list back.
4. **Put it on the TV.** Click **Open display**.
   - **TV plugged in as a second screen (Chrome or Edge):** the display opens straight onto the TV. The first time, the browser asks to *manage windows on all your displays*: click **Allow**. It then goes full screen by itself, or shows **Click anywhere to go full screen**: click once on the TV to do it.
   - **Otherwise:** a new window opens. Drag it onto the TV screen, then **double-click** it to go full screen.
   - Double-click the TV to leave full screen. It scrolls with the mouse wheel or arrow keys if you want to look ahead or back. After 30 seconds it scrolls back to the games on now.
   - **Focus mode:** tick **Focus mode** under **On the TV** to show just the round on now, the next one and the one after, bigger. Good for venues with lots of courts or a smaller TV. It's remembered on this laptop.
   - **Change what the TV shows:** while a display is open, **On the TV** appears under the venue list. Pick another venue there and the TV switches straight away, without reopening it. With more than one TV open, each has its own box.
5. **Fix a name.** Click a Referee or Umpire box and start typing, and matching names appear. People who are free at that time come first; anyone already in a game then is greyed out at the bottom, with where they are (e.g. *on Court 3*). Use ↑/↓ and Enter, or click one. Someone who isn't on the list? Type their full name and press Enter. If the list still shows a similar name, pick the last option, **Use "…" as typed**. The program remembers new names for next time. Click **More** for trainee, coach and scorer boxes. The TV updates straight away.
6. **Someone pulls out of several games?** Click **Replace official**. Pick who's out from the list (everyone still to officiate here today) and who's in (every known name), or start typing to narrow either list. A new name can still be typed in full. Then choose which round to start from. It lists every game that will change. Click **Apply**. Games already under way aren't changed.
   - **Made a mistake?** Click **Undo** at the top (or press Ctrl+Z, or Cmd+Z on a Mac) to take back the last change: a name, a whole Replace official, a walkover, a shot clock, a removed game or a problem team. Click it again to go further back. Hover over it to see what it will undo.
   - **Double-booked?** If someone ends up in two games at the same time, at this venue or another one, both name boxes turn red with a note saying where else they are, and a warning lists them at the top. Venues with a double booking get a red **!** in the venue list. Walkovers and games removed from the TV don't count.
7. **Walkover or forfeit?** Tick **Walkover** on that game. Its box turns red on the TV and still shows its officials, who count as rostered for that round. Untick it to undo. Walkovers are remembered on this laptop, even after closing the browser or loading the saved copy. They aren't written into the Excel file, which keeps its original format.
8. **A game listed twice (double-up)?** Click **Remove from TV** on the extra one. It disappears from the TV, and its officials no longer count for that round. It stays in the editor, faded, with a **Restore to TV** button in case you change your mind. Like walkovers, removals are remembered on this laptop and don't change the Excel file.
9. **Shot clock game?** Use the **Shot clock** pill on that game to pick **14 sec** or **24 sec** (or **None**). The TV shows a clock icon and **14 second shot clock** or **24 second shot clock** under the division. Like walkovers, this is remembered on this laptop for that game and isn't written into the Excel file.
10. **Problem team (behaviour)?** Tick the box beside that team's name. The team shows in orange on the TV in every game it plays. This is remembered on the laptop by team name, so it's still ticked in next week's roster. Untick it to clear.
11. **Save.** Click **Save to Excel**. The first time, it suggests a copy named like `Appointments__21_10_2026 (edited).xlsx` and you choose the folder. After that, **Save to Excel** saves straight to that same file with no questions (hover over it to see which file). To put a copy somewhere else, use **Save a copy somewhere else…** in the green "Saved" message. You can load the saved file again later.
12. **Where's someone tonight?** Type their name in **Find a person** at the top of the venue list. It lists all their games today at every venue, and highlights their name boxes. Click a game to jump to it.
13. **Reports.** Click **Reports** at the bottom of the venue list:
    - **Tonight's changes:** every name change, walkover and removed game today, compared with the file as it was loaded, grouped by venue. Click **Copy** and paste it into an email to the appointments coordinator, or **Email…** to start one.
    - **Games per official:** each person's games today, split by role, with walkovers, first and last game, and venues. Show **This venue** or **All venues**. **Copy for Excel** pastes straight into a spreadsheet.

### Good to know

- **Version and what's new:** the version is at the bottom of the venue list. Click it to see what's changed. After an update, a green note at the top says so once. **Check for updates** next to it checks straight away rather than waiting for the half-hourly check (installed or web version only; the offline zip copy doesn't update itself).
- **Unsaved changes are kept.** If the browser closes by accident, open the program and load the same file. It offers to restore your changes.
- **On the TV,** games on now have a green outline, the next round yellow, and walkovers red.
- **Games with no referee** are highlighted in the editor and greyed out on the TV as "No officials", since they're usually walkovers or forfeits.
- **Solo games** (one official) show a **SOLO** tag on the TV.
- **Trainees, coaches and scorers** show one per line under the referees on the TV: **T(R)** is a trainee referee, **T(U)** a trainee umpire, **RC** a referee coach and **S** a scorer.
- **"Not rostered"** under each time on the TV lists the referees, umpires and trainees working at this venue today who aren't on court in that round. Only people on a break are shown: someone appears after their first game and drops off once their last game has passed. Giving someone any spot in that round (including referee coach or scorer) takes them off the list.
- **Two games in one court and time** (usually a forfeit listed alongside a real game): both are listed. On the TV the refereed game comes first and the forfeit sits greyed underneath.
- **A red "Lost contact with the editor" strip on the TV** means the editor window was closed. Click **Open display** again in the editor and move the new window to the TV.
- **Checking the TV before a session:** type a time into **Pretend it's** (at the bottom of the venue list) (e.g. 7:36 PM) to see what the TV will show then. Click **Use real time** when you're done. The TV shows a *PREVIEW TIME* tag while this is on.
- **Dark mode:** the editor follows the laptop's light/dark setting. Use **Theme** at the bottom of the venue list to force Light or Dark, and it remembers your choice. The TV is always dark.
- **Round changes on the TV:** when a new round starts, its boxes slide gently into place. This is switched off automatically on laptops set to reduce motion.
- **Anonymous usage counts:** the web version counts how often it's opened, a file is loaded and the TV is opened, so we know it's being used. Only the name of the action is sent. No referee names, teams, venues or file contents ever leave the laptop. Nothing is counted when offline or in the zip version.
- If the file's date isn't today, a yellow note says so. The TV still uses the times as if the games were today.
- If **Open display** does nothing, the browser may have blocked the pop-up. Allow pop-ups for this page and try again.

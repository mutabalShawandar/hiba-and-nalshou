# Hiba & Nalshou — Game Design Document

Version 0.9.4, 12 December 2026: Petra polish. The paw-mark "boost" (both friends springing Hiba up a wall) is removed; instead Hiba jumps the wall alone and hauls Nalshou up by rope, over a shorter (3-tile) wall. Scenery props gain soft contact shadows so they stop reading as floating on the sand lip, and the camel has a slow idle (it breathes and shifts its weight). Version 0.9.3, 12 December 2026: a travel cinematic now plays between chapter 1 and chapter 2 (the "Play Chapter 2" button on the Damascus mosaic). It is the first transition scene: three staged shots — an illustrated map with an ink route drawing itself from Damascus south to Petra, a starlit desert camp, and the rose-coloured mouth of the Siq — leading into Hamdan's intro. Built in code (`src/game/interludeShots.ts`), reusing the opening cinematic's player, which is now a generic "reel" system (`src/game/reels.ts`, `StoryScene`); captions are in `src/i18n/en.json` (`road1`–`road3`). Version 0.9.2, 3 December 2026: the Petra taxi is now a three-round boss fight (it revs and charges; jump over it, or bark as Nalshou to make it skid; three skids end it), and the three tomb doors in Petra open secret rooms as an easter egg. Version 0.9.1: quality pass on chapters 1 and 2, first step: Petra's ground is redrawn as banded sandstone under a sand lip (`tools/build-petra-ground.mjs`), and both chapters gain a soft vignette, contact shadows under the characters and a lighter dialogue panel; Petra also gains slanting light shafts. Version 0.9: chapter 2 is Petra (Jordan), built with placeholder scripted art; Germany moves later. Crouching is held, not toggled, and touch movement is a floating stick; movement has more weight. Version 0.8: the reason for the journey is decided and an opening cinematic tells it

**How to read this document:** the points under *Established* are decided. Everything else is a **proposal** for review, including the route, the story beats, abilities, mini games and technical choices. Open decisions are listed at the end.

## 1. Overview

### Established

- A 2D platformer with mini games about the adventures of Hiba and Nalshou.
- It is an **Android game**.
- **Hiba** is a girl with curly hair and glasses. **Nalshou** is Hiba's Golden Retriever.
- They travel around the world, starting in Damascus and finally settling in Malta.
- During the story they are separated. Some levels are played as Hiba and some as Nalshou, until they reunite and continue together.
- They lose each other in **Germany**, shown as a very grey and depressing place.
- In each level, Hiba meets a **friend** who helps along the way.
- The art style is **pixel art**.
- Hiba is a **young adult**.
- The journey starts with **postcards from Hiba's late grandmother**.

### Proposed

| Item | Proposal |
| --- | --- |
| Genre | Narrative 2D platformer with one mini game per chapter |
| Pitch | A young woman follows her grandmother's postcards with her dog, loses the dog on the way, and crosses the world until they find each other and a home |
| Tone | Warm, adventurous, gently funny; emotional without being grim |
| Audience | All ages, readable for players about 8 and up, charming for adults |
| Players | Single player |
| Devices | Android phones and tablets, landscape only, playable offline |
| Length | 2–3 hours; 11 chapters of 10–20 minutes |

## 2. Design pillars

1. **Better together.** The game teaches what each character does alone, takes one away, then rewards the player for combining them.
2. **Every place feels like a place.** Each chapter has its own look, music, obstacle and mini game, drawn from everyday life in that city.
3. **Two ways to move.** Hiba and Nalshou must feel different within seconds of taking control.
4. **Kind challenge.** No lives, no game over, frequent checkpoints. Tension comes from the story and the timing, not from punishment.
5. **Help is everywhere.** Even in the hardest place, Hiba finds a friend, and each friendship moves the journey forward.

## 3. Characters

### Hiba

Curly hair and glasses: the two features that must read clearly in silhouette and at small size. Proposed personality: curious, stubborn, a collector of postcards, talks to Nalshou as if every word is understood.

| Ability (proposed) | Use |
| --- | --- |
| Jump and ledge grab | Reach high platforms |
| Push and pull | Move crates and carts to build a path |
| Leash swing | Swing from hooks, lamp arms and ropes |
| Focus (adjusts her glasses) | Highlights hidden clues and fragile platforms for a few seconds |

### Nalshou

A Golden Retriever. Proposed personality: loyal, food-motivated, brave about everything except baths.

| Ability (proposed) | Use |
| --- | --- |
| Sprint and long jump | Cross wide gaps with a running start |
| Low crawl | Pass through gaps too small for Hiba |
| Bark | Startle birds off platforms, trigger sound switches, call for help |
| Sniff | Shows a scent trail to the next objective or a buried item |
| Fetch and dig | Carry one object; uncover paths and collectibles |

### Together (proposed)

- The player controls one character and swaps at any time; the other follows and waits safely when told to. Following retraces the leader's own path a short step behind, jumping where the leader jumped; it never skips an unsolved puzzle. A swap asked for in mid-air happens on landing.
- **Boost:** Nalshou stands against a wall as a step, or Hiba throws a ball to send Nalshou across to a switch.
- **Leash anchor:** one holds while the other swings or climbs down.
- Puzzles in the joined chapters need both ability sets.

## 4. Story and chapter structure

**Why they leave (established).** Hiba's grandmother dies and leaves a tin of postcards. Hiba, a young adult, follows them with Nalshou without knowing where the journey ends.

**Details (proposed).** The grandmother is called Teta. The cards show places she had loved or had always meant to see. The last has no city, postmark or address, only a drawing of a blue door by the sea and the words "Home is where you will know to stop." Teta had been looking for that door all her life. Umm Karim keeps Teta's wooden box for Hiba. Along the way Hiba keeps a postcard from every stop, and Nalshou keeps hold of Hiba's old yellow scarf.

### Opening cinematic

Plays on the first launch, before the title screen, and leads straight into the tutorial. It is not a menu option (established). Each caption is advanced by tapping, and **Skip** (or Pause) ends it. Erasing progress starts it again. More cinematics will come later in the story (established).

| Shot | Picture | Beat |
| --- | --- | --- |
| 1 | Courtyard by day: Teta with Hiba and Nalshou | Teta's evening stories |
| 2 | Courtyard by night: lamp and tea glass on the empty bench | Teta is gone |
| 3 | Open tin, postcards rising from it | Nalshou finds the cards |
| 4 | The last card: blue door and Teta's words | The unanswered question |
| 5 | Night rooftop | Hiba decides to go |
| 6 | Dawn over the city, title | Setting out; leads to the tutorial |

The shots are staged in the game from the Damascus art, with the tin and cards drawn in code (`src/game/storyShots.ts`) and Teta recoloured from Umm Karim's sprite as a stand-in. Captions are in `src/i18n/en.json`. Prompts for painted replacements are on the canvas (Story 1 to 6); image generation was unavailable, and their description of Teta needs matching to the final design.

**The separation.** They lose each other in Germany (established). *Proposed:* at a rain-soaked Hamburg rail station in November, a loose luggage tag sends Nalshou's travel crate onto a freight train bound for the harbour, and then onto a ship. Hiba is left alone on the platform. With help from friends, Hiba follows shipping records and stories about a golden dog; Nalshou follows scents, kind strangers and ships heading the right way. Their chapters alternate, and each leaves a trace that the other finds later.

**Germany's mood.** A very grey and depressing place (established). *Proposed:* low skies, drizzle, concrete, hurrying crowds with lowered heads, announcements Hiba cannot follow and a sparse, slow score. It is the low point of the story. The first colour returns when Hiba meets Frau Weber.

**The reunion (proposed).** In Venice, Hiba hears a bark she knows across a foggy canal. The player briefly controls both on opposite banks and builds a way to each other.

**The ending (proposed).** They arrive in Malta. The last level is a relaxed walk through Valletta to the blue door from Teta's last card, which becomes theirs, and the postcards go up on the wall. Letters and visits from the friends fill the final scene.

### Route (proposed)

| # | Chapter | Played as | Setting and obstacles | New idea | Mini game |
| --- | --- | --- | --- | --- | --- |
| 1 | Damascus | Together | Old city rooftops, courtyards, covered souq | Movement, swapping | **Mosaic:** assemble an inlaid wooden keepsake box (4 x 4; the tutorial has a 3 x 3 practice) |
| 2 | Petra (Jordan) | Together | Siq canyon steps, rolling boulders, rope lifts, the Treasury | **Night taxi (built):** dusk falls over the last stretch, a reckless taxi chases the pair, Hiba stumbles and Nalshou's bark stops it: his first heroic moment. **Rope wall (built):** a wall only Hiba can scale: she runs and jumps up onto it alone, then hauls Nalshou up by rope (he dangles and kicks his way to the top). The earlier "paw mark" leg-up/boost was removed in favour of this. The leash anchor comes later | **Mosaic:** mend the brass coffee pot (dallah) lid (4 x 4, reused until a new mini game exists) |
| 3 | Germany (Hamburg) | Together, then Hiba | Grey rail station, wet rooftops, freight yard | Boost and leash anchor | **Lost property:** match tags and clues to trace the crate |
| 4 | Istanbul | Hiba | Ferries, market awnings, tram roofs | Leash swing | **Tea tray:** balance glasses on a rocking ferry |
| 5 | Alexandria | Nalshou | Harbour, fish market, library gardens | Sprint, bark | **Scent trail:** pick the right smell among decoys |
| 6 | Kyoto | Hiba | Temple steps, bamboo, lantern streets | Focus | **Origami:** repeat a folding sequence |
| 7 | Marrakech | Nalshou | Rooftops, dye yards, narrow lanes | Crawl, dig | **Treasure dig:** find buried items with limited tries |
| 8 | Rio de Janeiro | Hiba | Hillside stairs, cable cars, wind | Gliding on gusts | **Kite flight:** steer through rings to send a message |
| 8 | Lisbon | Nalshou | Steep streets, trams, docks | Fetch under time pressure | **Fetch:** catch and deliver along a busy street |
| 9 | Venice | Hiba and Nalshou, reunion | Canals, bridges, fog | Cooperation across distance | **Call and answer:** match each other's rhythm |
| 10 | Sicily | Together | Lemon groves, hill towns, volcano paths | All abilities combined | **Lemon catch:** Hiba shakes, Nalshou catches |
| 11 | Malta | Together | Valletta stairs, balconies, harbour, village feast | Finale | **New home:** decorate it with souvenirs collected on the way |

The route favours variety over a realistic itinerary; transition scenes show the journey on an illustrated map.

### Hiba's friends

Hiba meets a new friend in each level they play (established). The names and roles below are proposed. Nalshou's solo chapters (4, 6 and 8) take place away from Hiba.

| Chapter | Friend | Who they are | How they help | Keepsake |
| --- | --- | --- | --- | --- |
| 1 Damascus | Umm Karim | A neighbourhood baker | Shows the rooftop way and teaches the first jumps | Wooden keepsake box |
| 2 Petra | Hamdan | A Bedouin guide who runs a coffee stall in the Siq; his father once guided Teta (1974) | Leads the way through the canyon, tells how Teta arrived lost and left laughing, and points to the next card (rain, coal smoke, a train timetable: Germany) | Brass coffee pot (dallah) |
| 3 Germany | Frau Weber | A quiet clerk at the lost-property office | Finds where the crate was sent | Bright red umbrella |
| 4 Istanbul | Deniz | A tea seller on the ferries | Teaches the leash swing and gets Hiba across the water | Tea glass |
| 6 Kyoto | Aiko | A paper-craft student | Helps Hiba notice small clues with Focus | Paper crane |
| 8 Rio de Janeiro | Bia | A young kite maker | Teaches gliding and sends word across the hills | Small kite |
| 10 Venice | Marco | A boat builder | Guides Hiba through the fog towards a familiar bark | Carved oar charm |
| 11 Sicily | Nonna Rosa | A lemon grower | Shelters the pair and opens the hill route | Lemon-painted tile |
| 12 Malta | Karmen | A neighbour who paints balconies | Helps find the door that becomes home | Door key |

- Each friend appears early, joins in at least one level moment (holding a platform, giving a ride or pointing out a path) and shares the mini game where it fits.
- Friends never take over the controls or solve the whole puzzle.
- Every goodbye gives a keepsake that later decorates the Malta home.

## 5. Gameplay

### Core loop

Explore a level → use movement and abilities to pass obstacles → in Hiba's levels, meet a friend and help each other (as Nalshou, help a local character) → play the chapter's mini game → receive a postcard and a friend's keepsake (Hiba) or a paw-print stamp (Nalshou) → travel on the map.

### Controls

Touch is the main input. Mini games use taps, drags and swipes.

| Action | Touch | Gamepad (optional) |
| --- | --- | --- |
| Move | Floating stick, lower left (push down to crouch or crawl) | Stick or D-pad |
| Crouch or crawl | Hold the stick down | Stick or D-pad down |
| Jump | Large button, lower right | A |
| Ability (bark, focus) | Button beside Jump | X |
| Interact (push, swing, fetch, dig) | Context button, shown only when usable | B |
| Swap character (together only) | Partner portrait, top corner | Y |
| Pause | Pause button or the Android back gesture | Start |

- Movement and jump work at the same time, and a thumb can slide between left and right without lifting.
- Buttons can be resized, moved and faded in Settings.
- Controls stay clear of screen cutouts, rounded corners and system gesture areas.
- Because touch is less precise than keys, ledges are forgiving and no jump demands pixel accuracy.

### Movement feel (starting values to tune)

| Value | Hiba | Nalshou |
| --- | --- | --- |
| Top speed | Medium | About 25% faster |
| Jump height | About 3 tiles | About 2 tiles |
| Running jump distance | About 4 tiles | About 6 tiles |
| Acceleration | Quick, precise | Slight build-up, more momentum |

Both get coyote time of about 0.1 s, jump buffering and variable jump height.

### Hazards and failure

Gaps, water, moving vehicles, rolling goods, gulls, wind and slippery surfaces. No combat and no injury shown: a mistake returns the character to the last checkpoint with a short animation.

### Mini games

- 1–3 minutes each, with controls taught on screen in one sentence.
- Can be retried freely, and skipped after three failed attempts so the story never stalls.
- Completed mini games can be replayed from the map for a better score.

### Collectibles and progression

- **Postcard pieces** (Hiba) and **paw tags** (Nalshou): three hidden per chapter.
- Found pieces fill a travel album and unlock extra decorations for the Malta home, alongside the friends' keepsakes.
- Abilities arrive through the story; there is no skill tree or currency.
- Progress saves automatically on the device at checkpoints and chapter ends, and when the app goes to the background.

## 6. Level design

- Teach each new idea safely, develop it, combine it with an earlier one, then give a short finale.
- Hiba's levels lean towards height, puzzles and clues; Nalshou's towards speed, scent and tight spaces.
- Nalshou's levels use a lower camera so the world looks bigger. People speak in tones and pictures, not text.
- Each separated chapter contains one visible trace of the other character, such as a paw print or a dropped hairpin.
- Optional collectibles reward exploration without blocking the main path.

## 7. Art direction

**Pixel art (established).** Chosen over painted storybook, flat vector and ink and watercolour.

![Chosen style mock-up](../../.ohmygame/media/imported/Concept-mock-up-screenshot-of-a-2D-side-3.png)

### Rules

- Both characters read instantly against every background; walkable surfaces are distinct from decoration.
- Each city has its own palette; cultural details are checked against real references.
- Germany is nearly colourless by design: greys and cold blues, with colour kept for Hiba, Nalshou, hazards, interactive objects and Frau Weber's red umbrella. Test the style on this scene before producing chapter 2.

### Pixel specification

| Item | Value |
| --- | --- |
| Design resolution | 640 x 360, scaled with nearest-neighbour filtering; wider screens show more scenery |
| Tile size | 32 px; each terrain material is a 64 x 64 repeat block |
| Hiba | About 64 px tall, 64 x 80 frame |
| Nalshou | About 36 px tall, 64 x 48 frame |
| Friends | Up to about 76 px tall, 64 x 80 frame |
| Sprite anchor | Bottom centre; sprites face right and are mirrored for left |
| Interface | 64 px buttons and portraits |

### Damascus asset list

Files are in `assets/damascus/`; frame ranges, sizes and scroll factors are in `manifest.json` there. They are produced from the canvas source images by `node tools/build-assets.mjs`.

| Asset | Contents | Use | Status |
| --- | --- | --- | --- |
| `characters/hiba.png` | Idle, run, jump, fall, hang, climb, push, crouch, focus | Playable | Made |
| `characters/nalshou.png` | Idle, run, jump, fall, sit, bark, sniff, dig, crawl, happy | Playable | Made |
| `characters/umm-karim.png` | Idle, wave | Friend | Made |
| `tiles/terrain.png` | Rooftop ledge, striped wall, limestone wall, paving, planks, lattice, awning, souq brick | Level geometry | Made |
| `props/` | Crate, cart, pots, lanterns, fountain, lemon tree, jasmine, balcony, door, basket, pigeon | Scenery, pushing, checkpoints, hazard | Made |
| `props/` | Postcard piece, paw tag, keepsake box | Collectibles and keepsake | Made |
| `backgrounds/` | Sky, city, courtyard, souq | Parallax layers | Made |
| `minigame/mosaic-lid.png` | Inlaid box lid | Mosaic puzzle | Made |
| `ui/controls.png` | Movement and action buttons, pause, portraits, map, album | Touch interface | Made |
| `assets/audio/nalshou-bark-1.wav` to `-4.wav` | Four short barks, mono; play one at random | Nalshou's bark ability | Made: AI-generated with Stability AI's Stable Audio; original kept in `assets/audio/source/` |
| `assets/audio/damascus-music-loop.wav` | 16 s seamless loop, stereo; compress before release | Level music | Made: AI-generated with Stability AI's Stable Audio; original kept in `assets/audio/source/` |
| `assets/audio/jump-1.wav` to `-3.wav` | Three short jump sounds, mono; play one at random | Jumping | Made: AI-generated with Stability AI's Stable Audio; original kept in `assets/audio/source/` |
| `assets/audio/story-under-the-stars.mp3` | “under the stars loop” by ShadyDave, CC BY 4.0 | Opening cinematic music, looped; credit shown on screen | Added; see `CREDITS.md` |
| `assets/audio/dog-sniff.mp3` | Dog sniffing, 9.1 s stereo; play a short part or trim | Nalshou's sniff ability | Added, not trimmed; see `CREDITS.md` |
| `assets/audio/victory-chime.mp3` | One shared success chime, 10.1 s stereo | Puzzle solved, collectible, checkpoint, level solved, any achievement | Added; see `CREDITS.md` |
| `evening/` | Night layers, barrel, swift, lamp glow | Chapter 1 scenery and hazards | Made by script; water is drawn in code |
| Opening cinematic | Six staged shots | Presentation | Made in code; painted art and Teta's own sprite not made |
| Map and title art | Travel map, title screen | Presentation | Not made |

![Assembled test screen](../../assets/damascus/previews/scene.png)

### Victory chime playback

The same chime marks every success (established). Proposed lengths, so that it never gets in the way:

| Event | Playback |
| --- | --- |
| Collectible, checkpoint | First 1 s with a short fade, quieter |
| Puzzle solved, achievement | First 3 s with a fade |
| Level solved | Full chime, with the level music lowered |

A new success sound replaces one that is still playing.

## 8. Audio and presentation

- One music theme for the pair, split into a Hiba instrument and a Nalshou instrument that only play together after the reunion.
- Regional colour per chapter, such as oud in Damascus and Portuguese guitar in Lisbon.
- Sound cues for jumps, barks, sniffing, checkpoints and collectibles; every important cue also has a visual.
- Story told in short illustrated scenes with brief dialogue, always skippable.

### Interface

Minimal HUD: active character portrait, collectible count and a context prompt, placed so thumbs never cover the action. Touch targets are at least 48 dp and text stays readable on a 6-inch screen. Layouts adapt from wide phones to tablets, showing extra scenery instead of stretching. Menus: Title, Continue, New journey, Map, Album, Settings.

### Languages and accessibility

- English and Arabic at launch, with right-to-left layout planned from the start; Maltese as a candidate third language.
- Adjustable touch controls, optional vibration, adjustable text size, separate music and effects volume, reduced screen shake, optional extra jump forgiveness and mini game skip.

## 9. Technical direction

**Target (established):** Android.

### Stack (established)

Phaser 4, TypeScript and Vite, packaged as an Android app with Capacitor 8. The game previews in a browser during development and builds as an APK for device testing; an AAB is needed for Google Play. Both level layouts are data in `src/game/level.ts`; the Tiled map editor remains an option for later chapters.

| Task | Command |
| --- | --- |
| Preview in a browser | `npm run dev` |
| Check and build | `npm run build` |
| Copy the build into the Android project | `npm run android:sync` |
| Build a test APK | In `android/`, run `gradlew assembleDebug` with the JDK bundled with Android Studio, or open the folder in Android Studio |

Project scripts call tools through `node` because the `&` in the folder name breaks the usual Windows command shortcuts.

### Requirements

| Area | Proposed target |
| --- | --- |
| Frame rate | 60 fps on a mid-range phone, never below 30 fps on the oldest supported one |
| Android version | Android 8.0 or later |
| Download size | Under 150 MB |
| Network | None needed to play |
| Interruptions | Calls, app switching and screen lock pause the game and sound, and resume without lost progress |
| Permissions and data | No sensitive permissions and no personal data collected |

- Character abilities as separate, reusable behaviours so both characters share one movement base.
- Each mini game as a self-contained scene with a common start, finish and skip contract.
- All text in language files, never drawn into artwork.
- Test on real devices from the first prototype, including a low-end phone and a tablet.

### Google Play release

- Signed app bundle meeting the target API level Google Play requires at release time.
- Store listing: icon, feature graphic, screenshots and descriptions in the launch languages.
- Privacy policy, data safety form and content rating.
- An audience that includes children brings Google Play's Families requirements, which also limit ads and tracking.

## 10. Damascus: tutorial and chapter 1

The title screen offers both. The tutorial is suggested until it is finished and can be skipped. Each has its own save.

### Tutorial: A Morning in the Courtyard

The first prototype level, marked "Tutorial" on screen: courtyard, rooftops, pigeon crossing and souq, teaching jumping, swapping, crawling, pushing, barking, sniffing, digging and Focus. It ends with a 3 x 3 practice mosaic and points to chapter 1. The keepsake box is awarded in chapter 1, not here.

### Chapter 1: The Last Evening

Hiba and Nalshou cross the old city to collect Umm Karim's box on their last evening. Daylight fades to night along the way. The story text is a proposal.

| Section | Challenge |
| --- | --- |
| Roofs and loose planks | Wider gaps, a higher roof, planks that fall shortly after being stepped on |
| Cooper's lane | Rolling barrels; awnings give shelter |
| Barada river | Two moving rafts over water |
| Water gate | Co-operation: one stands on a plate to hold the gate, the other reaches a second plate to latch it |
| Night souq | Crate to a high roof, a buried tag, then pigeons and Focus ledges over a gap |
| Rooftop climb | Lift, diving swifts (a bark scatters them; Nalshou ducks under most), crumbling plank, moving platform |
| North gate | A last barrel run and a 4 x 4 mosaic |

Nine lanterns are checkpoints, and passing one in mid-jump counts. There are three postcard pieces and three paw tags. Mistakes only return the pair to the last lantern; the partner is never hit by hazards.

### Presentation

Camera look-ahead and easing, snappier turning, a short float at the top of a held jump, dust and landing sounds, fades between screens, title cards, typed dialogue, lamp glow, petals turning into fireflies, animated water, and synthesised crickets, water, barrels, swifts and impacts.

Evening art is in `assets/damascus/evening/`, made by `tools/build-evening.mjs` from the daytime layers plus drawn sprites, because image generation was unavailable. Chapter 1 still uses the tutorial's music loop.

### Not yet made

Moving and resizing individual buttons, vibration, text size, gamepad, Arabic, map and album screens, story scenes after the opening, replaying mini games, its own chapter 1 music, and an app icon. Boost and leash anchor belong to chapter 2.

### Verification on 1 December 2026

- An automated run completed the tutorial in the browser with all six collectibles.
- Automated runs completed chapter 1 with all six collectibles: one run reached the last barrel lane, and after a checkpoint fix a run resumed on the final roofs finished the chapter. The automated player sometimes fell and retried.
- Not verified: a new Android build, a physical phone, frame rate, multi-finger touch, sound by ear, and difficulty with a human player.

## 11. Scope and milestones

| Milestone | Contents | Done when |
| --- | --- | --- |
| 1. Greybox prototype | Both characters, touch controls, swapping, one test level, installable test build | Moving each character on a real phone is fun without art |
| 2. Art test | Pixel art chosen; test it on the Germany scene | Germany reads clearly |
| 3. Vertical slice | Tutorial and full Damascus chapter with art, sound and mosaic mini game | Playtesters finish it unaided |
| 4. Separation arc | Chapters 2–4 | Both solo play styles hold up |
| 5. Full game | Chapters 5–11 | Playable from Damascus to Malta |
| 6. Polish and release | Languages, accessibility, device testing, store listing, closed test on Google Play | Published on Google Play |

If the scope needs to shrink, cut chapters 7 and 8 first, then 5 and 6, keeping the solo chapters balanced between the two characters.

### Opening cinematic check, 1 December 2026

In the browser, every shot was viewed and Skip led into the tutorial. Not verified: tapping through all captions to the end, the final title fade-in, sound by ear and a physical phone.

## 12. Open questions

1. Is the proposed route right? Are there places with personal meaning to add?
2. Is Hamburg the right German setting, and should the separation be the luggage tag mix-up?
3. Should the grandmother keep the name Teta? Is anyone else travelling with or waiting for Hiba? Do any friends return later in the story?
4. What are Nalshou's pronouns?
5. Beyond Damascus, Germany and Malta, which stops are required? Should Nalshou also have a friend in each solo level?
6. Is the game single player only, as proposed?
7. Is it paid, free, or free with a one-time unlock? Which languages at launch?
8. What is the intended length and release goal?

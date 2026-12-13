# Hiba & Nalshou

A pixel-art platformer about a young woman, her dog, and the long way home. Following her late grandmother's postcards, Hiba and her Golden Retriever Nalshou leave Damascus, travel the world and finally settle in Malta.

Built for Android with Phaser, TypeScript, Vite and Capacitor. It also runs in the browser.

![Title screen](docs/screenshots/title.jpg)

## The story

Hiba's grandmother, Teta, leaves behind a tin of postcards from places she loved, or always meant to see. The last card has no address, only a drawing of a blue door by the sea: *"Home is where you will know to stop."* Hiba and Nalshou set out to follow the cards, without knowing where the journey ends.

![The opening cinematic: Nalshou finds the tin of postcards](docs/screenshots/story.jpg)

## Status

An early prototype, in development.

| Part | State |
| --- | --- |
| Opening cinematic | Playable on first launch; painted art still to come |
| Tutorial: A Morning in the Courtyard | Playable |
| Chapter 1: The Last Evening (Damascus) | Playable |
| Chapter 2: The Rose-Red City (Petra) | Playable |
| Chapters 3 onwards | Planned, see the [design document](canvas/documents/game-design.md) |

Not yet tested on a physical phone.

## Screenshots

| | |
| --- | --- |
| ![Rolling barrels in the cooper's lane](docs/screenshots/barrels.jpg) | ![Jumping across the Barada river](docs/screenshots/river.jpg) |
| ![The water gate in the souq](docs/screenshots/water-gate.jpg) | ![Pigeons in the night souq](docs/screenshots/night-souq.jpg) |

![Night over the rooftops](docs/screenshots/rooftops.jpg)

## Features

- **An opening story** in six scenes before the tutorial, which can be skipped.
- **Two characters, one journey.** Swap between Hiba and Nalshou at any time; the other follows your path.
- **Different abilities.** Hiba climbs ledges, pushes crates and uses Focus to reveal hidden things. Nalshou crawls, barks, sniffs and digs.
- **Teamwork in Petra.** Stand together on a glowing paw mark and jump for a leg up over walls too tall to climb, then haul your friend up by rope.
- **Nalshou's first heroic moment.** As night falls over Petra, a reckless taxi chases the pair, Hiba stumbles, and only Nalshou's bark stops it in time.
- **Puzzles for two.** Hold a gate for your friend, build a step, clear a way across.
- **A Damascus evening** that turns from day to night as you cross the city, with moving rafts, loose planks, rolling barrels and diving swifts.
- **Kind challenge.** No lives and no game over: a mistake returns you to the last lantern.
- Collectible postcard pieces and paw tags, and a mosaic mini game.

## Controls

Touch buttons on screen, or a keyboard:

| Action | Keys |
| --- | --- |
| Move | Arrow keys or A / D |
| Crouch or crawl | Down or S |
| Jump (hold to jump higher) | Space, Up or W |
| Ability: bark or Focus | J |
| Interact | K or Enter |
| Swap character (hold to make your friend wait) | Tab or L |
| Pause | Esc or P |

## Run it

You need [Node.js](https://nodejs.org/).

```bash
npm install
npm run dev      # play in the browser
npm run build    # type-check and build into dist/
```

### Android

```bash
npm run android:sync
cd android
./gradlew assembleDebug
```

This needs Android Studio or its SDK and JDK.

## Project layout

| Path | Contents |
| --- | --- |
| `src/game/` | Level data, characters, following, hazards, audio and saving |
| `src/scenes/` | Title, opening story, level, on-screen interface and mini game |
| `src/i18n/` | All in-game text |
| `assets/` | Art and audio used by the game |
| `tools/` | Scripts that turn source images and audio into game assets (`npm run assets`) |
| `canvas/` | Design document and asset board |
| `android/` | Capacitor Android project |

## Credits

Opening story music: ["under the stars loop"](https://freesound.org/s/325108/) by ShadyDave, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

All sound sources and their terms are listed in [CREDITS.md](CREDITS.md). Artwork was made with AI image generation and processed by the scripts in `tools/`; the evening scenery is derived from it by script.

No licence is granted for reuse of this project's code or assets. Third-party material stays under its own terms.

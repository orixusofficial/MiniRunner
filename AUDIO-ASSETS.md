# Mini Runner audio asset brief

The supplied MP3 files in public/audio are active. background-music.mp3 is the music loop. coin.mp3 plays on pickup, positive-gate.mp3 on addition and multiplication, negative-gate.mp3 on subtraction and division, collision.mp3 on obstacle impact, crowd-growth.mp3 on crowd growth, battle.mp3 when the final battle starts, and victory.mp3 and defeat.mp3 on their respective results. The related WAV entries below describe the original asset brief. The remaining entries are optional cues for which no files have been supplied.

Put the original audio files in src/audio/assets. Keep the filenames below so the game can find them at build time. Use 44.1 or 48 kHz WAV for effects and Ogg Vorbis for loops. Keep effects short, trim leading silence, and avoid clipping. Export loops with matching boundaries and no introductory or trailing silence. Frequent effects should be distinct takes with similar loudness.

| Moment | Filenames | Direction |
| --- | --- | --- |
| Run starts | start.wav | Short arcade launch cue, about 350 ms. The current game starts immediately and has no countdown. |
| Running | running-loop.ogg | Quiet, featherlight footsteps, 2–4 seconds and seamless. |
| Coins | coin-1.wav, coin-2.wav, coin-3.wav | Three bright, short metallic chimes with different pitches, 100–220 ms. |
| Addition | gate-add.wav | Small upward bounce, about 220 ms. |
| Subtraction | gate-subtract.wav | Soft descending pitch, about 220 ms. |
| Multiplication | gate-multiply.wav | Wide rising sweep with a warm low hit and a bright finish, 350–550 ms. |
| Division | gate-divide.wav | Brief split or downstep cue, about 250 ms. |
| Crowd growth | crowd-grow.wav | Light group swell and sparkle, about 260 ms. Leave headroom to layer it over gates. |
| Crowd reduction | crowd-shrink.wav | Soft dispersal sound, about 180 ms. Leave headroom to layer it over collisions. |
| Obstacles | impact-1.wav, impact-2.wav, impact-3.wav | Three soft cartoon impacts, 120–240 ms. |
| Final battle begins | battle-start.wav | Short arcade challenge fanfare, about 450 ms. |
| Battle impacts | battle-hit-1.wav, battle-hit-2.wav, battle-hit-3.wav | Three short rhythmic taps or swishes, 90–160 ms. |
| Victory | victory.wav | Distinct upbeat 1.4–2.3 second melody with a strong final note. |
| Defeat | defeat.wav | Brief gentle descending phrase, 700–1100 ms. |
| Level transition or retry | level-transition.wav | Fast playful page turn, about 300 ms. |
| General button press | ui-click.wav | Quiet and crisp, 60–100 ms. |
| Open shop | shop-open.wav | Friendly 200 ms pop. |
| Equip owned skin | skin-select.wav | Short clothing or color sparkle, about 180 ms. |
| Buy skin | skin-purchase.wav | Bright confirmation with two notes, about 350 ms. |
| Buy crowd upgrade | crowd-upgrade.wav | Rising growth chime, about 420 ms. |
| Unavailable or insufficient balance | ui-denied.wav | Soft low blip, about 150 ms. |
| Open rewards | reward-open.wav | Small golden coin glint, about 180 ms. |
| Request ad | reward-request.wav | Quick play confirmation, about 140 ms. |
| Earn ad reward | reward-earned.wav | Celebratory handful of coins, 450–650 ms. |
| Close ad without reward | reward-closed.wav | Neutral short closing sound, about 150 ms. |
| Background music | public/audio/background-music.mp3 | The supplied arcade music plays as a looping track. |

The mixer starts after interaction and plays the run loop only during running. The music plays softly on the start screen, gets quieter in shops, and fades to silence on results and during ads. Missing effects produce silence.

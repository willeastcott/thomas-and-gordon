# Production notes

[Play the story](https://willeastcott.github.io/thomas-and-gordon/) · [Project guide](../README.md) · [Storyboard](storyboard.jpg)

## Staging the railway

The soundtrack drives the 83 shots in [direction.js](../src/direction.js). Each shot has a time, an anchor, a camera position, a target and a vertical field of view. A moving anchor follows an engine or coach. The player interpolates the camera relative to it, then applies the viewer’s orbit around the subject. Travel is limited near the platform columns, wagons and water crane.

The [opening sets](../src/opening.js) use the first windmill frame of the supplied 25 fps reference as time zero. The bridge and station cuts land at 13.84 and 19.60 seconds. The 4:3 compositions extend sideways to fill the player. The windshaft rises 21° towards the hub and a second camera reflects the turning sails and bank in the pond. On the bridge, the shadow range extends from 54 to 148 m to reach the trees at the far end of the cutting.

Thomas pulls [Annie and Clarabel](../tools/teak.py) until the cut to the story at 31.64 seconds. Each coach has four spoked wheels on two axles. Their buffers set the spacing, leaving 1.13 m between the wooden ends. The wheel rotation follows distance travelled, including when seeking backwards.

The player picks a new phase for the breeze on each replay. The scenery, steam and passengers use that phase and the recording time. Seeking back to the bridge reproduces the same take-off. The pointer response uses elapsed frame time so it still works with the narration paused.

The canvas keeps its 16:9 layout in CSS pixels. PlayCanvas applies the device pixel ratio once, capped at 2. A 393 × 221 CSS pixel picture on a 3× phone renders at 786 × 442. Larger displays can render above 1080p.

The [cover](../public/media/cover.webp) shows both engines at Knapford. While it is visible, the player renders sample frames for the pond, coach windows, cylinder steam and water refraction. This prepares the GPU before those shots first appear. The last sample restores the cover composition. The recording remains at zero throughout.

The [English captions](../public/media/story.vtt) follow the recording through a native text track. The player places the active cue above the controls, away from title cards, or below the picture in portrait. The offline build embeds the same WebVTT, cover and recording.

| Time | What to look for |
| --- | --- |
| 0:14 | Thomas trails a fuller plume over the coaches as he approaches the bridge. |
| 0:25 | The direction credit names Will Eastcott. |
| 0:40 | A continuous move from Thomas’s boiler to his dome |
| 1:13 and 2:03 | Gordon and Thomas wake up. Their eyes return as the faceplates change. |
| 1:57 | The clock shows five to eight. At 3:17 the hands reach eight. |
| 2:21 and 3:05 | A damped spring compresses the buffers as each pair makes contact. |
| 2:26 | Thomas starts pushing the coaches out of the yard. He reaches the platform ramp at 2:43. |
| 3:10 | Fifteen coach doors swing open in staggered groups. Each closes after its passenger steps inside. |
| 3:21 | Both cylinder drains shoot steam forward before Gordon starts. The jets expand and roll up over the rails. |
| 3:28 | Thomas looks down the line as the camera reveals the train. He stays coupled until the stop. |
| 3:44 | The camera tracks Gordon’s valve gear as the express accelerates. |
| 4:31 | Four gulls leave the fence by the bridge. |
| 5:06 | Three onlookers laugh as Thomas arrives out of breath. |
| 5:27 | A close-up shows Thomas panting, with drooping eyelids and a small open mouth. |
| 5:40 | The tank lid opens under the crane. The stream narrows as it falls, refracts the scene and breaks into droplets. |

## Building the illusion of a miniature railway

The chimney puffs and low steam use camera-facing planes. Gordon’s starting jets use slices through a turbulent volume. Both fade at opaque surfaces by comparing the fragment depth with the linear scene depth already used for depth of field. The fade distance scales with the size of each puff or jet so the steam can emerge from a narrow opening.

Thomas has eight interchangeable faceplates and Gordon has six. Each engine has two independently moving eyes. Thomas’s raised lower lids give him a sleepy look as he yawns. His upper lids droop when he runs out of breath. The sleeping faces cover the eyes completely. For close-ups the camera uses full-resolution depth of field with five blur rings. The focus distance and range follow the subject.

The black pupil and white of each eye follow the same sphere. Their surface normals match at the boundary, so highlights move smoothly across it as the camera moves. Both engines reflect the sky and use the same trackside panoramas as the enamel. The opening shots use the sky alone.

Gordon has two leading axles, three coupled driving axles and one trailing axle. Each wheelset rolls at a rate set by its tyre radius. The 120° offset between outside crankpins follows the three-cylinder [Gresley A1](https://en.wikipedia.org/wiki/LNER_Gresley_Classes_A1_and_A3). The two outside [Walschaerts valve gears](https://railwaywondersoftheworld.com/valvegears2.html) connect the centre driver to a sliding crosshead. The solver constrains the valve spindle to its axis and keeps the rods at fixed lengths through changes of direction and cutoff. The internal cylinder and its conjugated gear are omitted.

The [DynamicSkyEffect](https://api.playcanvas.com/engine/classes/DynamicSkyEffect.html) provides volumetric clouds and outdoor lighting. The enamel samples neighbouring panoramas from 499 positions along the tracks. Open areas in the atlas reveal the sky. A shared mirror camera renders the scenery for the side windows of all three coaches, clipped at the glass plane.

[Hardware instancing](../src/instancing.js) groups repeated track sections, fences, trees and station buildings by mesh and material. Each camera and sun cascade has its own list of visible copies. The renderer tests each copy against the original tile limits and the view frustum, then uploads matrices only when the selection changes. Only add fixed, opaque objects to the list because their transforms are captured once when the railway is built.

Blender evaluates the moving parts individually. The exporter trims overlaps between coplanar faces, xatlas unwraps the surfaces and Warp traces 128 rays per covered texel. The same 134 grayscale maps are packed into the Blender file and glTF. The paint uses vertex RGB and the ambient occlusion uses the first UV set. Each engine has a 2048 × 2048 body map.

The wheel maps rotate with their own hubs and spokes. A separate 128 × 24 texture stores visibility beneath the fixed frames and near the rails. Each tyre samples a row by angle around its axle. Red, green and blue represent the outer face, tread and inner flange. The lookup approximates sleepers as a continuous surface and excludes the moving rods.

## Rebuilding the soundtrack

[restore-audio.py](../tools/restore-audio.py) decodes both supplied videos with FFmpeg. It skips the production logo, fades in before the music and joins the restored narration during a pause. The music keeps its original pitch and speed. The script filters rumble, removes narrow hum bands at 129 and 258 Hz and samples the lead-in to estimate broadband hiss. One smoothed gain mask across both channels preserves the stereo balance.

To reproduce the track, use the Python environment described below with FFmpeg on the system path. The source videos stay outside the repository. The command replaces the packaged audio, leaving both inputs untouched.

```powershell
$story = "$HOME/Downloads/YTSave.to_YouTube_Media_NfFnrA-YOpk_Thomas-Gordon-Johnny-Morris_001_720p.mp4"
.work/tex/Scripts/python.exe tools/restore-audio.py "$HOME/Downloads/videoplayback.mp4" $story public/media/story.m4a
npm run build
```

## Working in Blender

Open [Railway.blend](../models/Railway.blend) in Blender 5.2. The **Thomas and Gordon** scene contains the editable model library. The spare faceplates are hidden. The **AO - baked visibility** scene shows the packed maps in Material Preview. White indicates an unoccluded surface.

For a reproducible rebuild, edit the Python model generators in [tools](../tools/). Shared Thomas geometry lives in [tools/thomas](../tools/thomas/). [motion.js](../src/motion.js) supplies the valve gear dimensions to both the browser and Blender. Keep Node.js on the system path.

The following PowerShell commands run from the project root and use Python 3.12 with uv. The model build overwrites the Blender library, glTF, texture checksums and wheel lookup. Save hand edits separately before rebuilding.

```powershell
uv venv --python 3.12 .work/tex
uv pip install --python .work/tex/Scripts/python.exe -r tools/requirements-ao.txt
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python tools/build.py
& $blender --background models/Railway.blend --python-exit-code 1 --python tools/test-bake.py
& .work/tex/Scripts/python.exe tools/test-planes.py
npm run build
```

The baker caches intermediate geometry and standalone textures under `.work/`. The uncompressed model is written to `.work/railway.glb`. Both versions of the player use the compressed model in `public/media/`.

After rearranging the scenery or changing its lighting, run `npm run bake:probes` in Chrome before rebuilding the player. The probe cameras exclude trains, people, birds and steam. Camera and timing changes need only a player build.

## Verification and captures

Run `npm ci` and `npm run build` first. The browser tests use the locally installed Google Chrome through Playwright.

| Command | Coverage |
| --- | --- |
| `npm test` | Model and linkage checks, embedded audio, playback, seeking and replay |
| `npm run test:life` | Framing across all shots, pointer, touch, simulated tilt, reduced motion and reverse seeks |
| `npm run test:station` | Bridge shadows, branch coach wheels and spacing, doors, passengers, clock, guard, coupling, buffer springs, sleeping faces, steam and water |
| `npm run test:instancing` | WebGL draw counts and per-pass triangle totals with and without instancing across all shots |
| `npm run test:depth` | Equal-depth comparisons at the beginning, middle and end of each shot |
| `npm run test:dof` | Blur stability under a one-pixel camera shift |
| `npm run test:wheel-shade` | Wheel visibility over a full revolution |
| `npm run storyboard` | Fifteen live frames in [storyboard.jpg](storyboard.jpg) |
| `node tools/preview.mjs --living` | Silent parallax and scenery clip in `previews/`. Requires FFmpeg. |

The visual references include the 1984 episodes [Thomas and Gordon](https://www.imdb.com/title/tt1022322/), [Percy Runs Away](https://www.imdb.com/title/tt1035547/) and [Edward, Gordon and Henry](https://www.imdb.com/title/tt1203428/), and the seven-plank wagons in [A Guide to the Rolling Stock](https://thomastankmerch.blogspot.com/2018/01/a-guide-to-rolling-stock.html). The original narration is an AAC track. The player renders every shot directly from the 3D scene.

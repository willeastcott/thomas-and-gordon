# Production notes

[Play the story](https://willeastcott.github.io/thomas-and-gordon/) · [Project guide](../README.md) · [Storyboard](storyboard.jpg)

## Staging the railway

The soundtrack drives the 84 shots in [direction.js](../src/direction.js). Each shot has a time, an anchor, a camera position, a target and a vertical field of view. A moving anchor follows an engine or coach. The player interpolates the camera relative to it, then applies the viewer’s orbit around the subject. Travel is limited near the platform columns, wagons and water crane.

The [opening sets](../src/opening.js) use the first windmill frame of the supplied 25 fps title reference as time zero (frame 195 of `videoplayback (1).mp4`). The bridge and station cuts land at 13.84 and 19.56 seconds. The 4:3 compositions extend sideways to fill the player.

The [windmill](../src/windmill.js) has a tapered brick tower and a shaft that rises 21° towards the hub. Its four sails make a quarter turn every 55 frames. The opening uses an 85 m shadow range so the shutters cast moving shadows on the brickwork. The bridge uses 148 m to reach the trees at the far end of the cutting. The range returns to 54 m at the station.

The [mill pond](../src/pond.js) combines an 896 × 504 reflection of the mill, reeds and bank with the DynamicSky environment. The reflection camera clears to transparent so the sky shows through between the sails. The reeds and lily pads share a map that darkens the water and damps the ripples at their roots. Wind and expanding rings follow the playback clock.

The [trees](../src/trees.js) in the opening, along the main line and around the viaduct share four elm shapes with tapered branches. The crowns, hedgerows and distant woodland use one cutout texture generated at startup. The breeze moves the leaves in the colour, depth and shadow passes. The line has its own layout seed so editing a tree leaves the houses and hills in place.

The bridge parapet uses individual stones with chamfered edges. At Ffarquhar the [forecourt](../src/forecourt.js) uses one continuous ground texture so the wheel tracks line up with the gravel road and lamp island. Both ramps continue the platform paving, edge stones and horizontal brick courses.

Thomas pulls [Annie and Clarabel](../tools/teak.py) until the cut to the story at 31.64 seconds. Annie faces Thomas and Clarabel looks back. The two painted expressions sit between recessed end windows. Each coach has four spoked wheels on two axles. Their buffers set the spacing, leaving 1.13 m between the wooden ends. The wheel rotation follows distance travelled, including when seeking backwards.

The player picks a new phase for the breeze on each replay. The scenery, steam and passengers use that phase and the recording time. Seeking back to the bridge reproduces the same take-off. The pointer response uses elapsed frame time so it still works with the narration paused.

Square and landscape tabs show the original 16:9 picture. Taller tabs fill the viewport with a [portrait camera track](../src/portrait.js). Each shot uses the same cut time and moving anchor in both tracks. On narrow phones the lens widens to protect the sides. Broader portrait views reveal more scenery while keeping at least 91% of the reference frame height. Resizing re-evaluates the camera and vehicle detail without moving the audio clock.

PlayCanvas caps the device pixel ratio at 1.5 in both orientations on all devices. Portrait additionally limits the pixel count to roughly 1.1 million on larger screens. The [portrait cover](../public/media/cover-portrait.webp) uses the centre of a square render to match the live view during loading.

The browser preloads `intro.glb` alongside the [cover](../public/media/cover.webp) and requests the audio metadata. The player prepares the pond, bridge and station shots behind the cover with the recording at zero. These three shots use 37 parts in `intro.glb` (9.11 MB before HTTP compression), including Thomas’s face, cab glass and crew. Thomas keeps the same mesh when the story starts.

Once the opening is playable, the player loads the remaining 111 parts, including Gordon’s face and crew, from `railway.glb` (14.86 MB) alongside the scenery reflection atlas (1.55 MB). The cover becomes a live view when both engines are ready. If the opening finishes first or the viewer seeks ahead, the player pauses the recording until it can render the requested shot. Pausing during the wait cancels automatic playback. The offline file embeds both libraries and follows the same sequence locally.

The [English captions](../public/media/story.vtt) follow the recording through a native text track. The player places the active cue above the controls and makes room for the end title. The offline build embeds the same WebVTT, both covers and the recording.

| Time | What to look for |
| --- | --- |
| 0:14 | The episode title *Thomas and Gordon* appears as Thomas approaches the bridge. |
| 0:20 | “Told by Johnny Morris” fades in over the station. |
| 0:25 | “Visuals by Will Eastcott” follows as Thomas pulls in. |
| 0:40 | A continuous move from Thomas’s boiler to his dome |
| 1:15 | Gordon first appears in the story, resting alone on the goods siding. Thomas draws alongside on the main line. |
| 1:33 and 2:03 | Gordon wakes with a start. Thomas slowly opens his eyes and yawns. |
| 1:54 | The camera gently zooms in on Thomas asleep in road five. |
| 1:57 | The clock shows five to eight. At 3:17 the hands reach eight. |
| 2:08 | Thomas crosses the locked turntable on his way to the coaches. |
| 2:21 and 3:05 | A damped spring compresses the buffers as each pair makes contact. |
| 2:26 | Thomas starts pushing the coaches out of the yard. He reaches the platform ramp at 2:43. |
| 2:49 | Gordon calls to Thomas from the same goods siding where he rested earlier. Press V to compare the fixed and animated performances. |
| 2:59 | After “Don’t worry. I will.” the camera cuts to Gordon already backing down the platform track to couple to the coaches. |
| 3:12 | Fifteen coach doors swing open in staggered groups. Each closes after its passenger steps inside. |
| 3:21 | Gordon’s cylinder drains stay open until the cut to Thomas. A lighter cloud rolls back across the leading wheels as the express starts to move. |
| 3:28 | Thomas looks down the line as the camera reveals the train. He stays coupled until the stop. |
| 3:44 | The camera tracks Gordon’s valve gear as the express accelerates. |
| 4:31 | Four gulls leave the fence by the bridge. |
| 4:36 | The whole express crosses a nine-arch stone viaduct over a river. |
| 4:40 | The camera descends behind Thomas as the coaches sweep round the bend. |
| 5:06 | Three onlookers laugh as Thomas arrives out of breath. |
| 5:14 | Thomas uncouples, backs clear of the points at the approach ramp and takes the siding. |
| 5:18 | Thomas rolls to a stop beside Gordon over one second. After a short pause, Gordon eases away on the main line. |
| 5:27 | A close-up shows Thomas panting, with drooping eyelids and a small open mouth. |
| 5:40 | The tank lid opens under the crane. The stream narrows as it falls, refracts the scene and breaks into droplets. |

## Building the illusion of a miniature railway

### Rendering

The [camera frame](../src/engine.js) applies Neutral tone mapping after bloom and colour grading. Brightness 1.16, contrast 0.98 and saturation 1.07 preserve detail in the dark buffers and sunlit running plates. The player adds a subtle tint and vignette over the canvas before drawing the titles.

The [cast](../tools/people/cast.json) gives each figure a costume and a palette. The [Blender library](../tools/people/library.py) builds the faces, caps, sleeves and hands for everyone from the boy on the bridge to the locomotive crews. The [poses](../tools/people/poses.py) keep the reader’s paper and the boy’s stance fixed, while the guard’s flag and the laughing figures’ heads and smiles have their own pivots. Each body carries its rig in glTF node extras. The [player](../src/people.js) uses those part names to assemble each figure and keeps hand luggage attached to the swinging arm.

Each [footplate crew](../tools/people/crew.py) shares a single mesh for both seated bodies. The driver and fireman turn their heads independently and ride with the sprung cab. The driver rides just inside the open window and leans out to look back when reversing. The fireman sits facing the firebox, with one hand on the firing-door lever. The crews stay aboard during stops and leave the cabs empty for the sleeping shots. The six panes on Thomas and four on Gordon reflect the sky and the same scenery as the enamel. Both engines have open side windows behind the fixed panes. Two vertical brass bars protect each of Thomas’s rear windows above the flared coal bunker.

Thomas follows the side profile of an LB&SCR E2. His 1.64 m driving wheels are spaced 2.13 m apart. A square cut-out in each tank clears the rounded splasher over the leading wheel. The trailing axle sits almost directly under the main [cab window](../tools/thomas/cab.py). The doorway and steps share the centre line of that window. The step edges clear the crank pins throughout their rotation. Blender and the turnout animation use the [same dimensions](../src/motion.js). The [rear deck](../tools/thomas.py) carries a deeper bunker with three side bars, a flared rear sheet and a single central lamp. The buffers project about 0.50 m from each beam. Their faces sit 4.02 m ahead of the engine pivot and 5.40 m behind it at full extension.

The [express coaches](../tools/coaches.py) have a chocolate and cream body, two four-wheel bogies and black corridor connections. The five platform doors per coach alternate between narrow drop lights and wide windows with divided top lights. Each pane swings with its door, switching from the shared reflection camera to sky reflections as it opens. The [boarding sequence](../src/boarding.js) uses the same hinge positions as the Blender model.

The [roundhouse](../src/roundhouse.js) takes its nine-road fan plan, brickwork and open-air turntable from the [St Blazey engine sheds in Cornwall](https://historicengland.org.uk/listing/the-list/list-entry/1289905). PlayCanvas builds the depot around the turntable pivot and instances the bays and doors. Road five lines up with the station approach. The control wheel, operator and empty bridge follow the same cue. The bridge stops before the cut to the clock and stays aligned throughout Thomas’s departure. The straight shed remains in the Blender archive only.

The doors, rear walls and workshops have 520 individual panes set into openings. A single mesh draws them in order from the back windows to the open doors. A small generated texture controls tint, gloss and opacity so soot gathers along the frames. Slightly different pane angles break up reflections of the live sky and the yard panorama captured at the turntable. Moving engines are absent from this panorama. Hold **R** to compare the sky alone with the full reflection.

[Track geometry](../src/track.js) follows the same curves as the wheels. Each rail has a polished crown, a weathered web and a broad foot held in cast chairs on timber sleepers. Both routes share longer timbers through the points. The two blades pivot about separate heels, and the stretcher bar and lever follow the same cue. At the crossing, the wing rails and check rails leave room for the wheel flanges. The straight track repeats in instanced 32-metre sections.

On the main line, [straight sections](../src/railway.js) switch detail by distance from the camera to the centre of each section along the track. The usual range is 52 m. The low views of Thomas pulling coaches through Knapford use 32 m because the platform and train hide much of the ground. Distant rails and sleepers retain the rail profile, gauge and spacing, with simpler seats and square timber edges. This reduces each section from 14,632 triangles to 1,520 before ballast. The [ballast](../src/ballast.js) keeps the same shoulder profile at each join. The working points retain their full geometry.

The [exhaust simulation](../src/exhaust.js) uses the crank angle to time four beats per driving wheel revolution for Thomas and six for Gordon. A burst lifts clear of the chimney, leaving a faint wisp between strokes. As the beat frequency rises the bursts overlap and blend into a continuous plume. Watch Thomas start pushing the coaches at **2:27** and Gordon pull away at **5:20**. Each puff inherits the engine’s velocity at release, rises under its own momentum and gradually drifts with the breeze. The [motion sampler](../src/actors.js) can reconstruct the preceding three seconds of releases from any point on the audio clock, including on the bend. The whistles have their own cues and outlets behind the domes.

The [cylinder drains](../src/drains.js) blow forward on Gordon at **3:21** and back along Thomas’s wheels at **0:29**. Both releases happen while stationary. The fast jet is sampled along its length so that it stays connected to the nozzle between frames. Slower clouds peel off, spread near the ballast and rise. Each side has its own irregular release times, with a fixed seed so a reverse seek reproduces the same curls.

The [steam renderer](../src/steam.js) sorts chimney, whistle and cylinder steam back to front and draws one instanced batch per engine. Each quad samples a moving 3D noise field in world space. A second sample towards the sun shades the folds. Scene depth softens contact with solid surfaces. A CameraFrame effect draws steam at 66% of the scene width and height, then blends it into the picture after depth of field. This keeps nearby steam in focus against distant trees and sky.

Each engine has one face mesh. Thomas uses 41 Blender shape keys and Gordon uses 42. Fixed mode snaps to eight presets for Thomas and six for Gordon at the original expression cues. The face holds those weights until the next cue while the eye pivots follow the action. Press **V** to switch modes at the same instant, even while paused. Both modes use the same cameras. The reverse angles look past the last coach so it stays in shot when Thomas speaks. For close-ups the camera uses full-resolution depth of field with five blur rings. The focus distance and range follow the subject.

In animated mode the [performance timeline](../src/reply.js) combines [dialogue cues](../src/dialogue.js) with silent reactions. It samples mouth, brows, lids and gaze from the recording time so a seek reproduces the pose without playing the preceding frames. Each mouth has a recessed interior, lips and an upper tooth edge. Thomas’s lids meet below the centre of each eye. His exhausted expression uses the same moving edges so the sloping upper lids can close over his eyes at the water crane. The upper lid rolls up to the middle of the pupil as he wakes. A single easing curve carries both lids through the intermediate shapes. As the eyes open fully, the corners draw back first. The lower lid settles while the upper edge continues into the rim of the socket. Gordon’s lids wrap around his eyeballs behind the ledges of his cheeks.

Only animated mode plays the blink cues. Each pair in the timeline gives the instant the lids meet and the duration of the entire blink, in seconds. The lids close quickly and reopen more slowly. Both rigs separate the brows from the lids, so a blink preserves the expression and the direction of the eyes. Gordon uses a separate set of intermediate shapes when alert to keep his raised forehead out of the blink.

Thomas’s 1.69 m smokebox sits just proud of the 1.64 m boiler. The faceplate and eye pivots share the same scale. After changing the smokebox diameter, rebuild Thomas’s library first so the dialogue rig can read the new face dimensions from the casting.

To edit the faces, rebuild the Blender shapes from [Thomas’s rig](../tools/reply.py) and [Gordon’s rig](../tools/gordon_reply.py). This reads the castings in `models/Thomas.blend` and `models/Gordon.blend`, writes a separate `previews/Expressions.blend` and exports the shape keys to `.work/reply.glb`. The second command compresses both rigs into [faces.glb](../models/faces.glb). The optimiser takes the pivot and baked shading map from each engine’s sour expression, attaches the rig and discards all 14 static face meshes from the player libraries. Once the scene libraries are built, timing or preset changes alone need only the last command. It also creates `previews/Expressions.html`, a comparison player with 15 scene loops and half-speed playback.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup --python-exit-code 1 --python tools/reply.py
node tools/pack-reply.mjs
npm run optimize
node tools/package.mjs --reply
```

The black pupil and white of each eye follow the same sphere. Their surface normals match at the boundary, so highlights move smoothly across it as the camera moves. Both engines reflect the sky and use the same trackside panoramas as the enamel. The opening shots use the sky alone.

Gordon has two leading axles, three coupled driving axles and one trailing axle. Each wheelset rolls at a rate set by its tyre radius. The 120° offset between outside crankpins follows the three-cylinder [Gresley A1](https://en.wikipedia.org/wiki/LNER_Gresley_Classes_A1_and_A3). The two outside [Walschaerts valve gears](https://railwaywondersoftheworld.com/valvegears2.html) connect the centre driver to a sliding crosshead. The solver constrains the valve spindle to its axis and keeps the rods at fixed lengths through changes of direction and cutoff. The internal cylinder and its conjugated gear are omitted.

The [DynamicSkyEffect](https://api.playcanvas.com/engine/classes/DynamicSkyEffect.html) provides volumetric clouds and outdoor lighting. The enamel samples 511 panoramas along the tracks. The goods siding has a second set with the trucks removed, which both engines use while Gordon rests there. Open areas in the atlas reveal the sky. On straight track a shared mirror camera renders the scenery for the side windows of all three coaches, clipped at the glass plane.

The [viaduct](../src/viaduct.js) is a separate set. The track, train, exhaust and following camera share a [158 m radius curve](../src/curve.js). Distances along the line still come from the story clock. Each coach spans its bogie centres and Gordon’s tender pivots independently. The engines and coach windows reflect the sky here. A small mirror camera reflects the arches in the river during the wide shot.

### Mobile rendering

The [player](../src/engine.js) initialises PlayCanvas `AppBase` with a [WebGPU or WebGL 2 device](../src/graphics.js), the render, camera and light component systems, and the texture and container handlers. The browser handles narration, input and playback controls. Use named PlayCanvas imports and register any new systems or handlers in the same initialisation block.

The player requests WebGPU first. PlayCanvas falls back to WebGL 2 if the API is unavailable or device creation fails. The custom materials and steam effect include native WGSL and GLSL. No shader translator is downloaded.

On iOS and touch-enabled Safari, [dynamic uniform uploads](../src/webgpu-uniforms.js) use pooled CPU memory and one `GPUQueue.writeBuffer` per used block before submission. This avoids the `getMappedRange` failure observed during Coupling. PlayCanvas still allocates the GPU buffers and assigns the aligned offsets and bind groups. The adapter depends on the PlayCanvas 2.25 dynamic buffer pool. Check it on engine upgrades and reapply it whenever the device is restored. The renderer test runs this path in Chrome with an iPhone user agent and fails any attempt to map a writable staging buffer.

The benchmark prepares its own shots and displays the renderer and shot name during warm-up. WebGPU precompiles visible pipelines asynchronously before drawing each sample and waits for submitted GPU work to finish. Startup time is excluded from the measurements. A device error or 30 seconds without progress while the page is visible shows a diagnostic. The WebGL 2 retry preserves the test settings. Ordinary playback automatically retries in WebGL 2 if WebGPU fails during opening warm-up.

WebGPU on iOS and explicit `&trace` WebGPU benchmarks compile one pipeline at a time. Tracing records the current render target and shader ID during warm-up, then the first frame of each cut through submission and GPU completion. It reports a stalled cut after ten seconds. If the browser freezes before the timeout can run, close the tab and reopen the same URL to read the last local checkpoint. **Try again** starts a fresh test. Recovery, handled errors and completed tests clear the checkpoint. The optional `v` parameter separates builds.

Add `&probes` to a benchmark to isolate the live coach mirror. This diagnostic uses the existing scenery panoramas for reflective coach windows. Compare results only with matching reflection settings.

Run `npm run build` then `npm run benchmark:renderers` for an uncapped desktop comparison in Chrome. It prints first and repeat timings for each backend and fails if WebGPU falls back.

Compare `?benchmark=landscape&renderer=webgpu` with `?benchmark=landscape&renderer=webgl2` at 1398 × 786 with 4× MSAA. The first URL permits fallback. Check the renderer on both results before comparing. Add `&soak` for eight rounds. For full playback use `?stats&renderer=webgpu` and `?stats&renderer=webgl2`. WebGPU uses 4× MSAA on phones too. Add `&fixed=landscape` to both full playback URLs for matching resolution, depth of field and MSAA.

Append `?stats` to the player URL to see rendered frames per second alongside the canvas dimensions, depth-of-field sample count and MSAA level. The counter updates once a second during playback and resets on pause, seek or tab switch. Compare the same stretch in the same orientation. The platform at 3:09 and the departure at 3:33 put the most passengers on screen. On a 3× phone a 393 × 852 CSS viewport renders at 590 × 1278 in portrait and 1048 × 589 when rotated. A shorter 393 × 695 portrait viewport renders at 590 × 1043. On WebGL 2, CameraFrame uses 2× MSAA on phones when the scene colour and depth buffers both support it. Other configurations retain 4× MSAA.

Depth of field keeps the full-resolution blur output in both orientations. Views up to 810 pixels high use 51 samples per pixel. Taller portrait views on phones use 61 samples. Larger views otherwise use 91. The phone settings apply to devices with a coarse primary pointer and a screen short side of at most 540 CSS pixels. Rotation keeps the same MSAA level. Use `?stats&quality=original` for the previous settings. Fixed-size benchmarks retain the original settings.

Run `npm run test:dof -- --phone` to compare the landscape filter with 91 samples during camera motion. Add `--portrait` to compare 61 and 91 samples at the same MSAA level.

For a quick comparison, open `?benchmark&fullScenery` for the original scenery and `?benchmark` for the new detail levels. Press **Run benchmark**. Each run plays the same five excerpts twice in about 31 seconds, silently, with a fixed breeze and centred camera. The first 300 ms of each excerpt are warm-up. Switching away restarts the interrupted excerpt. The result combines the frame intervals from both repetitions. Both modes use the same files, vehicle detail and shadow settings.

For sustained performance use `?benchmark&soak` (Shared depth) and `?benchmark&soak&prepass` (Prepass). Both repeat the five excerpts eight times in about 124 seconds. Compare the **First 2** and **Last 2** rows for changes in FPS and 95th percentile frame time over the same workloads. The per-shot rows include all eight repetitions. Start each test with the phone cool and keep brightness and charging conditions consistent. Repeat in reverse order. These timings measure sustained playback, not device temperature or power.

The benchmark shows live FPS every half second after warm-up and resets the counter at each cut. It locks the drawing buffer to 786 × 442 even if the device rotates. Use `?benchmark=landscape` for 1398 × 786 and append `&fullScenery` for the control. Full-story playback also accepts `?stats&fixed` and `?stats&fixed=landscape`. Ordinary playback continues to follow the viewport.

Use `?benchmark=effects` for a three-minute comparison at the normal playback resolution. Hold the phone in one orientation and keep the tab visible. Changing the drawing buffer size restarts the test. The four columns compare normal playback with depth of field disabled, scene MSAA disabled and steam rendering disabled, one change at a time. Steam simulation and uploads continue throughout so the steam comparison isolates rendering. The first four excerpts prime the configurations. Four measured rounds vary the order of the settings and replay Knapford, coupling, cylinder release and the express. Each excerpt lasts 2.6 seconds with the first 0.6 seconds excluded.

Compare FPS across each row. Higher values indicate a larger gain from disabling that effect. In the last row, lower P95 frame times are better. The two halves help reveal changes in sustained performance. Frame-rate limits can hide gains. These measurements include the entire frame and cannot be added together as individual GPU timings.

[Hardware instancing](../src/instancing.js) groups repeated track sections, fences, trees and station buildings by mesh and material. Each camera and sun cascade has its own list of visible copies. Fixed scenery only needs new matrices when the selection changes. Moving coach doors keep their original pivots. The [window reflection camera](../src/windows.js) draws just the area sampled by visible panes, including moving doors. It sleeps when all the reflective surfaces are out of view.

[Passengers](../src/people.js) with the same body mesh share draws across the stations and roundhouse. Each instance carries its own head turn and skirt swing. All outfits share one arm shape and one leg shape, with two colours per instance and separate draws for mirrored limbs. The original joints still drive each passenger’s walk. Repeated bags share draws too. The main camera draws the soft contact shadows beneath the people and luggage barrow in one batch.

For a repeatable comparison, watch the cut at 0:44 from the dome to the full length of Knapford. Knapford and the [roundhouse](../src/roundhouse.js) are separate sets. Only the depot shots show the shed, its turntable and operator. The clock and platform cutaways return to Knapford. The distant hills are shared between the sets. The grass culler also checks how much of each row the platforms hide. Check the long view at 4:40 for changes in track detail and the points at 5:17 for continuity.

[Loose ballast](../src/ballast.js) settles into the textured bed from 9 to 15 m. Straight track submits the visible sleeper intervals and nearby stone rows separately. The [grass](../src/grass.js) keeps its tips and flowers as the lower part of each curved blade folds towards its root between 8 and 14 m. Tips sink into the turf by 29 m. The colour and depth passes use the same index ranges, at most two per grass strip. Without WebGL multi-draw these become ordinary indexed draws.

[Elm twigs and hedge flowers](../src/trees.js) contract to their axes and centres between 14 and 33 m from the planting origin. The canopy, trunks, main branches and hedge outline remain. The main camera sets the distance for all views so mirrors and shadow cascades agree. When tuning the fades, check the siding at 5:20 and the express run at 3:57 with parallax. Keep the CPU cutoffs beyond the last visible geometry.

The sun defaults to one [fitted shadow map](../src/shot-bounds.js) where it can match the finest near-cascade texel spacing throughout the shot. Each box follows the shot anchor, so looking around or zooming leaves the map scale unchanged. The opening, wide valley views and shots without a suitable fit retain both cascades. The [shadow culler](../src/shadow-culling.js) tests whether each caster can project onto the visible camera frustum in either mode.

The `shadowCache` flag selects WebGL 2 because its depth blit occurs inside a render pass. The optional [shadow cache](../src/shadow-cache.js) saves the depth of stationary scenery and rigid parts of parked vehicles in one extra depth texture. A hit copies that depth back at the original resolution before drawing moving casters. Foliage, morphs and animated instance batches render live. A change to the sun projection, shadow LOD, instance selection or world transform invalidates the affected snapshot. Tracking shots with continuously moving bounds and the two-cascade fallback render normally. When upgrading PlayCanvas, check the shadow submission hook, WebGL draw ranges and depth copies with `npm run test:shadow-cache`.

Compare `?stats&renderer=webgl2` with `?stats&shadowCache` to isolate the cache. Use the same orientation and allow the phone to cool between full runs. Depth copies consume memory bandwidth even though they issue no geometry draws.

Compare `?stats` with `?stats&noShadowLod` to measure the cost of vehicle shadows at the original detail. Both use fitted bounds where available. Add `&cascades` to either URL to force the original two cascades throughout. Keep the device and orientation the same across runs.

With `?stats`, the end of playback opens a results table that stays visible until dismissed. The “Test shots” row always covers the same shots eligible for fitted bounds. Use “All playback” for vehicle shadow comparisons, since those also affect the opening and wide views. Seconds count measured playback time, excluding pauses, seeks and background tabs. FPS is the number of frame intervals divided by their total duration. P95 is the frame time in milliseconds at the 95th percentile, so lower is better. Skipped scenes show dashes and replay starts a fresh measurement. The player keeps measurements in memory on the device.

After changing shot paths, parallax, scenery or the sun, run `npm run fit:shadows` for landscape and `npm run fit:shadows -- --portrait` for [portrait](../src/portrait-bounds.js) with Chrome and WebGL 2 floating-point targets. Portrait uses the fitted boxes for width-to-height ratios from 0.44 through 0.64 and falls back to both cascades outside that range. The [fitter](../tools/fit-shadows.mjs) samples the original cascades twice a second and at both ends of each shot, looking straight ahead and at all four parallax extremes. It includes the foreground and distant shadowed surfaces, then pads the projection by two metres on each side. Only the resulting boxes ship with the player. Check moving canopy shadows at 0:46, the coupling at 3:00 and the platform ramp at 5:17 after refitting.

On WebGPU the final scene pass resolves multisampled depth to an R32F texture. The single-sample diagnostic uses the standard prepass. The [camera frame](../src/scene-depth.js) resolves the WebGL 2 scene colour and depth together after the final scene draw. Steam and depth of field sample the hardware depth through PlayCanvas’s screen depth shader. This avoids submitting the opaque geometry again. Keep the resolve after the transparent pass when the water effect splits the scene. The renderer overrides parts of PlayCanvas 2.25’s CameraFrame implementation. Check the render target, shader defines and resolve order when upgrading the engine.

The [sky](../src/sky.js) reprojects the last cloud buffer between marches. It refreshes on cuts, backwards seeks, resizes, uncovered edges and once wind moves the clouds half a buffer pixel or 1/15 second elapses. The camera and wind clock advance on every frame. Append `?prepass` to restore the previous separate depth pass and per-frame clouds, including the early exit behind nearby surfaces on devices with floating-point depth.

The [model packer](../tools/facing.mjs) groups the triangles on Thomas and the express coach bodies by which faces can point towards the tracking camera and the sun. It saves the index ranges and their bounds in the GLB. The [player](../src/facing.js) checks those bounds in model space each frame. Other viewpoints and light directions use the complete index range for that pass.

The [vehicle LOD builder](../tools/vehicle-lod.mjs) generates near, medium and far index ranges for both engines, their crews, Annie, Clarabel, the express coaches and the mineral wagons. The tiers share the same source vertices and animation data. The builder protects long panel edges, side numbers and coach lettering. Near views keep full-detail eyes and protect the cab surrounds, red lining and moving facial features. Parts with little to gain reuse the next finer tier. Glass and the shared door batches keep their original geometry.

At each cut the player samples the camera and vehicle paths four times per second of the upcoming shot. It chooses the finest detail each vehicle needs anywhere in the shot. The vertical span of the view at the closest surface includes a 2 m allowance for parallax. Near covers spans under 12 m, medium covers 12 m to just under 52 m and far covers 52 m and above. Within the near tier, the player selects the original close-up mesh if the view spans less than 3.5 m at both the closest surface and the camera’s point of interest. Broadside running gear inserts can also use close-up detail to preserve highlights across multiple axles. No vehicle changes tier during a shot.

[Scenery detail](../src/scene-detail.js) changes only at camera cuts. Buildings, benches and fixed station figures use the closest approach to any copy of a shared mesh over the whole camera path, allowing for parallax. Selected background crowds and seated passengers use simplified geometry with the original poses, colours and AO. Boarding, waiting and reaction close-ups retain the full meshes. A middle tier for straight track drops the bolt heads on distant rail chairs. The points retain their original detail.

After boarding, each shot keeps only the groups of passengers and bags visible through the glass. The count starts at the coach next to Thomas. A hidden group drops out of colour, depth, reflections and shadows together. The express view at 4:07 hides all three groups. The broadside viaduct view keeps all three. New shot times default to all three groups. When changing a camera move, check the visibility list against the whole take, including parallax at both extremes. Add `&fullScenery` to a benchmark URL to restore all groups and full scenery detail.

Compare `?stats&threeLods` with `?stats` to measure the near tier. The three-tier control substitutes close-up meshes for near meshes while keeping the same files, shadow settings and camera path. Compare the “All playback” row at the same resolution. The “Test shots” row still measures the subset eligible for fitted shadow maps.

The [packer](../tools/merge-vehicles.mjs) adds one linear Basis AO atlas per library and records the parts and texture rectangles for each distant vehicle. [Vehicle batches](../src/vehicle-batch.js) combine the referenced far-detail vertices once when the library loads. Each vertex selects its original part’s world matrix, so wheels, rods and crew keep moving in one opaque draw per vehicle. Tyres also retain their individual visibility rows. The morphing engine faces, glass and instanced doors remain separate. The three closer tiers use the original meshes and individual AO textures.

The opening train uses far detail at the windmill, near detail under the bridge and medium detail at Ffarquhar. The viaduct uses medium detail throughout the train. On the bend Thomas returns to near detail in the foreground.

The sun selects a separate tier for each vehicle using the same closest span. Shadows use medium detail below 20 m and far detail from 20 m onward. Both cascades use the same silhouette and the tier stays fixed until the cut. Parts without a suitable range retain finer detail. The sun reuses the existing index buffers, including the animated wheels and rods.

At close range Thomas keeps the full surface in the colour pass. The [depth proxy builder](../tools/depth-proxy.mjs) appends a simpler set of triangles to the same index buffer as a shadow fallback and for the optional linear depth prepass. In prepass mode the close-up and near tiers use this proxy when it saves triangles. Medium and far use their selected surface for depth. All ranges share the original vertices, pivots and face animation. The builder protects long panel edges, facial boundaries and vertices that move more than 1 cm in any expression. Eyes, glazing and the water filler lid keep their original geometry. The [shot list](../src/direction.js) selects full depth for extreme close-ups at the cut to keep background blur off sharp edges.

### Baked lighting

Blender evaluates the moving parts individually. The exporter trims overlaps between coplanar faces, xatlas unwraps the surfaces and Warp traces 128 rays per covered texel. The Blender libraries and their full-precision glTF exports keep all 161 lossless grayscale PNGs. The paint uses vertex RGB and the ambient occlusion uses the first UV set. Each engine has a 2048 × 2048 body map.

The cover and probe atlas use WebP. The web and offline players use KTX2 ambient occlusion maps encoded with Basis Universal ETC1S at quality 192. Two workers transcode the linear mipmaps to a texture format supported by the device. Shaders read visibility from the red channel. With BC1, the 148 runtime maps occupy 27.90 MB on the GPU including mipmaps. Other devices can select different formats. The player generates other surfaces such as ballast and grass procedurally.

The [model loader](../src/engine.js) assigns 14 shared materials to the 148 imported parts. Each mesh instance overrides `texture_aoMap` with its own bake. Instanced batches and the two halves of Gordon on bends inherit that override. The material’s own AO texture enables the shader feature. For an individual draw, inspect `meshInstance.getParameter('texture_aoMap').data`. Passenger bodies use a separate material for their head and clothing animation. A second material reads the limb colours.

Opaque imported models use draw bucket 128 so they can occlude the procedural ground in the default bucket before it is shaded. This keeps the order independent of the IDs PlayCanvas assigns to shared materials. Transparent meshes keep their normal depth sorting.

The wheel maps rotate with their own hubs and spokes. A separate 128 × 24 texture stores visibility beneath the fixed frames and near the rails. Each tyre samples a row by angle around its axle. Red, green and blue represent the outer face, tread and inner flange. The lookup approximates sleepers as a continuous surface and excludes the moving rods.

Gordon’s valve gear moves through a [96 × 20 visibility map](../src/wheel-shade.js) fixed to the chassis. The four channels sample different distances from the centreline. The [bake](../tools/wheel_shade.py) averages seven wheel angles so the rods never carry a frozen imprint of the spokes. In each frame the main rod, eccentric rod and radius bar also shade the links directly behind them. The 21 parts share one texture and use their existing material pass. Hold **A** during the close-up at **3:44** to compare the steel with and without ambient occlusion.

## Shader audit

Run `npm run audit:shaders` after building. The [audit](../tools/audit-shaders.mjs) records WebGL shader source, attribute locations and program links from startup. It then samples the start, middle and end of each shot in Chrome at 960 × 540. The report in `.work/shaders.json` includes the meshes using each program. A program bind counts a call to `useProgram` with a program during the sampled frames. Several draws can share a bind.

| Pass | Programs before | Programs after | Binds before | Binds after |
| --- | ---: | ---: | ---: | ---: |
| Forward, including mirrors and sky | 40 | 35 | 14,250 | 12,909 |
| Linear depth | 19 | 6 | 14,407 | 7,697 |
| Shadow | 13 | 5 | 16,235 | 4,129 |
| Effects and environment | 13 | 13 | 2,222 | 2,222 |
| **Total** | **85** | **59** | **47,114** | **26,957** |

These measurements used the 82-shot edit of the two-stage player before and after shader sharing. Counts may vary with the engine, graphics device and camera. Program binds and draw calls measure different work.

The sun, bounce light and mirror fills are directional. PlayCanvas requires clustered lighting on WebGPU. Keep its view bindings and use `RailwayMaterial.onUpdateShader` to omit the unused local-light loop. WebGL 2 disables the grid entirely. Revisit both choices if adding point or spot lights.

Rigid opaque meshes use a shared material to generate linear depth and shadow programs. Instancing still selects a separate transform path. Set `movesVertices` on any material that changes positions in a vertex shader, as the wind and head-turn materials do. This keeps silhouettes aligned across passes. The main camera and mirrors have different lighting. Each view shares a normal transform across the baked instanced scenery. The exhaust shader uses the outlet type to restrict clipping at the lip to chimney steam. Cab and coach glazing share a shader with mirror sampling disabled for the cab.

The 84-shot audit with the revised mill pond linked 59 programs during opening preparation and 18 while preparing the story. No new programs linked during the 252 sampled playback frames. With parallel shader compilation available, the player requests the story shaders between frames and restores the current pose before drawing. This uses the optional PlayCanvas 2.25 `precompileScene` implementation, which is internal to the engine. Without it the renderer compiles on first use. Check the audit for new links during playback after upgrading PlayCanvas.

## Rebuilding the soundtrack

[restore-audio.py](../tools/restore-audio.py) decodes both supplied videos with FFmpeg. It skips the production logo, fades in before the music and joins the restored narration during a pause. The music keeps its original pitch and speed. The script filters rumble, removes narrow hum bands at 129 and 258 Hz and samples the lead-in to estimate broadband hiss. One smoothed gain mask across both channels preserves the stereo balance.

To reproduce the track, use the Python environment described below with FFmpeg on the system path. The source videos stay outside the repository. The command replaces the packaged audio, leaving both inputs untouched.

```powershell
$story = "$HOME/Downloads/YTSave.to_YouTube_Media_NfFnrA-YOpk_Thomas-Gordon-Johnny-Morris_001_720p.mp4"
.work/tex/Scripts/python.exe tools/restore-audio.py "$HOME/Downloads/videoplayback.mp4" $story public/media/story.m4a
npm run build
```

## Working in Blender

Open [Railway.blend](../models/Railway.blend) in Blender 5.2 to see the complete layout. Its **Thomas and Gordon** scene links the models, with spare faceplates hidden. Switch to **AO - baked visibility** and Material Preview to inspect the packed maps. White indicates an unoccluded surface.

The links are relative. Keep the following files alongside the master in [models](../models/). Open a library directly to edit its contents in Blender. Each library also has a matching `.glb.gz` export for the web build.

| Library | Contents |
| --- | --- |
| [Thomas.blend](../models/Thomas.blend) | Thomas, his running gear and face castings |
| [Gordon.blend](../models/Gordon.blend) | Gordon, his tender, valve gear and face castings |
| [RollingStock.blend](../models/RollingStock.blend) | Express coaches, Annie, Clarabel and the mineral wagon |
| [Scenery.blend](../models/Scenery.blend) | Station buildings, platforms, bridge, windmill and trackside fittings |
| [People.blend](../models/People.blend) | Passengers, railway staff, drivers and firemen. The crews line up with the engines in the master. |

For changes that will appear in the player, edit the Python generators in [tools](../tools/). [motion.js](../src/motion.js) supplies the valve gear dimensions to both the browser and Blender. Rebuilding a library replaces that library’s Blender file and generates its export from Python. Save any manual Blender edits separately.

The following PowerShell commands run from the project root with Node.js on the system path. The first two commands set up the Python 3.12 environment once. You can also set `AO_PYTHON` to an existing interpreter with the same dependencies.

```powershell
uv venv --python 3.12 .work/tex
uv pip install --python .work/tex/Scripts/python.exe -r tools/requirements-ao.txt
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python tools/build.py
& $blender --background models/Railway.blend --python-exit-code 1 --python tools/test-bake.py
& .work/tex/Scripts/python.exe tools/test-planes.py
npm run build
```

[build.py](../tools/build.py) records each library’s generator files, input checksums, export checksum and list of parts in [libraries.json](../models/libraries.json). An ordinary run skips up-to-date libraries, even on a fresh checkout. A change to [cast.json](../tools/people/cast.json) rebuilds People. A change to a shared helper rebuilds its dependants. The master only needs saving when its links or layout change. Keep the generated files, manifest, AO checksums and wheel shading lookup together when committing a model change.

Append `-- --force People` to the Blender build command to regenerate one library, `-- --force Thomas Gordon` for both engines or `-- --force` for all five. The baker can still reuse unchanged mesh and texture data under `.work/`. Run `& .work/tex/Scripts/python.exe tools/test-incremental.py $blender` to exercise repeat builds and a costume change in a temporary project copy.

### Building the two player downloads

Run `npm run optimize` to update `public/media/intro.glb` and `public/media/railway.glb`. Development, packaging and probe baking run it automatically. These builds use the five checked-in exports and [faces.glb](../models/faces.glb), so they work without Blender. Add any new opening meshes to the intro set in the [optimiser](../tools/optimize.mjs).

The optimiser checks the selected parts for each download separately. It caches the output checksums and encoded AO maps under `.work/optimize/`. It preserves vertex positions and pivots, packs normals and UVs into 16 bits per component and applies MeshOpt geometry compression. The platform encoder from `@gpu-tex-enc/basis` builds KTX2 textures from the original maps.

The web build publishes plain `.glb` files so the host can negotiate HTTP compression. The loading meter compares decoded bytes with the length in the GLB header. The offline build gzip-compresses both downloads before embedding them in the HTML.

The [Basis Universal transcoder](../public/basis/) comes from the [PlayCanvas engine examples](https://github.com/playcanvas/engine/tree/c7914a28b8dd541c97e4b67242c5daeff0b7a3cf/examples/assets/wasm/basis). The web player loads the JavaScript and WebAssembly together while fetching the opening. The [offline packager](../tools/package.mjs) embeds both files and their license in the HTML.

After rearranging the scenery or changing its lighting, run `npm run bake:probes` in Chrome before rebuilding the player. The probe cameras exclude trains, people, birds and steam. Camera and timing changes need only a player build.

## Verification and captures

Run `npm ci` and `npm run build` first. The browser tests use the locally installed Google Chrome through Playwright.

| Command | Coverage |
| --- | --- |
| `npm test` | Model geometry, Thomas’s eyelid closure, linear ETC1S mipmaps, linkage checks, embedded audio, playback, seeking and replay |
| `npm run test:streaming` | Opening with a delayed story download, seeking, automatic pause and recovery from a failed request |
| `npm run audit:shaders` | Unique GLSL, linked programs, pass counts, material usage and binds across the whole story |
| `npm run test:life` | Framing across all shots, pointer, touch, simulated tilt, reduced motion and reverse seeks |
| `npm run test:station` | Bridge shadows, branch coach wheels and spacing, doors, passengers, cab crews and glazing, clock, guard, coupling, buffer springs, sleeping faces, steam and water |
| `npm run test:instancing` | Shared limb geometry, colour regions and AO, plus WebGL draw counts and per-pass triangle totals with and without instancing across all shots |
| `npm run test:renderers` | Check the production build on a WebGPU-capable Chrome installation, compare frames in both orientations, simulate an unavailable adapter and exercise recovery from a stalled frame |
| `npm run test:shadow-cache` | Compare cached and live shadows in portrait and landscape across motion, cuts and backwards seeks |
| `npm run test:benchmark` | Both benchmark modes, fixed resolution through rotation, silent playback, results and replay |
| `npm run test:depth` | Equal-depth comparisons at the beginning, middle and end of each shot |
| `npm run test:dof` | Blur stability under a one-pixel camera shift |
| `npm run test:wheel-shade` | Wheel visibility over a full revolution and coupling rod shading at both ends of a stroke |
| `npm run storyboard` | Fifteen live frames in [storyboard.jpg](storyboard.jpg) |
| `node tools/preview.mjs --living` | Silent parallax and scenery clip in `previews/`. Requires FFmpeg. |

The visual references include the 1984 episodes [Thomas and Gordon](https://www.imdb.com/title/tt1022322/), [Percy Runs Away](https://www.imdb.com/title/tt1035547/) and [Edward, Gordon and Henry](https://www.imdb.com/title/tt1203428/), and the seven-plank wagons in [A Guide to the Rolling Stock](https://thomastankmerch.blogspot.com/2018/01/a-guide-to-rolling-stock.html). The original narration is an AAC track. The player renders every shot directly from the 3D scene.

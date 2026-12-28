# Thomas & Gordon

[**Play the story**](https://willeastcott.github.io/thomas-and-gordon/) · [Storyboard](docs/storyboard.jpg) · [How it works](docs/production.md)

Thomas is supposed to go back to the yard after helping the express out of Knapford. Gordon has other ideas.

A five-minute, 57-second miniature railway story in 84 shots. The opening follows Thomas past the windmill, under the bridge and into Ffarquhar. PlayCanvas renders the trains, stations and countryside in real time. Move your pointer across the picture to look around a shot, even while the story is paused.

[![Thomas and Gordon in eighteen frames from the live player](docs/storyboard.jpg)](https://willeastcott.github.io/thomas-and-gordon/)

## Watch and explore

Turn your phone upright or make the browser window taller than it is wide to see the portrait version. Both cuts follow the same recording. You can switch between them at any point, including while paused.

Use a browser with WebGPU or WebGL 2 and AAC playback support. The player tries WebGPU first and falls back to WebGL 2. The gold bar tracks preparation of the opening. Select **Play story** to begin while the rest of the railway loads in the background. If you skip ahead before it’s ready, the player holds your place. Move the pointer near the lower edge or press Tab to reveal the controls. On a touchscreen, tap to pause and show the controls.

| Control | Action |
| --- | --- |
| Click the picture, Space or K | Play or pause |
| Move the pointer or drag on a touchscreen | Look around, then ease back to the original view |
| P or the layers button | Toggle parallax |
| Phone button on supported devices | Enable tilt relative to the current orientation |
| Timeline or left and right arrows | Seek or skip five seconds |
| C or the CC button | Toggle English captions, including sound cues |
| V or the face button | Switch between fixed expressions and animated faces, even while paused |
| M / F | Toggle sound / fullscreen |
| Hold A / R | Compare the scene without baked shadows / scenery reflections |

Animated faces are on by default. Fixed mode snaps the same face meshes into set expressions and keeps the eyes moving. Watch Gordon’s eyelids at **1:25** or Thomas waking up at **2:03**. The player remembers your choice when browser storage is available. Camera parallax starts disabled if the device requests reduced motion. Tilt is optional and may require sensor permission.

Try pausing on Gordon at **1:23** and looking from side to side. Around **2:00** a porter wheels luggage behind the passengers. At **4:31** watch the fence as the express approaches the bridge. The wind, passing shadows, glances and gulls vary a little on each replay.

## Run locally

Use Node.js 24 and npm. The model, scenery reflections and narration are included.

```sh
npm ci
npm run dev
```

`npm run build` makes a web version in `dist/` and a self-contained **Thomas and Gordon.html** for offline playback. Double-click the HTML file to play it in Chrome. Use `npm run preview` to test the web build.

## Project guide

| Location | Contents |
| --- | --- |
| [src](src/) | PlayCanvas scene, camera, animation, lighting and controls |
| [public/basis](public/basis/) | Basis Universal WebAssembly transcoder and license for the compressed AO maps |
| [public/media](public/media/) | Cover, reflection atlas, narration and WebVTT captions, plus generated opening and story models |
| [models](models/) | [Railway.blend](models/Railway.blend) links five editable libraries. Each has a compressed, full-precision glTF export. Shared face rigs and AO checksums live alongside them. |
| [tools](tools/) | Blender model generation, lighting bakes, packaging, captures and tests |
| [tools/people](tools/people/) | Shared Blender figures, costumes and poses for passengers, railway staff and both engine crews |
| [docs](docs/) | Storyboard and production notes |

After building, run `npm test` with Google Chrome installed. The tests cover the linkage geometry, baked maps, controls, offline playback, seeking and replay. See the [production notes](docs/production.md) for additional tests and [incremental Blender builds](docs/production.md#working-in-blender).

[GitHub Actions](.github/workflows/pages.yml) checks the model and publishes `dist/` to GitHub Pages on pushes to `main`.

## Credits

An unofficial adaptation of *Thomas and Gordon* from *The Railway Series* by the Rev. W. Awdry, narrated by Johnny Morris, with visuals by Will Eastcott. The opening follows the television titles and uses their original soundtrack. The story, characters and recordings belong to their respective rights holders.

Made with [PlayCanvas](https://playcanvas.com/) and [Blender](https://www.blender.org/).

# Heat view and see-through animals

```js
import {createHeat, VEILED} from './heat/index.js'
const heat = createHeat({renderer, scene, camera, world, quality})
await heat.warm({animals, people, warm})   // while the title is up: every shader made and used once
heat.on = true                             // a third of a second, both ways
heat.zoom = 3; camera.fov = heat.fov(65)   // 1 to 6, eased; back to 1 by itself when the view is off
heat.step(event)                           // from the same place as world.step: {x, z, heading, radius, force, toes, heat}
heat.render(dt, {animals, people, warm, storm, eye})   // in place of renderer.render(scene, camera)
heat.draw(camera, [creature])              // one heat picture into the present viewport: a see-through animal on a page of the guide
heat.veil(creature)                        // this one is see-through from now on
```

`warm` takes `{object, heat}` for a thing and `{at: {x, y, z}, radius, heat}` for a spot, such as a lamp in a wall (up to four). `heat` is 0 to 1.

## How it works

- **One pass, three numbers.** Everything visible puts on a material of ours for one picture: cold grey in red, warmth in green, glow in blue.
  A second pass gives warmth its colours, adds the glow, a little noise and a soft vignette. No shadows are drawn for it.
- **Nobody's material is copied.** `cold.js` asks each material for its own vertex shader (it may place stones or slide patches of land) and
  replaces only the last step. A new material of another team is grey and cold until `warm` says otherwise. Transparent things are not drawn.
- **Animals** (`body.js`) read `tone` and `part` of their body: a hot trunk and head, cooler legs, cold horn, thin skin with its vessels. An
  animal smaller than some 26 dots is drawn a little fuller, and glows beyond its outline.
- **The other explorers** are known by their paint (`people` in `src/people/paint.js`), whether they are in the list or not: the visor shines,
  gloves, chest and joints are warm, plates and boots cool. Their boots leave warm prints through `heat.step`, as animals do.
- **Prints** (`trail.js`) are drawn from above into one picture of the ground around the eye and cool within 20 seconds.
- **The switch** (`between` in `glsl.js`): the old picture loses focus and light, the hot spots come first, the cold ground last. Only one of the
  two is drawn anew in any frame.

## See-through animals

`veil.js` looks up what lies behind the body a little to the side. It is drawn after everything solid and after the sky, so the copy of the picture
it looks into never holds itself. The copy is taken once a frame, only while such an animal is in the picture; inside a storm it is resolved from
the storm's own picture. `LOOK` at the top of the file holds the strengths.

`stalker.js` is what they do, in the shape of `Mind`. It wants two things more from the visitor: `yaw` (where they look) and `heat` (the view is on).
`kinds.js` has the two kinds, in the shape of the entries of `valley().species`, with `mind: Stalker` and `veiled: true`.

## Looking at it

`sh tools/heat/shots.sh [names] [w=960] [h=540]` takes the pictures of `tools/heat/shots.json` on a Mergestorm machine, into `shots/heat/`.
`tools/heat/view.html?play` is the same page to walk around in: H switches, the wheel zooms.

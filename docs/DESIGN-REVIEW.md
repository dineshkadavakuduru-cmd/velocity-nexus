# Stage C design review

The review uses the supplied seven-point rubric. Both Stage B viewport sheets were checked for the routes that stayed in place. The nine Stage C captures cover each circuit's menu card, race view, and minimap. UI uses brass with graphite and warm white. Red-and-white kerbs, sky, precipitation and body paint belong to the race world. Green and purple are reserved for timing feedback.

| Screen reviewed | Accent and effects | Hierarchy, spacing, chamfer and copy | Studio judgment |
| --- | --- | --- | --- |
| Home, desktop and mobile | Brass actions. No gradient text or particle background. | Headline and Race action lead. Car lineup follows. | Clear entry point for a procedural-car build. |
| Garage, desktop and mobile | Paint appears on the car and in swatches. | Showroom leads. Specs use units, with a separate Select action. | The body is recognizably a placeholder pending Stage D. |
| Tracks, desktop and mobile | Brass action and start marker. No card glow. | Photo, outline, measured length and conditions share one card pattern. | Replaced copies of the same ring with distinct silhouettes. |
| Lobby, desktop and mobile, including room and waking | Brass status and action. No looping backdrop animation. | Form and room have separate panels. Waking copy includes an elapsed indicator. | The waiting state explains what the player can do. |
| Race and pause, desktop and mobile | Brass timing controls. Weather uses rain streaks rather than floating points. | Timing and speed have fixed roles. The paused dialog groups graphics, sound and controls. | The road, gates and car are readable. Scene fidelity and GPU performance still need the checks listed in the handoff. |
| Results, desktop and mobile | Brass exit action. | Empty results uses one message and one action. | Clear on direct visit. Multiplayer standings are a later test. |
| Credits and 404, desktop and mobile | Shared surface and accent. | Each route has one purpose and a single short message. | Credits makes the procedural asset status explicit. |
| Tokyo menu, race and map | Brass windows and gates with cool graphite structures. | Compact technical outline, tight kerbs and narrow street walls. | Thumbnail crop and floating rain dots were corrected. |
| Dubai menu, race and map | Warm low sun and warm-grey desert geometry. | Long straight dominates the road view. The map keeps its elongated aspect ratio. | Fixed photo-camera far clipping, then replaced block-shaped dunes with rounded terrain. |
| Monaco menu, race and map | Warm stone and muted sea. Brass remains the UI accent. | Harbour loop and tunnel are distinguishable on route entry and map. | Terrain slopes and tunnel height are visual because car motion is locked to the plane. |

The audit found two technical issues during screenshot review. The photo camera clipped larger tracks, and the chase camera lagged behind cars at very low frame rates. The photo camera now frames spline bounds with an adequate far plane. The chase camera resynchronizes after a long frame and uses spring damping during normal motion.

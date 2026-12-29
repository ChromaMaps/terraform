# Changelog

## v5.47.0: 15 m ground where there is no lidar

- **Sites without lidar are built from Google's new 15 m bare ground instead of 30 m.** At nine sites in the BC Peace it was two to four times closer to lidar than the 30 m map. Lidar still comes first everywhere.
- It fills the rest of sites that are partly lidar. The 30 m map fills Google's gaps: rivers, lakes and some mountain ground.
- **Where two elevation sources meet, the coarser one is eased into the better one over 150 m.** Before, the join could show a step that looks like a scarp.
- The site panel and the model details name it. It is still too coarse for small slides and scarps.
- **The lidar survey's name and year are back, and so is comparing with an older survey.** They were missing since v5.35.2.
- Pressing Build before the lidar check is done no longer gives 2 or 4 m cells where there is only 15 or 30 m ground.
- Not used in the United States and Japan, which have finer 10 m models. Models kept from earlier visits without full lidar are built again once.

## v5.46.1: Map key in narrow windows

- In a narrow window the key puts the map's name above its colours, so they are no longer cut off after the first.
- A Bedrock surface click no longer shows the source's "N/A".

## v5.46.0: Bedrock heights, wet ground and exports

- **Bedrock surface shows its heights.** The key lists the height steps at the site, and a click gives the step and about how far below ground the rock is. The picture also lines up on large sites, where it could be hundreds of metres off.
- **Wet ground follows water through small hollows.** Each pit in the lidar used to stop the flow, so channels came out broken and wet areas too small. Rivers and lakes are left out. The note says only rain on the site is counted, and a click says when more comes from outside.
- **STL files print.** The ground and every building are closed blocks that face out. They were inside out and had open edges.
- GLB files carry the coordinate system, the position of the middle, its elevation and the height exaggeration. Walls show from both sides.
- Section CSV files name the coordinate system in the column headings.
- A shared view link brings back the map that was on the ground.
- Slope and Wet ground readings say their grid size again. They said "undefined m" since v5.45.0.
- Landing page: the maps line up with the ground. They were about 280 m out. The percentages are redone, and flood says susceptibility, not chance.

## v5.45.1: Bedrock surface

- The Bedrock surface map shows again. Its server labels the pictures as plain data, and the tool threw them away and said there was none.

## v5.45.0: Numbers and sources

- **Wetlands: Marsh and Swamp were the wrong way round, everywhere in Canada.** Fixed on the map, in the names, the settings and the readings, from NRCan's own legend.
- **Slope is measured on up to 1,024 cells across, not 256.** Short steep banks used to flatten out. Slope is also right along the edge of the site and beside gaps, where it was up to halved. The reading says what grid it is from.
- Past wildfires: a click reads the newest fire at the spot, as drawn, and names earlier ones. It used to read the oldest.
- **A source that cannot be reached says so.** Stations, wells, earthquakes, dams and past floods used to say there were none. Turning the layer off and on asks again.
- Wells: the count is the real one, up to 2,000 (it stopped at 300). Wells on one pad are no longer merged. Working oil and gas wells are green, not grey like abandoned ones.
- Earthquakes: the count is the real one, and the largest 300 are drawn. Types are written out. Folds no longer count as faults.
- Flood: the words say susceptibility, not chance, and the note says it is a regional model. 2100 has both climate scenarios.
- Gauge levels say what they are measured from. Climate stations show the years of their records. Wetlands name the inventory they come from. Permafrost names every kind in a district. The Alberta geology maps show their scale, 1:1 million.
- The second OpenStreetMap server for dams had stopped answering and is replaced.

## v5.44.1: Readings, links and memory

- **Clicking the model with Ground movement, Flood or Wetlands on gives that map's value again.** Since v5.35.2 the click failed, and the card kept the value of the map before.
- Opening another site's link in the same tab, or pressing Back to one, goes to that site again. This failed since v5.37.0.
- Building a new site frees the contour sheets of the old one. Each rebuild kept about 45 MB on the graphics card.
- GitHub now checks every file for names that do not exist, which is what broke the first two.

## v5.44.0: Switches that answer

- Switches that do nothing in the present view are grey and say why: Not in Plan, Not when apart, Not in Compare. They keep their setting for the other views.
- A second press on Pull apart or Compare turns it off, as Section already did. After Back to the list, the first press opens its settings again.

## v5.43.1: Button check

- All off and All on now also switch the pipelines. Before, their switch moved but the lines stayed. The counts beside the groups follow too, and no longer include a switch that is not shown.
- Side by side with Colour by change no longer draws both surfaces on the older side.
- On a phone, Both with a section open no longer hides the model behind the maps, and Section closes an open menu that would cover it.
- When looks are pressed quickly one after another, the last one counts.
- The letter M or 3, typed in a drop-down list, no longer switches between the map and the model.

## v5.43.0: The first change of look

- The first press of Realistic or Hillshade no longer stops the view. Getting ready now puts both looks on for a single point of the picture, so every shader and picture they need is there.
- After a layer switch the pictures of the other looks are made again in the background.

## v5.42.0: Layers painted in the background

- Roads, water, land use, rails and the other painted layers are drawn into the ground's picture by a background worker and handed to the graphics card in strips. A switch no longer holds the view, and everything it changes comes in with one fade.
- All on and All off paint the ground once, not once for each layer.
- The loading card has a last step, Getting ready. The first use of maps, Hillshade and Realistic is prepared there, not while you are already working.

## v5.41.0: Softer changes

- **Ground maps fade into each other** on the model, and so do Model and Both. They used to cut.
- Opening Both or All maps no longer stops the model: the maps are drawn one a frame and fade in. A map that has not changed is not drawn again.
- A ground map is painted once and kept. The first press of a map no longer waits for its shader or its paper.
- Switches slide, settings under a map unfold, groups and panels fade in, and the sun and distances fade when the model hides them.
- Smooth motion off still turns all of this off.

## v5.40.0: A landing page to match

- **New landing page** in the tool's own look. The Edmonton river valley opens with four of the tool's maps above it. As the page scrolls, the maps wash over the ground one after another, buildings and trees rise, and it ends on Where they meet.
- The maps and percentages on it were read from the tool for that site.
- A place typed on the landing page opens the tool there (`dev.html?find=`).
- Skip intro is gone. The bare address always shows the landing page.
- In the tool, the sun, its dotted ring and the distances no longer show through the model. A mountain hides them from any angle, down to a low one.

## v5.39.0: A calmer start map

- The ground shows as soon as its tiles are here. It no longer waits for the 3D part of the tool, or behind the photo's tiles.
- Nothing blinks while the map or the frame moves: not the mark in the middle, not Photo and Ground, not the dot beside the lidar answer.
- The last lidar answer stays, a little paler, until the new one is here. The bar along the bottom keeps one height.
- On Both and All maps the spot is an orange ring at the same place on every map. It is larger on the map you point at.
- Add your file is gone from the top bar: drop a file on the map instead. On a touch screen it is under More.

## v5.38.1: Whole maps under the model

- On a wide screen the strip under the model cut off the bottom of each map. Each map now shows whole, and the strip is taller on a large screen.

## v5.38.0: A list on the left

- **The maps and layers are one list down the left**, in groups that fold: Ground, Geology, Water, Land, Built, Points. It never covers the model. Maps show their own colours beside the name, layers have a switch, and each group says what is on.
- **Look, Light, Section, Pull apart, Compare and Export** stay along the top. What they open takes the place of the list. On a phone the list is two menus, Maps and Layers, that open from the bottom.
- **Both** puts the maps in one strip under the model, with Where they meet first.
- A map is fetched when it is pressed or shown on Both or All maps, not when a menu opens.
- **New look.** White and charcoal, so the only colours on the screen are the maps. Orange marks what can be dragged. In the bar along the top, a filled button has its panel open and a line under it means it is in use. The grey behind the model is gone and the model stands on a soft shadow. Letters are Geologica.
- **New logo**: one site pulled apart along its slope.
- The Section button on the model is gone. Section is in the bar along the top.

## v5.37.0: The map starts first

- The site's photo no longer waits for the 3D part of the tool. The map is its own small module, `site-map.js`, and the other modules load behind it.
- The lidar check starts at once after a search and 0.2 s after a drag, instead of 0.7 s.
- The map moves to a new place in 0.45 s instead of 0.9 s.
- The build worker's address follows the version, so a release never runs with an older worker.

## v5.36.0: Menus with pictures, and all the maps together

- **New screen.** White and flat, with one bar of menus along the top and one bar along the bottom for the site, the colours and the reading. The map before the build has its settings in one bar too.
- **Every ground map is a picture of your own site** in the menus: Ground, Geology, Water and Land. The six geology maps each have their own picture. A map is fetched when its menu opens, never during a build. If a map server does not answer, the picture says so and can be pressed again.
- **Both** puts seven maps beside the model. **All maps** fills the screen with them. Point at one and every map is read at that spot.
- **Where they meet** overlays the ticked maps and says how much of the ground, and how much pipeline, is in all of them. **Limits** sets what counts. It is an overlay, not a hazard rating.
- **Sets**: Slope stability, River crossing, Geology, Soft and wet ground, After a wildfire. Press a map's name to put another in its place. The choice is kept as My set on that device.
- **Outlines** draws the edges of one map over the others and over the model.
- Layers a site does not have, such as railways, leave the menu. Opening the section or the maps on a phone no longer shrinks the model.
- Ground maps lie on light grey instead of the tinted hillshade, so their colours read true.

## v5.21.0 — Motion for everyone, a frame that stays straight

- Buildings rising, looks dissolving and the map gliding also work where the computer asks for less motion. **Smooth motion** on the View tab turns them off.
- A look or layer fades only once the new picture is ready, so a slow first switch no longer swallows the fade. The other looks are made ready after a build.
- The frame on the map is drawn with the map and stands straight at every moment, also while it is dragged into another UTM zone.

## v5.20.0 — Smooth changes, steady turning

- Buildings and trees rise out of the ground when they are switched on or first arrive, and sink back when they are switched off.
- Looks, map layers, views and the 30 m comparison dissolve into each other. Turning the model hurries the change along.
- Turning and panning no longer glitch. The view turns round the ground in the middle of the screen, a pan moves over the ground, the camera stays out of hills, and roads do not flicker far away. The ground keeps its full shape while the view moves, unless the device cannot keep up. The handles glide from corner to corner.

## v5.19.0 — Each file finds its own coordinates

- A CSV or Excel file with eastings and northings takes its UTM zone from a zone column, a heading or the file name. Otherwise it takes the zone that puts its places beside the box, also just across a zone line.
- If nothing settles the zone, the tool asks before it places anything.

## v5.18.0 — Straight frame, pins, a calmer pull apart

- The frame stands straight on the map. The map turns by the small angle between UTM north and true north.
- **Ground** shows only inside the frame, with the photo round it.
- Points of people's own files are 3D pins on the model. They drop in, keep their size on the screen and show faintly behind buildings.
- **Pull apart** uses the look that is on: Model, Realistic, Hillshade or Change. The sheets start as the ground's own steps and only move away from each other, the camera keeps its direction, and the sheets are made ready beforehand.
- The pictures beside Model, Realistic, Hillshade and Change stay the same set, all from one angle. They used to be replaced by snapshots from wherever the camera was.
- The scale bar is in the bottom left corner of the map. The line about dropping files is gone; dropping still works.

## v5.17.1 — Early clicks

- Pressing Ground, or adding a file, before the map has finished loading no longer fails. It takes effect once the map is ready.

## v5.17.0 — Your own files, names, AutoCAD

- **Drop a KMZ, KML, CSV or Excel file** on the map or the model. Points show as pins with their names, lines and outlines lie on the ground, and a click shows what the file says about them. On the map the frame moves to the file. Columns can be in any order, as latitude and longitude or UTM. Files stay on the device and are not kept after the page closes. The readers come from SlopeWalk.
- **DXF for AutoCAD** under Export: contours, a terrain surface, buildings, roads, water, pipelines and your own files, each on its own layer, in real UTM coordinates and true elevations. Layers that are off are left out.
- **Street and place names** under Layers. Names run along their streets, and more appear as you zoom in. Off at first.
- **Ground on the map** now covers the whole map, not only the frame. Its tiles load behind the photo, so switching is a fade.
- The handles on the model fade out as you zoom in. Section and Pull apart are also in the View tab.
- Pressing the north arrow turns the view north up.
- New layer pictures, drawn as plain lines like SlopeWalk's.
- Over the map the logo sits on a white card, so map names no longer run through it.
- The zoom buttons on the map are gone. Scroll or pinch to zoom.

## v5.16.0 — A new tool screen

- One look for the whole tool. Teal marks what is chosen and what to press. Orange marks what you hold on the map or the model.
- Before Build, one Site card on the left holds shape, size and detail. The sizes stand on the frame's edges and can be typed there. **Photo or Ground** shows the frame's lidar ground on the map; it is read only when asked for.
- After Build, one card with four tabs replaces the bar, the Layers card and the View settings: View, Layers, Light and Export. It folds down to its title, and the model slides to the middle.
- Handles on the model: drag the sun round it, drag the vertical scale on the front corner, drag the cut when comparing.
- **Pull apart** works from any view. Contours are plain coloured sheets in a steady light, without buildings. Map layers lifts the model, in the look it has, off curvature, slope, hillshade and imagery. The separate Infrastructure sheet is gone: the model on top already carries it.
- Contour lines are drawn on the model, at an interval you can choose. Turn them off under Layers.
- Hillshade has a light of its own: any direction, any height, or from four sides at once.
- In a section, drag along the ground to measure its slope in degrees, percent and H:V.
- Click the ground, a road or a building to see what it is. There is no Identify button to turn on first.
- The Imagery look is gone. Realistic shows the same photo. Old links to it open Realistic.

## v5.15.0 — Faster first visits

- A place you have not opened before is ready in about 2.4 seconds instead of 6.4 (typical of the Canadian sites tested). Terrain shows in about 0.7 seconds instead of 1.7.
- Lidar, buildings and pipelines come from very large files, read in small pieces. The browser was fetching those pieces one after another. They now arrive side by side.
- While you frame a site, only the data Build will use is loaded ahead, and moving the frame stops the old download.
- Outside Canada, the search for lidar needs two waits instead of up to six.
- In the United States, a USGS catalogue that does not answer holds a build for 3 seconds at most, not 15, where Mapterhorn has the lidar.
- Fixed a drawing error logged for the Lighting switch. Unused code is gone.

## v5.14.0 — Faster builds

- Large sites finish sooner: Kelowna at 4 km went from about 12.4 to 8.5 seconds in side-by-side tests. The map projection was being set up again for every corner of every building.
- Alberta sites no longer download 17 MB to fill the two pipeline filters. The lists now come from the small `data/pipelines.json`, and the page uses much less memory.
- Some sites in British Columbia could take minutes when NRCan's lidar had gaps. Mapterhorn's copy of the terrain now fills those gaps first. LidarBC is still read for anything left.
- Edmonton buildings show before the city's trees, addresses and roof heights arrive. If the city's server leaves a request hanging, the tool asks once more. When both hang, that model still goes without the city trees and is not saved.
- Realistic and Contours open with a much shorter freeze, because both are prepared once the model is ready. Switching looks again no longer freezes.

## v5.13.1 — Viewer fixes

- Map sources start folded behind the ⓘ button.
- Circle models no longer show vertical stripes around the side.
- A selected pipeline no longer shows distance tags, and the profile text no longer mentions chainage.
- The pipeline profile now says its dashed line is an assumed 1.2 m of cover. The public data does not give the real depth.

## v5.13.0 — Missing buildings across Canada

- Canadian sites now fill in buildings the maps miss, from outlines NRCan drew from its own lidar (12.7 million, Open Government Licence – Canada). In 1.2 km frames: Saguenay goes from 360 to 494 buildings, Hope from 797 to 943, Springhill from 518 to 648.
- They only fill gaps. Mapped buildings keep their names, uses and roof shapes, and an outline is left out where the lidar surface shows no building.
- Outlines that are too small or too narrow for a building are left out. In aerial photos these were mostly trailers, parked vehicles and garden sheds.
- Only the part of NRCan's file around the site is read, usually 1.5 to 5 MB. The first buildings show without waiting for it.
- Some places, such as Fox Creek and Peace River, have no NRCan outlines yet. Details are in `docs/canada-buildings.md`.

## v5.12.0 — Pipelines and water across Canada

- **Saskatchewan pipelines and flowlines**, from the province: licence, operator, status, substance and build date.
- **Federal mainlines**, such as the Enbridge Mainline, Line 3, Trans Mountain, Alliance and the Norman Wells line, from OpenStreetMap. The Alberta and Saskatchewan data leaves out federally regulated lines. The details panel says the position is approximate. Manitoba and the East get their mapped oil and gas mainlines the same way.
- **Watercourses, lakes and wetlands** from Ontario's own network, Quebec's network (from lidar where published) and the Canadian Hydrospatial Network in the Atlantic provinces. They replace OpenStreetMap's streams there.
- The pipeline filters now work outside Alberta and list what the site has.
- Northern satellite sites no longer get guessed trees. They covered bare tundra with a false forest.
- Sources checked and turned down are in `docs/canada-lines.md`.

## v5.11.0 — 2 m terrain for northern Canada

- Sites in the territories and nearby northern land without lidar now build from NRCan's 2 m satellite surface (ArcticDEM, 2017–2021) instead of the 30 m model. The before and after slider still compares against 30 m.
- The frame panel says "Satellite 2 m" for these sites, and that treetops and roofs are part of the ground.
- Fixed: many northern sites said "Lidar 2 m, full coverage" and then built from 30 m data.
- Canadian lidar review: NRCan already holds Quebec's and Ontario's provincial surveys. Sources that were checked and turned down are listed with the reason in `automation/sources.json`.

## v5.10.1 — Smoothness review of the landing page

- Changing to and from Realistic is lighter: the old look is copied once finished instead of drawn into a second full-size picture.
- Shadows of the contour sheets are prepared while loading, not at first sight.
- Slower devices lower the sharpness a little sooner instead of stuttering.
- In small, short windows the model no longer runs under the buttons.

## v5.10.0 — Landing page opens with its contours

- While the 3D loads, the valley's own 5 m contours rise from the river, drawn from where the model will stand. The 3D then takes over in the same place and the buildings rise.
- All the heavy preparation now happens behind that drawing, so the page no longer stutters after the model shows.
- The drawing and the 3D model share one camera calculation, so they line up in any window size.
- After 6 seconds the model shows even if some preparation is left.

## v5.9.2 — Smoother opening of the landing page

- The model is built in a background worker, so opening or refreshing no longer freezes the page for a quarter of a second.
- Contours, Realistic and the aerial photo are prepared only while nothing moves. The slow turn starts once they are ready, so it no longer stutters.
- Scrolling, or asking for a view early, moves that piece to the front.
- Refreshing on the Exploded view opens the contours again. Before, they came back flat.

## v5.9.1

- Landing page: the Section view and the line A to A′ are removed. The Section button stays in the tool.

## v5.9.0 — Cross-sections

- **New Section button in 3D.** It puts a line A to A′ on the model and draws the ground along it. Drag either end, in any look and in Persp, Axo or Plan.
- With a comparison model loaded, both surfaces are drawn, with the largest gap marked. That is the 30 m model at first, or another lidar survey from Compare.
- The panel gives length, relief and the steepest stretch. Move across the chart to read heights and see the same point on the model.
- **Export CSV** saves distance, easting, northing and elevations.
- Landing page: the line A to A′ is on the model from the start, and a new Section view shows lidar against the 30 m model along it.

## v5.8.5

- Landing page: the slope key no longer touches the view buttons in windows about 1,000 pixels wide.

## v5.8.4 — Landing page audit

- The slope key now takes its colours from the map's own shader. Before, it was paler than the map.
- Every landing page file carries the version number, so a release cannot mix old and new files.
- The menus, switch and scrolling work even if the 3D library, the data or graphics are unavailable; the picture of the model stays in place.
- Contours are cut on the page itself where background workers are blocked. The 3D redraws properly after the graphics card resets.
- Fits phones on their side and very small phones. Text scales up on wide screens. Larger touch targets.
- The model looks round once for 21 seconds, then rests, so an idle page stops using the graphics card.
- Links shared in Teams, email or social apps show a picture and description.

## v5.8.3 — Faster opening

- **Buildings no longer wait for the lidar surface.** They appear from their mapped outlines and heights, then take their lidar heights when those arrive.
- **Shorter freezes while a model fills in:** one piece per frame, roads painted once instead of again at the end, and shaders built before Build is pressed.
- The tool's modules load side by side. `tools/preload-list.mjs` writes the list and a test checks it.
- `dev.html?build#…` builds at once. The landing page's places use it.
- Landing page: a picture of the model shows first, its data is 40 % smaller, and only the first view's shaders are built before it opens.

## v5.8.2 — Smoother tool

- **Realistic opens without a freeze.** Its ground, roof fittings, tree crowns and shaders are prepared while the view is still. On a 2 × 1.6 km Edmonton site the first switch went from 800 ms to 52 ms.
- **No sharpness drop while turning or zooming** on devices that keep up. A run of late frames brings the lower moving resolution back.
- Landing page: a **Realistic** look with the tool's façades and light, an aerial photo loaded live, and a new headline.

## Landing page — 2026-12-23

- The front page (`index.html`, `landing/`) shows Edmonton's river valley: 30 m model against lidar, a 3D model and contour sheets that pull apart. The tool stays at `dev.html`.
- It opens on the daytime 3D model. Contours pull apart on the same spring as the tool, and the sheets are cut in the background so scrolling stays smooth.
- **Skip intro next time** sends the main link straight to the tool. The Terraform logo in the tool, now also shown on phones, goes back to the landing page.

## v5.8.1 — One OpenStreetMap query server

- Towers, masts, turbines and power lines now come only from `overpass-api.de`. The second server, `maps.mail.ru`, is removed, so the map area is no longer sent there. If the main server does not answer, the model builds without those features, as it already did when both failed.

## v5.8.0 — City packs

- Landmarks can now be added **one city at a time** in `landmarks/packs`: a small data file and a model file, fetched only when the frame overlaps that city. The app does not get slower to open as cities are added. First pack: New York, with the Empire State Building.
- **Scheduled building**: `automation/` holds the playbook, the queue of cities and countries, the list of elevation sources and a [progress page](https://chromamaps.github.io/terraform/automation/).
- **Health check** on GitHub every third day: builds five real sites in a browser, opens and closes Explode, and tests every elevation source.
- `tools/landmark-shot.py` draws a pack's landmarks to one picture.

## v5.7.0 — Explore removed, new north arrow

- **Explore mode is gone**: its button, mini map panel and code. Old links with `explore=1` open the map at the same place. Models over 5 km keep Zoom to city, Load here and Overview.
- **View buttons** are one slim column on every screen: fit, zoom in, zoom out. The four move arrows are gone; right-drag, or drag with two fingers, to move.
- **New north arrow**: a two-tone needle with N at its tip on a dark disc that matches the other controls.

## v5.6.4 — Scroll to explode

- With **Plan and Contours on, scrolling up explodes** the model and scrolling down brings it back, as often as you like. One scroll opens it to its normal gap; scrolling again widens it.
- While Contours is on, zoom the plan with Ctrl or Cmd + scroll, a trackpad pinch, or the + and − buttons. A short note says so the first time. With Contours off the wheel zooms as before.

## v5.6.3 — Scroll back to the plan

- **Scroll down to close**: while a model is apart, scrolling down narrows the gaps and then carries on into one smooth return to the plan with its contours, whatever angle the camera is at. Scrolling up on the way back opens it again. From Layer stack it also ends on the plan with contours.
- The way back is slower and more even: the camera turns through the whole motion rather than its last part.
- The rest of the scroll that closed the model no longer zooms the plan.

## v5.6.2 — Open gaps, and the spring on every computer

- **Explode now always animates.** It used to jump straight to the end where the system asks for reduced motion (Windows: Animation effects off). "Animate Explode" under More turns the motion off; the choice is remembered.
- **Gaps are open again**: the core under each sheet (v5.6.1) is gone, and gaps are about two and a half times the sheet thickness.
- A little more bounce at the end of the motion.

## v5.6.1 — Solid from every side

- Each contour sheet now rests on a **core** set back under its whole outline (`shrinkField()`, `coreWalls()`), not only along the model's edge, so nothing shows through the stack at low angles and no wall ends stick out. This replaces the edge walls of v5.6.0.
- The lower stack height now also applies to sites where about half the sheets reach the edge.

## v5.6.0 — Explode reads as land

- **Plateau and valley sites** no longer look like a stack of shelves. Where most sheets run out to the model's edge, the slots between them are closed by a wall just inside the edge, and the stack stands lower (about 0.3 of its width rather than 0.6). Lone peaks keep the open, taller stack.
- Sheets are thicker compared with their gaps, and the shade in the slots is lighter.
- **Smoother on phones**: sheets are drawn from the top down, so ground hidden under higher sheets is skipped rather than shaded.
- Contour lines no longer turn blotchy in the last moments of closing.
- `contour-stack.js`: new `coreWalls()`; `contourSheets()` also returns `edgeShare`.
- The badge beside the logo now shows the real version.

## v5.5.1 — Clean rims

- Fixed dark flecks along the rims of exploded contour sheets. The printed contour lines, though faded out, still wrote depth and cut a hairline slot through which the shaded sheet below showed.

## v5.5.0 — Solid card model

- Contour sheets are now **solid sheets of card**: each is all the ground at or above its contour and runs on under the ones above, with thickness and pale cut edges. Before, they were thin rings with the background showing through.
- **Fewer, cleaner sheets**: Auto interval aims for 14 or fewer. Contours come from a lightly smoothed copy of the grid (about 1.3 cells of at most 340 a side) without specks, so fine detail such as small berms can drop out of the lines; the terrain itself is unchanged. Every fifth contour is stronger on the plan.
- **One lightly bouncing spring** drives everything: camera, thickness (lowest sheet first), gaps (from the top down), shade and backdrop.
- **Soft contact shade** where a sheet sits under a higher one (`sheet-material.js`), a shadow under the model, and a backdrop that darkens as it opens. In Model, Imagery and Hillshade the map light swings to the front left while apart.
- The camera fits the whole stack to the window, clear of the bars, and refits as the gap changes, until dragged or zoomed.
- About a tenth of the triangles, so steadier frames.
- `contour-stack.js`: `contourSheets()`, `smoothField()`, `dropSpecks()`, `stackHeights()`, `fieldAt()` replace `contourBands()` and `sheetNormals()`.

## v5.4.1 — Bar fits narrower windows

- Layers and Identify show icons only under 1160 px, so View settings stays on the bar beside the new Explode button.

## v5.4.0 — Contours on the plan, then Explode

- **Contours** now draws contour lines on the plan (light lines on Imagery and Realistic); hover gives the elevation range. The wheel still zooms.
- New **Explode** button pulls the contour sheets apart and puts them back, returning to the contour plan. Layer stack still opens in one click, and Explode closes it. The wheel changes the gap only while apart. Pressing Plan while apart also closes smoothly.
- Smoother motion: sheets are built and sent to the graphics card when Contours is pressed, not as the motion starts; full resolution is kept throughout (it dropped to 0.8x while moving, then snapped sharp); camera and gap share one speed with an eased start; sheet shadows grow as the sheets part instead of popping in at the end; sheets are lit with the terrain's own slopes (`sheetNormals()`), so the swap from terrain does not show.
- The hand-over lens is narrower (2 degrees) and exactly overhead; Realistic haze matches the plan; closing after a pan glides back instead of jumping; the layer stack is centred in the view.

## v5.3.6 — Roads and buildings sooner

- **OpenStreetMap roads, rail, land use and water show as soon as their tiles arrive**, before Alberta and BC hydrography, cutlines and pipelines; the full set replaces them when it comes. `linesAndWater()` takes `onEarly` and reports `stats.timing` per source.
- **Buildings show as soon as they are fitted**, no longer waiting for towers, power lines and rides from Overpass. They are made again (about 0.1 s) when the structures arrive. Trees start from the early buildings.
- Model details adds **Roads & water sources** with the time each source took, slowest first.

## v5.3.5 — Roads first, and load times

- **Roads and water show as soon as they arrive**, painted on the terrain while the lidar surface downloads and buildings are fitted. Before, they waited for the buildings. The worker sends them ahead (a copy); the final result still carries them.
- The progress card splits **Roads & water** and **Buildings** into their own steps, and done steps show how long they took (from 1 s).
- **Load times** line in Model details (and the console): lidar surface, roads & water, footprints, building fit, structures, 3D meshes, imagery and trees. Worker parts run side by side and count from the start of the roads-and-buildings step; a site opened from storage says so. Used to find what to speed up next.

## v5.3.4 — Honest build progress

- The full-screen "Preparing 3D model" overlay with made-up percentages is replaced by a small card above the 3D bar. The model stays visible and usable underneath while the rest arrives.
- It lists the real steps: **Terrain**, **Imagery**, **Roads, water & buildings** (Roads & water on regional sites) and **Trees** (only when the Trees layer is on). Each shows waiting, running (with seconds once past 2 s), done with what it made (grid size and cell, building and road counts, tree count and source) or unavailable.
- The bar is the share of steps finished. "Model ready" shows for 1.6 s, or 4.5 s when something was unavailable, then the card fades. The close button hides it until the next build.

## v5.3.3 — Clean hand-over when closing

- **Fixed the beige flash in Realistic**: the narrow overhead lens sits far away, so the haze turned the model to fog colour near the plan. Haze now thins by the same ratio while the camera swings, and is restored after.
- **Crossfade between terrain and sheets**: near the plan the sheets fade in over the terrain when opening and fade out when closing (painted lowest sheet first), so the swap never shows.
- **No stale shadows**: sheets stop casting shadows during the crossfade and the shadow map redraws at once, so the plan no longer shows dark contour shadows after closing.
- While a take-apart runs it renders like a drag (no shadow redraw each frame), so it stays smooth on big sites.
- Layer stack frames wider (it stands taller than the contour stack).
- Checked in the real viewer with a synthetic site: open and close in Model and Realistic, Layer stack open and close.

## v5.3.2 — Steady take-apart, plan without 3D models

- **No more jumps between plan and 3D.** The perspective camera now starts almost orthographic (a 6 degree lens from far away, framed like the plan) and widens to 35 degrees as it tilts, so the hand-over from the plan shows no pop and the overhead frames no longer show stretched side walls. Closing runs the same path backwards and hands back to the plan as soon as the camera is overhead.
- Mouse controls wait until the swing ends; a close half way through an opening runs the same path back.
- **Scroll only explodes once Contours or Layer stack is on** (Plan view, then the button). Scrolling no longer opens or closes a view; it stops at 0 and 100 %. In Plan view without a view open, the wheel zooms as before.
- **Plan view has no 3D models**: buildings, trees, pipes and other standing models hide in Plan and return in Persp and Axo. Identify skips the hidden models.

## v5.3.1 — One smooth motion, and scroll to take apart

- Taking the model apart is now one motion, as in a physical model: the sheets replace the terrain at once (from overhead they look the same), then the camera tilts and turns while the sheets pull apart together. Before, a half-second flatten phase showed nothing from Plan view, then the sheets rose one after another.
- Camera and gap run on critically damped springs: quick to start (about 70 % at 0.3 s), settling softly by about 0.7 s, with no overshoot and no jump if reversed half way.
- **Scroll in Plan view takes the model apart** as contours, no button needed; scrolling back to 0 puts it back together. Ctrl or Cmd + wheel, and trackpad pinch, still zoom.
- Opening with a button after scrolling back to 0 starts at 50 % explode.

## v5.3.0 — Take it apart from Plan view

- **Contours** and **Layer stack** are now their own buttons in the 3D bar, beside the view buttons (moved out of View settings). They work from **Plan view only**; in other views they are dimmed and say to switch to Plan.
- Opening hands the plan camera over to a perspective camera straight overhead with the same framing, which tilts down to 38 degrees and turns a little as the sheets rise. Closing swings back overhead from wherever the camera is, then returns to the plan view exactly as it was. Choosing any view button while a view is open closes it at once.
- While a view is open the **mouse wheel drives Explode** instead of zoom; the Explode slider in View settings follows it.
- Contour sheets take the **colours of the selected look**: Model (with its map layers), Imagery, Hillshade or Change. Realistic uses imagery when loaded. The elevation ramp is the fallback. Changing the look recolours the sheets.
- `contour-stack.js`: `gridUV()` and `sampleGridUV()` (sheet texture coordinates, imagery coordinates interpolated from the grid). Test added (89 tests pass).

## v5.2.4 — Hover a contour sheet

- In Contours, the sheet under the mouse lights up (mint glow, fading in and out over about 0.1 s) and a tag next to the pointer gives its elevation range, e.g. `640 – 650 m`.
- Picking needs no triangle tests: from the highest sheet down, the pointer ray meets each sheet's flat top and the first sheet whose band holds the ground height there is picked. Riser walls are not picked.
- Off while the view is opening or closing, while dragging, and on touch screens.

## v5.2.3 — Camera tilt on opening exploded views

- Opening Contours or Layer stack swings the camera to near overhead (84 degrees) while the terrain flattens to a map, then down to a viewing angle while the sheets rise. The end angle is the one the camera had, kept between 30 and 55 degrees; direction and distance stay the same.
- Plan view stays overhead. Switching between the two views, or closing one, does not move the camera.
- Any drag, pan or zoom during the animation hands the camera straight back.

## v5.2.2 — Smooth exploded views

- Opening Contours or Layer stack now animates over 2 s: the terrain flattens to a map (first half second), then the sheets rise out of it, higher sheets a little later, with ease-in-out. Closing plays it backwards; switching between the two views raises the new sheets from the map.
- The Explode slider eases to its new value (about 0.1 s time constant) instead of jumping.
- Buildings and trees hide while the views open and return once the terrain is back.
- With the system's reduce-motion setting on, the views switch at once.

## v5.2.1 — Layer stack

- New **Layer stack** button in View settings, beside Contours: the terrain drawn once per map layer, each copy floating above the last. Bottom to top: Imagery, Hillshade, Slope, Curvature, Infrastructure (roads, pipelines, cutlines and other painted layers). Imagery and infrastructure join the stack when they finish loading. Each sheet carries its name.
- The **Explode** slider is shared with Contours. Each sheet clears the relief below it, plus up to a fifth of the model's width; at 0 only the top sheet shows. The Interval control shows only for Contours.
- Slope classes for geohazard screening (degrees): 0–5, 5–15, 15–25, 25–35, 35–45, 45+, from pale to dark red. Curvature: concave (hollows, channels, scarp toes) blue, convex (crests, noses, scarp tops) red, from the Laplacian over about 4 m, scaled to the 98th percentile. Key shown in View settings.
- `layer-stack.js`: `sheetGrid()` (sampled sheet mesh, 256 cells a side, 160 on phones and small machines), `slopeDegrees()`, `slopeRGBA()`, `curvature()`, `curvatureRGBA()`.
- Tests: sheet sampling, slope of a 1 in 1 plane, curvature sign on a crest and a hollow (88 tests pass).

## v5.2.0 — Exploded contours

- New **Contours** button in View settings (`dev.html`): the terrain shown as flat sheets, one per contour band, like a laser-cut layer model. The terrain, buildings and trees hide while it is on.
- **Explode** slider (0–100 %) pulls the sheets apart; at full explode the stack opens to half the model's width, whatever the band count. Works with the Vertical × slider.
- **Interval**: Auto (40 bands or fewer), 1, 2, 5, 10, 25, 50 or 100 m. Steps too fine for the relief are raised to keep 80 bands or fewer.
- `contour-stack.js`: `contourBands()` cuts the height grid into bands (triangles clipped at each level, riser walls one interval deep, outer walls at the frame edge and gaps, contour outlines). Large grids are sampled to 256 cells a side (160 on phones and small machines). Sheets are coloured low to high from dark green through tan to pale grey (`bandColour()`).
- Plain three.js: no experimental browser features, so it runs wherever the 3D view runs.
- Test: `tests/contour-stack.mjs` checks band counts, that sheets cover the grid once, gaps, sampling and colours (85 tests pass).

## v5.1.7 — LidarBC labels

- Source reads `LidarBC 1 m` when HRDEM's mosaic tile is present but empty there (before: "HRDEM 1 m + LidarBC"); `HRDEM … + LidarBC` only when both fill cells. High detail treats LidarBC frames as 1 m.
- The LidarBC coverage badge no longer claims an NRCan surface model where HRDEM has no data.
- Checked: Fort St John (`56.2501,-120.85`, 1.4 km, `094/094a/2024`, stripped file) builds 100 % from LidarBC in 7 s; Squamish (`49.708,-123.145`, 2 km) builds from HRDEM plus 3 LidarBC tiles.

## v5.1.6 — Stripped GeoTIFFs (newer LidarBC files)

- `cog-lite.js` reads stripped GeoTIFFs (no tiles): the base image's strips are read as full-width tiles. Newer LidarBC deliveries use this layout (e.g. `094/094a/2024`, Fort St John: 348 MB, one-row LZW strips, no overviews). Before, these files opened with no readable level and LidarBC filled nothing.
- At coarse cells only every n-th row of one-row strips is fetched (n = cell ÷ file resolution), and the rows between repeat it; strips merge into one request only across gaps of 4 KB or less, so skipped rows are not downloaded.
- Test: a synthetic stripped GeoTIFF read in full and with `step: 4` (80 tests pass).

## v5.1.4–v5.1.5 — LidarBC on: BC CORS proxy deployed

- Projections: EPSG:6650–6656 (NAD83(CSRS) UTM 7–13 with CGVD2013 heights) added. A sample of the index across BC found 6653 in most files (822 of 1,095), then 3005, 2955, 3156, 3157, 6652 and 6654.
- `tools/bc-cors-proxy` deployed as the Cloudflare Worker `terraform-bc-proxy` (`https://terraform-bc-proxy.josephdtnguyen.workers.dev`); `BC_PROXY` set in `terrain-core.js`.
- Checked from `https://chromamaps.github.io`: `Range: bytes=0-65535` on `bc_092g075_xl1m_utm10_170601.tif` returns `206`, `bytes 0-65535/81646732`, with CORS. The file is a tiled COG (512 × 512 tiles, Deflate, float32, overviews), which cog-lite reads.

## v5.1.3 — LidarBC 1 m DEM for British Columbia (through the BC CORS proxy)

- `terrain-core.js`: `BC_LIDAR_STAC`, `BC_PROXY`, `inBC()`, `bcProxied()` and `findBcLidarTiles()`. Tiles come from the STAC index `images.a11s.one` (collection `stac-elevation-bc`); 1 m tiles rank before the older 2 m BC Albers compilation, newest survey first, unknown dates last. Object-store URLs are rewritten through the proxy.
- `checkCoverage()`: in BC, where NRCan HRDEM covers less than 95 % of the frame, estimates the LidarBC share from the tiles' outlines (no file reads) and returns level `bc`.
- `buildGrid()`: reads LidarBC into the cells HRDEM left empty (the whole frame where HRDEM has nothing) before the 30 m fill. Source label `LidarBC 1 m`, or `HRDEM 1 m + LidarBC` when both are used; `grid.bcTiles` lists the files.
- Projections: NAD83(CSRS) UTM (EPSG:3154–3160, 2955–2962) and BC Albers (EPSG:3005/3153) added to `crsDef()`. `readProjected()` accepts `{ href, epsg }`, so the catalogue's EPSG is used when a file has no GeoKey code.
- `app.js`: coverage badge for LidarBC; Build estimate and High detail treat it as 1 m; map credit "LidarBC © Province of British Columbia (OGL – BC)". `docs/data-sources.md`: source row, projections, licence links.
- Test: `tests/audit-checks.mjs` checks `inBC`, proxied URLs, projections and the licence credit (79 tests pass).
- **LidarBC stays off until `BC_PROXY` holds the deployed worker URL.** The worker (`tools/bc-cors-proxy`) is not deployed yet.

## v5.1.1 — Match Lighting & shadows row to Layers panel style

- Replace the `<details>` disclosure triangle on **Lighting & shadows** with the standard `.lg > .lrow` row (sun icon, pill toggle switch for `#allLookLight`, and circular `.exp` expand chevron) matching every other row in **Layers** (`dev.html`, `styles.css`).

## v5.1.0 — Cheecham Terminal complete tank layout, facility tree clearing & All layers toggle

- Add the 3 missing tank pads at **Enbridge Cheecham Terminal** (`56.26283,-110.91726`, `56.26146,-110.91726`, `56.26150,-110.91488`) inside `viewer3d.js` + `tankFarmDetail()` (deduplicated within 25 m), and raise short tank shells to `>= 15.8 m` matching reference photography (**9 tanks total**: 6 geodesic aluminum domes + 3 open floating roofs).
- Replace dotted floating tank stairs with continuous sloped helical exterior steel stairway ribbons in `realistic.js`.
- Filter trees inside the cleared Enbridge Cheecham Terminal facility pad while keeping the surrounding boreal forest intact.
- Add **All on / All off** master layer toggle buttons at the top of **Layers** (`dev.html`, `styles.css`, `viewer3d.js`).

## v5.0.0 — Realistic industrial storage tanks & Enbridge Cheecham Terminal

- Add `tankFarmDetail()` in `realistic.js` (and skip crude flat cylinder caps for `type === 2 && r >= 8` in Realistic view inside `building-mesh.js`, keeping Model view intact):
  - Bright-white painted steel cylindrical shells, foundation plinths, dark wind-girder collars and exterior helical steel stairways.
  - Faceted silver-blue reflective **geodesic aluminum domes** (`flatShading: true`, `metalness: 0.72`) with dark crown vent hatches.
  - Open-top **external floating-roof tanks** with recessed dark steel/bitumen deck cleanly inside the open-ended white rim wall (zero z-fighting).
- Add **Enbridge Cheecham Terminal** (`56.2630, -110.9140`, 1,400 m) to `SEARCH_PRESETS` in `app.js` with tailored perimeter-dome / central-floating-roof layout matching aerial reference photography.

## v4.9.0 — Modular `landmarks/` folder split

- Split `landmarkDetail()` out of `realistic.js` (**1,436 → 241 lines**) into regional zero-build ES modules under `landmarks/`:
  - `landmarks/helpers.js` (60 lines): shared `GLASS`, `STEEL`, `TURF`, `signMesh()`, `clockDialMat()`.
  - `landmarks/index.js` (10 lines): `buildLandmark()` dispatcher.
  - `landmarks/na.js` (585 lines): 16 North America landmarks.
  - `landmarks/eu.js` (348 lines): 10 Europe landmarks.
  - `landmarks/apac.js` (235 lines): 6 Asia-Pacific landmarks.
- Update `tests/audit-checks.mjs` to assert 40-landmark parity across `landmarks/*`. Zero breaking changes to public exports or GitHub Pages URLs.

## v4.8.0 — Procedural landmark signage & Roman-numeral clock dials (Batch 1)

- Add shared `signMesh()` and `clockDialMat()` `CanvasTexture` helpers in `realistic.js` (zero external images) and dispose decal textures cleanly in `viewer3d.js` `disposeDetails()`.
- **Commonwealth Stadium**: green/gold `COMMONWEALTH STADIUM · EDMONTON ELKS` scoreboard screen and matching `EDMONTON` turf end-zone lettering.
- **Rogers Centre**: red Rogers ring emblem + `ROGERS CENTRE` rim signage facing north (Front St) and south (Bremner Blvd).
- **Scotiabank Saddledome**: red `Scotiabank / SADDLEDOME` signage on NW & SE concourse drum walls.
- **Canada Place**: `CANADA PLACE` cruise terminal fascia signs on south entrance and east/west flanks.
- **BC Place**: blue/white `BC PLACE` fascia signs on north & south concourse flanks.
- **Big Ben & Parliament Hill (Peace Tower)**: real Roman-numeral gilded clock dials with hands replacing blank circles.

## v4.7.0 — Rogers Place signage & 3D loading screen

- Add crisp procedural **Rogers Place** exterior signage (`rogersPlaceSigns()` in `realistic.js`): bright red Rogers double-ring emblem and bold `ROGERS PLACE` lettering mapped onto north (105 Ave), west (104 St) and SW plaza (104 Ave) facades via transparent `CanvasTexture`, anchored directly to `arenaOrigin` with zero external images.
- Add glassmorphic 3D **loading screen** (`#loadScreen` in `dev.html`, `styles.css`, `viewer3d.js`) with spinner, animated progress bar, live stage labels (terrain → buildings/roads → imagery → trees → ready), auto-dismiss safety timeout and manual **Show model** button.

## v4.6.0 — London & New York landmark pack (40 landmarks total)

- Add three Realistic landmarks and search presets (`CTX_VERSION = 37`, mapped footprints preserved in Model view):
  - **Big Ben & Palace of Westminster** (`big_ben`, London, 96 m): Gothic Revival limestone clock tower with corner pilasters, gilded clock dials, belfry lantern and steep slate spire.
  - **Tower Bridge** (`tower_bridge`, London, 65 m): twin neo-Gothic limestone towers with octagonal corner turrets, high-level blue/white walkways, bascule deck and suspension chains aligned to the Thames (`bearing = 1.19 rad`).
  - **Statue of Liberty** (`statue_liberty`, New York, 93 m): star-shaped Fort Wood granite bastion, tiered classical pedestal, verdigris copper statue, tablet and raised golden flame torch.

## v4.5.0 — Landmark polish pack (4 icons) & `pmtiles@4.3.0` CDN fix

- **Fix critical CDN pin regression**: restore `pmtiles@4.3.0` in `app.js` and `context-core.js` (accidentally bumped to nonexistent `4.4.x` in bulk string replace) and add a permanent unit test guard in `tests/audit-checks.mjs`.
- Upgrade 4 more Realistic landmarks in `realistic.js`:
  - **New Town Hall Hanover**: pitched slate mansard roof with dormers, facade window bays, colonnaded portico pediments, drum colonnade and ribbed green-copper dome.
  - **Grossmünster (Zurich)**: Romanesque clerestory window arcades, buttress pilasters, apse cone roof and tower cornice/belfry window tiers.
  - **Canada Place (Vancouver)**: twin-peaked PTFE sails with angled masts, high cross-cables, guy-wire rigging, promenade trim and terminal glazing mullions.
  - **Alberta Legislature Building (Edmonton)**: raised copper dome ribs, glazed drum bays behind the colonnade and classical north entrance portico with pediment.

## v4.4.2 — Persist road style & all-look lighting in Share View links

- Encode/decode optional trailing `roadStyle` and `allLookLight` fields in `?v=...` Share View URLs (`share-view.js`, `viewer3d.js`) while staying backward-compatible with legacy 12-field links.
- Add round-trip unit test in `tests/audit-checks.mjs`.

## v4.4.1 — Audit polish: search ranking & XSS hygiene, nominal heights, fittings speed & tests

- Fix search ranking in `app.js` so metadata-only matches (`indexOf === -1`) sort after name matches instead of above them.
- Replace raw `innerHTML` with safe `textContent` DOM nodes for search results in `app.js`.
- Label hardcoded landmark heights as `from: 'nominal'` instead of `'lidar'` in `viewer3d.js`.
- Early-exit `fittings()` on `B.styles[i] !== 1` before computing polygon edges/centroids (`realistic.js`) and guard redundant landmark `clippingPlanes` / `castShadow` material writes in `viewer3d.js`.
- Add `tests/audit-checks.mjs` covering 37-landmark cross-file parity and `roadStyle` overrides (`Model` / `Realistic` / `auto`).

## v4.4.0 — Landmark architecture review & upgrade pack (8 icons)

- Upgrade 8 rough procedural Realistic landmarks in `realistic.js`:
  - **Tokyo Skytree**: replace stacked solid cylinders with a real open-lattice white/pale-blue triangular-to-circular diagrid steel exoskeleton wrapping a slim concrete core, plus 3-tier Tembo Deck mullions, Tembo Galleria and stepped gain-tower spire.
  - **Sydney Opera House**: replace egg-like ellipsoids with sharp-ridged Utzon sail vaults, dark angled bronze-glass fan walls and monumental stepped Bennelong Point forecourt stairs.
  - **Transamerica Pyramid**: expose flush alternating dark glass curtain bands and white quartz spandrels, full-slope corner piers and glazed elevator wings.
  - **Parliament Hill**: add Gothic facade window arcades, copper roof dormers, Peace Tower entrance portico, lancet windows, four gold clock faces and octagonal Library flying-buttress ribs.
  - **Château Frontenac**: replace flat green roof slabs with pitched copper gable roofs, stone string courses, turret collars and tower/wing window bands.
  - **Oslo Opera House**: replace overlapping tilted slabs with continuous sculpted Carrara marble roof wedges, recessed foyer mullions and ribbed aluminum fly tower.
  - **Arc de Triomphe**: add circular granite plinth, side-arch recesses, high-relief pier sculptures, closed curved barrel-vault arch and attic medallions.
  - **Auckland Sky Tower**: add 8 flaring base buttress ribs, multi-tier tapered Sky Deck/Orbit glass pods with mullions and alternating white/red aviation mast bands.

## v4.3.0 — Cleaner roofs, road style toggle, live search autocomplete & all-look lighting

- Remove procedural rooftop HVAC boxes (`w: 3.6, d: 1.9, t: 1`) from `fittings()` in `realistic.js`.
- Add **Roads → Style** option (`Match look`, `Model`, `Realistic`) in the Layers panel (`dev.html`, `terrain-paint.js`, `viewer3d.js`).
- Make **Lighting & shadows** available across all looks (`Model`, `Realistic`, `Imagery`, `Hillshade`) with an **Apply in all looks** toggle so daylight preset, azimuth and shadow quality apply outside Realistic view.
- Upgrade search (`app.js`): live accent-insensitive autocomplete dropdown across 43 built-in landmarks/cities/DSM sites, debounced (350 ms) Nominatim live suggestions with request cancellation, and full keyboard navigation (`ArrowDown`/`ArrowUp`/`Escape`/`Enter`).

## v4.2.0 — Phase 4 global landmarks & zoom texture anti-aliasing fix

- Fix zoom-dependent ground & roof texture shimmering/faceting:
  - Add world-XZ derivative filtering (`roofDetail`) to flat/sloped roof grain and gravel in `facade-material.js` (flat roofs previously had constant `facadeUV` so `fwidth(p) == 0` kept noise at full contrast at all distances) and scale roof seam `fwidth` by `pixelScale`.
  - Add `fwidth(p)` anti-aliasing to ground micro-grain and water ripples in `realistic.js` and remove the harsh faceted `geometric` triangle normal mix on close zoom.
  - Tighten `parliament_ott` suppression in `context-core.js` (`< 28 m`) to remove the overlapping Peace Tower footprint poking through the roof.
- Add four Phase 4 global Realistic landmarks and search presets (`CTX_VERSION = 36`, mapped footprints preserved in Model view):
  - **Sydney Opera House** (`sydney_opera`, 65 m): stepped pink-granite Bennelong Point podium, Concert Hall & Joan Sutherland Theatre white shell clusters and Bennelong pavilion.
  - **Sydney Harbour Bridge** (`sydney_harbour`, 134 m): 500 m parabolic steel through-arch, cross-bracing, vertical hangers, road deck and four 89 m granite pylons.
  - **Tokyo Tower** (`tokyo_tower`, 333 m): alternating international-orange & white 4-leg tapered lattice tower, FootTown base, Main & Top Decks and spire; suppresses overlapping generic OSM tower/mast placeholders within 35 m.
  - **Tokyo Skytree** (`tokyo_skytree`, 634 m): pale-blue/white tapered steel tower transitioning from triangular base to cylindrical shaft, Tembo Deck (350 m), Tembo Galleria (450 m) and spire; suppresses overlapping generic OSM tower/mast placeholders within 35 m.

## v4.1.0 — Phase 3 Czechia ČÚZK DMP OK 0.5 m DSM expansion and global audit

- Add **Czechia** `ČÚZK DMP OK` (`dmp`, 0.5 m ArcGIS ImageServer `exportImage` float32 GeoTIFF, EPSG:3857, CC BY 4.0) with automatic `dmp1g` (2 m lidar) fallback, bringing open DSM coverage to **10 countries/regions** with zero API keys, parallel prefetch and `+ DSM` coverage badge.
- Add `prague` search preset and document Phase 3 audit skips in [docs/data-sources.md](docs/data-sources.md) (remaining German states `403`/`404`/`500`, US city/county ImageServers `490`/not found/token required, Queensland `DEM_TimeSeries_AllUsers` DTM only).

## v4.0.0 — Phase 2 Canada capitals & Pacific Northwest landmarks

- Add four North American Realistic landmarks and search presets (`CTX_VERSION = 35`, mapped footprints preserved in Model view):
  - **Parliament Hill (Ottawa, HRDEM 1 m)**: Gothic Revival Centre Block, oxidized green-copper pitched roofs, corner turrets, octagonal Library of Parliament and 92.2 m Peace Tower with clock band and spire.
  - **Château Frontenac (Quebec City, HRDEM 1 m)**: châteauesque brick wings, steep green-copper roofs, conical corner turrets and 80 m central tower above Dufferin Terrace.
  - **Space Needle (Seattle)**: 184 m 1962 saucer tower with three pinched pairs of white steel legs, multi-tier flying-saucer observation/restaurant deck and spire; suppresses overlapping generic OSM tower/mast placeholders within 35 m.
  - **Transamerica Pyramid (San Francisco, USGS 3DEP 1 m)**: 260 m tapered white quartz pyramid with projecting east/west elevator wings and luminous aluminum crown spire.

## v3.9.0 — Phase 1 European 0.5–1 m DSM landmarks (Paris, Zurich, Hanover)

- Add five Realistic landmarks sitting directly on Terraform's live European 0.5–1 m open lidar DSMs (`CTX_VERSION = 34`, mapped footprints preserved in Model view):
  - **Louvre Pyramid** (`louvre_pyramid`, Paris, `IGN LiDAR HD MNS` 0.5 m): 35.4 × 21.6 m steel-ribbed glass pyramid, reflecting pool and three flanking pyramids in Cour Napoléon.
  - **Arc de Triomphe** (`arc_triomphe`, Paris, `IGN LiDAR HD MNS` 0.5 m): 50 m neoclassical limestone arch with central vault, entablature frieze and attic crown centred in Place Charles de Gaulle.
  - **Notre-Dame de Paris** (`notre_dame`, Paris, `IGN LiDAR HD MNS` 0.5 m): twin 69 m flat-topped Gothic west towers, rose window, flying buttresses, pitched lead roofs and 96 m crossing flèche spire.
  - **Grossmünster** (`grossmunster`, Zurich, `swisstopo swissSURFACE3D` 0.5 m): twin 62 m neo-Romanesque limestone towers with copper-green domed belfry caps overlooking the Limmat.
  - **New Town Hall Hanover** (`hanover_rathaus`, Hanover, `LGLN Niedersachsen DOM1` 1 m): Wilhelmine sandstone palace with corner pavilions, slate mansard roof, curved green-copper dome and golden lantern (97.7 m).

## v3.8.0 — Sky Tower cleanup, Cologne Cathedral and Lions Gate Bridge

- Remove overlapping generic OSM lattice/mast placeholders within 35 m of Auckland Sky Tower (`sky_tower_ak`) in `context-core.js` so the custom 328 m spire renders cleanly.
- Add **Cologne Cathedral** (`cologne_dom`, 157.4 m, on `Geobasis NRW DOM1` 1 m DSM): twin Gothic west spires with corner spirelets, nave/transept with crisp pitched copper-patina gable roofs, east apse, flying buttresses and central crossing flèche.
- Add **Lions Gate Bridge** (`lions_gate`, 111 m towers, Vancouver): 3-span green Art Deco suspension bridge across Burrard Inlet with arched steel towers, catenary main cables, vertical suspenders and steel truss deck.

## v3.7.0 — Lower Saxony DOM1 DSM plus Montreal and global landmark pack

- Add **Germany (Lower Saxony)** `LGLN Niedersachsen DOM1` (`ni_dom1`, 1 m WCS 2.0.1, EPSG:25832 / DHHN2016, CC BY 4.0) bringing open lidar DSM coverage to **9 regions/countries** with zero API keys, parallel prefetch and `+ DSM` coverage badge.
- Document global probe findings in [docs/data-sources.md](docs/data-sources.md) (Queensland `DEM_TimeSeries_AllUsers` is bare-earth DTM rather than DSM; Finland NLS, Denmark Dataforsyningen and Poland NMPT require auth/API keys; Wallonia WCS returns HTTP 400).
- Add five Realistic landmarks and search presets (`CTX_VERSION = 32`, mapped footprints preserved in Model view):
  - **Olympic Stadium (Montreal)**: ribbed elliptical concrete bowl, inclined 165 m Montreal Tower and suspension cables.
  - **Biosphère (Montreal)**: 76 m geodesic wireframe dome with interior exhibition terrace decks.
  - **Oslo Opera House (Norway, on Kartverket NHM DOM 1 m)**: sloping white marble roof ramps descending to Oslofjord, foyer curtain wall and aluminum fly tower.
  - **Atomium (Brussels, on Digitaal Vlaanderen DHMV II 1 m)**: 102 m iron-crystal structure with 9 reflective stainless-steel spheres, connecting tubes and bipod supports.
  - **Sky Tower (Auckland, on LINZ 1 m DSM)**: 328 m tapered concrete shaft, flared Sky Deck / Orbit pods and red-white communication mast.

## v3.6.0 — Germany NRW & Belgium Flanders DSMs plus Toronto and Vancouver waterfront landmarks

- Expand global open government lidar surface model (DSM) coverage to **8 countries/regions** (all zero API keys, parallel prefetched, shown with `+ DSM` in the coverage badge):
  - **Germany (North Rhine-Westphalia)**: `Geobasis NRW DOM1` (`nw_dom`, 1 m WCS 2.0.1, EPSG:25832 / DHHN2016, `dl-de/zero-2-0`).
  - **Belgium (Flanders & Brussels)**: `Digitaal Vlaanderen DHMV II` (`DHMVII_DSM_1m`, 1 m WCS 1.0.0, EPSG:31370 / TAW, Flemish Open Data).
  - Refine NL/BE/DE border routing so Cologne, Düsseldorf, Antwerp, Ghent and Brussels resolve straight to their native DSM without extra failed requests.
- Add three Canadian waterfront Realistic landmarks and search presets (`CTX_VERSION = 31`, mapped footprints preserved in Model view):
  - **Rogers Centre (Toronto)**: 104 m circular concrete bowl, 24 perimeter piers, Marriott north glazing and 3-tier white spherical retractable dome beside CN Tower.
  - **Canada Place (Vancouver)**: pier exhibition podium aligned to Burrard Inlet crowned by five white tensile fabric sails and steel masts.
  - **BC Place (Vancouver)**: elliptical stadium bowl, 36 inclined white steel perimeter masts, radial tension cables and white PTFE retractable roof ring.

## v3.5.0 — Atmospheric depth, biome tree palettes and street/roof realism

- Scale Realistic `FogExp2` aerial haze (`fogDensity()` in `lighting.js`) by site span and regional mode so wide 3–20 km valleys and mountain ranges gain soft horizon-matched atmospheric depth while tight urban frames remain crisp.
- Add latitude- and elevation-aware natural tree tinting (`treeTint()` in `lighting.js`) shifting conifers toward deeper boreal/alpine spruce tones and leafy crowns toward cooler northern foliage at higher latitudes and elevations.
- Sharpen Realistic road rendering (`terrain-paint.js`) with pale concrete sidewalk/curb shoulders, dark gutter edges and darker weathered asphalt, and add subtle gravel/membrane texture variation to flat roofs in `facade-material.js`.

## v3.4.0 — 3D model export (STL, GLB) and shareable 3D camera links

- Add lazy-loaded binary **STL export** (`export-model.js`) via Three.js `STLExporter`: 150 mm-wide Z-up watertight solid plinth + terrain, buildings, landmarks and bridges ready for 3D-printing slicers.
- Add lazy-loaded binary **GLB export** (`export-model.js`) via Three.js `GLTFExporter`: Y-up real-world metres glTF 2.0 with active terrain texture, plinth, buildings, landmarks, bridges and merged visible trees for Blender and 3D viewers.
- Add **Share view** (`share-view.js`, `?v=...` URL parameter): copies a direct link to the exact 3D camera angle, look, vertical exaggeration, daylight preset and sun azimuth, and auto-builds into that exact 3D view when opened.

## v3.3.0 — Realistic water reflections, building ground contact and Calgary landmarks

- Upgrade Realistic water surfaces (`groundMaterial()`) with live sky-band reflections, Schlick Fresnel falloff, dual-scale ripples, bank-edge darkening and directional sun glints tracking the Daylight preset, Light-from azimuth and Reflections toggle.
- Refine building ground contact in `facade-material.js` with a two-stage architectural base ambient occlusion seam (`0–1.4 m` contact crease plus `1.2–5.5 m` street-level bounce falloff and base reflection muting).
- Add three Calgary Realistic landmarks and search presets (`CTX_VERSION = 30`):
  - **TELUS Sky** (`yyc-318359-0`, 228.4 m): labels Calgary's sculpted 2023 municipal 3D mesh with a dedicated lower office glass-and-aluminum / upper pixelated residential balcony facade (`style 20`).
  - **Scotiabank Saddledome** (`saddledome`): procedural reverse hyperbolic paraboloid concrete shell roof, flared concrete drum wall, perimeter concourse glazing and 24 precast buttress piers in Realistic view (mapped footprint preserved in Model view).
  - **Peace Bridge** (`peace`): 126 m crimson helical steel pedestrian tube with counter-winding lattice ribs, white stiffening hoops, overhead glass skylight and bank abutments spanning the Bow River.

## v3.2.0 — Parallel global DSM prefetch and DSM coverage badge

- Start global open lidar surface model (DSM) reads in parallel during terrain `onLayout` (`prefetchSurface`) across Switzerland, Netherlands, France, Norway and New Zealand, matching NRCan `earlySurface` behavior so building and tree heights are ready sooner after terrain finishes.
- Show `+ DSM` and the active DSM agency (`NRCan HRDEM`, `swisstopo swissSURFACE3D`, `PDOK AHN 0.5 m DSM`, `IGN LiDAR HD MNS`, `Kartverket NHM DOM`, `LINZ 1 m DSM`) in the map coverage badge before building, and upgrade 1 m-class Mapterhorn sites to the `l1` badge tier.

## v3.1.0 — European open lidar DSMs (Netherlands, France, Norway)

- Add single-request float32 GeoTIFF WCS/WMS-R lidar surface model (DSM) support for real lidar building heights, gable roof detection, footprint snapping and lidar canopy trees across three more countries:
  - **Netherlands**: `PDOK AHN` (`dsm_05m`, 0.5 m WCS 2.0.1, EPSG:28992 / NAP, CC0).
  - **France**: `IGN Géoplateforme LiDAR HD MNS` (0.5 m WMS-R, EPSG:2154 / IGN69, Licence Ouverte 2.0) with automatic `HIGHRES.MNS` fallback where LiDAR HD is pending.
  - **Norway**: `Kartverket NDH / NHM DOM` (1 m WCS 1.0.0, EPSG:25833 / NN2000, CC BY 4.0).
- Cascade overlapping national DSM extents cleanly at borders (Switzerland/Netherlands before France), record the active `surfaceProvider` per site in `build-worker.js` (`CTX_VERSION = 29`), and update [docs/data-sources.md](docs/data-sources.md) and offline tests.

## v3.0.0 — Global open lidar DSMs (Switzerland, New Zealand) and Japan GSI 1 m / 5 m lidar

- Add global open government lidar surface model (DSM) support outside Canada for real lidar building heights, gable roof detection, footprint snapping and lidar canopy trees: **Switzerland** via `swisstopo swissSURFACE3D Raster` (0.5 m LZW COGs, EPSG:2056) and **New Zealand** via `LINZ` national 1 m LiDAR DSM mosaic (1 m LERC COGs on NZTopo50 1:50k grid, EPSG:2193, CC BY 4.0).
- Upgrade Japan elevation coverage to probe **GSI Japan DEM1A** (1 m airborne laser survey, z17, within the 64-tile budget) and **DEM5A** (5 m airborne laser survey, z15) before falling back to DEM10B (10 m) and Copernicus GLO-30, with partial coastal/edge gap cascading.
- Document the global open government lidar audit and attributions in [docs/data-sources.md](docs/data-sources.md) and bump `CTX_VERSION = 28`.

## v2.9.0 — Glass reflections, shadows and daylight lighting

- Upgrade Realistic glass and brushed-metal reflections with zenith, horizon and urban-context sky bands, Schlick Fresnel falloff and live sun-direction specular glints tracking both the Daylight preset and Light-from azimuth.
- Rebalance Morning, Midday and Late afternoon lighting presets for richer sun-to-shadow contrast, sync the sky background gradient to the active preset, tighten shadow frustums (+23% texel density) and apply softer shadow filtering in Realistic view.

## v2.8.0 — Source evaluation (v2.7) and reusable architecture by building type

- Document v2.7 evaluation of municipal CityGML (Montreal, Toronto, Vancouver, 3DBAG, NYC), Japan PLATEAU wards, and street-level imagery licensing/viability in [docs/sources-v2.7.md](docs/sources-v2.7.md).
- Add reusable Realistic facade archetypes by building type across downtown towers (curtain wall, precast ribbon, bronze pilaster, balcony high-rise with mechanical breaks), mid-rises (brick loft, precast ribbon, balcony-slab, pilaster mixed-use with street storefronts), civic/institutional stone & brick, low-rise retail storefronts, and industrial/precast warehouses — with zero extra draw calls or textures.
- Inherit mapped Overture/OSM building classes onto untagged Edmonton and Calgary municipal solids and bump `CTX_VERSION = 27`.

## v2.6.0 — Edmonton landmarks (Stantec Tower, City Hall, Muttart Conservatory, Commonwealth Stadium)

- Rebuild Stantec Tower's Realistic crown (`edm-40212-0`) as a compact 35-triangle stepped parapet matching 2025 lidar heights (down from 666 triangles) and add the 125–131 m mechanical sky-break and bright crown glazing.
- Refine Edmonton City Hall (`edm-47670-0`) with full-slope reflective turquoise pyramid glazing, Tyndall limestone colonnade walls, and solid limestone Friendship Tower masonry with top belfry louvers.
- Align Muttart Conservatory's four Realistic pyramids north–south/east–west to NRCan HRDEM 1 m lidar and the 2019 Edmonton footprint (`edm-266721-0`), adding linkways, atrium skylight, steel hip ribs and reflective glass.
- Add an illustrative Realistic model of Commonwealth Stadium anchored to NRCan HRDEM 1 m lidar (open green field, tiered horseshoe bowl, upper grandstands, cantilevered East/West canopies, press box, scoreboard and floodlights) while preserving the mapped footprint in Model view.
- Add search presets for Edmonton City Hall, Muttart Conservatory and Commonwealth Stadium, bump `CTX_VERSION = 26`, and expand offline landmark tests.

## v2.5.1 — Stable trees during pan and zoom

- Keep Realistic tree crowns and trunks fixed during panning, orbiting and zooming instead of morphing them to low-poly motion cones and icosahedra.
- Reduce Realistic conifer, leafy crown and branch triangle counts with smooth per-lobe normals so continuous rendering stays responsive.

## v2.5.0 — Rogers Place silhouette, silver cladding and Ford Hall glazing

- Reconstruct the Realistic Rogers Place roof (`edm-28755-1`) from NRCan HRDEM 1 m lidar cross-checked against the 2025 Edmonton surface, removing a western roof dropout crater while preserving the surveyed 35–44.6 m dome, the 19.5–36 m Ford Hall sweep and the untouched 2019 solid in Model view.
- Add dihedral normal smoothing for curved landmark shells while keeping crisp parapet and soffit creases, reducing the Rogers Place Realistic mesh from 3,316 to 975 triangles with zero extra draw calls.
- Open the illustrative 6.8 m Ford Hall bridge passage over 104 Avenue (`OSM way 465818888`) and replace the broken per-facet arena stripe with continuous arena-local brushed stainless-steel panels, standing-seam roof shading and continuous concourse and Winter Garden glazing (with an automatic fallback when municipal tiles are absent).
- Label the Realistic Rogers Place roof, glazing and bridge sources in the identification card, bump saved context version (`CTX_VERSION = 25`), and add offline and Chromium arena regression checks.

## v2.4.0 — Faster wide orbits and initial rendering

- Retry the pinned MapLibre script from a second host if its initial download fails. Show a reload prompt if both fail.
- Start infrastructure and attraction requests alongside terrain. Process them in map order and retain final surface-based placement.
- Defer shadows during startup, skip hidden comparison redraws and avoid building canopy false positives twice.
- Use a smaller terrain index for eligible wide orbits and render just the tops of distant rail sleepers during movement. Keep the building triangles and original survey data.
- Keep the moving resolution through wheel bursts and restore full resolution when the view settles.

## v2.3.0 — Terrain and downtown performance

- Overlap surface, building and map layer downloads with ground loading. Keep surface placement tied to the final terrain mask. Reuse saved elevation buffers.
- Speed up Horn hillshade and regular grid construction. Create hillshade canvases on demand. Prepare first-drag indices and terrain bounds in the worker.
- Pack rendering attributes and reuse coplanar vertices of surveyed buildings while keeping creases, triangle ownership and elevation precision.
- Reduce moving resolution further on sustained stalls. Add initial layer timing and primary terrain buffer size to Performance and diagnostics exports.

## v2.2.0 — Manual exploration and rendering performance

- Remove Auto-load, automatic region changes at edges and zoom-triggered neighbourhood requests. Explore opens one neighbourhood. Use Load here to move it.
- Start building source downloads alongside terrain work. Preserve the cached site path.
- Reuse unchanged visibility buffers, locator draws, tree bounds and instance placement. Hide trees without replacing the loaded buildings.
- Skip idle camera updates and reuse shadows when the scene stays the same. Lower moving resolution after consecutive slow frames and restore still resolution when movement ends.

## v2.1.0 — Explore

- Add a separate Explore tab with a north-up map. Keep the original map selection when exploring another area.
- Pin the neighbourhood through camera moves. Use Load here to change it, or opt into Auto-load in Explore.
- Keep building shapes and Realistic rooftop details during movement and zoom. Fade small window patterns with screen size.

## v2.0.0 — Regional exploration

- Keep the camera orientation and zoom when continuing into an adjacent regional frame. Add directional, zoom and home controls.
- Load a finer Mapterhorn terrain patch on supported sites, blend the edges, and restore the original regional triangles on exit. Add local terrain and edge navigation switches.
- Add a global VersaTiles fallback and NYC Building Footprints gap filling. Report source names in the viewer.
- Show the Eiffel Tower, CN Tower and Calgary Tower in streamed neighbourhoods. Refine the Eiffel Tower footprint, observation platforms and bracing.

## v1.9.0 — Edmonton landmarks and elevated routes

- Give City Hall, the Art Gallery of Alberta, Royal Alberta Museum and Bell Tower separate illustrative materials on their existing municipal geometry. Reduce repetitive windows at a distance and label estimated façades in Realistic identification cards.
- Join rail and ballast surfaces around bends, correct their visible faces and add raised edges to rail decks. Blend estimated approaches where mapped surface roads or rails connect. Skip potential pier positions that overlap surface routes.
- Anchor regional tree variation and selection to map coordinates. Defer replacement geometry briefly during a drag so a reversal can keep the current scene.
- Invalidate saved context for updated building styles. Preserve elevation grids and municipal solids.

## v1.8.0 — Regional rendering and Alberta coverage

- Retain the active neighbourhood on a failed update or a quick pan back. Prepare incoming building geometry before replacing the previous scene.
- Simplify flatter patches for regional overviews and restore full terrain detail at close range. Preserve original elevations and gaps.
- Join curved bridge deck sections, orient deck faces outward and align estimated abutments, crossheads and paired columns with spans. Keep dedicated landmark spans and enclosed pedways free of generic piers.
- Add 3,524 municipal records from the existing Edmonton and Calgary editions, cap concurrent tile reads and refresh saved context.

## v1.7.0 — Nearby city detail

- Zoom into a regional model to load buildings and vegetation around the camera. Click a building for available source details.
- Reuse two recent neighbourhoods, limit geometry on dense sites and discard superseded results. Release active meshes on return to overview.
- Preserve regional elevations. Centre the 2 km detail action on the current view.
- Add [streaming documentation](docs/city-streaming.md), offline regressions and a Chromium test for Edmonton.

## v1.6.0 — Regional terrain

- Frame rectangles or circles up to 20 km. Switch to regional terrain when either dimension exceeds 5 km. Return to the central 2 km from View settings.
- Race a lightweight overview against final terrain for uncached builds from 1.5 km. Preserve the camera and discard late previews.
- Add GSI Japan DEM10B as a 10 m fallback for detailed Japanese sites and limit concurrent tile reads.
- Cache complete regional map overlays. Keep up to eight recent unpinned grids with a 192 MiB binary data target. Preserve pinned sites and the newest site.
- Preserve US survey metadata on reopen and refresh derived data when replacing a grid.

## v1.5.0 — Realistic materials and lighting

- Vary building finishes and group distant facade detail into broad bands. Fade roof seams as the camera pulls away.
- Add optional view-dependent sky reflections, tune direct and ambient light for each daylight preset and scale shadow offsets to model size.
- Exercise the ICE District scene with `python tests/materials-browser.py "$URL"` to check identification, daylight changes, reflection controls and geometry preservation.

## v1.4.0 — Identification and regression checks

- Separate 3D picking, gesture handling and roof sampling into smaller modules.
- Reject cancelled touches and drags that return to their starting point.
- Include the active view and lighting settings in the local diagnostic report. Run offline checks on pushes and pull requests.

## v1.3.0 — Downtown rendering

- Combine visible building cells into one moving draw. Distant detailed meshes can use their footprint and height during motion. Preserve exact picking and comparison geometry.
- Simplify moving crowns and trunks, reduce the damping tail on slow frames and avoid recalculating normals when only building bases move.
- Include the last moving building counts and previous tab stage in local diagnostics.

## v1.2.0 — Reliability diagnostics

- Add a local Performance panel and JSON export with build, orbit, renderer and failure counters.
- Add a repeat-build browser test for terrain stability and renderer resource growth.

## v1.1.0 — Viewer performance and recovery

- Reduce terrain, tree and pixel work during orbit, then restore the detailed model at rest.
- Share compatible comparison buffers, defer unused textures and limit tile caching.
- Recover from graphics context restoration and allow retry after worker failures.
- Split scene construction and page logic into reviewable modules. See the [audit](docs/audit-v1.1.md).

## v1.0.0 — Alberta downtown pilots

- Combine the [0.10–0.15 milestones](docs/alberta.md) in the dev viewer. Load 38 downtown building tiles and eight Edmonton relative surface tiles on demand.
- Add named landmark meshes and two optional 2025 roof reconstructions, mapped street trees, parcel matches, LRT details and Walterdale arches.
- Keep the original terrain grid and global context fallback. Invalidate old context records and avoid saving partial city downloads.

## v0.9.0 — Osaka and Golden Gate

- Add Konohana PLATEAU models, optional illustrative coaster tracks and suspension bridge details.

## v0.8.2 — Osaka coaster routes

- Add the USJ search shortcut and a site-specific OpenStreetMap extract with 33 track ways, three named attractions and one partial group.
- Show selectable route overlays, a plan-view fit control, mapped distances and tunnel dashes. Hide the overlay during comparison.
- Read other mapped track ways from existing Overpass queries. Preserve gaps and distinct endpoints without creating imaginary heights or joining crossings.

## v0.8.1 — Façades and observation wheels

- Remove article lookups from Identify. Use wider façade bays, plausible mapped floor spacing and softer distant glass.
- Add Tempozan and London Eye profiles. Keep the wheel vertical by rotating only the axle. Batch spokes, frames and cabins by material.
- Require mapped power supports, split routes at gaps and avoid supports inside mapped water bodies. Model details reports missing live support data when the fallback has no confirmed spans.
- Separate bridge types and mapped levels when joining tile fragments. Fit short pedestrian links near two distinct buildings with estimated elevated decks.

## v0.8.0 — 3D identification and layers

- Move identification and layer controls into the model, with compact mobile menus, icon switches, and expandable lighting and filter settings.
- Identify buildings and mapped water features from the loaded model. Offer nearby Wikipedia articles on demand.
- Add the Eiffel Tower, separate railway and tunnel controls, X-ray tracks, coloured pipeline routes and optional corridors.
- Skip AER downloads abroad and use Mapzen terrain as a last resort. Refresh saved context for new names and landmarks.

## v0.7.5 — Realistic view

- Add a 1× Realistic view with separate scale memory, daylight presets, adjustable lighting direction, shadow resolution, haze and terrain occlusion.
- Blend imagery with land cover, water, gravel shoulders and road markings. Add bridge rails, abutments, varied tree crowns, branches and near-view façade details.
- Supplement Overture with spatially deduplicated OpenStreetMap footprints and City of Edmonton rooflines. Accept optional site-sized GeoJSON extracts. Refresh the context cache while preserving the terrain grid.
- Match Canadian landmarks by position and mapped ID. Add conservatory pyramids and Legislature dome details, tower framing and distinctive façade materials.
- Avoid redrawing shadow maps on ordinary camera motion. Reduce detail on lower-powered devices and dense tree stands.

## v0.6.22 — Map identification and model layers

- Open **Layers & identify** on the map to enable click identification. Zoom to level 10 or closer for OpenStreetMap objects and Alberta hydrography. Click a water feature to highlight the returned provincial geometry. Turn Identify off to drag the frame again.
- AER pipelines have their own visibility control and filters for status and substance. Changes apply to both views, including pipeline corridors, profiles and crossing markers. Cutlines remain independent.
- After a model build, its mapped power lines and yellow watercourse crossing markers appear on the map. Click with Identify enabled for available names and voltage. Crossings are plan intersections with mapped stream lines within modeled spans. They do not measure vertical clearance. Missing supports, incomplete stream coverage and spans extending outside the model can leave crossings out.
- In 3D, expand **Trees** to switch colour off or select natural, autumn or height colours. Height shading darkens up to 30 m.
- Use OpenStreetMap buildings via OpenFreeMap for tiles without Overture buildings. Respect raised parts, retain valid outlines when all parts are unusable, and use ridges on rectangular hipped roofs. Named Calgary Tower and CN Tower structures have approximate tiered models.

## v0.6.20–v0.6.21 — 2026-12-15
- Trees from imagery alone (no lidar surface, e.g. USGS 3DEP sites) rebuilt for cities. Midtown Manhattan, 1 km frame: 2,876 trees, mostly on streets in building shadow, down to 246, with streets clear.
  - Leaf colour: brightness 32–130, green at least 8 over blue, excess green above 0.05. Dark teal shadow fails; dull leaf-off canopy passes.
  - A crown must be a leaf patch: 60 % of cells within about 2 m are leaf too. Roof edges and speckle fail.
  - Kept clear of buildings over 15 m by half their height (up to 50 m): tall buildings lean off their footprints in the imagery and throw long shade.
  - Forest check, leaf-off imagery near Asheville NC: 4,806 trees.
- Shadow test (lidar canopy path) tightened: dark below 30, or below 95 with green less than 6 over blue.
- Railway track line reads "all in tunnels" when a frame has only tunnel track.

## v0.6.19 — 2026-12-14
- Building shadows no longer pass as tree crowns. Shade is imagery that is dark with no green lead over blue (shadow on roads, parking lots and roofs); conifer crowns stay green-leaning. Applies to lidar canopy trees, imagery-only trees, and the check that hides lidar-only "buildings" sitting on canopy.

## v0.6.18 — 2026-12-14
- Model details (source, survey, grid, elevation range, counts) now sit behind a small "Model details" button in the 3D view, folded by default.
- The build panel closes when the model is done; it only stays open if the build fails.
- Berm and swale detection removed (worker, viewer, Layers card).
- Opens on downtown Edmonton when no site is in the link.
- Power lines: only overhead lines are drawn; underground or underwater cables, substation busbars and bays, and disused lines are left out. Where a line's towers or poles are mapped, supports go only at those (bends between them no longer get a tower); lines with no supports mapped still use their vertices.
- Railway track on rail bridge decks (ballast, sleepers, rails on the deck) and through rail tunnels: below ground on a straight grade between the portals, drawn see-through. Road tunnels are still left out.
- Tested: downtown Edmonton (Capital Line tunnel shown, EPCOR 13.8 kV lines on poles); Lethbridge Viaduct (1.5 km of track on the bridge).

## v0.0.1 — 2026-12-14

- Repo created: README, ROADMAP, data sources
- Phase 0 data test page (`tests/data-test.html`): finds HRDEM tiles through the NRCan STAC API, reads a window of each COG, draws elevation and hillshade, and logs projection, timings and gaps
- Placeholder `index.html`

## v0.0.2 — 2026-12-14

- Confirmed browser access to NRCan STAC, HRDEM 1 m and MRDEM-30 (CORS open, EPSG:3979); see `tests/RESULTS.md`
- Fixed the MRDEM-30 address (the `datacube-prod-data-public` link returns 403)

## v0.0.3 — 2026-12-14

- GitHub Pages on: https://chromamaps.github.io/terraform/
- Phase 0 complete: data test passes at Fort McMurray with HRDEM 1 m, 2 m and MRDEM-30; read times in `tests/RESULTS.md`

## v0.1.0 — 2026-12-14

Phase 1: frame your site. Try it at https://chromamaps.github.io/terraform/dev.html

- Full-screen map with Esri imagery or dark base map; Slope Walk glass top bar and panels
- Search places in Canada (Nominatim), or paste lat/long or UTM (e.g. `12U 476000 6285000`); positive longitudes are read as west
- Rectangle or circle frame, 0.5–5 km: drag to move, white handle to resize, double-click to jump; size shown on the map
- Centre, area and UTM readouts; site kept in the URL hash, so a link reopens the same frame
- Lidar badge from tile thumbnails: 1 m, 2 m, partial or 30 m only, in about 1–3 s even on a cold tile
- Build: finds tiles, reads lidar onto a north-up UTM grid, fills gaps from MRDEM-30, shows a hillshade preview in the panel and on the map
- New shared module `terrain-core.js` (`makeFrame`, `checkCoverage`, `buildGrid`, `hillshade`, `gridCorners`)
- Speed: opens only the overview level it needs; checking coverage warms the file so Build runs in ~3 s (Regina, 2.5 × 2 km)
- Phone layout: frame panel folds to title, lidar badge and Build

## v0.2.0 — 2026-12-14

Phase 2: the 3D model. Build now opens the model; switch with Map / 3D in the top bar (keys M and 3).

- three.js terrain mesh from the UTM grid (up to 1024 × 1024 cells on desktop, 640 on phones), solid base with walls and bottom, rectangle or circle
- Views: perspective, axonometric and plan (north up); orbit, pan and zoom; Reset
- Looks: plain model (soft sun from the north-west with shadows), Esri imagery drape, hillshade
- Vertical exaggeration 1–5× (default 1.5×)
- Grid on the base with distance labels from the south-west corner; north arrow that turns with the view; info chip with source, grid and elevation range
- Coverage, grid build, hillshade and mesh arrays run in a Web Worker (`build-worker.js`), so the page stays responsive
- Imagery: Esri tiles stitched in Web Mercator and mapped to the mesh with a second UV set (`terrain-core.js` `mercatorUV`), up to 4096 px
- `terrain-core.js` 0.2.0 adds `meshArrays` and `mercatorUV`

## v0.2.1 — 2026-12-14

- Builds about 9× faster. New `cog-lite.js` reads only the header, the index entries and the tiles a site needs, merging neighbouring tiles into one request. geotiff.js 2 read each 500 km tile's whole index first (about 1 million entries), which took 30–50 s cold.
- Cold 3 × 3 km site at Hinton, full detail (2 M triangles): 6.4 s, was about 56 s at Grande Prairie
- Checked pixel for pixel against geotiff.js 3.0.5 (377,000 cells, no difference); geotiff.js 3.0.5 stays as a fallback

## v0.3.0 — 2026-12-14

Phase 2B: a better model, after reviewing LANDFORM.

- Map: the dark map is now OpenStreetMap vector tiles (OpenFreeMap); imagery stays Esri
- Lidar survey shown for each site (name, month and year, older surveys), from NRCan's `hrdem-lidar` catalogue
- Compare: a slider cuts the model between the 30 m national DEM (MRDEM-30) and lidar
- Buildings from Overture Maps (OpenStreetMap, Microsoft, Google, Esri footprints) with heights from lidar (surface minus ground, 75th percentile), else the footprint's height, else 6 m; they keep true height at any exaggeration
- Roads and rail (OpenStreetMap) and water painted on the terrain; in Alberta, lakes, rivers, streams and wetlands from Government of Alberta base hydrography
- Trees found in the imagery (green, darker than grass, local maxima, kept off roads, water and buildings), heights from lidar where it has a surface model; up to 90,000 instanced crowns
- Layers menu (buildings, trees, roads, water); new `context-core.js`; `buildGrid` also reads the lidar surface model and the 30 m grid
- Fort McMurray 2 × 2 km: model in 9 s, then 1,392 buildings, 472 roads and streams and 76,713 trees in 5 s more; orbit about 140 fps

## v0.3.3 — 2026-12-14

Faster first view.

- 3D opens on a quick preview (about 6–14 m cells, read from the files' overviews), then sharpens to full lidar detail
- The lidar surface model and the 30 m comparison grid load in the background after the model is on screen (new `buildExtras`); buildings and trees wait for them, Compare turns on when ready
- Tiles are kept in the browser between visits (Cache API, newest 800 tiles): a site seen before builds in about 1 s
- Read progress in megabytes, in the build panel and over the 3D view
- Reads share in-flight tiles, so the coverage check's pre-load and the build never download the same tile twice
- Grid cells snap to the files' own levels (1, 2, 4 m …): a 3 km site reads the 4 m level, about a quarter of the data. New Detail choice: Standard (up to ~1000 cells across) or High (~2000)
- Requests capped at 4 MB, so one slow request holds up less
- Fixed: the first cache used #fragment keys, which the Cache API ignores, so a second build could read corrupt headers and freeze. Keys are now paths, cached sizes are checked, and the old cache is deleted

## v0.4.0 — 2026-12-14

Phase 2C, first pass: a right-of-way ready model.

- Trees from lidar canopy: only where the surface stands at least 2.5 m above ground; crowns at height peaks (window grows with height), width from height; conifer cones or leafy crowns, chosen from the imagery colour; heights are the lidar heights. Where there is no lidar surface, stricter imagery detection.
- Trees stay off roads, water, buildings and rights-of-way. Lawns, berms and cleared lines no longer fill with trees.
- Rights-of-way: Government of Alberta cutlines and trails (seismic lines) loaded live as 6 m corridors; pipelines from a GeoDesk `pipelines.pmtiles` file (Layers → Load pipelines file) as 20 m corridors with the pipe centre line. New Rights-of-way layer.
- Buildings: slivers dropped; round footprints become tanks (cylinder and cone roof); gable roofs from the lidar ridge on near-rectangular footprints; structures missing from the footprints found in lidar (raised, plane-flat roof, at least 40 m²)
- Fixed: a build could fail with "Style is not done loading" when the map style was still loading
- Results: boreal site north of Fort McMurray 19,188 trees and 47 cutlines (lidar-found structures 8, down from 192 before the roof-plane test); Edmonton river valley 5,777 trees, 156 gable roofs, 14 slivers dropped

## v0.5.2 — 2026-12-14

Compared with LANDFORM at Enbridge Cheecham.

- Ponds and containment water found in the lidar: hydro-flattened patches (exactly flat, lower than their banks, at least 120 m²), painted as water; trees kept out
- Trees need a canopy cluster (5 of 9 neighbours over 2 m) and green imagery, and stay 3 m clear of buildings and tanks: no more trees on tank rims, poles or stacks
- No shadows on the base walls (building shadows smeared down the sides)
- Mapterhorn reader (`tiles.mapterhorn.com`, Terrarium WebP). Its Canada tiles are NRCan's HRDEM ("Canada DTM 2018-2024"), finest zoom 15 (about 1.3 m). Against NRCan's COGs at Cheecham (3 km, 4 m cells): mean −0.014 m, RMS 0.10 m, max 1.16 m. Slower on a cold cache (5.1 s against 2.0 s), so NRCan stays the default and Mapterhorn is the backup.
- Build info names the reader used (`via NRCan COG`)

## v0.5.3 — 2026-12-14

- Split `dev.html` (1,224 lines) into `dev.html` (page and build wiring, 506), `viewer3d.js` (three.js viewer, 563), `styles.css` (146) and `app-shared.js` (helpers and worker client, 24). No change in behaviour; smoke-tested in headless Chrome.
- Roadmap: Phase 2 refinement track (2D look, 2E pipelines in 3D, 2F elevation quality) before slope analysis

## v0.5.4 — 2026-12-14 · speed audit

- Cell projection (UTM to the NRCan grid) through a 33 × 33 control grid instead of every cell: 1024² 0.46 s → 0.02 s, 2048² 1.8 s → 0.08 s, error under 0.1 mm. Same for Mapterhorn reads. The lidar surface model reuses the projected cells instead of projecting again.
- Catalogue (STAC) answers kept for the page's life: coverage, preview and build no longer repeat the same search.
- Buildings, roads, water, hydrography and cutlines start downloading when Build is pressed, beside the lidar, instead of after the full model and the surface model.
- Imagery starts loading with the full model instead of waiting for trees.
- Shadow map re-rendered only when the scene changes, not on every orbit frame. Phones render at 1.5× pixel ratio at most.
- Coverage warm-up prefetches tiles only at the level Build will read, and only for windows of about 24 MB or less (it used to download whole windows while the frame was being dragged).
- Page start no longer waits more than 2.5 s for the OpenFreeMap style; the map overlay PNG is encoded asynchronously.
- cog-lite: float32 tiles read in place (no per-pixel DataView). Verified byte-exact on LZW, LZW + predictor 3, Deflate + predictor 3, uncompressed, big-endian.

## v0.5.5 — 2026-12-14 · cache, saved sites, lighter surface model

- Lidar tile cache limited by size, not count: about 40% of what the browser allows, 200 MB to 2 GB. Least recently used tiles go first (an index of size and last use is kept in the cache). Old caches (v1, v2) are deleted.
- Sites are saved on the device (IndexedDB, `site-store.js`) after every build: opening a site again skips download and decoding. The 8 most recent are kept.
- **Save for field** (3D bar): keeps a site with its 30 m grid, lidar surface, buildings, roads, water and imagery, and is never removed automatically. Saved sites are listed in the frame panel; tap one to open it. Asks the browser for persistent storage.
- Storage panel: tile cache size and limit, saved sites and their size, **Clear lidar tiles**.
- Lidar surface model (for building and tree heights) is read at 2 m by default (a quarter of the 1 m download) and only when Buildings or Trees are on. **Surface at 1 m** in Layers reads it at the grid's own cell; the choice is remembered.
- The 30 m comparison grid is read on its own (`buildZ30`); `buildSurface(g, { cell })` replaces the surface half of `buildExtras`, which stays for older callers.
- Map overlay waits for the map's own layers before adding the hillshade preview.
- Tested: tile cache LRU and site store in node (fake IndexedDB, in-memory Cache API); saved site open, Save for field and storage panel in headless Chrome with no network.

## v0.5.6 — 2026-12-14 · faster source for coarse grids, decode threads

- Grids of 2 m cells and coarser (and every preview) read Mapterhorn first: the same NRCan HRDEM lidar as web tiles, about 10× smaller to download, within about 0.1 m of the COGs. If Mapterhorn has not finished in 1.5 s, or comes back incomplete, NRCan's files start too and the first full grid wins. Cells under 2 m always read NRCan's files. The build shows which source won (`via`). **Fastest source for 2 m+ grids** in the frame panel turns this off (NRCan files only); remembered.
- Tile decoding on a pool of helper threads (up to 4, one fewer than the cores) for windows of 6 tiles or more; tiles of one request decode in parallel. Falls back to the build worker's own thread where helper threads are not available.
- Tested in headless Chrome with mocked servers: Mapterhorn quick → Mapterhorn wins (0.5 s); Mapterhorn 4 s late → NRCan wins at 2.0 s; NRCan-only and 1 m grids read NRCan. 3072² LZW + predictor 3 window: 1,370 ms on one thread, 629 ms on the pool, values exact.

## v0.5.7 — 2026-12-14 · trees off tanks, trees on the ground

- Trees are kept off structures found in the lidar itself (raised, smooth surfaces of 25 m² or more, plus 3 m), not only off Overture footprints, which can sit metres off the real tank or roof.
- A tree top must stand at least 0.3 m above the ring of cells around it: flat roofs and plateaus no longer yield one "tree" each.
- Tanks take their centre and radius from the lidar where it shows them (`fitTank`): cells raised half the tank's height, joined to the footprint's centre, within 1.8 radii. Tested: footprint 7 m off and 2 m small → fitted to the lidar tank within 0.1 m.
- Trees stand on the ground: trunks (one instanced mesh), crowns lowered (conifers from 6% of height, leafy from 12% under 6 m and 25% above), ground height interpolated as the terrain mesh is.
- Ponds: water must be flat to 1 cm between cells and 5 cm across the patch (was 3 cm per cell, which also caught ground sloping under 3%).
- `window.terraform.viewer` for testing in the console.
- Saved sites rebuild their buildings, roads and water when the way they are made changes (`CTX_VERSION`), so sites saved before this version get lidar-fitted tanks.

## v0.5.8 — 2026-12-14 · simpler, RoW berms and swales, fewer false buildings and trees

- Simpler page: no base-map switch (imagery only, so no OpenFreeMap style at start), no hillshade preview on the map or in the build panel, no Saved for field or storage section, no help text in the frame panel. Recent sites are still kept on the device out of sight, and the tile cache still limits itself.
- Frame panel folds on every screen (▾). The build panel folds itself when the model is built ("Model built"; details on ▾).
- **Berms and swales on rights-of-way** (`rowFeatures`): inside cutline and pipeline corridors (cleared width plus 4 m), ground 0.25 m or more above or below its surroundings (mean over about 16 m) in elongated patches 6 m or longer, as cross berms, berms along, cross swales and trench lows. Outlines on the ground in 3D with labels (relief in metres); layer **Berms and swales**; counts in the model info. Needs a 2 m grid or finer; the info says so otherwise. Tested on a synthetic corridor with 6 cm noise: cross berm (+0.59 m), cross swale (−0.49 m) and a 60 m trench low (−0.35 m) found, a hill outside the corridor ignored.
- Structures found only in the lidar: only from a surface of 2 m or finer (at 4 m, canopy reads as smooth as a roof: Horse River gave 80 boxes in forest); flatter roofs required; walls required (the surface drops by 60% of the height within 3 cells all round); hidden when the imagery under them is green or conifer-dark. Tested: 3 of 3 buildings found, none in a dense synthetic forest.
- Trees: imagery must look like canopy (green, or dark like conifers; never bright); short lone "trees" under 3.5 m dropped.
- Pipelines built in: `data/pipelines.pmtiles` on this site is read by range requests when present; a file loaded in Layers replaces it.
- Saved context version 4 (rebuilt once for sites saved before).

## v0.5.9 — 2026-12-14 · Slope Walk look, free frame editing, pipelines built in, G1 global

- Look: Slope Walk's theme — light cards, slate glass pill buttons, amber accent, Inter Tight with JetBrains Mono labels, light 3D background, dark glass bars over imagery. No more lime green. No Ø or ° in the interface (circles read "1,900 m across").
- Frame: press inside to move; press any edge or corner of the rectangle, or anywhere on the circle's rim, to resize (16 px grab zone, 26 px on touch). The opposite side stays put; Shift resizes about the centre. Sizes snap to 10 m. The cursor shows what a press will do. The resize handle is gone.
- Frame and panel no longer wait for the first imagery tiles (MapLibre's `load`); they appear as soon as the map style is ready.
- Pipelines: the Load pipelines file option is gone; pipelines come from `data/pipelines.pmtiles` on the site, on the 2D map (zoom 9 and up) and in 3D as 3 px lines draped on the ground in every look, imagery included.
- **G1 — anywhere on Earth** (latitude 80 S to 84 N):
  - Zone codes carry hemisphere and datum: NAD83 in North America (NRCan's), WGS84 elsewhere, southern zones with `+south`. `TC.zoneCode`, `TC.zoneLabel`.
  - Elevation: NRCan lidar in Canada as before; elsewhere (or where NRCan has none) Mapterhorn's national lidar at the finest zoom it has at the site (probed from z17 down); else 30 m — MRDEM in Canada, Copernicus GLO-30 (Mapterhorn z12) elsewhere. The 30 m comparison works everywhere the same way.
  - NRCan's catalogue and MRDEM are only asked about sites near Canada.
  - Coverage badge: "Lidar about 1.6 m · National lidar through Mapterhorn" outside Canada; 30 m otherwise.
  - Search is worldwide; coordinates take N/S/E/W letters and signs (no more guessing that a positive longitude means west); UTM takes any zone 1–60 with a latitude band (C–M south).
  - Tested with mocked servers: a Swiss site builds from Mapterhorn z15 (2 m cells, no NRCan requests); a Wellington site from Copernicus 30 m.

## v0.6.0 — 2026-12-14 · pipelines built in

- AER pipelines built in: GeoDesk's `pipelines.pmtiles` (146 MB) split into two parts under GitHub's 100 MB limit (`data/pipelines.pmtiles.part0`, `.part1`, listed in `data/pipelines.json`) and read as one archive by `chunked-source.js` with range requests. Shown on the 2D map from zoom 9 and in 3D on every look. Tested: header and zoom 13 tiles at Cheecham (322 segments) and Horse River, and a read across the two parts.

## v0.6.1 — 2026-12-14 · G2 United States

- USGS 3DEP 1 m lidar for sites in the conterminous US: tiles found through The National Map product search (TNM Access API, which allows requests from web pages), read from the USGS bucket (prd-tnm) with cog-lite. The files are 10 km tiled COGs (LZW, predictor 3, float32, 6 overviews) in NAD83 / UTM; cog-lite now reads the EPSG code from the GeoKeys and each file is sampled in its own projection (`readProjected`). Newest project first where projects overlap; survey names and years from the tile titles.
- Gaps filled from USGS 1/3 arc-second (about 10 m); 30 m comparison from USGS 1 arc-second. Both bare ground.
- Coverage badge "Lidar 1 m · USGS 3DEP · newest: <project>".
- Live test (built-in browser, chromamaps.github.io): Denver 1.5 km built from CO DRCOG 2020 1 m in 1.0 s (coverage 0.35 s), 30 m comparison within 0.4 m at the centre; Mount Rainier (no USGS 1 m tiles there) built from Mapterhorn lidar.

## v0.6.2 — 2026-12-14 · RoW features on real data

- At Cheecham the first version flagged 270 features, mostly road ditches and the edges of crowded corridors. Now roads and rail corridors are left out; berms and swales need 0.4 m and 8 m; berms along the RoW 15 m; trench lows 0.3 m and within 4 m of a pipeline's centre line; at most 80 kept, labels on the 12 largest. Cheecham: 80 (15 cross berms, 32 berms along, 25 cross swales, 8 trench lows).
- Pipelines in 3D are clipped to the model (they ran past its edges).

## v0.6.3 — 2026-12-14 · 3D bridges

- Road and rail bridges from OpenStreetMap (OpenFreeMap `brunnel=bridge`) built as decks with piers: lidar ground models remove bridges, so roads used to dip into rivers. Pieces cut at tile edges are joined; deck height follows the lidar surface where it shows the deck (raised 1.5–60 m, median-filtered, smoothed), else runs bank to bank; at least 1 m above the ground; piers every 30 m where the deck is 4 m up. Bridges are no longer painted onto the ground. Layer: Roads.
- Live test: Grant MacEwan Bridge, Fort McMurray (800 m frame): both spans over the Athabasca, decks from the 2018 lidar surface.

## v0.6.4 – v0.6.7 — 2026-12-14 · pipelines in 3D, survey comparison, High detail from 3D

- **Pipelines in 3D (2E):** coloured by substance (gas yellow, sour gas amber, crude brown, effluent and multiphase purple, water blue, products orange), paler when not operating. Click one: licence and line, operator, substance, status, diameter, material, MAOP, H2S, from–to, licensed length; a ground profile along the line with the pipe at 1.2 m cover and road, stream and pipeline crossings marked; chainage every 100 m from where it enters the model. Road and stream crossings marked on the ground for all lines. **Below ground**: pipes at depth of cover, ground see-through.
- **Survey comparison (2F):** the compare bar chooses the 30 m model or any older lidar survey of the site (NRCan project files, USGS projects), read onto the same grid. **Change** look: newer minus older on the hillshade, blue higher now, red lower now, full colour at 1.5 m.
- **High detail from the 3D view:** shown when the model was built coarser than its lidar allows; rebuilds at High detail keeping the camera.
- Fixes: rebuilding a site with pipelines failed (crossing markers disposed wrongly); berm and swale outlines dropped down the model's sides at its edge; pipeline card moved to the right; 3D bar icons only below 1180 px.
- Live tests at Cheecham (1.5 km): 95 pipelines, 16 road and 66 stream crossings; Enbridge 54419-1 (crude, 914 mm) profile over 1.25 km with 15 pipeline crossings; 2013 survey read in 1.6 s (3.1 MB); High detail 2 m to 1 m in 7.5 s.

## v0.6.8 – v0.6.10 — 2026-12-14 · lidar-fitted outlines, land use

- **Lidar-fitted building outlines** (switch in Layers, on by default): each Overture footprint may slide up to 3 m onto the building the lidar surface shows. Score: share of points inside the outline raised 2 m or more, minus the share 2 m outside its walls. A shift is used only if it beats the original place by 0.2, reaches 0.5, is not at the edge of the search, and no other shift 2 m or more away scores within 0.03. Unit tests: offset houses found (3 m east, 2 m south-west); a correct outline, an ambiguous row of houses and a building missing from the lidar left alone. Live: downtown Fort McMurray 23 of 126 moved (2.0 m on average), Timberlea 7 of 134 (2.3 m). A first version (4 m, no edge rule) moved 50 and 25 (3.5 m on average in Timberlea), likely onto neighbours.
- Building heights were already right on slopes (base at the lowest outline point, roof top straight from the lidar surface): unchanged.
- **Land use** (OpenStreetMap landuse, landcover and parks via OpenFreeMap) as muted tints in the Model look: residential, commercial, industrial, institutional, parks, grass, farmland, wood, bare ground. Layer: Land use.

## v0.6.11 – v0.6.12 — 2026-12-14 · Change: noise threshold and offset correction

- Change panel (Change look): **Show changes beyond** slider (0.05–1.5 m) with **Auto**; **Correct survey offset on stable ground** switch; the measured offset, where it came from and the noise.
- Offset: median of (newer − older) on stable ground — road cells (shoulders and ditches left out) when there are 300 or more, else roads plus open flat ground (slope under 5 %, no canopy or roof in the lidar surface, no ponds). Removed before colouring when the switch is on.
- Noise: 1.4826 × median absolute deviation of those differences within 0.75 m of the offset; the automatic threshold is 2.5 × noise, 0.15–1 m. Colour starts at the threshold and is full 1.5 m beyond it.
- Live, Cheecham 2022 against 2013: offset −0.06 m from 2,034 road cells, noise ±0.03 m, threshold 0.15 m (auto). The first version, from all open flat ground, gave noise ±0.24 m: pads built since 2013 counted as stable.

## v0.6.13 — 2026-12-14

Landmarks and structures.

- Mapped building parts (Overture `building_part`) drawn with their own heights and roof shapes: pyramid, cone, dome, onion and gabled; raised parts get undersides
- Structures from Overture base infrastructure plus OpenStreetMap (Overpass, with a mirror): lattice towers, masts, chimneys, water towers, wind turbines, towers and observation wheels, each with a simple model
- Structure height: mapped height, else lidar peak within 4 m, else a typical height; the info panel lists them ("Structures: 1 observation wheel (London Eye)")

## v0.6.14 — 2026-12-14

- Fix: roads, streams and water failed outside Alberta (the Alberta-only fetchers now return empty promises), which also made imagery trees grow on roads in cities
- Fix: structures failed to place (localizer)
- Survey labels no longer say HRDEM outside Canada
- Tested: Westminster 900 m builds with 40 bridges, 1,246 building parts, London Eye 137 m and 3,287 trees (was 15,330); Edmonton downtown 1.5 km unchanged

## v0.6.15–v0.6.17 — 2026-12-14

- Frame panel moved to the right and made shorter; search results sit above all panels; zoom and scale bottom left
- Layers card rewritten in plain words: branches fold open; options are two-way toggles with a short explanation
  (Outline position: As mapped / Match lidar; Tree and roof detail: Normal / Sharp; Roof colour: Plain / From imagery)
- Roof colour from the imagery (median of points over each roof, tree crowns skipped); walls get a faint tint
- Tanks: a round outline alone no longer makes a tank. A tank is tagged as one, or is an unnamed round building with no
  floors, levels or town use (Westminster 4 false tanks to 1)
- Power lines: lattice towers (transmission) or wood poles (distribution) at each mapped support, height from voltage,
  turned across the line, wires sagging between them; own layer switch. OpenStreetMap via Overpass, Overture fallback
- Railway track on mapped rail lines (not bridges or tunnels): ballast bed, sleepers every 65 cm, two rails
- Saved site context version 13

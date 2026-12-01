# FireLine crew guide

FireLine helps crews map work areas, check their position, and record progress. Each device keeps its own projects and downloaded maps. The Bootleg Mountain sample is fictional and is there for practice.

## Install and prepare

- **iPhone.** Open FireLine in Safari. Tap **Share → Add to Home Screen**. If you see **Open as Web App**, leave it on.
- **Android.** Open FireLine in Chrome. Tap **⋮ → Install app** or **Add to Home screen**.
- **Choose a project.** Launch from the Home Screen icon. Open **☰ → Projects** to create, open, or import a project. **Load sample** creates a fresh Bootleg Mountain sample.
- **Get ready for offline use.** Open **☰ → Offline maps** and wait for **Offline startup ready**. Save the map layers you need, turn on airplane mode, and restart FireLine from its icon. Check your project, maps, and **☰ → Field guide** before heading out.

Use the same Home Screen app for setup and fieldwork. On some phones, a Safari tab and the installed app have separate local storage.

## Read and navigate the map

- Tap **Legend** beside the phone map controls to look up the colors. On a larger screen, the legend is in the project sidebar.
- **Yellow** outlines the designated work area. **Green** shows completed work. **Orange** marks work in progress. **Red** marks a hazard or exclusion. **Blue** is your GPS position. **Purple** symbols are crew members sharing live locations. **Gray** symbols show their last-known locations.
- **Work areas → Show on map** centers the outline you choose. For a designated boundary, the card on the map shows the percent complete and the completed and total area.
- On a phone, tap **Progress** to see total, completed, and remaining area. Tap **Show acres** to switch units and **×** to close the panel. On a larger screen, these controls are in the project sidebar.
- Pinch to zoom or use **+** and **−**. Drag the map to pan. The compass shows north and the scale bar shows distance. Switch between **Satellite**, **Topographic**, and **Street** using the layer button or **Map layers**.

## Create, import, and edit areas

**Plot a boundary.** Tap **Work areas → Create new → Plot on map**. Tap at least three points in order around the shape. **Finish** joins the last point to the first. Give the area a name and tap **Save area**.

**Walk a perimeter.** Tap **Work areas → Create new → Walk perimeter → Start walking**. Start at a known corner and follow the marked perimeter. Keep FireLine open and your phone unlocked. FireLine records recent fixes with reported accuracy of 25 m or better. Tap **Finish**, review the outline, then save it.

**Import an outline.** **Work areas → Import file** adds polygons from a KML or GeoJSON file to the current project. To open a project file as a separate project, use **☰ → Projects → Import project**.

**Edit a saved outline.** Tap a colored area on the map and confirm **Edit area**. If areas overlap, choose the outline you want. Tap the yellow boundary label to select the perimeter directly. You can also use **Work areas → Edit** next to the area name.

- The dots match the color of the outline you are editing. Drag a dot to move it. Tap a dot and choose **Remove point** to delete that corner. New points go at the end of the current ring. Use **Next ring** if an imported polygon has holes.
- Tap **Switch area** to edit a different outline. If you moved or removed a point, FireLine asks before discarding the draft.
- Tap **Finish**, review the area, and tap **Save area**. Change the name or **Type** in the save panel. For example, change an orange area to **Completed** to turn it green and count it toward progress.
- To remove a saved outline entirely, open **Work areas**, tap **Delete** beside it, and confirm.

## Record progress, hazards, and markers

- **Mark completed** starts a green outline. Tap its corners and press **Finish** to save it directly. FireLine gives it a name, which you can change later using **Edit**. The outline must overlap the yellow work area. Only the portion inside the work area counts, and overlapping green areas count once.
- To add an orange or red outline, use **Work areas → In-progress area** or **Exclusion / hazard**. These overlays do not change the designated total.
- To place a marker, open **☰ → Map markers → Place marker**. Tap the map, tap **Continue**, and give the marker a label and type. Open it from the map or the marker list to edit, move, or delete it.

## Use GPS and record tracks

FireLine supplements officially established and physically marked cutting boundaries. Use the ground markings for cutting decisions. GPS distances and area measurements are estimates.

- **Locate me** turns on GPS and centers the map on your position. The blue circle is the reported accuracy radius. The coordinates are labeled **GPS** when a fix is available and **map center** when they refer to the map view.
- **Inside** and **Outside** describe your position relative to the mapped yellow boundary. **Side uncertain** means the accuracy circle reaches it. Low accuracy and stale fixes suspend boundary warnings. Keep FireLine open and allow precise location.
- **☰ → Boundary alerts** controls visual, sound, and vibration alerts where supported. The approach warning uses 20 m or the reported accuracy radius, whichever is larger. **☰ → Turn GPS off** stops manual GPS use when it is no longer needed.
- **Record GPS → Start recording** begins a track. Reopen **Record GPS** to pause, resume, stop, and save it. Use **Show**, **Hide**, or **Delete** beside saved tracks. Keep the screen unlocked. Locking the phone or switching apps may interrupt the track. An unfinished track reopens paused after an app restart.

## Save and manage offline maps

1. Open **☰ → Offline maps → Select map area**. Pan and zoom to frame the work area and access routes, then tap **Use map view**.
2. Choose a layer and detail and tap **Save offline map**. Repeat for each layer you need. Alternatively, **Save full region** saves the full bundled Kimberley extent for one layer.
3. Switch to the saved layer and check it in airplane mode. Dashed outlines show saved extents. **Offline map at map center** describes the center of the view, so pan along your route to check coverage.
4. In **Offline maps**, use **View** to zoom to a saved package or **Delete** to free space. For coverage beyond the bundled maps, use **Import raster ZIP**. Use a licensed Web Mercator XYZ archive with top-origin **z/x/y** PNG, JPEG, or WebP tiles and enter its required attribution. Packages may have gaps inside their outlines.

The app and guide are cached separately from the maps. Your own GPS can work in airplane mode. It may take longer to get a fix without network assistance. Sentinel-2 satellite imagery has 10 m source pixels. Increasing detail preserves more of the source, and zooming in cannot reveal features smaller than the source imagery.

## Share projects and back them up

- Use **☰ → Sharing and backups → Share project** to open the phone’s share sheet. You can also use **Download project** and share it from Files or Downloads. Recipients use **☰ → Projects → Import project**.
- The FireLine project file preserves area types, markers, GPS track samples, and track visibility. Use **Export KML** or **Export GeoJSON** for GIS. Copies on different phones are independent. Share the updated file when another crew member needs your edits.
- Use **Back up all** and save the file somewhere you can recover it. **Restore backup** replaces the current project list after confirmation. Offline maps are managed separately and must be saved or imported again on a new phone.

## See crew locations while online

1. Open **☰ → Crew locations → Create room → Invite crew → Copy invite**. Send the link to your crew. Anyone who holds the invite can view the room’s shared positions.
2. Crew members open the invite and tap **Join room**. To join from the Home Screen app alongside their saved project, they can paste the invite under **☰ → Crew locations** instead.
3. To share, enter a display name, choose a **circle, triangle, square, or diamond**, choose when sharing should stop, then tap **Start sharing** and allow precise location. The default is eight hours. Joining a room starts in viewing mode. Sharing your own position is a separate choice. FireLine remembers the room on this device and reopens in viewing mode. Tap **Start sharing** again if you want to send your location after reopening.
4. Keep FireLine open and connected. Purple symbols show recent crew positions. Gray symbols show last-known positions, which disappear when they are about 75 seconds old. Tap **Stop sharing** to keep viewing, or **Leave room** to forget its invite on this device. The same invite can be reused across shifts. Each phone stops sharing after its chosen duration. Tap **Start sharing** at the next shift to begin again.

The relay receives encrypted names and locations. Crew sharing does not create a saved GPS track. Use **Record GPS** separately if you want to keep your own route.

## Troubleshooting

- **Preview · map center not saved** or **No map coverage at map center.** Select the layer you saved or pan back to the saved area. Save the needed layers before leaving service.
- **GPS accuracy low** or **GPS stale.** Check precise-location permission, keep FireLine open, and wait for a fresh fix in an open area.
- **Finish shows an error.** Add at least three points, put them in order, and avoid crossing edges. A completed outline must overlap the yellow work area.
- **Crew relay disconnected.** Check that both phones have internet, are in the same room, and have FireLine open. To appear on another phone, start sharing and wait for an accurate GPS fix.
- **An expected project is missing.** Open FireLine from the same Home Screen icon or browser profile where you saved it. Restore a backup if the local data was cleared.
- **The guide or app looks out of date.** Reopen FireLine online and allow its offline files to update. Check the new controls before leaving coverage.

Open **☰ → Map data credits** for imagery and map-source attribution.

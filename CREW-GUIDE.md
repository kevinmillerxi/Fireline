# FireLine crew guide

[Open FireLine](https://kevinmillerxi.github.io/Fireline/) on your phone. No account is needed. Each phone saves its own projects and offline maps. Share a project file to give another crew member a copy.

## Before leaving service

1. **Install FireLine.** On iPhone, open the link in Safari and tap **Share → Add to Home Screen**. If **Open as Web App** appears, leave it on. On Android, open the link in Chrome and choose **⋮ → Install app** or **Add to Home screen**. Do the rest of setup from the home-screen icon.
2. **Open your work project.** Tap **☰ → Projects**, then **New project** or **Import project**. The Bootleg Mountain sample is fictional. Use it to practise, and select your real project before recording work.
3. **Save your map.** Tap the **Online** button or go to **☰ → Offline maps → Select map area**. Pan and zoom until your cut block and access routes are in view. Tap **Use map view**, choose Satellite, Topographic, or Street, select the detail, and tap **Save offline map**. Repeat for each layer you want offline. **Save full region** downloads the complete bundled Kimberley extent for one layer.
4. **Check it offline.** Confirm **Offline startup ready** in the Offline maps panel. Turn on airplane mode, close FireLine, and reopen it from the home-screen icon. Check that your saved layer and project open and that your work area is covered. Dashed outlines show saved map extents. **Offline map at map center** describes the center of the view, so pan along your intended route to check coverage.

## In the field

| Task | How to do it |
| --- | --- |
| See where you are | Tap **Locate me** and allow precise location. The blue dot is the estimated position, and the circle shows the estimated accuracy. The readout gives coordinates and, with an accurate recent fix, distance to the nearest designated boundary. |
| Check the boundary | **Inside** and **Outside** refer to the mapped work area. **Side uncertain** means the GPS accuracy circle reaches the boundary. If GPS is stale or accuracy is low, use the physical markings. |
| Draw a work area | Tap **Work areas → Create new → Plot on map**. Tap each corner in walking order, then **Finish → Save area**. Name it before saving. |
| Walk a perimeter | Use **Work areas → Create new → Walk perimeter → Start walking**. Start at a known corner and follow the physical markings with FireLine in the foreground and the screen unlocked. Tap **Finish** and check the outline before saving. |
| Import or edit a boundary | **Work areas → Show on map** brings the selected outline into view and shows completion for a designated boundary. **Work areas → Import file** adds polygons from a KML or GeoJSON file to your current project. Tap a colored area on the map and confirm **Edit area**, or use **Work areas → Edit**. Drag a colored point to move it, or tap a point to remove it. Use **Switch area** to edit a different outline. New points are appended to the current ring. |
| Log completed work | Tap **Mark completed**, outline the work, and tap **Finish**. FireLine saves the area and shows it in green. You can rename it under **Work areas → Edit**. Overlaps count once. Only the portion within the designated work area counts. Tap **Progress** on a phone to see the total, completed, and remaining area. Tap **×** to close the panel. |
| Mark a hazard or in-progress block | Use **Work areas → Exclusion / hazard** or **In-progress area**. These overlays do not change the designated area total. |
| Drop a marker | Tap **☰ → Map markers → Place marker**, tap the map, and choose **Continue**. Name the marker and select its type. Reopen it to edit its label or move it. |
| Record a GPS track | Tap **Record GPS → Start recording**. Reopen **Record GPS** to pause, resume, stop, save, or hide a track. Keep the screen unlocked, since locking the phone or switching apps may interrupt recording. |

The yellow outline is the designated work area. Green is completed work, orange is in progress, red marks an exclusion or hazard, and blue is GPS. **☰ → Boundary alerts** controls visual, sound, and vibration alerts where supported. **☰ → Turn GPS off** stops manual GPS use when it is no longer needed.

FireLine supplements officially established and physically marked cutting boundaries. Use the ground markings to make cutting decisions. GPS distances and calculated areas are estimates.

## Share your work and make backups

- **Share a project.** Open **☰ → Sharing and backups → Share project**. Choose an available device share option. You can also use **Download project** and share the file from Files or Downloads. The recipient opens FireLine and chooses **Projects → Import project**.
- **Choose the right format.** Use the FireLine project file for crew handoffs. It preserves tracks, GPS sample metadata, markers, and work-area types. Use KML or GeoJSON for GIS work.
- **Back up all projects.** Choose **Back up all** and keep the file somewhere you can recover it. **Restore backup** replaces the current project list after confirmation. Offline maps are managed separately and must be downloaded or imported again on a new phone.

## See crew locations while online

1. Open **☰ → Crew locations → Create room**, then use **Invite crew → Copy invite**. Send the private link only to your crew. Anyone holding it can join the room and view shared positions.
2. Other crew members open the link and tap **Join room**. To view the room from the installed app alongside your saved project, copy the invite link and paste it under **☰ → Crew locations**.
3. To share your own position, enter a display name, choose a map icon, tap **Start sharing**, and allow precise location. Other crew members appear as purple icons. A gray dot shows a last-known position. Positions disappear after about 75 seconds without a fresh update.
4. Keep FireLine open and connected. Tap **Stop sharing** or **Leave room** when finished. Invite links work without a FireLine account. Create a fresh room to use a new link.

The relay receives encrypted locations. FireLine does not store your crew location as a track. Use **Record GPS** separately if you need to save your own movements.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| **No map coverage at map center** | Switch to the layer you saved or pan back to the saved area. For areas beyond the Kimberley download, import a licensed Web Mercator XYZ raster ZIP under **Offline maps**. |
| **GPS accuracy low** or **GPS stale** | Confirm precise-location permission, keep FireLine open, and wait for a fresh fix in an open spot. An offline fix can take longer. |
| **Boundary edges must not cross** | Undo or move points until the outline follows the perimeter in order. The last point connects back to the first. |
| Your projects are missing | Open the same FireLine address from the same home-screen app or browser profile used to save them. If local storage was cleared, restore a backup. |

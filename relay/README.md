# Crew locations relay

FireLine remains a static HTTPS app. Crew rooms use the standalone Supabase project in Canada configured by `dist/crew-config.mjs`. Only the project URL and the publishable key belong in the public app.

`setup.sql` installs the narrowly scoped RPC, private table and expiration job. It was applied to the dedicated FireLine project. The anonymous API role has execute permission on the exchange RPC and no direct access to the private table. The relay stores one encrypted payload per participant. The RPC filters records after 75 seconds, and a minute-by-minute job deletes old records. The relay may retain ordinary provider request metadata.

A room uses a random 256-bit invite key. The room identifier is derived from the key. Browsers encrypt the display name and position with AES-GCM before sending the update, and decrypt only in the crew room. The fragment of the invite link stays client-side. Anyone with the invite key can view positions or join the room. Use a fresh room to rotate access.

GPS sharing starts after a separate user action and requires foreground internet and device location permission. A stopped or disconnected device does not publish new positions. With internet available, stopping asks the relay to remove that device's existing marker.

For a replacement relay, create a separate Supabase project, apply the SQL in the SQL editor, set the project RPC URL and publishable key, then bump the app shell version. Keep the team under the free provider limits.

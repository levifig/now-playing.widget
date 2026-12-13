// Long-running listener for player change notifications.
//
// Each osascript run that talks to a player registers a new WindowServer
// client, and WindowServer leaks about one Mach port per short-lived client.
// Polling with osascript every few seconds exhausted WindowServer's port space
// after about ten days. Instead, the widget caches each player's status in
// cache/<player>.status, and this listener deletes that file whenever the
// player announces a change, so the next poll queries the player once.
//
// It imports only Foundation, so it never connects to WindowServer itself.
// It exits when the widget stops polling (current_track.json goes stale), and
// get_track_metadata.sh starts it again when needed.
//
// Usage: osascript -l JavaScript listener.js <cache_dir>

ObjC.import("Foundation");

const NOTIFICATIONS = {
  "com.spotify.client.PlaybackStateChanged": "spotify",
  "com.apple.Music.playerInfo": "apple_music",
};
const IDLE_EXIT_SECONDS = 600;

function run(argv) {
  const cacheDir = argv[0];
  const fm = $.NSFileManager.defaultManager;

  ObjC.registerSubclass({
    name: "NowPlayingObserver",
    methods: {
      "playerChanged:": {
        types: ["void", ["id"]],
        implementation: function (notification) {
          const player = NOTIFICATIONS[notification.name.js];
          if (player) fm.removeItemAtPathError(`${cacheDir}/${player}.status`, null);
        },
      },
    },
  });

  const observer = $.NowPlayingObserver.alloc.init;
  const center = $.NSDistributedNotificationCenter.defaultCenter;
  for (const name of Object.keys(NOTIFICATIONS)) {
    center.addObserverSelectorNameObject(observer, "playerChanged:", name, $());
  }

  const trackFile = `${cacheDir}/current_track.json`;
  while (true) {
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(60));
    const attrs = fm.attributesOfItemAtPathError(trackFile, null);
    if (attrs.isNil() || -attrs.fileModificationDate.timeIntervalSinceNow > IDLE_EXIT_SECONDS) {
      return;
    }
  }
}

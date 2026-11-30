/**
 * Metrics the dashboard keeps syncing but does not show anywhere: not in Customize, the cards, the period table, the
 * Excel report, the Reports page or the account's metric availability list (decision #61). Playlist additions and
 * removals and card teasers were not useful to the channel owner.
 */
export const HIDDEN_METRICS: ReadonlySet<string> = new Set([
  "youtube.videos_added_to_playlists",
  "youtube.videos_removed_from_playlists",
  "youtube.card_teaser_impressions",
  "youtube.card_teaser_clicks",
]);

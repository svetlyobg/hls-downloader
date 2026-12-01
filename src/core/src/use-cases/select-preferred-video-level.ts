import { Level } from "../entities";

// Picks the highest quality that does not exceed the preferred height. When the
// source only offers larger ones, the closest of those is used instead.
export function selectPreferredVideoLevel(
  videoLevels: Level[] = [],
  preferredHeight?: number | null,
): Level | undefined {
  // Without a preference the caller's own ordering decides what "best" means.
  if (!preferredHeight) return videoLevels[0];
  const sized = videoLevels.filter((level) => level.height != null);
  const within = sized.filter((level) => level.height! <= preferredHeight);
  const candidates = within.length ? within : sized;
  const direction = within.length ? -1 : 1;
  return (
    [...candidates].sort(
      (a, b) =>
        direction * (a.height! - b.height!) ||
        (b.bitrate ?? 0) - (a.bitrate ?? 0),
    )[0] ?? videoLevels[0]
  );
}

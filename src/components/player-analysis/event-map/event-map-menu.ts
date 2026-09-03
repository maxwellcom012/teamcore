// Presentation-only catalogue for the Event Maps side menu.
//
// Each menu entry is just a named pointer at an existing (map, filter) pair in
// EVENT_MAPS — no new selection logic, no new statistics. Grouping mirrors how
// coaches read a match: passing, attacking, defending, duels, ball security.

export interface EventMenuItem {
  /** Stable id = `${mapId}:${filterId}`. */
  id: string;
  label: string;
  mapId: string;
  filterId: string;
}

export interface EventMenuGroup {
  key: string;
  label: string;
  items: EventMenuItem[];
}

const item = (label: string, mapId: string, filterId: string): EventMenuItem => ({
  id: `${mapId}:${filterId}`,
  label,
  mapId,
  filterId,
});

export const EVENT_MENU: EventMenuGroup[] = [
  {
    key: "passing",
    label: "Passing",
    items: [
      item("All Passes", "passing", "all"),
      item("Successful Passes", "passing", "successful"),
      item("Unsuccessful Passes", "passing", "unsuccessful"),
      item("Progressive Passes", "passing", "progressive"),
      item("Forward Passes", "passing", "forward"),
      item("Final Third Passes", "passing", "final_third"),
      item("Key Passes", "passing", "key"),
      item("Through Balls", "passing", "through"),
      item("Crosses", "passing", "cross"),
      item("Long Balls", "passing", "long"),
    ],
  },
  {
    key: "attacking",
    label: "Attacking",
    items: [
      item("Shots", "shots", "all"),
      item("Goals", "shots", "goals"),
      item("Assists", "attacking", "assists"),
      item("Dribbles", "attacking", "dribbles"),
      item("Successful Dribbles", "attacking", "dribbles_ok"),
      item("Box Touches", "attacking", "box_touches"),
      item("Final Third Entries", "attacking", "final_third_entries"),
    ],
  },
  {
    key: "defensive",
    label: "Defensive",
    items: [
      item("Tackles", "defensive", "tackles"),
      item("Successful Tackles", "defensive", "tackles_ok"),
      item("Interceptions", "defensive", "interceptions"),
      item("Clearances", "defensive", "clearances"),
      item("Blocks", "defensive", "blocks"),
      item("Possession Won", "defensive", "possession_won"),
    ],
  },
  {
    key: "duels",
    label: "Duels",
    items: [
      item("Duels", "duels", "all"),
      item("Aerial Duels", "duels", "aerial"),
      item("Ground Duels", "duels", "ground"),
    ],
  },
  {
    key: "security",
    label: "Ball Security",
    items: [
      item("Turnovers Won", "security", "won"),
      item("Turnovers Lost", "security", "lost"),
    ],
  },
];

/** The group that owns a (map, filter) pair, used to keep the menu in sync. */
export function menuGroupFor(mapId: string, filterId: string): EventMenuGroup | undefined {
  return EVENT_MENU.find((g) => g.items.some((i) => i.mapId === mapId && i.filterId === filterId));
}

export const DEFAULT_MENU_ITEM = EVENT_MENU[0]!.items[0]!;

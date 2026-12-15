/** The final landing's blocks 1–6, in order: their anchors and the legend
 *  under the intro's window. The numbers match the markers on the window.
 *  Titles and hints are in i18n (blocks.<id>), see useFinalIdeas(). */
export const finalIdeas = [
  { n: 1, id: "views" },
  { n: 2, id: "files" },
  { n: 3, id: "ai" },
  { n: 4, id: "sync" },
  { n: 5, id: "share" },
  { n: 6, id: "screens" },
] as const;

/** Every block for the pinned menu: 1–6, then 7 and 8, which have no place
 *  in the window and so no marker on it, then the demo (Demo.vue), which
 *  is not a numbered block: Play on its marker */
export const finalBlocks = [
  ...finalIdeas,
  { n: 7, id: "yours" },
  { n: 8, id: "code" },
  { n: 9, id: "demo", icon: "i-tabler-player-play-filled" },
] as const;

export type FinalIdea = (typeof finalIdeas)[number];

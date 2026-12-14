/** The one folder the final landing shows: ~/Pictures/Harbor moodboard, its
 *  place in the home folder and its nine views. Names, icons and colours are
 *  the app's own (apps/client: FOLDER_VIEWS in domain/Widget.ts,
 *  FOLDER_VIEW_META in store/explorer/folder_header.ts, the labels in
 *  i18n/en.ts, STANDARD_FOLDERS in store/explorer/folder_cover.ts).
 *  The words are in the landing's i18n: a view's label and caption under
 *  views.<id>, the person's own folders and files under folder. The home
 *  folder's standard folders keep their names on disk, as the app shows
 *  them. */
import type { Messages } from "~/i18n/en";

export type ViewId = "list" | "grid" | "board" | "canvas" | "3d" | "stack" | "masonry" | "dashboard" | "slides";

export interface ViewMeta {
  id: ViewId;
  icon: string;
  /** null: monochrome, as List is in the app */
  color: string | null;
}

/** The app's view menu, in its order */
export const FOLDER_VIEWS: ViewMeta[] = [
  { id: "list", icon: "i-tabler-list", color: null },
  { id: "grid", icon: "i-tabler-layout-grid", color: "#D4537E" },
  { id: "board", icon: "i-tabler-template", color: "#534AB7" },
  { id: "canvas", icon: "i-tabler-artboard", color: "#1D9E75" },
  { id: "3d", icon: "i-tabler-3d-cube-sphere", color: "#0F96A8" },
  { id: "stack", icon: "i-tabler-layout-rows", color: "#BA7517" },
  { id: "masonry", icon: "i-tabler-layout-cards", color: "#D85A30" },
  { id: "dashboard", icon: "i-tabler-layout-dashboard", color: "#3B6FB6" },
  { id: "slides", icon: "i-tabler-presentation", color: "#639922" },
];

export const viewMeta = (id: ViewId) => FOLDER_VIEWS.find(v => v.id === id)!;

export interface FolderItem {
  name: string;
  kind: "folder" | "image" | "text";
  size: string;
  src?: string;
}

/** What the folder holds, in name order as List shows it */
export function folderItems(m: Messages): FolderItem[] {
  const items: FolderItem[] = [
    { name: m.folder.references, kind: "folder", size: "—" },
    { name: "jellyfish.jpg", kind: "image", size: "51.4 KB", src: "/landing-alt2/jellyfish.jpg" },
    { name: "lemon-tea.jpg", kind: "image", size: "41.5 KB", src: "/landing-alt2/lemon-tea.jpg" },
    { name: m.folder.moodFile, kind: "text", size: "52 B" },
    { name: "pink-blossom.jpg", kind: "image", size: "86.2 KB", src: "/landing-alt2/pink-blossom.jpg" },
    { name: "raspberries.jpg", kind: "image", size: "62.9 KB", src: "/landing-alt2/raspberries.jpg" },
    { name: "sea-horizon.jpg", kind: "image", size: "126.4 KB", src: "/landing-alt2/sea-horizon.jpg" },
    { name: m.folder.titleFile, kind: "text", size: "71 B" },
  ];
  // The folder first, then by name in the language's order, as List sorts
  return [items[0]!, ...items.slice(1).sort((a, b) => a.name.localeCompare(b.name))];
}

export interface TreeRow {
  name: string;
  icon?: string;
  color?: string;
  depth?: number;
  open?: boolean;
  selected?: boolean;
}

/** The sidebar: a typical home folder; the open folder shows its view's icon */
export function homeTree(m: Messages, view: ViewId = "board"): TreeRow[] {
  const v = viewMeta(view);
  return [
    { name: "Applications", icon: "i-tabler-apps", open: false },
    { name: "Desktop", icon: "i-tabler-device-desktop", open: false },
    { name: "Documents", icon: "i-tabler-file-text", open: false },
    { name: "Downloads", icon: "i-tabler-download", open: false },
    { name: "Library", icon: "i-tabler-building-warehouse", open: false },
    { name: "Movies", icon: "i-tabler-movie", open: false },
    { name: "Music", icon: "i-tabler-music", open: false },
    { name: "Pictures", icon: "i-tabler-photo", open: true },
    // List is the plain folder in the tree, as in the app
    { name: m.folder.name, icon: view === "list" ? "i-tabler-folder-open" : v.icon, color: v.color ?? undefined, depth: 1, open: true, selected: true },
    { name: m.folder.references, icon: "i-tabler-layout-grid", color: "#d4537e", depth: 2 },
    { name: m.folder.projects, open: false },
    { name: "Public", icon: "i-tabler-users", open: false },
  ];
}

export function homeBookmarks(m: Messages, view: ViewId = "board"): TreeRow[] {
  const v = viewMeta(view);
  return [
    { name: m.folder.name, icon: view === "list" ? "i-tabler-folder" : v.icon, color: v.color ?? undefined, selected: true },
    { name: m.folder.projects },
    { name: "Downloads", icon: "i-tabler-download" },
  ];
}

/** The cloud source's tree: the person's cloud folders */
export function cloudTree(m: Messages, selected = true): TreeRow[] {
  return [
    { name: m.folder.familyTrip, icon: "i-tabler-template", color: "#534ab7", open: false },
    { name: m.folder.name, icon: "i-tabler-template", color: "#534ab7", open: false, selected },
    { name: m.folder.recipes, icon: "i-tabler-layout-cards", color: "#d85a30", open: false },
    { name: m.folder.lisbon, icon: "i-tabler-artboard", color: "#1d9e75", open: false },
  ];
}

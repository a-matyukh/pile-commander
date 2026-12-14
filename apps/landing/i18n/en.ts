/**
 * The landing's words in English, the default language. ru.ts has the same
 * keys (its type is this object's), so a missing translation fails the
 * typecheck. Words of the app's own UI drawn on the page (menus, dialogs,
 * panels) are the app's strings (apps/client/src/i18n/en.ts).
 * {name} marks a value filled in with fmt().
 */
export const en = {
  meta: {
    title: "Pile Commander. File manager. Creative space.",
    description:
      "A file manager for your home folder and the cloud, where files and folders are not boring.",
    siteDescription:
      "A visual workspace for files, notes, and ideas. Keep them on your computer, or share a live link.",
  },

  /** The tagline: "Pile Commander." stays as it is in every language */
  tagline: {
    fileManager: "File manager.",
    creative: "Creative space.",
  },

  header: {
    primary: "Primary",
    pricing: "Pricing",
    github: "Pile Commander on GitHub: a-matyukh/pile-commander",
    tryBrowser: "Try in the browser",
  },

  download: {
    forOs: "Download for {os}",
    desktopApp: "Download desktop app",
  },

  footer: {
    label: "Footer",
    pricing: "Pricing",
    terms: "Terms",
    privacy: "Privacy",
    support: "Support",
    download: "Download desktop app",
    webApp: "Open web app",
  },

  /** The tour controls every block shares */
  tour: {
    play: "Play",
    pause: "Pause",
    pickOne: "Pick one to see it",
    pickView: "Pick a view in the menu to try it",
  },

  /** The blocks in the pinned menu and the legend under the intro's window */
  blocks: {
    navLabel: "What Pile Commander does",
    views: { title: "Nine views", hint: "One folder, nine ways to see it" },
    files: { title: "Files and folders come alive", hint: "Notes, previews, covers, the pen" },
    ai: { title: "AI", hint: "Summarize, rename, sort, ideas" },
    sync: { title: "Sync & cloud", hint: "Sync any folder, or keep it only in the cloud" },
    share: { title: "Share", hint: "A file, a person, a link, the Hub" },
    screens: { title: "Any screen", hint: "Desktop, tablet, phone, browser" },
    yours: { title: "Your files stay yours", hint: "On your disk and in the cloud" },
    code: { title: "Source available", hint: "The code, open to read" },
    demo: { title: "Play with the demo", hint: "19 use cases in your browser" },
  },

  /** The one folder every window shows, and the person's other folders */
  folder: {
    name: "Harbor moodboard",
    projects: "Projects",
    references: "References",
    title: "Coastal summer",
    subtitle: "Brand refresh · sun, salty air, fresh fruit",
    subtitleShort: "Sun, salty air, fresh fruit",
    mood: "Warm light, salty air. One object on the table.",
    moodFile: "Mood.md",
    titleFile: "Title.md",
    palette: "Palette",
    inspiration: "Inspiration",
    inspirationNote: "Fresh fruit, morning light",
    edgeLabel: "colours",
    familyTrip: "Family trip",
    recipes: "Recipes",
    lisbon: "Trip to Lisbon",
    lemonStudio: "Lemon studio",
    windowLabel:
      "The Pile Commander window: the folder ~/Pictures/Harbor moodboard laid out as a board, with photos, a note and a folder.",
  },

  /** Words of the app's window itself */
  app: {
    name: "Name",
    size: "Size",
    settings: "Settings",
    cloud: "Cloud",
    hub: "Hub",
    newFolder: "New folder",
  },

  views: {
    title: "Nine views",
    lede1: "One folder, nine ways to see it.",
    lede2: "Each folder keeps its own view, and switching never moves a file.",
    menuTitle: "Folder view",
    list: { label: "List", caption: "Rows with names and sizes, like any file manager." },
    grid: { label: "Gallery", caption: "Tiles with previews, like any file manager, in the size you like." },
    board: { label: "Board", caption: "Place anything anywhere: resize, leave space, layer things over each other." },
    canvas: { label: "Canvas", caption: "An endless canvas: zoom out, connect things, draw over them with the pen." },
    "3d": { label: "3D", caption: "The board in space: the same places, plus height. Orbit around it." },
    stack: { label: "Stack", caption: "One column you reorder by dragging. Notes and pictures open in full." },
    masonry: { label: "Masonry", caption: "Columns of cards: each next one goes to the shortest column." },
    dashboard: { label: "Dashboard", caption: "A twelve-column grid: cards snap to it and resize." },
    slides: { label: "Slides", caption: "One thing at a time, full size. The folder remembers where you stopped." },
  },

  files: {
    title: "Files and folders come alive",
    lede: "Your own files and folders, on your disk or in the cloud, shown as what they are and not as icons.",
    stepsLabel: "What files can do",
    steps: {
      notes: { label: "Notes", caption: "A note or a text block is just the preview of a .md or .txt file: write right in it on the canvas." },
      previews: { label: "Previews", caption: "Photos, videos, sound and 3D models show what they are, and play right in the folder." },
      covers: { label: "Covers", caption: "Give a folder or a file a colour or a picture, and it becomes its card." },
      folder: { label: "Folder preview", caption: "A folder can open in place: its things in a frame, right among yours." },
      shapes: { label: "Shapes", caption: "Add a shape from +: it is an SVG file, and any editor opens it." },
      layers: { label: "Layers", caption: "Every thing here is a plain file or folder, shapes too. Drag one above another to change the order." },
      connections: { label: "Connections", caption: "Connect two things with a line and a label, as on a mind map." },
      pen: { label: "Pen", caption: "Draw over anything on a canvas: circle a detail, point at it, write a word." },
    },
    /** The + menu (AddMenu.vue) and its shapes */
    add: {
      folder: "Folder",
      textFile: "Text file",
      markdownFile: "Markdown file",
      note: "Note",
      text: "Text",
      shape: "Shape",
      import: "Import files…",
      rect: "Rectangle",
      circle: "Circle",
      triangle: "Triangle",
      diamond: "Diamond",
      line: "Line",
      arrow: "Arrow",
    },
    layersTitle: "Layers",
    layersUndock: "Show as a menu",
    /** The shapes' file names in the layers */
    circleFile: "Circle.svg",
    triangleFile: "Triangle.svg",
    diamondFile: "Diamond.svg",
    arrowFile: "Arrow.svg",
  },

  ai: {
    title: "AI",
    lede1: "Four actions in every folder, on your own model or your agent.",
    lede2: "You see the result first, and nothing changes until you confirm.",
    stepsLabel: "What AI does in a folder",
    steps: {
      summarize: { label: "Summarize this folder", caption: "What the folder holds, in a few lines. Keep it as a note next to it, or discard it." },
      rename: { label: "Rename files by content", caption: "Names from what is inside: photos by what they show, notes by what they say. Uncheck what to keep." },
      sort: { label: "Sort into folders", caption: "A plan of folders with checkboxes. Nothing moves until you click Sort." },
      ideas: { label: "Generate ideas", caption: "New ideas as cards right on the board. The ones you add become ordinary notes." },
      model: { label: "Your model", caption: "Any OpenAI-compatible provider with your key, or Ollama and LM Studio on your computer, which sends nothing out." },
      agent: { label: "Your agent", caption: "Claude or Cursor works on your folders through the app's MCP server, and each plan opens in the app for your OK. Desktop app, macOS and Linux." },
    },
    /** Settings → AI (AiSettingsSection.vue) */
    settings: {
      section: "AI",
      provider: "Provider",
      address: "Address",
      key: "API key",
      optional: "Optional",
      connection: "Connection",
      test: "Test connection",
      ok: "Connected: 4 models available",
      model: "Model",
      providers: "Or OpenAI, OpenRouter, DeepSeek, Fireworks, LM Studio, any OpenAI-compatible server.",
    },
    /** Generate ideas: the cards (IdeaGhosts.vue) and the bar under them */
    ideas: [
      { title: "Salt and citrus", text: "Lemon slices on a wet stone, sea light." },
      { title: "Blue hour", text: "The horizon after sunset, one warm note." },
      { title: "Fruit market", text: "Raspberries in paper cones, hands only." },
    ],
    ideasPrompt: "Shots for the coastal campaign",
    more: "More",
    cancel: "Cancel",
    add2: "Add 2",
    /** The agent's terminal beside the app */
    agentPrompt: "Sort my Harbor moodboard folder into folders",
    agentSaid: "I've proposed three folders. The plan is open in Pile Commander for you to check.",
    /** The dialogs (AiDialog.vue), in the app's words */
    dialog: {
      thisComputer: "This computer",
      summaryTitle: "Summarize “{name}”",
      items8: "8 items · gemma3",
      items5: "5 items · gemma3",
      summaryLead: "{title}, a moodboard for a brand refresh.",
      summaryPoints: [
        "Sea and sky: a horizon at dawn, pink blossom, an orange jellyfish.",
        "Fresh fruit: lemon tea and raspberries.",
        "The note asks for warm light and one object on the table.",
      ],
      summaryFooter: "Adds a note next to what you summarized.",
      discard: "Discard",
      addNote: "Add note",
      renameTitle: "Rename files by content",
      renameHint: "Uncheck what to keep. Nothing is renamed until you confirm.",
      renames: [
        "Sea horizon at dawn.jpg",
        "Lemon tea in hand.jpg",
        "Raspberries in a bowl.jpg",
        "Orange jellyfish.jpg",
        "Warm light mood.md",
      ],
      toRename: "4 to rename",
      rename4: "Rename 4",
      sortTitle: "Sort “{name}” into folders",
      agentReason: "Photos apart from the fruit, and the note with the references.",
      sortHint: "Uncheck what stays where it is. Nothing moves until you click Sort.",
      photos: "Photos",
      fruit: "Fruit",
      tagNew: "new",
      tagExists: "exists",
      toMove: "5 to move",
      sort5: "Sort 5",
    },
  },

  sync: {
    title: "Sync & cloud",
    lede1: "Any folder on your computer can have a copy in the cloud, kept in sync both ways.",
    lede2: "Desktop app, with a free account.",
    stepsLabel: "Sync and cloud folders",
    steps: {
      sync: { label: "Sync with the cloud", caption: "Press Sync on any folder on your computer, and it gets a copy in the cloud." },
      synced: { label: "Synced", caption: "Files, names, layout and drawings go both ways between the folder and its copy while the app is open." },
      both: { label: "Both ways", caption: "Change either side, and the other follows. If both change one file, you keep both versions." },
      copy: { label: "Cloud copy", caption: "Open the copy on another computer or in a browser: the same folder, board and all." },
      cloud: { label: "Cloud folders", caption: "Or keep folders only in the cloud. Free: 100 MB, files up to 25 MB." },
    },
    onComputer: "On this computer",
    inCloud: "In the cloud",
    newMark: "New",
    /** The sync menu (SyncMenu.vue) */
    menu: {
      localOnly: "Only on this computer",
      copyToCloud: "Copy to cloud",
      syncWithCloud: "Sync with the cloud",
      synced: "Synced",
      lastSynced: "Last synced just now",
      bothWays: "Changes go both ways between this folder and its copy while the app is open.",
      syncNow: "Sync now",
      openCloudCopy: "Open cloud copy",
      stop: "Stop syncing",
    },
  },

  share: {
    title: "Share",
    lede: "Send a folder as a file, share it with people, give it a public link, or publish it on the Hub.",
    stepsLabel: "Ways to share a folder",
    steps: {
      export: { label: "Export…", caption: "Pack a folder into one .pile file and pass it to anyone: a zip of the folder with its layout, so the arrangement survives email, USB sticks and disks that drop it, and opens in Pile Commander anywhere." },
      people: { label: "Share with…", caption: "Invite people to the folder's cloud copy as editors or viewers, and work in it together in real time." },
      link: { label: "Make a public folder", caption: "Anyone with the link sees the live folder. You and editors keep changing it." },
      publish: { label: "Publish on the Hub", caption: "List the folder in the Hub, the public gallery, as a card with a cover, tags and a description." },
      hub: { label: "The Hub", caption: "See what others publish, open any folder, and copy the ones you like into your own account." },
    },
    /** The panels (ExportPanel.vue, PeoplePanel.vue, LinkPanel.vue, HubPanel.vue) */
    panel: {
      export: "Export",
      done: "Done",
      saved: "Saved: {name}.pile",
      showInFinder: "Show in Finder",
      editor: "Editor",
      viewer: "Viewer",
      invite: "Invite",
      people: "People",
      invited: "Invited, waiting",
      resend: "Send again",
      copyLink: "Copy link",
      open: "Open",
      allowForks: "Allow forks and .pile downloads",
      forksHint: "Visitors can copy this folder into their own account or download it as a .pile",
      closeLink: "Close the link",
      hubLead: "The card will appear in the Hub gallery. This is how it will look:",
      publish: "Publish on the Hub",
      quota: "Free: 1 of 3 listings",
    },
    /** The Hub's gallery */
    cards: {
      tea: "Tea ceremony notes",
      berries: "Berry season",
      deepSea: "Deep sea",
      kyoto: "Spring in Kyoto",
    },
    tags: {
      moodboard: "moodboard",
      summer: "summer",
      recipes: "recipes",
      photo: "photo",
      food: "food",
      research: "research",
      travel: "travel",
    },
  },

  screens: {
    title: "Any screen",
    lede: "The same folder on a computer, a tablet or a phone, in the app or just in a browser.",
    stepsLabel: "Screens",
    steps: {
      desktop: { label: "Desktop app", caption: "macOS, Windows and Linux. Folders on your disk and sync live here." },
      browser: { label: "In the browser", caption: "Nothing to install. The browser cannot open your disk, so its folders live in its own storage (IndexedDB), and your cloud folders are one click away." },
      tablet: { label: "Tablet", caption: "On a tablet the sidebar stays beside the folder, and everything works by touch. Add it to the home screen, and it opens like an app — no store needed." },
      phone: { label: "Phone", caption: "On a phone the sidebar slides in from the edge, menus fit the screen, and you pinch to zoom a canvas. It installs from the browser to the home screen, too." },
      together: { label: "All at once", caption: "A cloud folder is live: add a note on the phone, and it shows up on every other screen at once." },
    },
    note: { title: "Sunset at 19:40", text: "Shoot from the pier", file: "Note.md" },
  },

  yours: {
    title: "Your files stay yours",
    lede1: "On your disk, files stay ordinary files, with the app or without it.",
    lede2: "In the cloud, they stay private.",
    stepsLabel: "Where your files live",
    steps: {
      files: { label: "Plain files", caption: "On your computer the app opens real folders. A note is a .md file, a picture is a picture." },
      deleted: { label: "Delete the app", caption: "Delete Pile Commander, and every file stays where it was. Nothing to export, nothing locked in." },
      back: { label: "Install it again", caption: "Views and places live in the files' own attributes and a small hidden .pile folder, so every board comes back as it was." },
      cloud: { label: "In the cloud", caption: "Cloud copies sit in a private Backblaze B2 bucket, encrypted at rest, and open through short-lived signed links." },
    },
    appDeleted: "Pile Commander: deleted",
    appCloud: "Pile Commander, the cloud copy",
    backMark: "Every card where you left it",
    vaultLabel: "Where the cloud copy lives",
    anyFileManager: "Any file manager",
    kind: "Kind",
    kinds: { folder: "Folder", image: "JPEG image", text: "Markdown" },
    hiddenFolder: "Hidden folder",
    nothingChanged: "Nothing changed",
    sameFiles: "The same files the app shows",
    vault: [
      "A private bucket, encrypted at rest with AES-256",
      "The app opens files through short-lived signed links",
      "Visitors to a public folder see thumbnails, not your originals",
      "Files that stay on your computer never go there",
      "Bookmarks, settings and AI keys stay on your device",
    ],
    vaultLink: "How Backblaze encrypts files at rest",
  },

  code: {
    title: "Source available",
    lede: "The code is open to read: see how Pile Commander works and what it does with your files, all in one public repository.",
    public: "Public",
    view: "View the code on GitHub",
    folders: {
      client: "The app: the web app and, with Tauri, the desktop one",
      backend: "The server: accounts, uploads, thumbnails",
      landing: "This page",
      mcp: "Lets an AI agent work with your folders through the app",
      fileManager: "Folders and files, the database schema and its rules",
      xattrs: "Reads and writes the files' own attributes",
    },
  },

  demo: {
    title: "Play with the demo",
    lede: "It opens right in your browser: nothing to install, no account. Move, draw, rename, delete — nothing is saved, so play as much as you like.",
    inDemo: "{name} in the demo",
    /** After the number of use cases (19) */
    useCases: "use cases",
    casesText: "From a moodboard and a trip planner to a wedding, a screenplay and a system design. Each one is an ordinary folder, set up the way people really work.",
    casesLabel: "The use cases",
    /** The .pile of the use cases */
    casesFile: "Use cases",
    openCases: "Open the use cases",
    features: "Features",
    featuresAlt: "Media files preview in the demo: a picture, a 3D duck and a gem, audio and video",
    featuresText: "A tour of every view, file type and canvas tool: notes, media, shapes and arrows, layers, covers and backgrounds, one folder each.",
    openFeatures: "Open the features",
    keep: "Want to keep one? Download it as a {pile} and open it in the desktop app:",
    /** The use cases by their folder names in piles/Use cases */
    cases: {
      "Moodboard": "Moodboard",
      "Trip planner": "Trip planner",
      "Roadmap": "Roadmap",
      "Study": "Study",
      "Kanban": "Kanban",
      "Recipes": "Recipes",
      "Portfolio": "Portfolio",
      "Wedding": "Wedding",
      "Renovation": "Renovation",
      "Family trip": "Family trip",
      "Habit tracker": "Habit tracker",
      "Brainstorm": "Brainstorm",
      "Startup launch": "Startup launch",
      "System design": "System design",
      "UX prototype": "UX prototype",
      "Interactive article": "Interactive article",
      "Animation storyboard": "Animation storyboard",
      "Screenplay": "Screenplay",
      "Poems": "Poems",
    },
  },

  finale: {
    shapes: "The app icon's shapes coming together",
  },
};

export type Messages = typeof en;

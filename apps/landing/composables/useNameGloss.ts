/**
 * The translator's card for the name in the header: shared by the name
 * (NameGloss.vue, in the h1) and the card (NameGlossCard.vue, a cell of the
 * header's grid above the tagline). Open when the page opens, until the ×
 * closes it; the browser remembers that, and from then on the card shows
 * while the pointer or the focus is on the name.
 */
const KEY = "pc-name-gloss-closed";

export function useNameGloss() {
  const t = useT();
  const gloss = computed(() => t.value.nameGloss);
  /** Open on its own until the × closes it; read from storage after mount */
  const pinned = useState("name-gloss-pinned", () => false);
  /** The pointer or the focus is on the name or the card */
  const hover = useState("name-gloss-hover", () => false);
  /** Closed by the ×: the pointer still there does not reopen it until it leaves */
  const suppressed = useState("name-gloss-suppressed", () => false);
  const open = computed(() => !!gloss.value.translation && (pinned.value || (hover.value && !suppressed.value)));

  function restore() {
    if (!gloss.value.translation) return;
    try {
      pinned.value = localStorage.getItem(KEY) !== "1";
    } catch {
      pinned.value = true;
    }
  }

  function close() {
    pinned.value = false;
    suppressed.value = true;
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  }

  function enter() {
    hover.value = true;
  }

  function leave() {
    hover.value = false;
    suppressed.value = false;
  }

  return { gloss, open, restore, close, enter, leave, pinned, suppressed };
}

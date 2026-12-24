<!-- Not sticky: the page gives the whole screen to the content. One row on
     a wide screen: the app's icon on the desktop (as far from the OS bar as
     from the page's edge), the tagline beside it, the ways in (the demo,
     the web app and the download). Narrower, the tagline takes a row of its own. A phone cannot run the desktop
     app, so there the demo comes first and the download leaves. -->
<script setup lang="ts">
/** The landing's own header: the tagline is the page's h1. On the other
 *  pages it is a line, and the page's title is the h1 */
const props = defineProps<{ main?: boolean }>();
const { clientUrl, demoUrl } = useAppLinks();
const { os, downloadLabel } = useDownloadCta({ localized: true });
const t = useT();

const githubUrl = "https://github.com/a-matyukh/pile-commander";
const external = { target: "_blank", rel: "noopener noreferrer" };
</script>

<template>
  <header class="bar">
    <div class="lf-wrap bar-in">
      <!-- The logo is the app's icon on the desktop; the tagline names it -->
      <NuxtLink to="/" class="brand" :class="{ named: !props.main }" aria-label="Pile Commander">
        <img src="/app-icon.png" alt="" width="64" height="64" class="brand-icon">
        <!-- The footer's pages: the name alone beside the icon -->
        <span v-if="!props.main" class="bname" aria-hidden="true">Pile Commander</span>
      </NuxtLink>

      <!-- The landing: the name and what it is, in one rhythm -->
      <h1 v-if="props.main" class="lf-h1 tag"><span class="pc"><FinalNameGloss>Pile Commander.</FinalNameGloss></span> {{ t.tagline.fileManager }} <span class="em">{{ t.tagline.creative }}</span></h1>
      <!-- Not in English: what the name means, above the tagline -->
      <FinalNameGlossCard v-if="props.main" class="gloss" />

      <nav class="nav" :aria-label="t.header.primary">
        <NuxtLink to="/pricing" class="lf-btn lf-btn-sm lf-btn-outline">{{ t.header.pricing }}</NuxtLink>
        <a :href="githubUrl" v-bind="external" class="lf-btn lf-btn-sm lf-btn-outline repo" :aria-label="t.header.github" :title="t.header.github">
          <UIcon name="i-tabler-brand-github" class="size-[1.25em]" />
        </a>
        <!-- The demo is a sandbox, the web app keeps your files: two ways in -->
        <a :href="demoUrl" v-bind="external" :class="os === 'mobile' ? 'lf-btn-primary' : 'lf-btn-secondary'" class="lf-btn lf-btn-sm play">
          <span>{{ t.header.tryDemo }}</span>
          <span class="play-note">{{ t.header.demoNote }}</span>
        </a>
        <a :href="clientUrl" v-bind="external" class="lf-btn lf-btn-sm lf-btn-secondary">{{ t.footer.webApp }}</a>
        <NuxtLink v-if="os !== 'mobile'" to="/download" class="lf-btn lf-btn-sm lf-btn-primary">
          <UIcon name="i-lucide-download" class="size-[1.1em]" />
          {{ downloadLabel }}
        </NuxtLink>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.bar-in {
  display: grid;
  position: relative;
  grid-template-areas:
    "brand nav"
    "gloss gloss"
    "tag tag";
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 0 1rem;
  /* The icon's top is a gutter under the OS bar */
  padding-top: var(--lf-gutter);
}

.brand {
  grid-area: brand;
  justify-self: start;
  display: block;
  border-radius: 22.5%;
}

/* The footer's pages: the icon and the name, a link home */
.brand.named {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  border-radius: 0;
  color: var(--lf-accent);
  text-decoration: none;
}

.bname {
  font-size: clamp(1.25rem, 2vw, 1.625rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  white-space: nowrap;
}

/* A phone: the buttons need the row, the icon names the app */
@media (max-width: 520px) {
  .bname {
    display: none;
  }
}

/* Rounded like an app icon on the desktop */
.brand-icon {
  display: block;
  width: 3.5rem;
  height: 3.5rem;
  border-radius: 22.5%;
  filter: drop-shadow(0 2px 4px rgb(0 0 0 / 0.18));
}

/* Buttons: their middle on the icon's. A window too narrow for them all
   wraps them under each other rather than sliding them under the icon */
.nav {
  grid-area: nav;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 0.5rem 0.625rem;
  margin-top: 0.625rem;
}

.tag {
  /* The box of the name's translator card (NameGloss.vue) */
  position: relative;
  grid-area: tag;
  margin-top: 1rem;
  font-size: clamp(2rem, 7vw, 2.75rem);
  text-align: center;
}

.em {
  color: var(--lf-accent);
}

/* The name's translator card (NameGlossCard.vue). Narrow: a row of its own
   above the tagline, there only while it is open */
.gloss {
  grid-area: gloss;
  justify-self: center;
  position: relative;
  margin-top: 1rem;
  --gloss-arrow: calc(50% - 5px);
}

.gloss:not(.open) {
  display: none;
}

/* Wide: one line in the strip between the OS bar and the tagline, its
   arrow on the name; the header keeps its height */
@media (min-width: 1240px) {
  .gloss,
  .gloss:not(.open) {
    position: absolute;
    bottom: calc(100% + 6px);
    left: 0;
    display: inline-flex;
    flex-wrap: nowrap;
    max-width: none;
    margin-top: 0;
    white-space: nowrap;
    grid-area: tag;
    --gloss-arrow: 6.2rem;
  }
}

/* The name in the page's blue, as «Creative space.» */
.pc {
  color: var(--lf-accent);
}

/* Wide: one row, the tagline right beside the icon. Narrower than this the
   tagline and Pricing do not both fit on one row, and Pricing stays */
@media (min-width: 1240px) {
  .bar-in {
    height: calc(var(--lf-header-h) - var(--lf-os-h));
    box-sizing: border-box;
    grid-template-areas: "brand tag nav";
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 0 1.25rem;
  }

  .tag {
    margin-top: calc(1.75rem - var(--lf-tag-size) * 0.51);
    font-size: var(--lf-tag-size);
    text-align: left;
    white-space: nowrap;
  }
}

/* The demo: what it is, and under it that nothing is saved */
.play {
  flex-direction: column;
  gap: 0;
  line-height: 1.15;
}

.play-note {
  font-size: 0.6875rem;
  font-weight: 500;
  opacity: 0.75;
}

/* The repository: a round icon button */
.repo {
  width: 2.25rem;
  padding: 0;
}

/* Just wide enough for one row: tighter buttons leave the tagline its room */
@media (min-width: 1240px) and (max-width: 1365px) {
  .nav {
    column-gap: 0.375rem;
  }

  .nav .lf-btn:not(.repo) {
    padding: 0 0.625rem;
  }
}

/* A phone: two rows of buttons, not three */
@media (max-width: 520px) {
  .nav {
    column-gap: 0.5rem;
  }

  .nav .lf-btn:not(.repo) {
    padding: 0 0.8125rem;
  }
}

/* Other languages: the tagline is longer than the English one, so beside
   the icon it takes two lines, the name and "File manager." over "Creative
   space." in that language, as tall as the icon: the same row as the
   English one */
@media (min-width: 1240px) {
  .tag:not(:lang(en)) {
    --lf-tag-size: clamp(1.375rem, 1.9vw, 1.6rem);
    margin-top: calc(1.75rem - var(--lf-tag-size) * 1.1);
    line-height: 1.1;
  }

  .tag:not(:lang(en)) .em {
    display: block;
  }
}

/* The narrowest phones: Pricing and the two ways in; the repository
   waits for a wider screen */
@media (max-width: 369px) {
  .repo {
    display: none;
  }
}


</style>

<script setup lang="ts">
const allowIndexing = useRuntimeConfig().public.allowIndexing === true;
const locale = useLocale();
const t = useT();

useHead({
  htmlAttrs: { lang: locale },
  titleTemplate: (title?: string) =>
    title ? `${title} — Pile Commander` : "Pile Commander",
  meta: [
    {
      name: "description",
      content: () => t.value.meta.siteDescription,
    },
    ...(!allowIndexing
      ? [{ name: "robots", content: "noindex, nofollow" }]
      : []),
  ],
});
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>

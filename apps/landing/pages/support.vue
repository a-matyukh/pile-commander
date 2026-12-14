<script setup lang="ts">
definePageMeta({ layout: "final" })

const t = useT()
const locale = useLocale()

useSeoMeta({
  title: () => t.value.legal.supportTitle,
  description: () => t.value.legal.supportDescription,
})
</script>

<!-- The text itself is components/legal/SupportEn.vue and SupportRu.vue:
     change both together -->
<template>
  <LegalArticle
    :title="t.legal.supportTitle"
    updated="2026-11-25"
  >
    <LegalSupportRu v-if="locale === 'ru'" />
    <LegalSupportEn v-else />
  </LegalArticle>
</template>

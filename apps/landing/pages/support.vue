<script setup lang="ts">
definePageMeta({ layout: "final" })

const t = useT()
const locale = useLocale()

useSeoMeta({
  title: () => t.value.legal.supportTitle,
  description: () => t.value.legal.supportDescription,
})
</script>

<!-- The text itself is components/legal/SupportEn.vue, SupportRu.vue,
     SupportEs.vue and SupportDe.vue: change them together -->
<template>
  <LegalArticle
    :title="t.legal.supportTitle"
    updated="2026-11-25"
  >
    <LegalSupportRu v-if="locale === 'ru'" />
    <LegalSupportEs v-else-if="locale === 'es'" />
    <LegalSupportDe v-else-if="locale === 'de'" />
    <LegalSupportEn v-else />
  </LegalArticle>
</template>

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
     SupportEs.vue, SupportDe.vue, SupportFr.vue, SupportIt.vue, SupportPt.vue, SupportJa.vue and SupportZh.vue: change them together -->
<template>
  <LegalArticle
    :title="t.legal.supportTitle"
    updated="2026-11-25"
  >
    <LegalSupportRu v-if="locale === 'ru'" />
    <LegalSupportEs v-else-if="locale === 'es'" />
    <LegalSupportDe v-else-if="locale === 'de'" />
    <LegalSupportFr v-else-if="locale === 'fr'" />
    <LegalSupportIt v-else-if="locale === 'it'" />
    <LegalSupportPt v-else-if="locale === 'pt'" />
    <LegalSupportJa v-else-if="locale === 'ja'" />
    <LegalSupportZh v-else-if="locale === 'zh'" />
    <LegalSupportEn v-else />
  </LegalArticle>
</template>

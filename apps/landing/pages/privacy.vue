<script setup lang="ts">
definePageMeta({ layout: "final" })

const t = useT()
const locale = useLocale()

useSeoMeta({
  title: () => t.value.legal.privacyTitle,
  description: () => t.value.legal.privacyDescription,
})
</script>

<!-- The text itself is components/legal/PrivacyEn.vue, PrivacyRu.vue,
     PrivacyEs.vue, PrivacyDe.vue, PrivacyFr.vue, PrivacyIt.vue, PrivacyPt.vue, PrivacyJa.vue and PrivacyZh.vue: change them together -->
<template>
  <LegalArticle
    :title="t.legal.privacyTitle"
    updated="2026-12-17"
    binding
    :note="t.legal.privacyNote"
  >
    <LegalPrivacyRu v-if="locale === 'ru'" />
    <LegalPrivacyEs v-else-if="locale === 'es'" />
    <LegalPrivacyDe v-else-if="locale === 'de'" />
    <LegalPrivacyFr v-else-if="locale === 'fr'" />
    <LegalPrivacyIt v-else-if="locale === 'it'" />
    <LegalPrivacyPt v-else-if="locale === 'pt'" />
    <LegalPrivacyJa v-else-if="locale === 'ja'" />
    <LegalPrivacyZh v-else-if="locale === 'zh'" />
    <LegalPrivacyEn v-else />
  </LegalArticle>
</template>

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
     PrivacyEs.vue and PrivacyDe.vue: change them together -->
<template>
  <LegalArticle
    :title="t.legal.privacyTitle"
    updated="2026-12-16"
    binding
    :note="t.legal.privacyNote"
  >
    <LegalPrivacyRu v-if="locale === 'ru'" />
    <LegalPrivacyEs v-else-if="locale === 'es'" />
    <LegalPrivacyDe v-else-if="locale === 'de'" />
    <LegalPrivacyEn v-else />
  </LegalArticle>
</template>

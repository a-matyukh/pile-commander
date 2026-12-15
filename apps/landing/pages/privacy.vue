<script setup lang="ts">
definePageMeta({ layout: "final" })

const t = useT()
const locale = useLocale()

useSeoMeta({
  title: () => t.value.legal.privacyTitle,
  description: () => t.value.legal.privacyDescription,
})
</script>

<!-- The text itself is components/legal/PrivacyEn.vue, PrivacyRu.vue and
     PrivacyEs.vue: change them together -->
<template>
  <LegalArticle
    :title="t.legal.privacyTitle"
    updated="2026-12-11"
    binding
    :note="t.legal.privacyNote"
  >
    <LegalPrivacyRu v-if="locale === 'ru'" />
    <LegalPrivacyEs v-else-if="locale === 'es'" />
    <LegalPrivacyEn v-else />
  </LegalArticle>
</template>

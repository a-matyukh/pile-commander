<script setup lang="ts">
definePageMeta({ layout: "final" })

const t = useT()
const locale = useLocale()

useSeoMeta({
  title: () => t.value.legal.termsTitle,
  description: () => t.value.legal.termsDescription,
})
</script>

<!-- The text itself is components/legal/TermsEn.vue, TermsRu.vue,
     TermsEs.vue and TermsDe.vue: change them together -->
<template>
  <LegalArticle
    :title="t.legal.termsTitle"
    updated="2026-12-16"
    binding
  >
    <LegalTermsRu v-if="locale === 'ru'" />
    <LegalTermsEs v-else-if="locale === 'es'" />
    <LegalTermsDe v-else-if="locale === 'de'" />
    <LegalTermsEn v-else />
  </LegalArticle>
</template>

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
     TermsEs.vue, TermsDe.vue, TermsFr.vue, TermsIt.vue, TermsPt.vue, TermsJa.vue and TermsZh.vue: change them together -->
<template>
  <LegalArticle
    :title="t.legal.termsTitle"
    updated="2026-12-16"
    binding
  >
    <LegalTermsRu v-if="locale === 'ru'" />
    <LegalTermsEs v-else-if="locale === 'es'" />
    <LegalTermsDe v-else-if="locale === 'de'" />
    <LegalTermsFr v-else-if="locale === 'fr'" />
    <LegalTermsIt v-else-if="locale === 'it'" />
    <LegalTermsPt v-else-if="locale === 'pt'" />
    <LegalTermsJa v-else-if="locale === 'ja'" />
    <LegalTermsZh v-else-if="locale === 'zh'" />
    <LegalTermsEn v-else />
  </LegalArticle>
</template>

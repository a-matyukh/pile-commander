<script setup lang="ts">
definePageMeta({ layout: "final" })

const t = useT()
const locale = useLocale()

useSeoMeta({
  title: () => t.value.legal.termsTitle,
  description: () => t.value.legal.termsDescription,
})
</script>

<!-- The text itself is components/legal/TermsEn.vue and TermsRu.vue:
     change both together -->
<template>
  <LegalArticle
    :title="t.legal.termsTitle"
    updated="2026-11-25"
    binding
  >
    <LegalTermsRu v-if="locale === 'ru'" />
    <LegalTermsEn v-else />
  </LegalArticle>
</template>

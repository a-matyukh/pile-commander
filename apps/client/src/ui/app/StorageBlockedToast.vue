<script setup lang="ts">
import { watch } from 'vue'
import { t } from '@/i18n'
import { storage_reach } from '@/services/cloud/storageReach'

/**
 * This network blocks the file storage while the app itself answers
 * (storageReach.ts): said once per session, and it stays until closed
 */
const toast = useToast()

watch(() => storage_reach.blocked, (blocked) => {
	if (!blocked) return
	toast.add({
		title: t('storage_blocked.title'),
		description: t('storage_blocked.text'),
		color: 'warning',
		icon: 'tabler:world-off',
		duration: 0, // reka-ui starts no close timer when duration <= 0
		progress: false,
	})
}, { immediate: true })
</script>

<template>
	<span class="hidden" aria-hidden="true" />
</template>

import { describe, expect, test } from 'vitest'
import { sign_up_link, sign_up_wish_of, without_sign_up } from './signUpLink'

const BASE = 'https://www.pile-commander.app'

describe('the desktop\'s sign-up link', () => {
	test('carries the typed address to the web form', () => {
		for (const email of ['ann@example.com', 'ann+start@example.com', 'a&b=c#d@example.com', 'анна@пример.рф']) {
			expect(sign_up_wish_of(sign_up_link(BASE, email))).toEqual({ email })
		}
	})

	test('keeps the address out of what a server sees', () => {
		const url = new URL(sign_up_link(`${BASE}/`, ' ann@example.com '))
		expect(url.origin + url.pathname + url.search).toBe(`${BASE}/?sign_up`)
		expect(url.hash).toBe('#email=ann%40example.com')
	})

	test('opens the form with nothing typed yet', () => {
		expect(sign_up_link(BASE, '')).toBe(`${BASE}/?sign_up`)
		expect(sign_up_wish_of(`${BASE}/?sign_up`)).toEqual({ email: '' })
	})

	test('any other address asks for nothing', () => {
		for (const path of ['/', '/#email=ann@example.com', '/?credits=starter', '/#access_token=t&type=signup']) {
			expect(sign_up_wish_of(BASE + path)).toBeNull()
		}
	})

	test('an address too long to be one is dropped', () => {
		expect(sign_up_wish_of(`${BASE}/?sign_up#email=${'a'.repeat(300)}`)).toEqual({ email: '' })
	})

	test('leaves the address bar, and nothing else goes with it', () => {
		expect(without_sign_up(`${BASE}/?sign_up#email=ann%40example.com`)).toBe('/')
		expect(without_sign_up(`${BASE}/f/1?sign_up=&utm_source=x#email=a%40b.c&k=v`)).toBe('/f/1?utm_source=x#k=v')
	})
})

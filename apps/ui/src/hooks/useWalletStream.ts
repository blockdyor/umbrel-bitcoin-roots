import {useEffect, useSyncExternalStore} from 'react'
import {useLocation} from 'react-router-dom'
import {useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'

import {subscribeWebSocket} from '../lib/websocket.js'
import {formatDisplayAmount} from '@/lib/wallet-import'
import {getWalletPrefsSnapshot} from './useWallet'

import type {WalletNotifyEvent} from '#types'

let unreadCount = 0
const unreadListeners = new Set<() => void>()

function emitUnread() {
	unreadListeners.forEach((fn) => fn())
}

export function clearWalletUnread() {
	if (unreadCount === 0) return
	unreadCount = 0
	emitUnread()
}

function incrementWalletUnread() {
	unreadCount += 1
	emitUnread()
}

export function useWalletUnreadCount(): number {
	return useSyncExternalStore(
		(cb) => {
			unreadListeners.add(cb)
			return () => {
				unreadListeners.delete(cb)
			}
		},
		() => unreadCount,
		() => 0,
	)
}

// Single global WebSocket listener for real-time bitcoind -walletnotify alerts.
// Mounted in Layout alongside useBlockStream so incoming & outgoing tx toasts appear on every tab.
export function useWalletStream() {
	const qc = useQueryClient()
	const {pathname} = useLocation()

	useEffect(() => {
		if (pathname === '/wallet') {
			clearWalletUnread()
		}
	}, [pathname])

	useEffect(() => {
		return subscribeWebSocket('wallet', {
			onMessage: (ev: MessageEvent) => {
				try {
					const event = JSON.parse(ev.data) as WalletNotifyEvent
					if (event.type !== 'tx') return

					void qc.invalidateQueries({queryKey: ['wallet']})

					const prefs = getWalletPrefsSnapshot()
					const amountText = prefs.privacyBlur
						? ''
						: ` ${formatDisplayAmount(event.amountBtc, prefs.unit, {signed: true})}`

					const confirmed = event.confirmations > 0
					const blockInfo = event.blockHeight ? ` · Block ${event.blockHeight.toLocaleString()}` : ''

					if (confirmed) {
						const direction = event.category === 'send' ? 'Sent transaction confirmed' : 'Transaction confirmed'
						toast.success(`${direction}${amountText}`, {
							description: `${event.wallet}${blockInfo}`,
						})
					} else if (event.category === 'receive') {
						toast.success(`Incoming${amountText}`, {
							description: `${event.wallet} · Unconfirmed (in mempool)`,
						})
					} else if (event.category === 'send') {
						toast.info(`Sent${amountText}`, {
							description: `${event.wallet} · Broadcast to mempool`,
						})
					} else {
						toast.info(`Wallet update${amountText}`, {
							description: event.wallet,
						})
					}

					if (window.location.pathname !== '/wallet') {
						incrementWalletUnread()
					}
				} catch {
					// ignore malformed event payload
				}
			},
		})
	}, [qc])
}

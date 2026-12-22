import {useEffect, useRef, useState} from 'react'
import {useNavigate} from 'react-router-dom'
import QrSvg from '@wojtekmaj/react-qr-svg'
import copy from 'copy-to-clipboard'
import {Check, Copy, TriangleAlert, LockKeyhole, Settings as SettingsIcon, Trash2, X as XIcon} from 'lucide-react'
import {motion, AnimatePresence} from 'framer-motion'
import {toast} from 'sonner'

import UmbrelLogo from '@/assets/umbrel-logo.svg?react'

import {Alert, AlertDescription} from '@/components/ui/alert'
import {Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Tabs, TabsList, TabsTrigger, TabsContent} from '@/components/ui/tabs'
import {Button} from '@/components/ui/button'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'

import WalletIcon from '@/assets/wallet.svg?react'
import {GradientBorderFromTop} from '@/components/shared/GradientBorders'
import FadeScrollArea from '@/components/shared/FadeScrollArea'

import type {ConnectionDetails as ConnectionDetailsType, ElectrumStatus} from '#types'
import {api} from '@/lib/api'
import {useConnectionDetails} from '@/hooks/useConnectionDetails'
import {useElectrumStatus, usePurgeElectrumIndexes} from '@/hooks/useElectrumStatus'

function formatBytes(bytes: number): string {
	if (bytes <= 0) return '0 B'
	const units = ['B', 'KB', 'MB', 'GB', 'TB']
	const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
	const value = bytes / 1024 ** idx
	return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`
}

function formatEta(seconds: number | null | undefined): string {
	if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return 'Estimating…'
	if (seconds < 60) return '< 1m left'
	let totalMinutes = Math.ceil(seconds / 60)
	// Round into stable buckets so the estimate stays steady instead of jittering every poll
	if (totalMinutes >= 120) {
		totalMinutes = Math.round(totalMinutes / 15) * 15
	} else if (totalMinutes >= 30) {
		totalMinutes = Math.round(totalMinutes / 5) * 5
	}
	if (totalMinutes < 60) return `~${totalMinutes}m left`
	const hours = Math.floor(totalMinutes / 60)
	const minutes = totalMinutes % 60
	return minutes > 0 ? `~${hours}h ${minutes}m left` : `~${hours}h left`
}

export default function ConnectionDetails({
	open,
	onOpenChange,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const navigate = useNavigate()
	const {data} = useConnectionDetails(open)
	const {data: electrumStatus} = useElectrumStatus(open)

	const [tab, setTab] = useState<'p2p' | 'rpc' | 'electrum'>('electrum')
	const [net, setNet] = useState<'tor' | 'local'>('local')

	const peer = data?.p2p[net]
	const electrumConn = data?.electrum?.[net]
	const removableIndexBytes = electrumStatus?.removableIndexSizeBytes ?? 0

	const openElectrumSettings = () => {
		onOpenChange(false)
		navigate('/settings?tab=rpc-rest&clearSearch=true')
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className='bg-card-gradient backdrop-blur-2xl border-white/10 border-[0.5px] rounded-2xl max-h-[90vh] flex flex-col sm:max-w-[768px]'
				showCloseButton={false}
			>
				<GradientBorderFromTop />
				<DialogClose asChild>
					<button
						type='button'
						aria-label='Close'
						className='cursor-pointer absolute top-4 right-4 w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors'
					>
						<XIcon className='w-3 h-3 text-white/70' />
					</button>
				</DialogClose>
				<DialogHeader>
					<DialogTitle className='font-outfit text-white text-[20px] font-[400] text-left'>
						<div className='flex items-center gap-2'>
							<WalletIcon className='w-5 h-5 text-[#F7931A]' />
							Connect to Bitcoin Roots
						</div>
					</DialogTitle>
					<DialogDescription className='text-white/60 text-left text-[13px]'>
						Choose how your wallet talks to your own node—for full privacy and trustless verification without relying on
						third-party servers.
					</DialogDescription>
				</DialogHeader>

				<Tabs value={tab} onValueChange={(v: string) => setTab(v as 'p2p' | 'rpc' | 'electrum')}>
					<div className='relative w-full after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1px] after:bg-white/10'>
						<TabsList className='relative flex bg-transparent rounded-none h-auto p-0 gap-2 z-10 w-max'>
							<TabsTrigger
								value='electrum'
								className='cursor-pointer relative text-[12px] bg-transparent border-none data-[state=active]:text-[#FF9F2D] dark:data-[state=active]:text-[#FF9F2D] data-[state=active]:bg-transparent dark:data-[state=active]:bg-transparent dark:data-[state=active]:border-transparent data-[state=active]:shadow-none data-[state=inactive]:text-white/60 focus-visible:outline-none focus:outline-none focus:ring-0 rounded-none hover:text-white/85 transition-colors pb-3 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-transparent data-[state=active]:after:bg-[#F7931A]'
							>
								Electrum
							</TabsTrigger>
							<TabsTrigger
								value='rpc'
								className='cursor-pointer relative text-[12px] bg-transparent border-none data-[state=active]:text-[#FF9F2D] dark:data-[state=active]:text-[#FF9F2D] data-[state=active]:bg-transparent dark:data-[state=active]:bg-transparent dark:data-[state=active]:border-transparent data-[state=active]:shadow-none data-[state=inactive]:text-white/60 focus-visible:outline-none focus:outline-none focus:ring-0 rounded-none hover:text-white/85 transition-colors pb-3 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-transparent data-[state=active]:after:bg-[#F7931A]'
							>
								RPC Details
							</TabsTrigger>
							<TabsTrigger
								value='p2p'
								className='cursor-pointer relative text-[12px] bg-transparent border-none data-[state=active]:text-[#FF9F2D] dark:data-[state=active]:text-[#FF9F2D] data-[state=active]:bg-transparent dark:data-[state=active]:bg-transparent dark:data-[state=active]:border-transparent data-[state=active]:shadow-none data-[state=inactive]:text-white/60 focus-visible:outline-none focus:outline-none focus:ring-0 rounded-none hover:text-white/85 transition-colors pb-3 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-transparent data-[state=active]:after:bg-[#F7931A]'
							>
								P2P Details
							</TabsTrigger>
						</TabsList>
					</div>

					<FadeScrollArea className='max-h-[min(640px,calc(90vh-170px))]'>
						<div className='pt-4 pb-1'>
							{/* Electrum tab: built-in Roots Electrum server status + Fulcrum-style connection card */}
							<TabsContent value='electrum' className='space-y-4 mt-0 w-full'>
								{electrumStatus?.enabled ? (
									<div className='space-y-4'>
										<ElectrumSyncBanner status={electrumStatus} />
										<div className='flex flex-col sm:flex-row gap-4'>
											<ConnectionTypeAndQrCard net={net} setNet={setNet} uri={electrumConn?.uri} />
											<div className='divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.06] w-full h-fit bg-gradient-to-b from-[#241F1F] to-[#1A1616]'>
												<Field label='Address' value={electrumConn?.host} />
												<Field label='Port' value={electrumConn?.port?.toString()} />
												<Field label='SSL' value={electrumConn?.ssl ? 'Enabled' : 'Disabled'} copyable={false} />
											</div>
										</div>
									</div>
								) : (
									<div className='space-y-4'>
										<p className='text-white/60 text-[13px] font-[400]'>
											Bitcoin Roots includes a built-in Electrum server so you can connect wallets like Sparrow,
											BlueWallet, Electrum, Nunchuk, and BitBoxApp directly without installing Electrs or Fulcrum.
										</p>

										<div className='overflow-hidden rounded-xl bg-gradient-to-b from-[#241F1F] to-[#1A1616] border border-white/[0.06] px-5 py-5 space-y-4'>
											<div>
												<h5 className='text-white/90 text-[14px] font-[500] mb-1.5'>Enable Built-in Electrum Server</h5>
												<p className='text-white/65 text-[13px] font-[400] leading-relaxed'>
													Turn on <strong className='text-white/85 font-[500]'>Built-in Electrum Server</strong> under{' '}
													<span className='text-white/85'>Settings → Interfaces</span>. Requires an unpruned node;
													Bitcoin Roots automatically enables and builds the required indexes (
													<code className='text-white/80'>txindex</code>,{' '}
													<code className='text-white/80'>txoscriptindex</code>,{' '}
													<code className='text-white/80'>txospenderindex</code>).
												</p>
											</div>
											<div className='flex flex-wrap items-center gap-3'>
												<Button
													type='button'
													onClick={openElectrumSettings}
													className='cursor-pointer rounded-full h-9 pl-3.5 pr-4 gap-2 bg-[#F7931A] hover:bg-[#FF9F2D] text-[#171717] text-[13px] leading-none font-[600]'
												>
													<SettingsIcon className='size-4 shrink-0 text-[#171717]' />
													<span>Open Interface Settings</span>
												</Button>
												<span className='text-white/45 text-[12px]'>
													Or install a separate Electrum app (Electrs / Fulcrum) from the App Store.
												</span>
											</div>
										</div>

										{removableIndexBytes > 0 && <ElectrumCleanupCard bytes={removableIndexBytes} />}
									</div>
								)}
							</TabsContent>

							{/* RPC tab */}
							<TabsContent value='rpc' className='mt-0 w-full'>
								{open && tab === 'rpc' && <RpcPanel key={net} net={net} setNet={setNet} conn={data?.rpc[net]} />}
							</TabsContent>

							{/* P2P tab */}
							<TabsContent value='p2p' className='mt-0 w-full'>
								<div className='flex flex-col sm:flex-row gap-4'>
									<ConnectionTypeAndQrCard net={net} setNet={setNet} uri={peer?.enabled ? peer.uri : undefined} />
									<div className='divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.06] w-full h-fit bg-gradient-to-b from-[#241F1F] to-[#1A1616]'>
										{peer?.enabled ? (
											<>
												<Field label='Host' value={peer.host} />
												<Field label='Port' value={peer.port} />
											</>
										) : (
											<p className='p-4 text-sm'>
												Enable incoming {net === 'tor' ? 'Tor' : 'clearnet'} peers in Settings to use this connection.
											</p>
										)}
									</div>
								</div>
							</TabsContent>
						</div>
					</FadeScrollArea>
				</Tabs>
			</DialogContent>
		</Dialog>
	)
}

// This component unmounts on close, tab change or network change. Never put secrets in React Query.
function RpcPanel({
	net,
	setNet,
	conn,
}: {
	net: 'local' | 'tor'
	setNet: (v: 'local' | 'tor') => void
	conn?: ConnectionDetailsType['rpc']['local']
}) {
	const [credentials, setCredentials] = useState<{username: string; password: string}>()
	const [loading, setLoading] = useState(false)
	const uri =
		credentials && conn
			? 'btcrpc://' +
				encodeURIComponent(credentials.username) +
				':' +
				encodeURIComponent(credentials.password) +
				'@' +
				conn.host +
				':' +
				conn.port +
				'?label=Umbrel%20Bitcoin%20Node'
			: undefined
	async function toggle() {
		if (credentials) return setCredentials(undefined)
		setLoading(true)
		try {
			setCredentials(await api<{username: string; password: string}>('/connect/rpc-credentials', {method: 'POST'}))
		} catch {
			toast.error('Could not retrieve RPC credentials.')
		} finally {
			setLoading(false)
		}
	}
	return (
		<>
			<div className='flex flex-col sm:flex-row gap-4'>
				<ConnectionTypeAndQrCard net={net} setNet={setNet} uri={uri} />
				{net === 'local' && (
					<div className='sm:hidden'>
						<LocalRPCAlert net={net} />
					</div>
				)}
				<div className='divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.06] w-full h-fit bg-gradient-to-b from-[#241F1F] to-[#1A1616]'>
					<Button className='m-3' type='button' disabled={loading || !conn} onClick={toggle}>
						{credentials ? 'Hide RPC credentials' : loading ? 'Loading…' : 'Reveal RPC credentials'}
					</Button>
					{credentials && (
						<>
							<Field label='Username' value={credentials.username} />
							<Field label='Password' value={credentials.password} />
						</>
					)}
					<Field label='Host' value={conn?.host} />
					<Field label='Port' value={conn?.port?.toString()} />
				</div>
			</div>
			{net === 'local' && (
				<div className='hidden sm:block mt-4'>
					<LocalRPCAlert net={net} />
				</div>
			)}
		</>
	)
}

function Field({label, value, copyable = true}: {label: string; value?: string; copyable?: boolean}) {
	const blank = !value // true when no data
	const [open, setOpen] = useState(false)
	const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	useEffect(() => {
		return () => {
			if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
		}
	}, [])

	const handleCopy = () => {
		// return early if we have nothing to copy
		if (blank) return

		copy(value!)
		setOpen(true)
		if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
		copyTimerRef.current = setTimeout(() => {
			copyTimerRef.current = null
			setOpen(false)
		}, 600)
	}

	return (
		<div className='h-[42px] grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-4 text-sm'>
			<span className='shrink-0 text-white'>{label}</span>

			<div className='flex min-w-0 items-center justify-end gap-2'>
				{/* show an em-dash when no data */}
				<span
					className='min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-normal text-white/65 tabular-nums'
					title={value}
				>
					{blank ? '—' : value}
				</span>

				{copyable && (
					<Popover open={open} onOpenChange={setOpen}>
						<PopoverTrigger asChild>
							<Button
								type='button'
								variant='ghost'
								size='sm'
								aria-label={`Copy ${label}`}
								onClick={handleCopy}
								disabled={blank} // disabled when no data
								className='cursor-pointer h-6 w-6 shrink-0 p-0 text-white/55 hover:text-white hover:bg-white/[0.06] dark:hover:bg-white/[0.06]'
							>
								<Copy className='size-3.5' />
							</Button>
						</PopoverTrigger>
						<PopoverContent
							side='top'
							align='center'
							className='w-auto rounded-md border border-white/15 bg-[#1B1717]/95 px-2 py-1 text-[12px] text-white'
						>
							Copied!
						</PopoverContent>
					</Popover>
				)}
			</div>
		</div>
	)
}

// @wojtekmaj/react-qr-svg component
// We could use the more popularreact-qr-code instead, but we can't do borders on the individual qr cells with that library
// Note: If you are tweaking this, make sure that the code is readable afterwards. Cell borders and the logo overlay both reduce readability.
// Increasing the `level` (error correction) can help.
function QR({value}: {value?: string}) {
	if (!value) {
		return <div className='flex h-[216px] w-[216px] mx-auto items-center justify-center rounded-md bg-white/[0.04]' />
	}

	return (
		<div className='relative flex justify-center'>
			<div className='p-2 rounded-md'>
				<QrSvg
					value={value}
					width={200}
					height={200}
					level='Q' // Q = 25% error correction
					fgColor='#9C4C00' // solid orange fill
					bgColor='transparent' // transparent background
					cellClassPrefix='qrPx' // produces .qrPx & .qrPx-filled that we can target with CSS
					style={{display: 'block', shapeRendering: 'crispEdges'}}
				/>
			</div>

			{/* Umbrel logo overlay */}
			<div className='absolute inset-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 p-2 rounded-lg shadow-md pointer-events-none select-none bg-[#1F1B1B]'>
				<div className='w-full h-full flex items-center justify-center bg-white/10 rounded-md p-1.5'>
					<UmbrelLogo className='w-full h-full text-white' />
				</div>
			</div>

			{/* Correct selector: path.qrPx-filled */}
			<style>{`
        /* add a lighter-orange outline to each "filled" cell */
        .qrPx-filled {
          stroke: #FF7E05 !important;
          stroke-width: 0.5px !important;
          stroke-linejoin: miter;
          vector-effect: non-scaling-stroke;
        }
      `}</style>
		</div>
	)
}

function ElectrumCleanupCard({bytes}: {bytes: number}) {
	const [confirming, setConfirming] = useState(false)
	const purge = usePurgeElectrumIndexes()

	const handleDelete = () => {
		purge.mutate(undefined, {
			onSuccess: ({deletedBytes}) => {
				setConfirming(false)
				toast.success(`Deleted unused Electrum index files (${formatBytes(deletedBytes)} freed)`)
			},
			onError: (err) => {
				setConfirming(false)
				toast.error(err instanceof Error ? err.message : 'Failed to delete Electrum index files')
			},
		})
	}

	return (
		<div className='flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gradient-to-b from-[#241F1F] to-[#1A1616] border border-white/6 px-5 py-3.5'>
			<div className='space-y-0.5'>
				<p className='text-white/85 text-[13px] font-[500]'>
					Unused Electrum index data on disk: <span className='text-[#FF9F2D]'>{formatBytes(bytes)}</span>
				</p>
				<p className='text-white/45 text-[12px]'>
					Deletes <code className='text-white/65'>txoscriptindex</code> and{' '}
					<code className='text-white/65'>txospenderindex</code> only (keeps{' '}
					<code className='text-white/65'>txindex</code>).
				</p>
			</div>

			{confirming ? (
				<div className='flex items-center gap-2'>
					<Button
						type='button'
						size='sm'
						variant='ghost'
						disabled={purge.isPending}
						onClick={() => setConfirming(false)}
						className='cursor-pointer rounded-full text-white/70 hover:text-white hover:bg-white/10 text-[12px]'
					>
						Cancel
					</Button>
					<Button
						type='button'
						size='sm'
						variant='destructive'
						disabled={purge.isPending}
						onClick={handleDelete}
						className='cursor-pointer rounded-full text-[12px] font-[500]'
					>
						{purge.isPending ? 'Deleting…' : 'Confirm Delete'}
					</Button>
				</div>
			) : (
				<Button
					type='button'
					size='sm'
					variant='outline'
					onClick={() => setConfirming(true)}
					className='cursor-pointer rounded-full border-white/15 dark:border-white/15 bg-white/5 dark:bg-white/5 hover:bg-red-500/15 dark:hover:bg-red-500/15 hover:text-red-300 hover:border-red-400/30 dark:hover:border-red-400/30 text-white/80 text-[12px]'
				>
					<Trash2 className='size-3.5' />
					<span>Delete Index Data</span>
				</Button>
			)}
		</div>
	)
}

function ElectrumSyncBanner({status}: {status: ElectrumStatus}) {
	if (status.synced) {
		return (
			<div className='flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gradient-to-b from-[#241F1F] to-[#1A1616] border border-white/[0.06] px-4 py-3 text-[12px]'>
				<div className='flex items-center gap-2'>
					<span className='inline-block h-2 w-2 rounded-full bg-[#3DD68C]' />
					<span className='text-white/90 font-[500] tabular-nums'>100% Synchronized</span>
				</div>
				{status.indexSizeBytes > 0 && (
					<span className='text-white/55 tabular-nums'>Index DB: {formatBytes(status.indexSizeBytes)}</span>
				)}
			</div>
		)
	}

	const pct = Math.min(100, Math.max(0, status.progress * 100))
	const pctLabel = `${pct.toFixed(1)}%`
	const indexRows = [
		{key: 'txindex', label: 'txindex', data: status.indexes.txindex},
		{key: 'txoscriptindex', label: 'txoscriptindex', data: status.indexes.txoscriptindex},
		{key: 'txospenderindex', label: 'txospenderindex', data: status.indexes.txospenderindex},
	]

	return (
		<div className='rounded-xl bg-gradient-to-b from-[#241F1F] to-[#1A1616] border border-white/[0.06] px-4 py-3.5 space-y-2.5'>
			<div className='flex flex-wrap items-center justify-between gap-2 text-[12px]'>
				<div className='flex flex-wrap items-center gap-2'>
					<span className='inline-block h-2 w-2 rounded-full bg-[#F7931A] animate-pulse' />
					<span className='text-white font-[500] tabular-nums'>Building Electrum Indexes · {pctLabel}</span>
					<span className='text-[#FF9F2D] font-[500] tabular-nums'>· {formatEta(status.etaSeconds)}</span>
				</div>
				{status.indexSizeBytes > 0 && (
					<span className='text-white/55 tabular-nums'>Index DB: {formatBytes(status.indexSizeBytes)}</span>
				)}
			</div>

			<div className='h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]'>
				<div
					className='h-full rounded-full transition-all duration-500 bg-gradient-to-r from-[#F7931A] to-[#FF9F2D]'
					style={{width: `${Math.max(2, pct)}%`}}
				/>
			</div>

			<div className='space-y-1.5'>
				<div className='flex flex-wrap items-center gap-2 text-[11px]'>
					{indexRows.map(({key, label, data}) => {
						const done = Boolean(data?.synced)
						const idxPct = data ? `${Math.min(99.9, Math.max(0, data.progress * 100)).toFixed(1)}%` : 'Starting…'
						const tooltip =
							data && status.tipHeight > 0
								? `Block ${data.bestBlockHeight.toLocaleString()} / ${status.tipHeight.toLocaleString()}`
								: undefined
						return (
							<span
								key={key}
								title={tooltip}
								className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 border tabular-nums ${
									done
										? 'bg-[#3DD68C]/10 border-[#3DD68C]/25 text-[#3DD68C]'
										: 'bg-white/[0.04] border-white/[0.08] text-white/70'
								}`}
							>
								{done ? (
									<Check className='size-3 text-[#3DD68C]' />
								) : (
									<span className='inline-block h-1.5 w-1.5 rounded-full bg-[#F7931A]' />
								)}
								<span>{label}</span>
								<span className={done ? 'text-[#3DD68C]/80' : 'text-white/50'}>{done ? '100%' : idxPct}</span>
							</span>
						)
					})}
				</div>
				<p className='text-[11px] text-white/50'>
					All 3 indexes build in parallel. Wallets can connect once all 3 reach 100% (estimate weighted by transaction
					volume).
				</p>
			</div>
		</div>
	)
}

function ConnectionTypeAndQrCard({
	net,
	setNet,
	uri,
}: {
	net: string
	setNet: (v: 'tor' | 'local') => void
	uri?: string
}) {
	return (
		<div className='bg-gradient-to-b from-[#241F1F] to-[#1A1616] border border-white/[0.06] p-5 rounded-xl sm:shrink-0'>
			<h3 className='text-white/60 text-[12px] font-[400] mb-2 text-center'>Connection Type</h3>
			<Tabs value={net} onValueChange={(v: string) => setNet(v as 'tor' | 'local')} className='w-[200px] mx-auto mb-3'>
				<TabsList className='relative flex w-full rounded-lg bg-[#181414] border border-white/[0.07] p-1'>
					<TabsTrigger
						value='local'
						className='relative cursor-pointer rounded-md border-none py-1.5 px-4 text-[12px] font-[400] text-white/60 hover:text-white/85 data-[state=active]:text-white dark:data-[state=active]:text-white transition-colors data-[state=active]:bg-transparent dark:data-[state=active]:bg-transparent dark:data-[state=active]:border-transparent data-[state=active]:shadow-none'
					>
						{net === 'local' && (
							<motion.span
								layoutId='connection-pill'
								className='absolute inset-0 -z-10 rounded-md bg-[#2E2727] ring-1 ring-white/[0.08]'
								transition={{type: 'tween', ease: 'easeInOut', duration: 0.2}}
							/>
						)}
						Local
					</TabsTrigger>

					<TabsTrigger
						value='tor'
						className='relative cursor-pointer rounded-md border-none py-1.5 px-4 text-[12px] font-[400] text-white/60 hover:text-white/85 data-[state=active]:text-white dark:data-[state=active]:text-white transition-colors data-[state=active]:bg-transparent dark:data-[state=active]:bg-transparent dark:data-[state=active]:border-transparent data-[state=active]:shadow-none'
					>
						{net === 'tor' && (
							<motion.span
								layoutId='connection-pill'
								className='absolute inset-0 -z-10 rounded-md bg-[#2E2727] ring-1 ring-white/[0.08]'
								transition={{type: 'tween', ease: 'easeInOut', duration: 0.2}}
							/>
						)}
						Tor
					</TabsTrigger>
				</TabsList>
			</Tabs>
			{uri && <QR value={uri} />}
		</div>
	)
}

function LocalRPCAlert({net}: {net: string}) {
	return (
		<AnimatePresence>
			{net === 'local' && (
				<motion.div
					initial={{opacity: 0}}
					animate={{opacity: 1}}
					exit={{opacity: 0}}
					transition={{duration: 0.2}}
					className='flex flex-col gap-3'
				>
					<Alert className='bg-[#EDCE0017] text-[#EDCE00] border-none'>
						<TriangleAlert className='h-4 w-4' />
						<AlertDescription className='text-[#EDCE00]'>
							Using the Local network option sends your RPC username & password unencrypted over the network (e.g., café
							Wi-Fi). To proceed, you must manually allow your wallet’s IP in the node’s RPC settings, and avoid
							untrusted networks.
						</AlertDescription>
					</Alert>

					<Alert className='bg-[#00BFA317] text-[#00BFA3] border-none'>
						<LockKeyhole className='h-4 w-4' />
						<AlertDescription className='text-[#00BFA3]'>
							Apps on the same Umbrel device are safe—traffic stays local and never leaves the machine.
						</AlertDescription>
					</Alert>
				</motion.div>
			)}
		</AnimatePresence>
	)
}

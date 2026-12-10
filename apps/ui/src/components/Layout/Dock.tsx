import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {NavLink, useLocation} from 'react-router-dom'
import {motion} from 'framer-motion'

// We import SVGs as React components via `?react` (SVGR):
// This inlines the <svg>, so there’s no extra HTTP request.
// It also gives us the same behaviors as normal DOM elements—easy to size, recolor, and animate.
import HomeIcon from '@/assets/home.svg?react'
import WalletIcon from '@/assets/wallet-dock.svg?react'
import InsightsIcon from '@/assets/insights.svg?react'
import SettingsIcon from '@/assets/settings.svg?react'

import {GradientBorderFromTop} from '@/components/shared/GradientBorders'
import {usePrefetchInsights} from '@/hooks/usePrefetchInsights'
import {useWalletUnreadCount} from '@/hooks/useWalletStream'

import {cn} from '@/lib/utils'

const prefetchHome = () => void import('@/pages/home')
const prefetchWallet = () => void import('@/pages/wallet')
const prefetchSettings = () => void import('@/pages/settings')

export default function Dock({className}: {className?: string}) {
	const {pathname} = useLocation()
	const prefetchInsights = usePrefetchInsights()
	const walletUnread = useWalletUnreadCount()
	// We don't have subroutes, so exact matching covers all valid paths
	// and allows the Dock to not show a selected tab on 404 routes that start with a valid route (e.g. '/insightss')
	// Query parameters (?tab=advanced) don't affect pathname, so this is safe
	const activeTab =
		pathname === '/'
			? '/'
			: pathname === '/wallet'
				? 'wallet'
				: pathname === '/insights'
					? 'insights'
					: pathname === '/settings'
						? 'settings'
						: // On 404 routes we don't highlight any tab
							'none'

	return (
		<Tabs value={activeTab} className={cn('w-max', className)}>
			<TabsList className='relative flex rounded-full bg-dock-gradient py-6 px-1.5 backdrop-blur-2xl ring-1 ring-white/[0.08] shadow-[0_12px_36px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.10)]'>
				<GradientBorderFromTop />

				<DockTrigger value='/' to='/' Icon={HomeIcon} label='Home' active={activeTab === '/'} onIntent={prefetchHome} />
				<DockTrigger
					value='wallet'
					to='/wallet'
					Icon={WalletIcon}
					label='Wallet'
					active={activeTab === 'wallet'}
					onIntent={prefetchWallet}
					badge={walletUnread > 0}
				/>
				<DockTrigger
					value='insights'
					to='/insights'
					Icon={InsightsIcon}
					label='Insights'
					active={activeTab === 'insights'}
					onIntent={prefetchInsights}
				/>
				<DockTrigger
					value='settings'
					to='/settings'
					Icon={SettingsIcon}
					label='Settings'
					active={activeTab === 'settings'}
					onIntent={prefetchSettings}
				/>
			</TabsList>
		</Tabs>
	)
}

function DockTrigger({
	value,
	to,
	Icon,
	label,
	active,
	onIntent,
	badge = false,
}: {
	value: string
	to: string
	Icon: React.FC<React.SVGProps<SVGSVGElement>>
	label: string
	active: boolean
	onIntent?: () => void
	badge?: boolean
}) {
	return (
		<TabsTrigger
			value={value}
			asChild
			className='cursor-pointer rounded-full py-4.5 px-3 data-[state=active]:bg-transparent transition-colors'
		>
			<NavLink
				to={to}
				onMouseEnter={onIntent}
				onFocus={onIntent}
				className='group relative inline-flex items-center gap-1 rounded-full text-white/65 hover:text-white/90 transition-colors data-[state=active]:text-[#FF9F2D] data-[state=active]:delay-[200ms]'
			>
				{/* This is the sliding pill that only exists inside the active trigger, and is used to create the illusion of a pill sliding between the tabs.*/}
				{active && (
					<motion.span
						layoutId='dock-pill'
						className='absolute inset-0 -z-10 rounded-full bg-[#F7931A]/15 ring-1 ring-[#F7931A]/30'
						transition={{type: 'tween', ease: 'easeInOut', duration: 0.2}}
					>
						<GradientBorderFromTop />
					</motion.span>
				)}

				{/* icon: only rendered when active, but animates in/out smoothly */}
				<motion.div
					layout
					initial={false}
					animate={active ? 'show' : 'hide'}
					variants={{
						show: {width: 18, opacity: 1, marginRight: 0},
						hide: {width: 0, opacity: 0, marginRight: 0},
					}}
					transition={{duration: 0.15}}
					className='overflow-hidden flex-shrink-0'
				>
					{active && <Icon className='h-[18px] w-[18px]' />}
				</motion.div>

				<span className='text-[12px] font-[400]'>{label}</span>
				{badge && !active && (
					<span
						aria-label='New wallet activity'
						className='w-1.5 h-1.5 rounded-full bg-[#3DD68C] shadow-[0_0_6px_#3DD68C]'
					/>
				)}
			</NavLink>
		</TabsTrigger>
	)
}

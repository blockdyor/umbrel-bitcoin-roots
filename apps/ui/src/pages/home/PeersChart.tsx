import {useId, useState} from 'react'

import {Card, CardHeader, CardTitle, CardContent} from '@/components/ui/card'
import {usePeerCount} from '@/hooks/usePeers'

const NETWORK_CONFIG = {
	clearnet: {label: 'Clearnet', color: '#F7931A', gradStart: '#FFA93A', gradEnd: '#E07700'},
	tor: {label: 'Tor', color: '#E15364', gradStart: '#F26678', gradEnd: '#C4384B'},
	i2p: {label: 'I2P', color: '#7A4848', gradStart: '#965F5F', gradEnd: '#613838'},
} as const

type NetworkKey = keyof typeof NETWORK_CONFIG

const CX = 75
const CY = 75
const INNER_R = 48
const OUTER_R = 65
const ACTIVE_OUTER_R = 68
const PAD_DEG = 3.2
const CORNER_RADIUS = 4

function polar(r: number, angleDeg: number): [number, number] {
	const rad = ((angleDeg - 90) * Math.PI) / 180
	return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)]
}

// Smooth rounded-corner annular sector (matches Recharts Sector cornerRadius geometry without loading Recharts).
function roundedDonutArcPath(innerR: number, outerR: number, startDeg: number, endDeg: number): string {
	const sweep = Math.max(0.4, endDeg - startDeg)
	const sweepRad = (sweep * Math.PI) / 180
	const thickness = outerR - innerR
	const rc = Math.min(CORNER_RADIUS, thickness / 2.2, (sweepRad * innerR) / 2.4)

	const daOut = ((rc / outerR) * 180) / Math.PI
	const daIn = ((rc / innerR) * 180) / Math.PI
	const outerLargeArc = sweep - 2 * daOut > 180 ? 1 : 0
	const innerLargeArc = sweep - 2 * daIn > 180 ? 1 : 0

	const [p0x, p0y] = polar(outerR - rc, startDeg)
	const [c1x, c1y] = polar(outerR, startDeg)
	const [p1x, p1y] = polar(outerR, startDeg + daOut)

	const [p2x, p2y] = polar(outerR, endDeg - daOut)
	const [c2x, c2y] = polar(outerR, endDeg)
	const [p3x, p3y] = polar(outerR - rc, endDeg)

	const [p4x, p4y] = polar(innerR + rc, endDeg)
	const [c3x, c3y] = polar(innerR, endDeg)
	const [p5x, p5y] = polar(innerR, endDeg - daIn)

	const [p6x, p6y] = polar(innerR, startDeg + daIn)
	const [c4x, c4y] = polar(innerR, startDeg)
	const [p7x, p7y] = polar(innerR + rc, startDeg)

	return [
		`M ${p0x.toFixed(2)} ${p0y.toFixed(2)}`,
		`Q ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${p1x.toFixed(2)} ${p1y.toFixed(2)}`,
		`A ${outerR} ${outerR} 0 ${outerLargeArc} 1 ${p2x.toFixed(2)} ${p2y.toFixed(2)}`,
		`Q ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p3x.toFixed(2)} ${p3y.toFixed(2)}`,
		`L ${p4x.toFixed(2)} ${p4y.toFixed(2)}`,
		`Q ${c3x.toFixed(2)} ${c3y.toFixed(2)} ${p5x.toFixed(2)} ${p5y.toFixed(2)}`,
		`A ${innerR} ${innerR} 0 ${innerLargeArc} 0 ${p6x.toFixed(2)} ${p6y.toFixed(2)}`,
		`Q ${c4x.toFixed(2)} ${c4y.toFixed(2)} ${p7x.toFixed(2)} ${p7y.toFixed(2)}`,
		'Z',
	].join(' ')
}

export default function PeersChart() {
	const {data: counts, isError, isPaused} = usePeerCount()
	const data = isError || isPaused || !counts?.byNetwork ? undefined : counts
	const [activeIndex, setActiveIndex] = useState<number | null>(null)
	const gradPrefix = useId().replace(/:/g, '')

	const torTotal = data?.byNetwork['onion']?.total ?? 0
	const i2pTotal = data?.byNetwork['i2p']?.total ?? 0
	const clearnetTotal = Object.entries(data?.byNetwork ?? {}).reduce(
		(acc, [key, bucket]) => (key === 'onion' || key === 'i2p' ? acc : acc + bucket?.total),
		0,
	)

	const totalPeers = data?.total ?? 0

	const chartData: {network: NetworkKey; total: number; color: string}[] = [
		{network: 'clearnet', total: clearnetTotal, color: NETWORK_CONFIG.clearnet.color},
		{network: 'tor', total: torTotal, color: NETWORK_CONFIG.tor.color},
		{network: 'i2p', total: i2pTotal, color: NETWORK_CONFIG.i2p.color},
	]

	const nonZero = chartData.map((item, idx) => ({...item, idx})).filter((item) => item.total > 0)
	const nonZeroSum = nonZero.reduce((sum, item) => sum + item.total, 0)

	const slices: {
		idx: number
		network: NetworkKey
		color: string
		startDeg: number
		endDeg: number
		fullRing: boolean
	}[] = []
	if (nonZeroSum > 0) {
		const useGap = nonZero.length > 1
		let cursor = 0
		for (const item of nonZero) {
			const span = (item.total / nonZeroSum) * 360
			const pad = useGap ? Math.min(PAD_DEG, span * 0.32) : 0
			const startDeg = cursor + pad / 2
			const endDeg = cursor + span - pad / 2
			slices.push({
				idx: item.idx,
				network: item.network,
				color: item.color,
				startDeg,
				endDeg,
				fullRing: !useGap && span >= 359.9,
			})
			cursor += span
		}
	}

	const centerValue = activeIndex !== null ? (chartData[activeIndex]?.total ?? 0) : totalPeers
	const centerLabel = activeIndex !== null ? NETWORK_CONFIG[chartData[activeIndex]?.network]?.label : 'Peers'

	return (
		<Card className='flex flex-col gap-3 bg-transparent border-none p-0 shadow-none'>
			<CardHeader className='md:items-center md:justify-center p-0'>
				<CardTitle className='font-outfit text-[16px] font-[500] bg-[linear-gradient(180deg,#ffffff_0%,rgba(255,255,255,0.68)_100%)] bg-clip-text text-transparent'>
					Connections
				</CardTitle>
			</CardHeader>

			<CardContent className='flex flex-1 flex-row-reverse md:flex-col items-center pb-0 gap-6 md:gap-4 p-0'>
				<div className='w-[150px] h-[150px] flex items-center justify-center'>
					<svg
						viewBox='0 0 150 150'
						className='w-full h-full overflow-visible'
						role='img'
						aria-label='Peer connections'
					>
						<defs>
							{(Object.keys(NETWORK_CONFIG) as NetworkKey[]).map((key) => (
								<linearGradient key={key} id={`${gradPrefix}-${key}`} x1='0%' y1='0%' x2='0%' y2='100%'>
									<stop offset='0%' stopColor={NETWORK_CONFIG[key].gradStart} />
									<stop offset='100%' stopColor={NETWORK_CONFIG[key].gradEnd} />
								</linearGradient>
							))}
						</defs>

						{/* Subtle carved track behind slices */}
						<circle
							cx={CX}
							cy={CY}
							r={(INNER_R + OUTER_R) / 2}
							fill='none'
							stroke='rgba(255,255,255,0.045)'
							strokeWidth={OUTER_R - INNER_R}
						/>

						{slices.map((slice) => {
							const isActive = activeIndex === slice.idx
							const isDimmed = activeIndex !== null && !isActive
							const outerR = isActive ? ACTIVE_OUTER_R : OUTER_R
							const fillUrl = `url(#${gradPrefix}-${slice.network})`
							const style = {
								filter: isActive ? `drop-shadow(0 0 7px ${slice.color}99)` : `drop-shadow(0 1px 2px rgba(0,0,0,0.45))`,
								opacity: isDimmed ? 0.55 : 1,
								transition: 'opacity 180ms ease, filter 180ms ease',
							}

							if (slice.fullRing) {
								const midR = (INNER_R + outerR) / 2
								return (
									<circle
										key={slice.network}
										cx={CX}
										cy={CY}
										r={midR}
										fill='none'
										stroke={fillUrl}
										strokeWidth={outerR - INNER_R}
										className='cursor-pointer'
										style={style}
										onMouseEnter={() => setActiveIndex(slice.idx)}
										onMouseLeave={() => setActiveIndex(null)}
									/>
								)
							}
							return (
								<path
									key={slice.network}
									d={roundedDonutArcPath(INNER_R, outerR, slice.startDeg, slice.endDeg)}
									fill={fillUrl}
									stroke='rgba(255,255,255,0.12)'
									strokeWidth={0.5}
									className='cursor-pointer'
									style={style}
									onMouseEnter={() => setActiveIndex(slice.idx)}
									onMouseLeave={() => setActiveIndex(null)}
								/>
							)
						})}

						<g className='pointer-events-none select-none'>
							<text
								x={CX}
								y={CY}
								textAnchor='middle'
								dominantBaseline='middle'
								className='font-outfit fill-white text-[16px] font-[400]'
							>
								{data ? centerValue.toLocaleString() : '—'}
							</text>
							{centerLabel && (
								<text
									x={CX}
									y={CY + 16}
									textAnchor='middle'
									dominantBaseline='middle'
									className='font-outfit fill-white text-[10px] font-[400] opacity-80'
								>
									{data ? centerLabel : 'Unknown'}
								</text>
							)}
						</g>
					</svg>
				</div>

				<ul className='flex flex-col items-center gap-1 text-[12px] w-full max-w-[10.5rem]'>
					{chartData.map((entry, index) => {
						const config = NETWORK_CONFIG[entry.network]
						const hovered = index === activeIndex
						return (
							<li
								key={entry.network}
								onMouseEnter={() => setActiveIndex(index)}
								onMouseLeave={() => setActiveIndex(null)}
								className={`flex w-full justify-between items-center gap-3 cursor-pointer select-none rounded-lg px-2 py-1 transition-colors duration-150 ${
									hovered ? 'bg-white/[0.06]' : 'hover:bg-white/[0.04]'
								}`}
							>
								<span className='flex items-center gap-2'>
									<span
										className='h-2 w-2 rounded-full shrink-0 transition-transform duration-150'
										style={{
											background: config.color,
											boxShadow: hovered ? `0 0 8px ${config.color}` : `0 0 4px ${config.color}55`,
											transform: hovered ? 'scale(1.2)' : undefined,
										}}
									/>
									<span className={`capitalize transition-colors ${hovered ? 'text-white' : 'text-white/65'}`}>
										{config.label}
									</span>
								</span>
								<span className={`tabular-nums transition-colors ${hovered ? 'text-white' : 'text-white/60'}`}>
									{data ? entry.total : '—'}
								</span>
							</li>
						)
					})}
				</ul>
			</CardContent>
		</Card>
	)
}

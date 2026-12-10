import {useState} from 'react'

import {Card, CardHeader, CardTitle, CardContent} from '@/components/ui/card'
import {usePeerCount} from '@/hooks/usePeers'

const NETWORK_CONFIG = {
	clearnet: {label: 'Clearnet', color: '#F7931A'},
	tor: {label: 'Tor', color: '#E15364'},
	i2p: {label: 'I2P', color: '#7A4848'},
} as const

type NetworkKey = keyof typeof NETWORK_CONFIG

const CX = 75
const CY = 75
const INNER_R = 48
const OUTER_R = 65
const ACTIVE_OUTER_R = 68
const PAD_DEG = 2.5

function polar(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
	const rad = ((angleDeg - 90) * Math.PI) / 180
	return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]
}

function donutArcPath(innerR: number, outerR: number, startDeg: number, endDeg: number): string {
	const sweep = Math.max(0.1, endDeg - startDeg)
	const largeArc = sweep > 180 ? 1 : 0
	const [x1, y1] = polar(CX, CY, outerR, startDeg)
	const [x2, y2] = polar(CX, CY, outerR, endDeg)
	const [x3, y3] = polar(CX, CY, innerR, endDeg)
	const [x4, y4] = polar(CX, CY, innerR, startDeg)
	return [
		`M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
		`A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
		`L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
		`A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
		'Z',
	].join(' ')
}

export default function PeersChart() {
	const {data} = usePeerCount()
	const [activeIndex, setActiveIndex] = useState<number | null>(null)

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
			const pad = useGap ? Math.min(PAD_DEG, span * 0.35) : 0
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

	const glowStyle = (color: string) => ({
		filter: `drop-shadow(0 0 4px ${color})`,
	})

	return (
		<Card className='flex flex-col bg-transparent border-none p-0'>
			<CardHeader className='md:items-center md:justify-center p-0 -mb-4 md:mb-0'>
				<CardTitle className='font-outfit text-[16px] font-[500] bg-[linear-gradient(180deg,#ffffff_0%,rgba(255,255,255,0.64)_100%)] bg-clip-text text-transparent'>
					Connections
				</CardTitle>
			</CardHeader>

			<CardContent className='flex flex-1 flex-row-reverse md:flex-col items-center pb-0 gap-8 p-0'>
				<div className='w-[150px] h-[150px] md:mt-[-10px] mt-[-30px] flex items-center justify-center'>
					<svg
						viewBox='0 0 150 150'
						className='w-full h-full overflow-visible'
						role='img'
						aria-label='Peer connections'
					>
						{slices.length === 0 ? (
							<circle
								cx={CX}
								cy={CY}
								r={(INNER_R + OUTER_R) / 2}
								fill='none'
								stroke='hsl(0 0% 20%)'
								strokeWidth={OUTER_R - INNER_R}
							/>
						) : (
							slices.map((slice) => {
								const isActive = activeIndex === slice.idx
								const outerR = isActive ? ACTIVE_OUTER_R : OUTER_R
								if (slice.fullRing) {
									const midR = (INNER_R + outerR) / 2
									return (
										<circle
											key={slice.network}
											cx={CX}
											cy={CY}
											r={midR}
											fill='none'
											stroke={slice.color}
											strokeWidth={outerR - INNER_R}
											className='cursor-pointer transition-all duration-150'
											style={isActive ? glowStyle(slice.color) : undefined}
											onMouseEnter={() => setActiveIndex(slice.idx)}
											onMouseLeave={() => setActiveIndex(null)}
										/>
									)
								}
								return (
									<path
										key={slice.network}
										d={donutArcPath(INNER_R, outerR, slice.startDeg, slice.endDeg)}
										fill={slice.color}
										className='cursor-pointer transition-all duration-150'
										style={isActive ? glowStyle(slice.color) : undefined}
										onMouseEnter={() => setActiveIndex(slice.idx)}
										onMouseLeave={() => setActiveIndex(null)}
									/>
								)
							})
						)}

						<g className='pointer-events-none select-none'>
							<text
								x={CX}
								y={CY}
								textAnchor='middle'
								dominantBaseline='middle'
								className='font-outfit fill-white text-[16px] font-[400]'
							>
								{centerValue.toLocaleString()}
							</text>
							{centerLabel && (
								<text
									x={CX}
									y={CY + 16}
									textAnchor='middle'
									dominantBaseline='middle'
									className='font-outfit fill-white text-[10px] font-[400] opacity-80'
								>
									{centerLabel}
								</text>
							)}
						</g>
					</svg>
				</div>

				<ul className='flex flex-col items-center gap-2 text-[12px]'>
					{chartData.map((entry, index) => {
						const config = NETWORK_CONFIG[entry.network]
						const hovered = index === activeIndex
						return (
							<li
								key={entry.network}
								onMouseEnter={() => setActiveIndex(index)}
								onMouseLeave={() => setActiveIndex(null)}
								className='flex w-full max-w-[10rem] justify-between items-center gap-4 cursor-pointer select-none'
								style={hovered ? glowStyle(config.color) : undefined}
							>
								<span className='flex items-center gap-1'>
									<span className='h-3 w-3 rounded-sm border border-white/20' style={{background: config.color}} />
									<span className='capitalize text-white/60'>{config.label}</span>
								</span>
								<span className='text-white/40'>{entry.total}</span>
							</li>
						)
					})}
				</ul>
			</CardContent>
		</Card>
	)
}

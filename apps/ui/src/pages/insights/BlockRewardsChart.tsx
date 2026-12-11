import {useDeferredValue, useId, useMemo} from 'react'
import {BarChart, Bar, CartesianGrid, XAxis, YAxis} from 'recharts'
import {formatDistanceStrict} from 'date-fns'

import {ChartContainer, ChartTooltip} from '@/components/ui/chart'

import {ChartCard, DEFAULT_GRID_PROPS, DEFAULT_CHART_MARGIN, makeXAxis, makeYAxis} from './ChartDefaults'
import {sliceLast24h, calculateHoursAgo, hoursToMs, satsToBTC} from '@/lib/chartHelpers'

import {useBlocks} from '@/hooks/useBlocks'
import {useSyncStage} from '@/hooks/useSyncStatus'
import {isSyncingStage} from '@/lib/sync-progress'

const SERIES = {
	subsidy: {label: 'Subsidy', color: 'rgba(247,147,26,0.42)'},
	fees: {label: 'Fees', color: '#F7931A'},
} as const

export default function RewardsChart() {
	// ID for the data series gradient
	const fillId = useId()

	// Determine if we're still in IBD (we won't query for data in IBD)
	const stage = useSyncStage()
	const inIBD = isSyncingStage(stage)

	// 144 blocks is exactly 24 hours at 1 block per 10 min.
	// 200 blocks ensures we have 24 hours of data even at worst-case historical block times
	const {data: raw = [], isLoading} = useBlocks({limit: 200, stage})

	const chartData = useMemo(() => {
		const {slice} = sliceLast24h(raw)
		return slice.map(({height, subsidySat, feesSat, time}) => ({
			block: height,
			hoursAgo: calculateHoursAgo(time),
			subsidyBTC: satsToBTC(subsidySat),
			feesBTC: satsToBTC(feesSat),
		}))
	}, [raw])

	// Defer the data to avoid blocking the main thread and allow the chart to render immediately and the dock tab to animate smoothly
	const deferredData = useDeferredValue(chartData)

	const legend = (
		<div className='flex items-center gap-4 text-white/60 text-[12px]'>
			{Object.entries(SERIES).map(([k, {label, color}]) => (
				<div key={k} className='flex items-center gap-2'>
					<div className='h-2 w-2 rounded-[2px]' style={{background: color}} />
					<span>{label}</span>
				</div>
			))}
		</div>
	)

	return (
		<ChartCard title='Block Rewards' legend={legend} loading={isLoading || stage === 'loading'} syncing={inIBD}>
			<ChartContainer config={SERIES}>
				<BarChart data={deferredData} margin={DEFAULT_CHART_MARGIN} barCategoryGap={1} barSize={8}>
					{/* Gradient definitions */}
					<defs>
						<linearGradient id={fillId} x1='0' y1='0' x2='0' y2='1'>
							<stop offset='0%' stopColor='rgba(247,147,26,0.45)' />
							<stop offset='86.44%' stopColor='rgba(247,147,26,0.02)' />
						</linearGradient>
					</defs>

					{/* TODO: modularize this tooltip */}
					<ChartTooltip
						cursor={false}
						wrapperStyle={{outline: 'none'}} // remove default focus ring
						content={({active, payload}) => {
							if (!active || !payload?.length) return null

							const d = payload[0].payload
							const ageMs = hoursToMs(d.hoursAgo)

							return (
								<div className='rounded-lg border border-white/10 bg-[#1B1717]/95 backdrop-blur-md p-2.5 text-[12px] text-white shadow-lg'>
									{/* Tooltip header*/}
									<div className='border-b border-white/10 pb-1 mb-1'>
										{/* Block height*/}
										<div className='flex items-center gap-2 '>
											<span className='text-white/60'>Block</span>
											<span className='ml-auto font-mono tabular-nums'>{d.block}</span>
										</div>

										{/* Age (hours ago) */}
										<div className='flex items-center gap-2'>
											<span className='text-white/60'>Age</span>
											<span className='ml-auto font-mono tabular-nums'>{formatDistanceStrict(0, ageMs)}</span>
										</div>
									</div>

									{/* Rewards breakdown */}
									<div className='flex items-center gap-2'>
										<div className='h-2 w-2 rounded-[2px]' style={{backgroundColor: 'rgba(247,147,26,0.42)'}} />
										<span className='text-white/60'>Subsidy</span>
										<span className='ml-auto font-mono tabular-nums'>{d.subsidyBTC.toFixed(3)}</span>
									</div>

									<div className='flex items-center gap-2'>
										<div className='h-2 w-2 rounded-[2px]' style={{backgroundColor: '#F7931A'}} />
										<span className='text-white/60'>Fees</span>
										<span className='ml-auto font-mono tabular-nums'>{d.feesBTC.toFixed(3)}</span>
									</div>
								</div>
							)
						}}
					/>

					{/* axes / grid / data */}
					<CartesianGrid {...DEFAULT_GRID_PROPS} />

					<YAxis {...makeYAxis('Bitcoin')} domain={[0, (dataMax: number) => Math.ceil(dataMax)]} />
					<XAxis
						{...makeXAxis(`Last 24h`)}
						dataKey='block'
						type='category'
						interval='preserveStartEnd'
						minTickGap={60}
						tickFormatter={(v) => Number(v).toLocaleString()}
					/>

					<Bar
						dataKey='subsidyBTC'
						stackId='a'
						fill={`url(#${fillId})`}
						// radius={[0, 0, 4, 4]}
						isAnimationActive={false}
					/>
					<Bar dataKey='feesBTC' stackId='a' fill='#F7931A' radius={[2, 2, 0, 0]} isAnimationActive={false} />
				</BarChart>
			</ChartContainer>
		</ChartCard>
	)
}

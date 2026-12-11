export default function Background() {
	return (
		<div
			className='fixed inset-0 -z-10'
			style={{
				background:
					'radial-gradient(circle at top left, rgba(247, 147, 26, 0.14), transparent 32%), ' +
					'radial-gradient(circle at top right, rgba(196, 98, 36, 0.10), transparent 28%), ' +
					'linear-gradient(180deg, #171717 0%, #1A1616 100%)',
			}}
		/>
	)
}

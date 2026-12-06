// Main Blocks component with 3D scene
import {memo, useCallback, useEffect, useState} from 'react'
import {Canvas} from '@react-three/fiber'
import {Scene} from './Scene.js'

const CAMERA_CONFIG = {position: [0, 0, 8] as [number, number, number], zoom: 50}
const GL_CONFIG = {powerPreference: 'default' as const}

export default memo(function Blocks() {
	const [isHidden, setIsHidden] = useState(() => document.hidden)
	const [isReady, setIsReady] = useState(false)
	const handleReady = useCallback(() => setIsReady(true), [])

	useEffect(() => {
		const onVisibilityChange = () => setIsHidden(document.hidden)
		document.addEventListener('visibilitychange', onVisibilityChange)
		return () => document.removeEventListener('visibilitychange', onVisibilityChange)
	}, [])

	return (
		<div
			className={`w-[768px] h-[180px] overflow-hidden transition-opacity duration-300 ease-out ${
				isReady ? 'opacity-100' : 'opacity-0'
			}`}
		>
			<Canvas
				orthographic
				dpr={[1, 1.5]}
				frameloop={isHidden ? 'never' : 'always'}
				camera={CAMERA_CONFIG}
				gl={GL_CONFIG}
			>
				<Scene onReady={handleReady} />
			</Canvas>
		</div>
	)
})

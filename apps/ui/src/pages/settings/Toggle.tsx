import {Switch} from '@/components/ui/switch'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'

interface ToggleProps {
	name: string
	checked: boolean
	disabled?: boolean
	onToggle: (v: boolean) => void
	disabledMessage?: string
}

export default function Toggle({name, checked, disabled, onToggle, disabledMessage}: ToggleProps) {
	const core = (
		<Switch
			name={name}
			checked={checked}
			onCheckedChange={onToggle}
			disabled={disabled}
			className='cursor-pointer h-[20px] w-[36px] border-2 border-transparent
                 data-[state=unchecked]:bg-[#342E2E] dark:data-[state=unchecked]:bg-[#342E2E]
                 data-[state=checked]:bg-[#F7931A] dark:data-[state=checked]:bg-[#F7931A]
                 data-disabled:bg-[#241F1F] dark:data-disabled:bg-[#241F1F]
                 [&>[data-state]]:bg-white dark:[&>[data-state=unchecked]]:bg-white/90 dark:[&>[data-state=checked]]:bg-white
                 [&>[data-state]]:shadow-sm
                 [&>[data-state=checked]]:translate-x-4'
		/>
	)

	// show tooltip only when disabled AND we have a message
	if (disabled && disabledMessage) {
		return (
			<TooltipProvider delayDuration={300}>
				<Tooltip>
					<TooltipTrigger asChild>{core}</TooltipTrigger>
					<TooltipContent side='left' className='max-w-xs text-center'>
						{disabledMessage}
					</TooltipContent>
				</Tooltip>
			</TooltipProvider>
		)
	}
	return core
}

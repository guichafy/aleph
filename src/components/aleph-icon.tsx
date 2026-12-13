import type { SVGProps } from "react";
import { arch, point } from "@/lib/aleph-mark";

export function AlephIcon(props: SVGProps<SVGSVGElement>) {
	return (
		<svg
			viewBox="0 0 100 100"
			fill="currentColor"
			aria-hidden="true"
			{...props}
		>
			<path
				d={arch}
				fill="none"
				stroke="currentColor"
				strokeWidth="14"
				strokeLinecap="round"
			/>
			<circle {...point} />
		</svg>
	);
}

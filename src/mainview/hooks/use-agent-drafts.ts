import { useCallback, useState } from "react";
import type { AgentKind } from "@/shared/agent-protocol";
import type { AgentDraftOptions } from "../components/agent-composer";
import { agentForProviderId } from "../providers/agent-sessions";
import type { ResultAction, SearchProvider } from "../providers/types";

interface Draft {
	text: string;
	options?: AgentDraftOptions;
	pending: boolean;
}

// Switching tabs unmounts the composer. Keep each agent's draft in memory,
// including a pending submission, so returning cannot resend the same prompt.
export function useAgentDrafts(
	agent: AgentKind | null,
	providers: SearchProvider[],
	showProvider: (id: string) => boolean,
) {
	const [drafts, setDrafts] = useState<Record<AgentKind, Draft>>({
		claude: { text: "", pending: false },
		codex: { text: "", pending: false },
		devin: { text: "", pending: false },
	});
	const update = useCallback(
		(patch: Partial<Draft>) => {
			if (!agent) return;
			setDrafts((previous) => ({
				...previous,
				[agent]: { ...previous[agent], ...patch },
			}));
		},
		[agent],
	);
	const rememberOptions = useCallback(
		(options: AgentDraftOptions) => update({ options }),
		[update],
	);
	const reviewActions = useCallback(
		(title: string, url: string): ResultAction[] => {
			return providers.flatMap((provider) => {
				const target = agentForProviderId(provider.id);
				if (!target) return [];
				return [
					{
						label:
							"Preparar revisão no " +
							(target === "claude" ? "Claude" : provider.label),
						kind: "open" as const,
						run: () => {
							if (!showProvider(target)) return false;
							const prompt = [
								"Revise este pull request e destaque riscos e testes necessários.",
								"",
								`Título: ${title}`,
								url,
							].join("\n");
							setDrafts((previous) => {
								const draft = previous[target];
								const text = [draft.text, prompt].filter(Boolean).join("\n\n");
								return { ...previous, [target]: { ...draft, text } };
							});
						},
					},
				];
			});
		},
		[providers, showProvider],
	);
	const draft = agent ? drafts[agent] : undefined;
	function created() {
		if (!agent || !draft) return;
		// A PR may have been appended to this agent's draft during the RPC.
		setDrafts((current) => {
			const latest = current[agent];
			const text =
				latest.text === draft.text
					? ""
					: latest.text.startsWith(`${draft.text}\n\n`)
						? latest.text.slice(draft.text.length + 2)
						: latest.text;
			return {
				...current,
				[agent]: {
					...latest,
					text,
					...(agent === "devin" && { options: undefined }),
				},
			};
		});
	}
	return { draft, update, rememberOptions, reviewActions, created };
}

import {
	ArrowUpRight,
	BookMarked,
	BookOpen,
	FolderCheck,
	GitBranch,
	History,
	LockKeyhole,
	Star,
} from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { RepoPreview, RepoRow } from "@/shared/github-rpc";
import { rpc } from "../providers/rpc";

const GitHubReadme = lazy(() => import("./github-readme"));

const stars = new Intl.NumberFormat("pt-BR", {
	notation: "compact",
	maximumFractionDigits: 1,
});
const date = new Intl.DateTimeFormat("pt-BR", {
	day: "numeric",
	month: "short",
	year: "numeric",
});
function GitHubPreviewContent({
	row,
	link,
	openUrl,
}: {
	row: RepoRow;
	link: () => void;
	openUrl: (url: string) => void;
}) {
	const [preview, setPreview] = useState<RepoPreview | null>();
	useEffect(() => {
		let active = true;
		const timer = setTimeout(async () => {
			try {
				const result = await rpc.request.githubPreview({ ref: row.ref });
				if (active) setPreview(result);
			} catch {
				if (active) setPreview(null);
			}
		}, 180);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [row.ref]);
	const info = preview?.info ?? row.info;
	const Icon = info?.private ? LockKeyhole : info ? BookMarked : FolderCheck;
	const updated = info?.updatedAt ? Date.parse(info.updatedAt) : Number.NaN;
	return (
		<aside
			aria-label="Prévia do repositório"
			className="flex min-w-0 flex-col gap-3 overflow-y-auto border-l border-border/60 px-4 py-4 text-[13px]"
		>
			<div className="flex items-center gap-2 font-semibold text-base [overflow-wrap:anywhere]">
				<Icon aria-hidden className="size-4 shrink-0 text-primary" />
				{info?.fullName ?? row.name}
				{info?.private && (
					<span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
						Privado
					</span>
				)}
			</div>
			{info?.description && <p className="break-words">{info.description}</p>}
			{info && (
				<div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground [&>span]:inline-flex [&>span]:items-center [&>span]:gap-1 [&_svg]:size-3.5">
					{info.language && (
						<span>
							<span className="size-2 rounded-full bg-primary/80" />
							{info.language}
						</span>
					)}
					<span>
						<Star aria-label="Estrelas" className="text-warning" />
						{stars.format(info.stars)}
					</span>
					{info.branch && (
						<span className="break-all">
							<GitBranch className="shrink-0" />
							{info.branch}
						</span>
					)}
					{Number.isFinite(updated) && (
						<span>
							<History aria-label="Última atualização" />
							{date.format(updated)}
						</span>
					)}
				</div>
			)}
			{row.path && (
				<p className="flex items-start gap-1.5 break-all font-mono text-xs text-emerald-700 dark:text-emerald-300">
					<FolderCheck className="size-4 shrink-0" />
					{row.path}
				</p>
			)}
			{info && (
				<div className="shrink-0 border-t border-border/60 pt-2">
					<h3 className="mb-1.5 flex items-center gap-1.5 font-medium">
						<BookOpen className="size-3.5" />
						README
					</h3>
					{preview?.readme.trim() ? (
						<Suspense fallback="Carregando…">
							<GitHubReadme
								repoRef={row.ref}
								markdown={preview.readme}
								info={info}
								openUrl={openUrl}
							/>
							{preview.truncated && (
								<p className="mt-3 text-xs text-muted-foreground">
									Prévia parcial. Abra o GitHub para ler o README completo.
								</p>
							)}
						</Suspense>
					) : (
						<p className="text-xs text-muted-foreground">
							{preview === undefined
								? "Carregando…"
								: preview === null
									? "Não foi possível carregar o README."
									: "Sem prévia disponível."}
						</p>
					)}
				</div>
			)}
			<div className="mt-auto flex shrink-0 flex-wrap gap-2">
				{info && (
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => openUrl(`https://github.com/${info.fullName}`)}
					>
						<ArrowUpRight />
						GitHub
					</Button>
				)}
				<Button type="button" variant="outline" size="sm" onClick={link}>
					{row.path ? "Localizar outra pasta…" : "Já tenho um clone"}
				</Button>
			</div>
		</aside>
	);
}

export function GitHubPreview(
	props: Parameters<typeof GitHubPreviewContent>[0],
) {
	return <GitHubPreviewContent key={props.row.ref} {...props} />;
}

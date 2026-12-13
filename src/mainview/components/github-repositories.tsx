import {
	BookMarked,
	ChevronRight,
	CodeXml,
	Download,
	FolderCheck,
	LoaderCircle,
	LockKeyhole,
	X,
} from "lucide-react";
import {
	type KeyboardEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type {
	AccountAction,
	ConnectionStatus,
	RepoRow,
	RepositorySettings,
} from "@/shared/github-rpc";
import { githubError, useGitHubPages } from "../hooks/use-github-pages";
import { useGitHubProject } from "../hooks/use-github-project";
import { useWindowShown } from "../hooks/use-window-shown";
import { actionsFor, copyAction } from "../providers/actions";
import { onGithubConnectionChange, rpc } from "../providers/rpc";
import type { SearchResult } from "../providers/types";
import { useSettings } from "../settings/settings-context";
import { GitHubPreview } from "./github-preview";
import { all, GitHubSources, type Source } from "./github-sources";
import { ResultActions } from "./result-actions";
import { SearchInput } from "./search-input";

function initialSource(
	defaults: RepositorySettings | undefined,
	status: ConnectionStatus,
): Source {
	if (defaults?.scope === "local")
		return { scope: { kind: "local" }, label: "Locais" };
	if (!status.login) return all;
	if (defaults?.scope === "stars")
		return { scope: { kind: "stars" }, label: "Stars" };
	if (defaults?.scope === "org" && defaults.organization)
		return {
			scope: { kind: "org", value: defaults.organization },
			label: defaults.organization,
		};
	if (defaults?.scope === "list" && defaults.list)
		return {
			scope: { kind: "list", value: defaults.list },
			label: "Lista padrão",
		};
	return all;
}

function Repository({
	row,
	selected,
	select,
}: {
	row: RepoRow;
	selected: boolean;
	select: () => void;
}) {
	const button = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (selected) button.current?.scrollIntoView?.({ block: "nearest" });
	}, [selected]);
	const Icon = row.info?.private ? LockKeyhole : BookMarked;
	return (
		<button
			type="button"
			ref={button}
			data-palette-result
			aria-current={selected}
			aria-label={row.name}
			onClick={select}
			className={cn(
				"flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-muted",
				selected &&
					"bg-accent shadow-[inset_3px_0_0_0_var(--primary)] hover:bg-accent",
			)}
		>
			<Icon
				className={cn(
					"size-4 shrink-0 text-muted-foreground",
					selected && "text-primary",
				)}
			/>
			<span className="min-w-0 flex-1">
				<span className="block truncate text-sm font-medium">{row.name}</span>
				<span className="block truncate text-xs text-muted-foreground">
					{row.info?.description ||
						row.path ||
						row.info?.language ||
						"Sem descrição"}
				</span>
			</span>
			{row.path && (
				<FolderCheck
					aria-label="Clone local"
					className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300"
				/>
			)}
		</button>
	);
}

export function GitHubRepositories({
	query,
	onChange,
	typePicker,
}: {
	query: string;
	onChange: (s: string) => void;
	typePicker: ReactNode;
}) {
	const { repositorySettings } = useSettings();
	const finder = repositorySettings?.editor === "finder";
	const root = useRef<HTMLDivElement>(null);
	const search = () =>
		root.current?.querySelector<HTMLInputElement>("[data-palette-search]") ??
		null;
	const focus = () => search()?.focus();
	const [connection, setConnection] = useState<ConnectionStatus | null>(null);
	const [notice, setNotice] = useState("");
	const [source, setSource] = useState<Source>(all);
	const [selectedId, select] = useState<string>();
	const [menu, setMenu] = useState<string>();
	const lastAccount = useRef(0);
	const checking = useRef(false);
	const latestGeneration = useRef(-1);
	const generation = connection?.generation;
	const connect = useCallback(
		async (action?: AccountAction) => {
			const request = ++lastAccount.current;
			checking.current = true;
			setConnection(null);
			setSource(all);
			setNotice("");
			setMenu(undefined);
			select(undefined);
			try {
				let requested = latestGeneration.current;
				let status = await rpc.request.githubConnection({ action });
				// A verification by a clone can overtake a pending account read.
				while (
					request === lastAccount.current &&
					status.generation < latestGeneration.current
				) {
					if (requested === latestGeneration.current)
						throw new Error("A conta mudou. Atualize a conexão com o GitHub.");
					requested = latestGeneration.current;
					status = await rpc.request.githubConnection({});
				}
				if (request !== lastAccount.current) return;
				if (
					!action &&
					(latestGeneration.current < 0 ||
						latestGeneration.current === status.generation)
				)
					setSource(initialSource(repositorySettings, status));
				latestGeneration.current = status.generation;
				setConnection(status);
				setNotice(status.notice ?? "");
			} catch (err) {
				if (request === lastAccount.current) setNotice(githubError(err));
			} finally {
				if (request === lastAccount.current) checking.current = false;
			}
		},
		[repositorySettings],
	);
	useEffect(() => {
		const unsubscribe = onGithubConnectionChange((next) => {
			if (next <= latestGeneration.current) return;
			latestGeneration.current = next;
			// Account selection itself emits a change while its request is pending.
			if (!checking.current) void connect();
		});
		void connect();
		return () => {
			unsubscribe();
			lastAccount.current++;
		};
	}, [connect]);
	const load = useMemo(() => {
		if (generation === undefined) return null;
		return (cursor?: string) =>
			rpc.request.githubRepositories({
				query,
				scope: source.scope,
				cursor,
				generation,
			});
	}, [generation, query, source]);
	const page = useGitHubPages(load, query.trim() ? 220 : 0);
	const rows = useMemo(
		() => Array.from(new Map(page.items.map((r) => [r.id, r])).values()),
		[page.items],
	);
	const selected = rows.find((r) => r.id === selectedId) ?? rows[0];
	const project = useGitHubProject(selected, page.refresh, focus);
	const { job, prepared } = project;
	const lastShown = useRef(-Infinity);
	useWindowShown(() => {
		const now = performance.now();
		if (project.active.current || now - lastShown.current < 100) return;
		lastShown.current = now;
		if (prepared) {
			// Returning from the native sheet may also deliver a late focus event.
			// Keep its ticket only while it still belongs to this account.
			const at = lastAccount.current;
			void rpc.request
				.githubConnection({})
				.then((status) => {
					if (at === lastAccount.current && status.generation !== generation)
						void connect();
				})
				.catch(() => {
					if (at === lastAccount.current) void connect();
				});
			return;
		}
		void connect();
	});
	function choose(next: Source) {
		setSource(next);
		select(undefined);
		setMenu(undefined);
		focus();
	}
	const running = job?.state === "running";
	const disabled = project.busy || (!selected?.path && running);
	const actions: SearchResult | undefined = selected && {
		id: selected.id,
		title: selected.name,
		primaryLabel: selected.path
			? finder
				? "Mostrar no Finder"
				: "Abrir no VS Code"
			: "Clonar…",
		onSelect: () =>
			project.execute(selected.path ? (finder ? "finder" : "open") : "clone"),
		actions: [
			...(selected.info
				? [
						{
							kind: "open" as const,
							label: "Abrir no GitHub",
							run: () =>
								rpc.request.openUrl({
									url: `https://github.com/${selected.info?.fullName}`,
								}),
						},
						copyAction(
							"Copiar URL",
							`https://github.com/${selected.info.fullName}`,
						),
					]
				: []),
			{
				kind: "open",
				label: selected.path
					? "Localizar outra pasta…"
					: "Vincular clone existente…",
				run: () => project.execute("link"),
			},
			...(selected.path
				? [
						{
							kind: "reveal" as const,
							label: finder ? "Abrir no VS Code" : "Mostrar no Finder",
							run: () => project.execute(finder ? "open" : "finder"),
						},
						{
							kind: "reveal" as const,
							label: "Desvincular do Aleph",
							run: () => project.execute("unlink"),
						},
					]
				: []),
		],
		copyTitle: true,
	};
	async function chooseAction(index: number) {
		setMenu(undefined);
		if (!actions || (index === 0 && disabled)) return;
		try {
			const ok = await actionsFor(actions)[index]?.run();
			if (ok === false) throw new Error("Não foi possível abrir o GitHub.");
		} catch (err) {
			project.setError(githubError(err));
		}
	}
	function keydown(e: KeyboardEvent<HTMLInputElement>) {
		if (
			e.defaultPrevented ||
			e.nativeEvent.isComposing ||
			e.nativeEvent.keyCode === 229 ||
			!e.currentTarget.contains(e.target as Node)
		)
			return;
		if (e.target !== search()) return;
		if (e.metaKey && e.key.toLowerCase() === "k") {
			e.preventDefault();
			setMenu(selected?.ref);
			return;
		}
		if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
		if (e.key === "Enter") {
			e.preventDefault();
			if (e.repeat) return;
			if (selected) void chooseAction(0);
			else if (page.more && !page.loading) void page.next();
		} else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			if (!selected) return;
			const i = rows.indexOf(selected) + (e.key === "ArrowDown" ? 1 : -1);
			if (rows[i]) select(rows[i].id);
			else if (i === rows.length && page.more && !page.loading)
				void page.next();
		} else if (e.key === "Escape" && query) {
			e.preventDefault();
			onChange("");
			select(undefined);
		}
	}
	const empty = !page.loading && !page.error && !page.more && !rows.length;
	const isStart = source.scope.kind === "all" && !query.trim();
	const message = project.error || notice;
	return (
		<div className="flex min-h-0 flex-1 flex-col" ref={root}>
			<div className="flex items-center gap-2 px-3 py-1">
				<SearchInput
					placeholder="Buscar repositórios…"
					value={query}
					onChange={onChange}
					onKeyDown={keydown}
				/>
				{typePicker}
			</div>
			<GitHubSources
				key={generation}
				status={connection}
				source={source}
				select={choose}
				connect={connect}
			/>
			{message && (
				<div
					role="alert"
					className="flex items-center gap-2 border-b px-4 py-1.5 text-xs"
				>
					<span className="flex-1">{message}</span>
					{project.error && selected?.path && (
						<button
							type="button"
							className="font-medium text-primary"
							onClick={() => project.execute("finder")}
						>
							Mostrar no Finder
						</button>
					)}
					<button
						type="button"
						className="text-primary"
						onClick={() => connect()}
					>
						Atualizar conta
					</button>
					<button
						type="button"
						aria-label="Dispensar aviso"
						onClick={() => {
							project.setError("");
							setNotice("");
						}}
					>
						<X className="size-4" />
					</button>
				</div>
			)}
			<div
				className={cn(
					"grid min-h-0 flex-1",
					selected ? "grid-cols-[46%_54%]" : "grid-cols-1",
				)}
			>
				<section
					className="min-h-0 overflow-y-auto p-2"
					aria-label="Resultados de repositórios"
				>
					{rows.map((row) => (
						<Repository
							key={row.id}
							row={row}
							selected={selected === row}
							select={() => {
								select(row.id);
								focus();
							}}
						/>
					))}
					{!rows.length && (
						<div
							className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-sm text-muted-foreground"
							role="status"
						>
							{page.error ? (
								<>
									{page.error}
									<Button size="sm" variant="outline" onClick={page.next}>
										Tentar novamente
									</Button>
								</>
							) : page.loading || !connection ? (
								!connection && notice ? (
									"Verifique a conexão com o GitHub."
								) : (
									"Buscando…"
								)
							) : page.more ? (
								<>
									<span>Sem correspondências nesta página.</span>
									<Button size="sm" variant="outline" onClick={page.next}>
										Buscar mais
									</Button>
								</>
							) : (
								empty && (
									<>
										<BookMarked className="size-6 opacity-70" />
										{isStart
											? connection.mode === "public"
												? "Busque um repositório público ou conecte sua conta."
												: "Busque um repositório ou escolha uma origem."
											: source.scope.kind === "local" && !query.trim()
												? "Clone ou vincule um projeto para encontrá-lo aqui."
												: "Nenhum repositório encontrado."}
										{isStart &&
											connection.mode === "public" &&
											connection.ghLogin && (
												<Button size="sm" onClick={() => connect("gh")}>
													Usar @{connection.ghLogin} do GitHub CLI
												</Button>
											)}
										{!isStart && (
											<Button
												size="sm"
												variant="outline"
												onClick={() => {
													onChange("");
													choose(all);
												}}
											>
												Limpar busca e filtros
											</Button>
										)}
									</>
								)
							)}
						</div>
					)}
					{rows.length > 0 && page.error && (
						<p role="alert" className="p-2 text-xs text-destructive">
							{page.error}
						</p>
					)}
					{rows.length > 0 && (page.more || page.error) && (
						<Button
							size="sm"
							variant="ghost"
							disabled={page.loading}
							className="w-full"
							onClick={page.next}
						>
							{page.loading
								? "Buscando…"
								: page.error
									? "Tentar novamente"
									: "Buscar mais"}
							<ChevronRight />
						</Button>
					)}
				</section>
				{selected && (
					<GitHubPreview
						row={selected}
						link={() => project.execute("link")}
						openUrl={(url) =>
							void rpc.request
								.openUrl({ url })
								.catch((err) => project.setError(githubError(err)))
						}
					/>
				)}
			</div>
			{job && (
				<div
					role="status"
					className="flex items-center gap-2 border-t border-border/60 px-4 py-2 text-xs"
				>
					{running && <LoaderCircle className="size-4 animate-spin" />}
					<span className="shrink-0">{job.message}</span>
					<span
						className="min-w-0 flex-1 truncate text-muted-foreground"
						title={job.path}
					>
						{job.path}
					</span>
					{running ? (
						<button
							className="font-medium text-primary"
							type="button"
							onClick={project.cancel}
						>
							Cancelar
						</button>
					) : (
						<button
							type="button"
							aria-label="Dispensar"
							onClick={project.dismiss}
						>
							<X className="size-4" />
						</button>
					)}
				</div>
			)}
			<div className="flex min-h-12 items-center gap-3 border-t border-border/60 px-4 py-2 text-xs text-muted-foreground">
				<span>↑ ↓ &nbsp; Navegar</span>
				{page.more && <span>Resultados parciais</span>}
				{selected && actions && (
					<>
						<button
							className="ml-auto rounded-md px-2 py-1 hover:bg-accent"
							type="button"
							onClick={() => setMenu(selected.ref)}
						>
							Ações <kbd className="ml-1">⌘K</kbd>
						</button>
						<Button
							type="button"
							size="sm"
							disabled={disabled}
							onClick={() => chooseAction(0)}
						>
							{selected.path ? <CodeXml /> : <Download />}
							{actions.primaryLabel}
							<kbd aria-hidden>↵</kbd>
						</Button>
					</>
				)}
			</div>
			{menu && menu === selected?.ref && actions && (
				<ResultActions
					result={actions}
					onDismiss={() => setMenu(undefined)}
					returnFocus={search()}
					onChoose={chooseAction}
				/>
			)}
			{prepared && selected && (
				<Dialog
					open
					onOpenChange={(open) => {
						if (!open) project.close();
					}}
				>
					<DialogContent
						className="sm:max-w-md"
						onCloseAutoFocus={(e) => {
							e.preventDefault();
							focus();
						}}
					>
						<DialogTitle>
							{prepared.kind === "clone"
								? "Clonar repositório"
								: "Vincular clone existente"}
						</DialogTitle>
						<DialogDescription className="break-words">
							{selected.name}
						</DialogDescription>
						<div className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-xs">
							{prepared.path}
						</div>
						{prepared.replaces && (
							<p className="break-all text-xs">
								O vínculo com {prepared.replaces} será substituído. Os arquivos
								serão mantidos.
							</p>
						)}
						<DialogFooter>
							<Button type="button" variant="outline" onClick={project.close}>
								Cancelar
							</Button>
							<Button
								type="button"
								disabled={project.busy}
								onClick={() => {
									// Pin even the implicit first result before the refresh can reorder it.
									select(selected.id);
									void project.execute("confirm");
								}}
							>
								{prepared.kind === "clone" ? "Clonar" : "Vincular"}
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			)}
		</div>
	);
}

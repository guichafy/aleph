import {
	Building2,
	ChevronDown,
	FolderOpen,
	List,
	RefreshCw,
	Star,
	UserRound,
} from "lucide-react";
import { useCallback, useState } from "react";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type {
	AccountAction,
	ConnectionStatus,
	RepoScope,
} from "@/shared/github-rpc";
import { useGitHubPages } from "../hooks/use-github-pages";
import { rpc } from "../providers/rpc";
import { useSettings } from "../settings/settings-context";

export type Source = { scope: RepoScope; label: string };
export const all: Source = { scope: { kind: "all" }, label: "Todos" };
const option =
	"flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-accent focus-visible:bg-accent";
function Picker({
	kind,
	generation,
	select,
}: {
	kind: "org" | "list";
	generation: number;
	select: (s: Source) => void;
}) {
	const load = useCallback(
		(cursor?: string) =>
			rpc.request.githubChoices({ kind, generation, cursor }),
		[kind, generation],
	);
	const pages = useGitHubPages(load);
	const [login, setLogin] = useState("");
	const choose = (value: string, label: string) =>
		select({ scope: { kind, value }, label });
	return (
		<>
			{kind === "org" && (
				<form
					className="flex gap-1 border-b p-1.5"
					onSubmit={(e) => {
						e.preventDefault();
						if (login.trim()) choose(login.trim(), login.trim());
					}}
				>
					<input
						autoComplete="off"
						aria-label="Nome da organização"
						placeholder="Nome da organização"
						className="min-w-0 flex-1 px-1 text-sm"
						value={login}
						maxLength={39}
						onChange={(e) => setLogin(e.target.value)}
					/>
					<button
						className="rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-accent disabled:opacity-50"
						type="submit"
						disabled={!login.trim()}
					>
						Buscar
					</button>
				</form>
			)}
			<div className="max-h-48 overflow-auto">
				{pages.items.map((item) => (
					<button
						type="button"
						className={option}
						key={item.value}
						onClick={() => choose(item.value, item.label)}
					>
						<span className="truncate">{item.label}</span>
					</button>
				))}
				{pages.loading ? (
					<p className="p-2 text-xs text-muted-foreground">Carregando…</p>
				) : pages.error ? (
					<p role="alert" className="p-2 text-xs">
						{pages.error}
					</p>
				) : !pages.items.length && !pages.more ? (
					<p className="p-2 text-xs text-muted-foreground">
						{kind === "list"
							? "Você ainda não tem listas no GitHub."
							: "Nenhuma organização encontrada."}
					</p>
				) : null}
			</div>
			{(pages.more || pages.error) && (
				<button
					type="button"
					className={option}
					disabled={pages.loading}
					onClick={pages.next}
				>
					{pages.error ? "Tentar novamente" : "Carregar mais"}
				</button>
			)}
		</>
	);
}
export function GitHubSources({
	status,
	source,
	select,
	connect,
}: {
	status: ConnectionStatus | null;
	source: Source;
	select: (s: Source) => void;
	connect: (action?: AccountAction) => void;
}) {
	const [menu, setMenu] = useState<"org" | "list" | "account" | null>(null);
	const { openDialog } = useSettings();
	function choose(s: Source) {
		setMenu(null);
		select(s);
	}
	function configure(tab: "account" | "repositories") {
		setMenu(null);
		openDialog(`plugin:github:${tab}`);
	}
	function run(action?: AccountAction) {
		setMenu(null);
		connect(action);
	}
	const active = source.scope.kind;
	function style(kind: string) {
		return cn(
			"inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-accent [&_svg]:size-3.5",
			active === kind &&
				"bg-accent text-foreground ring-1 ring-inset ring-primary/20",
		);
	}
	const personal = status?.mode !== "public" && !!status;
	function picker(kind: "org" | "list") {
		const label = kind === "org" ? "Organizações" : "Listas";
		const Icon = kind === "org" ? Building2 : List;
		return (
			<Popover
				open={menu === kind}
				onOpenChange={(open) =>
					setMenu(open ? (personal ? kind : "account") : null)
				}
			>
				<PopoverTrigger asChild>
					<button type="button" className={style(kind)}>
						<Icon />
						<span className="max-w-32 truncate">
							{active === kind ? source.label : label}
						</span>
						<ChevronDown />
					</button>
				</PopoverTrigger>
				<PopoverContent
					align="start"
					className="p-1.5"
					onCloseAutoFocus={(e) => {
						if (document.activeElement?.matches("[data-palette-search]"))
							e.preventDefault();
					}}
				>
					{status && (
						<Picker
							kind={kind}
							generation={status.generation}
							select={choose}
						/>
					)}
				</PopoverContent>
			</Popover>
		);
	}
	return (
		<div className="flex flex-wrap items-center gap-1 border-b border-border/60 px-3 pb-2.5">
			<button
				type="button"
				className={style("all")}
				onClick={() => choose(all)}
			>
				Todos
			</button>
			{picker("org")}
			<button
				type="button"
				className={style("stars")}
				onClick={() =>
					personal
						? choose({ scope: { kind: "stars" }, label: "Stars" })
						: setMenu("account")
				}
			>
				<Star />
				Stars
			</button>
			{picker("list")}
			<button
				type="button"
				className={style("local")}
				onClick={() => choose({ scope: { kind: "local" }, label: "Locais" })}
			>
				<FolderOpen />
				Locais
			</button>
			<Popover
				open={menu === "account"}
				onOpenChange={(open) => setMenu(open ? "account" : null)}
			>
				<PopoverTrigger asChild>
					<button
						type="button"
						className={cn(style("account"), "ml-auto max-w-40")}
					>
						{status?.login ? (
							<>
								<span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
								<span className="truncate">@{status.login}</span>
							</>
						) : (
							<>
								<UserRound />
								{status ? "Conectar" : "Conta"}
							</>
						)}
						<ChevronDown />
					</button>
				</PopoverTrigger>
				<PopoverContent align="end" className="max-h-72 overflow-auto p-1.5">
					<div className="mb-1 border-b px-2.5 py-2 text-xs text-muted-foreground">
						{status?.login
							? "@" +
								status.login +
								" · " +
								(status.mode === "gh" ? "GitHub CLI" : "Token salvo")
							: "Conecte uma conta para ver suas organizações, Stars e listas."}
					</div>
					{status?.ghLogin && status.mode !== "gh" && (
						<button className={option} type="button" onClick={() => run("gh")}>
							Usar @{status.ghLogin} do GitHub CLI
						</button>
					)}
					{status && !status.ghLogin && (
						<button
							className={option}
							type="button"
							onClick={() => run(status.ghInstalled ? "login" : "install")}
						>
							{status.ghInstalled
								? "Entrar pelo GitHub CLI…"
								: "Como instalar o GitHub CLI"}
						</button>
					)}
					{status?.hasToken && status.mode !== "token" && (
						<button
							className={option}
							type="button"
							onClick={() => run("token")}
						>
							Usar token salvo no Chaves
						</button>
					)}
					<button
						className={option}
						type="button"
						onClick={() => configure("account")}
					>
						Conta e token…
					</button>
					<button
						type="button"
						className={option}
						onClick={() => configure("repositories")}
					>
						Preferências de repositórios…
					</button>
					<button type="button" className={option} onClick={() => run()}>
						<RefreshCw className="size-3.5" />
						Atualizar conta
					</button>
					{personal && (
						<button
							className={option}
							type="button"
							onClick={() => run("public")}
						>
							Desconectar do Aleph
						</button>
					)}
				</PopoverContent>
			</Popover>
		</div>
	);
}

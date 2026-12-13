import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import type {
	CloneState,
	PreparedProject,
	ProjectAction,
	RepoRow,
} from "@/shared/github-rpc";
import { rpc } from "../providers/rpc";
import { githubError } from "./use-github-pages";

let dismissed: string | undefined;
// Verification can outlive this view. Until it settles the backend's status
// still describes the previous clone, or no clone at all.
let confirmation: Promise<CloneState | null> | undefined;
export function useGitHubProject(
	row: RepoRow | undefined,
	refresh: () => void,
	focus: () => void,
) {
	const [prepared, setPrepared] = useState<PreparedProject | null>(null);
	const [resuming, setResuming] = useState(confirmation);
	const [job, setJob] = useState<CloneState | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const active = useRef(false);
	const current = useRef(row?.ref);
	const running = job?.state === "running";
	useLayoutEffect(() => {
		current.current = row?.ref;
		setPrepared(null);
		setError("");
		return () => {
			current.current = undefined;
		};
	}, [row?.ref]);
	useEffect(() => {
		let ignore = false;
		let timer: ReturnType<typeof setTimeout>;
		async function poll() {
			try {
				const state = await (resuming ?? rpc.request.githubCloneState({}));
				if (!ignore && resuming && !state) refresh();
				if (ignore || !state || state.id === dismissed) return;
				if (state.state === "running") {
					setJob(state);
					timer = setTimeout(poll, 500);
				} else {
					setJob(state);
					if ((running || resuming) && state.state === "done") refresh();
				}
			} catch (err) {
				if (!ignore) {
					setError(githubError(err));
					if (running) timer = setTimeout(poll, 2000);
				}
			} finally {
				if (!ignore && resuming) setResuming(undefined);
			}
		}
		if (!job?.id || running) void poll();
		return () => {
			ignore = true;
			clearTimeout(timer);
		};
	}, [running, refresh, job?.id, resuming]);
	const cancel = async () => {
		if (!job) return;
		try {
			await rpc.request.githubCloneState({ cancel: job.id });
		} catch (err) {
			setError(githubError(err));
		}
	};
	const execute = async (action: ProjectAction | "confirm") => {
		if (
			!row ||
			active.current ||
			confirmation ||
			resuming ||
			row.ref !== current.current
		)
			return;
		active.current = true;
		setBusy(true);
		setError("");
		try {
			if (action === "confirm") {
				if (!prepared) return;
				setPrepared(null);
				confirmation = rpc.request.githubConfirmProject({
					ticket: prepared.ticket,
				});
				const state = await confirmation;
				if (state) setJob(state);
				if (state?.state !== "running") refresh();
			} else {
				const ticket = await rpc.request.githubProject(
					{ ref: row.ref, action },
					{ maxRequestTime: Infinity },
				);
				if (row.ref !== current.current) return;
				if (action === "unlink") refresh();
				if (ticket) setPrepared(ticket);
			}
		} catch (err) {
			if (row.ref === current.current) setError(githubError(err));
		} finally {
			if (action === "confirm") confirmation = undefined;
			active.current = false;
			setBusy(false);
			if (row.ref === current.current) focus();
		}
	};
	const dismiss = useCallback(() => {
		dismissed = job?.id;
		setJob(null);
	}, [job?.id]);
	return {
		busy: busy || !!resuming,
		execute,
		active,
		job,
		prepared,
		error,
		setError,
		cancel,
		dismiss,
		close: () => setPrepared(null),
	};
}

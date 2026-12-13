import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CustomFilter } from "./github/types";

const githubGetTokenStatus = vi.fn();

vi.mock("./rpc", () => ({
	rpc: { request: { githubGetTokenStatus } },
}));

const settingsMock = vi.hoisted(() => ({
	current: { github: { customFilters: [] as CustomFilter[] } },
}));
vi.mock("../settings/settings-context", () => ({
	useSettings: () => ({ settings: settingsMock.current }),
}));

const { GitHubProvider, useGitHub } = await import("./github-context");

function wrapper({ children }: { children: ReactNode }) {
	return <GitHubProvider>{children}</GitHubProvider>;
}

describe("GitHubProvider", () => {
	beforeEach(() => {
		githubGetTokenStatus.mockReset();
		settingsMock.current = { github: { customFilters: [] } };
	});

	it("defaults to native repos subtype", () => {
		githubGetTokenStatus.mockResolvedValue({ hasToken: false });
		const { result } = renderHook(() => useGitHub(), { wrapper });
		expect(result.current.activeSubType).toEqual({
			kind: "native",
			type: "repos",
		});
	});

	it("does not read the Keychain or contact GitHub when the palette mounts", () => {
		renderHook(() => useGitHub(), { wrapper });
		expect(githubGetTokenStatus).not.toHaveBeenCalled();
	});

	it("setSubType switches to a custom filter", () => {
		githubGetTokenStatus.mockResolvedValue({ hasToken: false });
		const filter: CustomFilter = {
			id: "f1",
			kind: "team-repos",
			name: "My team",
			org: "acme",
			team: "frontend",
		};
		settingsMock.current = { github: { customFilters: [filter] } };
		const { result } = renderHook(() => useGitHub(), { wrapper });

		act(() => {
			result.current.setSubType({ kind: "custom", filter });
		});
		expect(result.current.activeSubType).toEqual({ kind: "custom", filter });
	});

	it("uses edited qualifiers when a selected custom filter keeps its ID", () => {
		const filter: CustomFilter = {
			id: "f",
			kind: "search",
			name: "Em revisão",
			baseType: "issues",
			qualifiers: "is:pr is:open",
		};
		settingsMock.current = { github: { customFilters: [filter] } };
		const { result, rerender } = renderHook(() => useGitHub(), { wrapper });
		act(() => {
			result.current.setSubType({ kind: "custom", filter });
			result.current.setLastSearchCached(true);
		});
		const edited = {
			...filter,
			name: "Fechados",
			qualifiers: "is:pr is:closed",
		};
		settingsMock.current = { github: { customFilters: [edited] } };
		rerender();
		expect(result.current.activeSubType).toEqual({
			kind: "custom",
			filter: edited,
		});
		expect(result.current.lastSearchCached).toBeNull();
	});
	it("reverts to default subtype when active custom filter is deleted", async () => {
		githubGetTokenStatus.mockResolvedValue({ hasToken: false });
		const filter: CustomFilter = {
			id: "f1",
			kind: "team-repos",
			name: "My team",
			org: "acme",
			team: "frontend",
		};
		settingsMock.current = { github: { customFilters: [filter] } };
		const { result, rerender } = renderHook(() => useGitHub(), { wrapper });

		act(() => {
			result.current.setSubType({ kind: "custom", filter });
		});
		expect(result.current.activeSubType.kind).toBe("custom");

		// Simulate the filter being removed from settings
		settingsMock.current = { github: { customFilters: [] } };
		rerender();

		await waitFor(() => {
			expect(result.current.activeSubType).toEqual({
				kind: "native",
				type: "repos",
			});
		});
	});

	it("setLastSearchCached mirrors the value", () => {
		githubGetTokenStatus.mockResolvedValue({ hasToken: false });
		const { result } = renderHook(() => useGitHub(), { wrapper });
		act(() => result.current.setLastSearchCached(true));
		expect(result.current.lastSearchCached).toBe(true);
	});

	it("useGitHub throws outside provider", () => {
		expect(() => renderHook(() => useGitHub())).toThrow(
			/useGitHub must be used within GitHubProvider/,
		);
	});
});

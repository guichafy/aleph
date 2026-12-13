/** Opt-in real macOS Keychain check. Only a newly generated test account is
 * touched, and finally always removes it. Never use an existing credential. */
import { expect, test } from "bun:test";
import { KeychainSecretVault } from "../../src/bun/mcp/secrets";

const enabled =
	process.platform === "darwin" && process.env.ALEPH_IT_NATIVE_VAULT === "1";
test.skipIf(!enabled)(
	"native MCP vault atomically replaces fresh empty, Unicode, empty and nonempty values",
	async () => {
		const vault = new KeychainSecretVault();
		const account = `smoke:${crypto.randomUUID()}`;
		if ((await vault.get(account)) !== undefined)
			throw Error("Unexpected existing native vault test account");
		try {
			for (const value of [
				"",
				"Teste temporário de acentuação 🧪",
				"",
				"replacement after empty",
			]) {
				await vault.set(account, value);
				expect(await vault.get(account)).toBe(value);
			}
		} finally {
			await vault.delete(account);
			expect(await vault.get(account)).toBeUndefined();
		}
	},
);

test.skipIf(!enabled)(
	"renames legacy Keychain items without replacing newer credentials",
	async () => {
		const { migrateCredential } = await import(
			"../../src/bun/native/credential-migration"
		);
		const name = `smoke:${crypto.randomUUID()}`;
		const old = { service: "com.ptolomeu.app.github.pat", name };
		const current = { service: "com.aleph.app.github.pat", name };
		try {
			await Bun.secrets.set({ ...old, value: "first" });
			await migrateCredential("github.pat", name, name, false);
			expect(await Bun.secrets.get(current)).toBe("first");
			expect(await Bun.secrets.get(old)).toBeNull();
			await Bun.secrets.set({ ...old, value: "stale" });
			await migrateCredential("github.pat", name, name, false);
			expect(await Bun.secrets.get(current)).toBe("first");
			await migrateCredential("github.pat", name, name, true);
			expect(await Bun.secrets.get(old)).toBeNull();
		} finally {
			await Promise.all([Bun.secrets.delete(old), Bun.secrets.delete(current)]);
		}
	},
);

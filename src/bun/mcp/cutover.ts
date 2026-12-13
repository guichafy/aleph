import { mcpRegistry } from "./registry";

let pending: Promise<void> | undefined;
/** v1 writers are retired. Preserve plaintext and retry on any collision/vault failure. */
export function ensureMcpCutover(): Promise<void> {
	if (pending) return pending;
	pending = (async () => {
		try {
			await mcpRegistry.reconcileLegacyMigration();
			await mcpRegistry.finalizeLegacyMigration();
		} catch {
			pending = undefined;
			throw Error(
				"O Aleph não conseguiu migrar os servidores MCP. Os dados antigos foram preservados. Confira o acesso ao cofre e verifique se há nomes ou IDs duplicados no arquivo mcp-servers.json antes de tentar novamente. Não apague o arquivo antigo.",
			);
		}
	})();
	return pending;
}

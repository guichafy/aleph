export interface DevinAuthStatus {
	status: "authenticated" | "not-installed" | "not-authenticated" | "error";
	version?: string;
	isolated: boolean;
}
export interface DevinModel {
	id: string;
	name: string;
}
export interface DevinImage {
	mimeType: string;
	data: string;
}
export const DEVIN_IMAGE_LIMIT = 5 * 1024 * 1024;
export function devinTranscript(text: string, count: number) {
	return count
		? [text, count === 1 ? "[1 imagem anexada]" : `[${count} imagens anexadas]`]
				.filter(Boolean)
				.join("\n")
		: text;
}
export type DevinRequests = {
	devinSendMessage: {
		params: { sessionId: string; message: string; images: DevinImage[] };
		response: void;
	};
	devinGetAuthStatus: { params: void; response: DevinAuthStatus };
	devinOpenLogin: { params: void; response: void };
	devinListModels: { params: void; response: DevinModel[] };
	devinOpenPalette: {
		params: { section: "general" | "composer" };
		response: void;
	};
};

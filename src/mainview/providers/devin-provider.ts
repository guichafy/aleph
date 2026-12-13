import { Orbit } from "lucide-react";
import { DevinSection } from "../settings/devin-section";
import { createAgentSessionProvider } from "./agent-sessions";

export const devinProvider = createAgentSessionProvider({
	agent: "devin",
	label: "Devin",
	icon: Orbit,
	placeholder: "Pergunte algo ao Devin...",
	configComponent: DevinSection,
});

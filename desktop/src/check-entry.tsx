// TEMPORARY local verification entry — must never ship. Removed after checks.
import { createRoot } from "react-dom/client";
import { Studio } from "./ui/studio";
import { getRuntime } from "./runtime";
import "./styles.css";
const runtime = getRuntime();
createRoot(document.getElementById("root")!).render(<Studio runtime={runtime} session={{ userId: "check-user", email: "analyst@example.com", accessToken: "x" }} onSignOut={() => undefined} />);

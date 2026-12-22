import { hydrateRoot } from "react-dom/client";
import { App } from "./entry";

hydrateRoot(document.getElementById("root")!, <App />, {
  onRecoverableError: (error) => console.error("Hydration problem:", error),
});

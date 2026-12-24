import "@fontsource-variable/nunito";
import { render } from "@solidjs/web";
import { App } from "./App";
import { startRouter } from "./lib/router";
import { loadSession } from "./state/session";
import "./styles/index.css";

startRouter();
render(() => <App />, document.getElementById("app") as HTMLElement);
loadSession();

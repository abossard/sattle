import { createRoot } from "react-dom/client";
import { createTabster } from "tabster";
import { installPerf } from "./app/perf";
import { connectHistory } from "./state/browser-history";
import { runtime } from "./state/runtime";
import { useStore } from "./state/store";
import { App } from "./ui/App";

connectHistory();
installPerf(() => runtime.ws, () => useStore.getState().activeGraph);
Object.defineProperty(window, "__sattle", { value: { get ws() { return runtime.ws; }, get session() { return runtime.session; }, get preview() { return runtime.preview; }, store: useStore } });
createTabster(window, { autoRoot: {}, controlTab: true });
createRoot(document.getElementById("app")!).render(<App />);

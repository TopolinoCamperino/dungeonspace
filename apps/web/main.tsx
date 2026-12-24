import { createRoot } from "react-dom/client";
import "@fontsource/grenze/latin-400.css";
import "@fontsource/grenze/latin-400-italic.css";
import "@fontsource/grenze/latin-600.css";
import "@fontsource/grenze-gotisch/latin-400.css";
import "./style.css";
const root = createRoot(document.getElementById("root")!);
if (
  import.meta.env.DEV &&
  location.pathname === "/" &&
  !location.hash.includes("access_token=")
) {
  void import("./table").then(({ Table }) => root.render(<Table />));
} else {
  void import("./access").then(({ Access }) => root.render(<Access />));
}

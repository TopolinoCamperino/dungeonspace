import { createRoot } from "react-dom/client";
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

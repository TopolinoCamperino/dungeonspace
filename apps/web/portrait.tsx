import { useState } from "react";

export function Portrait({
  value,
  set,
}: {
  value?: string;
  set: (value: string) => void;
}) {
  const [error, warn] = useState("");
  async function load(file: File) {
    warn("");
    try {
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 192 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas
        .getContext("2d")!
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      for (const quality of [0.8, 0.6, 0.4, 0.2]) {
        const data = canvas.toDataURL("image/webp", quality);
        if (data.length < 20000 && data.startsWith("data:image/webp;base64,")) {
          set(data);
          return;
        }
      }
    } catch {
      warn("Immagine non leggibile.");
      return;
    }
    warn("Scegli un’immagine più piccola.");
  }
  return (
    <>
      <label>
        Ritratto
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void load(file);
            event.target.value = "";
          }}
        />
      </label>
      {value && (
        <>
          <img src={value} alt="Ritratto" width="128" />
          <button type="button" onClick={() => set("")}>
            Rimuovi ritratto
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

import { test, expect, vi } from "vitest";
import { libraryTree } from "../../scripts/library-tree.mjs";
const sha = "a".repeat(40),
  sub = "b".repeat(40);
const folder = { path: "images", type: "tree", sha: sub };
const file = {
  path: "example.webp",
  type: "blob",
  sha: "c".repeat(40),
  size: 7,
};
test("recupera l'ordine originale se l'indice completo è vuoto o troncato", async () => {
  for (const empty of [true, false]) {
    const responses = [
      empty
        ? new Response("")
        : Response.json({ sha, truncated: true, tree: [] }),
      Response.json({ sha, truncated: false, tree: [folder, file] }),
      Response.json({ sha: sub, truncated: false, tree: [file] }),
    ];
    const urls = [];
    const data = await libraryTree("img", sha, async (url) => {
      urls.push(url);
      return responses.shift();
    });
    expect(urls.map((url) => url.split("/").pop())).toEqual([
      sha + "?recursive=1",
      sha,
      sub + "?recursive=1",
    ]);
    expect(data.tree).toEqual([
      folder,
      { ...file, path: "images/example.webp" },
      file,
    ]);
  }
});
test("rifiuta un indice di un'altra revisione e un sottoalbero incompleto", async () => {
  await expect(
    libraryTree("img", sha, async () =>
      Response.json({ sha: sub, truncated: false, tree: [] }),
    ),
  ).rejects.toThrow(/SHA/);
  const responses = [
    { sha, truncated: true, tree: [] },
    { sha, truncated: false, tree: [folder] },
    { sha: sub, truncated: true, tree: [] },
  ];
  await expect(
    libraryTree("img", sha, async () => Response.json(responses.shift())),
  ).rejects.toThrow();
});
test("usa il token del runner solo se presente", async () => {
  const seen = [];
  const request = async (url, { headers }) => {
    expect(new URL(url).origin).toBe("https://api.github.com");
    seen.push(headers.Authorization);
    return Response.json({ sha, truncated: false, tree: [] });
  };
  for (const token of ["", "synthetic"]) {
    vi.stubEnv("GH_TOKEN", token);
    await libraryTree("img", sha, request);
  }
  vi.unstubAllEnvs();
  expect(seen).toEqual([undefined, "Bearer synthetic"]);
});

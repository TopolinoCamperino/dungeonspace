import { expect, test, vi } from "vitest";
import { finish } from "../../scripts/delivery.mjs";

function checkout(branch = "codex/01-ci-checks", remote = "") {
  const state = { sha: "local", remote };
  const git = vi.fn((command) => {
    switch (command) {
      case "branch":
        return branch;
      case "rev-parse":
        return state.sha;
      case "remote":
        return "https://github.com/TopolinoCamperino/dungeonspace.git";
      case "rev-list":
        return state.sha;
      case "ls-remote":
        return state.remote;
      case "ls-files":
        return "README.md";
      case "push":
        state.remote = state.sha;
        return "";
      case "status":
      case "diff":
        return "";
      default:
        throw Error(command);
    }
  });
  const verify = vi.fn();
  const read = vi.fn(() => "doc");
  const run = () => finish(git, verify, read);
  const pushes = () => git.mock.calls.filter(([cmd]) => cmd === "push");
  return { run, pushes, state, verify, read };
}

test.each(["main", "", "codex/ci", "codex/02-", "codex/-test"])(
  "rifiuta il branch %s",
  (branch) => {
    const repo = checkout(branch);
    expect(repo.run).toThrow(/branch/);
    expect(repo.pushes()).toHaveLength(0);
  },
);

test("non ripubblica lo stesso SHA", () => {
  const repo = checkout(undefined, "local");
  repo.run();
  expect(repo.verify).not.toHaveBeenCalled();
  expect(repo.pushes()).toHaveLength(0);
});

test("un errore di verify blocca la pubblicazione", () => {
  const repo = checkout();
  repo.verify.mockImplementation(() => {
    throw Error("lint fallito");
  });
  expect(repo.run).toThrow("lint fallito");
  expect(repo.pushes()).toHaveLength(0);
});

test("blocca modifiche durante i test", () => {
  const repo = checkout();
  repo.verify.mockImplementation(() => {
    repo.state.sha = "changed";
  });
  expect(repo.run).toThrow(/Checkout/);
  expect(repo.pushes()).toHaveLength(0);
});

test("blocca una chiave nel contenuto", () => {
  const repo = checkout();
  repo.read.mockReturnValue(
    ["-----BEGIN", "OPENSSH", "PRIVATE KEY-----"].join(" "),
  );
  expect(repo.run).toThrow(/README/);
  expect(repo.pushes()).toHaveLength(0);
});

test("pubblica solo sul branch verificato e controlla lo SHA remoto", () => {
  const repo = checkout(undefined, "old");
  repo.run();
  expect(repo.pushes()).toEqual([
    [
      "push",
      "--set-upstream",
      "origin",
      "codex/01-ci-checks:refs/heads/codex/01-ci-checks",
    ],
  ]);
  expect(repo.state.remote).toBe("local");
});

import { describe, expect, it, vi } from "vitest";

vi.mock("vscode", () => ({}));

import { buildTortoiseGitCommand } from "./extension";

describe("buildTortoiseGitCommand", () =>
{
  it("builds a quoted TortoiseGitProc command with closeonend 0 by default", () =>
  {
    const command = buildTortoiseGitCommand(
      "C:\\Program Files\\TortoiseGit\\bin\\TortoiseGitProc.exe",
      "log",
      "Q:\\Applications\\My Repo\\src\\index.ts",
      false
    );
    expect(command).toBe(
      "\"C:\\Program Files\\TortoiseGit\\bin\\TortoiseGitProc.exe\" /command:log /path:\"Q:\\Applications\\My Repo\\src\\index.ts\" /closeonend:0"
    );
  });

  it("sets closeonend 3 when autoCloseUpdateDialog is enabled", () =>
  {
    const command = buildTortoiseGitCommand(
      "C:\\Program Files\\TortoiseGit\\bin\\TortoiseGitProc.exe",
      "pull",
      "Q:\\Applications\\Repo",
      true
    );
    expect(command).toBe(
      "\"C:\\Program Files\\TortoiseGit\\bin\\TortoiseGitProc.exe\" /command:pull /path:\"Q:\\Applications\\Repo\" /closeonend:3"
    );
  });

  it("handles empty target paths for settings", () =>
  {
    const command = buildTortoiseGitCommand(
      "C:\\Program Files\\TortoiseGit\\bin\\TortoiseGitProc.exe",
      "settings",
      "",
      false
    );
    expect(command).toBe(
      "\"C:\\Program Files\\TortoiseGit\\bin\\TortoiseGitProc.exe\" /command:settings /path:\"\" /closeonend:0"
    );
  });
});

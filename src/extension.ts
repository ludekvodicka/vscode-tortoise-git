import * as vscode from "vscode";
import * as child_process from "child_process";
import * as path from "path";
import * as fs from "fs";

const DIRECTORY_ACTIONS: string[] = [
    "pull", "push", "fetch", "commit", "revert", "log", "diff",
    "merge", "repostatus", "repobrowser", "switch", "resolve",
    "stashsave", "stashpop", "revisiongraph", "tag", "branch",
    "rebase", "cleanup", "reflog", "refbrowse", "settings"
];

const FILE_ACTIONS: string[] = [
    "commit", "revert", "log", "add", "blame", "diff",
    "repostatus", "resolve", "rename", "remove"
];

interface GitQuickPickItem extends vscode.QuickPickItem {
    action?: string;
    path: string;
}

export function buildTortoiseGitCommand(exePath: string, action: string, targetPath: string, autoClose: boolean): string
{
    const closeonend = autoClose ? 3 : 0;
    return `"${exePath}" /command:${action} /path:"${targetPath}" /closeonend:${closeonend}`;
}

function getWorkspaceRootForPath(fsPath?: string): string | undefined
{
    if (fsPath)
    {
        const folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(fsPath));
        if (folder)
            return folder.uri.fsPath;
    }
    const activeUri = vscode.window.activeTextEditor?.document.uri;
    if (activeUri)
    {
        const folder = vscode.workspace.getWorkspaceFolder(activeUri);
        if (folder)
            return folder.uri.fsPath;
    }
    return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

export function activate(context: vscode.ExtensionContext): void
{
    const outputChannel = vscode.window.createOutputChannel("TortoiseGit");
    context.subscriptions.push(outputChannel);
    const tortoiseCommand = new TortoiseCommand(outputChannel);

    DIRECTORY_ACTIONS.forEach((action) =>
    {
        const disposable = vscode.commands.registerCommand(`workspace tortoise-git ${action}`, (uri?: vscode.Uri) =>
        {
            tortoiseCommand.exec(action, uri?.fsPath || getWorkspaceRootForPath() || "");
        });
        context.subscriptions.push(disposable);
    });

    FILE_ACTIONS.forEach((action) =>
    {
        const disposable = vscode.commands.registerCommand(`file tortoise-git ${action}`, (uri?: vscode.Uri) =>
        {
            const filePath = uri?.fsPath || vscode.window.activeTextEditor?.document.uri.fsPath;
            if (!filePath)
            {
                void vscode.window.showWarningMessage("This command requires an open file in the text editor.");
                return;
            }
            tortoiseCommand.exec(action, filePath);
        });
        context.subscriptions.push(disposable);
    });

    const disposableNeedChoose = vscode.commands.registerCommand("tortoise-git ...", async (uri?: vscode.Uri) =>
    {
        const uriInfo = new UriInfo(uri?.fsPath);
        const actionQuickPickItems = uriInfo.getActionQuickPickItem();
        const quickPickItem = await vscode.window.showQuickPick<GitQuickPickItem>(actionQuickPickItems);
        if (quickPickItem?.action)
            tortoiseCommand.exec(quickPickItem.action, quickPickItem.path);
    });
    context.subscriptions.push(disposableNeedChoose);

    const disposableDropdown = vscode.commands.registerCommand("tortoise-git ...(select path)", async () =>
    {
        const rootPath = getWorkspaceRootForPath();
        if (!rootPath)
        {
            void vscode.window.showWarningMessage("No workspace folder open.");
            return;
        }
        const quickPickItems = await getQuickPickItemsFromDir(rootPath);
        const selectedPath = await vscode.window.showQuickPick<GitQuickPickItem>(quickPickItems);
        if (!selectedPath)
            return;
        const uriInfo = new UriInfo(selectedPath.path);
        const actionQuickPickItems = uriInfo.getActionQuickPickItem();
        const action = await vscode.window.showQuickPick<GitQuickPickItem>(actionQuickPickItems);
        if (action?.action)
            tortoiseCommand.exec(action.action, action.path);
    });
    context.subscriptions.push(disposableDropdown);

    // Context menu commands — short titles, URI-aware
    const CONTEXT_ACTIONS: { action: string; id: string }[] = [
        { action: "pull", id: "tortoise-git.ctx.pull" },
        { action: "push", id: "tortoise-git.ctx.push" },
        { action: "commit", id: "tortoise-git.ctx.commit" },
        { action: "repostatus", id: "tortoise-git.ctx.repostatus" },
        { action: "log", id: "tortoise-git.ctx.log" },
        { action: "diff", id: "tortoise-git.ctx.diff" },
        { action: "revert", id: "tortoise-git.ctx.revert" },
        { action: "add", id: "tortoise-git.ctx.add" },
        { action: "stashsave", id: "tortoise-git.ctx.stashsave" },
        { action: "blame", id: "tortoise-git.ctx.blame" }
    ];
    CONTEXT_ACTIONS.forEach(({ action, id }) =>
    {
        const disposable = vscode.commands.registerCommand(id, (uri?: vscode.Uri) =>
        {
            tortoiseCommand.exec(action, uri?.fsPath || getWorkspaceRootForPath(uri?.fsPath) || "");
        });
        context.subscriptions.push(disposable);
    });

    // Workspace-level action picker
    const disposableWorkspaceCtx = vscode.commands.registerCommand("tortoise-git.ctx.workspace", async (uri?: vscode.Uri) =>
    {
        const rootPath = getWorkspaceRootForPath(uri?.fsPath);
        if (!rootPath)
        {
            void vscode.window.showWarningMessage("No workspace folder open.");
            return;
        }
        const uriInfo = new UriInfo(rootPath);
        const actionQuickPickItems = uriInfo.getActionQuickPickItem();
        const quickPickItem = await vscode.window.showQuickPick<GitQuickPickItem>(actionQuickPickItems);
        if (quickPickItem?.action)
            tortoiseCommand.exec(quickPickItem.action, quickPickItem.path);
    });
    context.subscriptions.push(disposableWorkspaceCtx);

    // TortoiseGit settings dialog
    const disposableSettings = vscode.commands.registerCommand("tortoise-git.settings", () =>
    {
        tortoiseCommand.exec("settings", "");
    });
    context.subscriptions.push(disposableSettings);

    // Status bar item — click to open Check for Modifications
    const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
    statusBarItem.text = "$(git-branch) TGit";
    statusBarItem.tooltip = "TortoiseGit: Check for Modifications";
    statusBarItem.command = "workspace tortoise-git repostatus";
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
}

export function deactivate(): void
{
    // Nothing to clean up beyond context.subscriptions.
}

async function getQuickPickItemsFromDir(dirPath: string): Promise<GitQuickPickItem[]>
{
    const quickPickItems: GitQuickPickItem[] = [{
        label: dirPath,
        description: dirPath,
        path: dirPath
    }];
    const ignore = vscode.workspace.getConfiguration("TortoiseGit").get<string[]>("showPath.exclude");
    // Same listing as glob@7 with mark: relative "/" paths, directories ending in "/", no dot entries and
    // alphabetical order. fs.glob also yields the root itself, which is the first item already.
    const files: string[] = [];
    for await (const entry of fs.promises.glob("**", { cwd: dirPath, withFileTypes: true, exclude: Array.isArray(ignore) ? ignore : [] }))
    {
        const relative = path.relative(dirPath, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/");
        if (relative !== "")
            files.push(entry.isDirectory() ? `${relative}/` : relative);
    }
    files.sort((a, b) => a.localeCompare(b, "en"));
    for (const file of files)
    {
        let lastSep = file.lastIndexOf("/") + 1;
        if (lastSep === file.length)
            lastSep = 0;
        quickPickItems.push({
            label: file.substring(lastSep),
            description: file.substring(0, lastSep),
            path: path.join(dirPath, file)
        });
    }
    return quickPickItems;
}

class UriInfo
{
    path: string;
    isDirectory: boolean;
    isFile: boolean;

    constructor(uri?: string)
    {
        this.path = uri || getWorkspaceRootForPath() || "";
        const stat: fs.Stats = fs.statSync(this.path);
        this.isFile = stat.isFile();
        this.isDirectory = stat.isDirectory();
    }

    public getActionQuickPickItem(): GitQuickPickItem[]
    {
        const actions = this.isFile ? FILE_ACTIONS : DIRECTORY_ACTIONS;
        return actions.map<GitQuickPickItem>(action => ({
            label: "git " + action,
            description: this.path,
            path: this.path,
            action: action
        }));
    }
}

function fileExists(filePath: string): boolean
{
    if (!filePath)
        return false;
    try
    {
        return fs.statSync(filePath).isFile();
    }
    catch
    {
        return false;
    }
}

// Resolve TortoiseGitProc.exe with several independent strategies, in order of
// reliability, so that a single failing mechanism (e.g. `reg query` being
// unavailable inside the VS Code extension host) does not break the extension.
function resolveTortoiseGitProcExePath(log: (msg: string) => void): string
{
    // 1. Explicit user setting wins — skip all auto-detection.
    const configured = vscode.workspace.getConfiguration("TortoiseGit").get<string>("tortoiseGitProcExePath") || "";
    if (configured)
    {
        log(`Using configured path: ${configured} (exists: ${fileExists(configured)})`);
        return configured;
    }

    // 2. Probe well-known install locations. Fast, no subprocess, works even
    //    when `reg`/`cmd.exe` cannot be spawned from the extension host.
    const bases = [process.env["ProgramW6432"], process.env["ProgramFiles"], process.env["ProgramFiles(x86)"]];
    const candidates = bases
        .filter((base): base is string => !!base)
        .map(base => path.join(base, "TortoiseGit", "bin", "TortoiseGitProc.exe"));
    for (const candidate of candidates)
    {
        if (fileExists(candidate))
        {
            log(`Found via known install path: ${candidate}`);
            return candidate;
        }
    }
    log(`Not found in known install paths: ${candidates.join(", ") || "(none)"}`);

    // 3. Registry fallback — try both the native and the 32-bit (WOW6432Node) views.
    const regCommands = [
        "reg query HKEY_LOCAL_MACHINE\\SOFTWARE\\TortoiseGit /v ProcPath",
        "reg query HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\TortoiseGit /v ProcPath"
    ];
    for (const cmd of regCommands)
    {
        try
        {
            const result = child_process.execSync(cmd, { windowsHide: true }).toString();
            const match = result.match(/REG_SZ\s+(.+\.exe)/i);
            if (match)
            {
                const found = match[1].trim();
                log(`Found via registry: ${found} (exists: ${fileExists(found)})`);
                return found;
            }
        }
        catch (error)
        {
            log(`Registry query failed [${cmd}]: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    log("TortoiseGitProc.exe could not be located by any strategy.");
    return "";
}

class TortoiseCommand
{
    private tortoiseGitProcExePath: string;
    private outputChannel: vscode.OutputChannel;

    constructor(outputChannel: vscode.OutputChannel)
    {
        this.outputChannel = outputChannel;
        this.tortoiseGitProcExePath = resolveTortoiseGitProcExePath(msg => this._log(msg));
    }

    private _log(msg: string): void
    {
        this.outputChannel.appendLine(msg);
    }

    public tortoiseGitProcExePathIsExist(): boolean
    {
        return fileExists(this.tortoiseGitProcExePath);
    }

    // Re-resolve on demand if the cached path is no longer valid (e.g. TortoiseGit
    // was installed/updated after the extension activated). Avoids forcing a full
    // VS Code restart for the path to be picked up.
    private _ensurePath(): boolean
    {
        if (this.tortoiseGitProcExePathIsExist())
            return true;
        this._log(`Cached TortoiseGitProc.exe path invalid ("${this.tortoiseGitProcExePath}") — re-resolving.`);
        this.tortoiseGitProcExePath = resolveTortoiseGitProcExePath(msg => this._log(msg));
        return this.tortoiseGitProcExePathIsExist();
    }

    private _getTargetPath(fileUri: string): string
    {
        if (fileUri)
            return fileUri;
        if (vscode.window.activeTextEditor?.document)
            return vscode.window.activeTextEditor.document.fileName;
        return getWorkspaceRootForPath() || "";
    }

    private _getCommand(action: string, fileUri: string): string
    {
        const autoClose = Boolean(vscode.workspace.getConfiguration("TortoiseGit").get<boolean>("autoCloseUpdateDialog"));
        const targetPath = this._getTargetPath(fileUri);
        return buildTortoiseGitCommand(this.tortoiseGitProcExePath, action, targetPath, autoClose);
    }

    exec(action: string, fileUri: string): void
    {
        const fileSave: PromiseLike<unknown> = action === "revert"
            ? vscode.workspace.saveAll()
            : Promise.resolve();

        void Promise.resolve(fileSave).then(() =>
        {
            if (!this._ensurePath())
            {
                this._log("Aborting: no valid TortoiseGitProc.exe path could be resolved.");
                void vscode.window.showErrorMessage(
                    "TortoiseGitProc.exe not found. Set \"TortoiseGit.tortoiseGitProcExePath\" in settings (see the \"TortoiseGit\" output channel for details)."
                );
                return;
            }
            const command = this._getCommand(action, fileUri);
            this._log(`Executing: ${command}`);
            child_process.exec(command, (error) =>
            {
                if (error)
                {
                    this._log(`Command failed: ${error.message}`);
                    if (!this.tortoiseGitProcExePathIsExist())
                    {
                        void vscode.window.showErrorMessage(
                            "TortoiseGitProc.exe not found. Set \"TortoiseGit.tortoiseGitProcExePath\" in settings (see the \"TortoiseGit\" output channel for details)."
                        );
                    }
                }
            });
        });
    }
}

// Only the main process has access to the packaged GitHub feed and installer.
function updates(updater, notify) {
  let state = { phase: updater ? "idle" : "dev", percent: 0, version: "" };
  let busy = false;
  function set(patch) {
    state = { ...state, ...patch };
    notify();
  }
  function failed() {
    set({ phase: "error", percent: 0 });
  }
  if (updater) {
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;
    updater.allowPrerelease = false;
    updater.allowDowngrade = false;
    updater.on("error", failed);
    updater.on("download-progress", (progress) => {
      const percent = Math.min(99, Math.floor(progress.percent));
      if (state.phase === "downloading" && percent > state.percent)
        set({ percent });
    });
  }
  async function run(op) {
    if (!updater || busy) return;
    busy = true;
    try {
      if (
        op === "check" &&
        ["idle", "current", "error", "available"].includes(state.phase)
      ) {
        set({ phase: "checking", version: "", percent: 0 });
        const result = await updater.checkForUpdates();
        if (!result) throw Error("No release information");
        const info = result.updateInfo;
        if (result.isUpdateAvailable) {
          // Use only the named x64 installer from this release.
          if (
            !/^\d+\.\d+\.\d+$/.test(info.version) ||
            info.files?.length !== 1 ||
            info.files[0].url !==
              "Glasswave-Setup-" + info.version + "-x64.exe" ||
            !/^[A-Za-z0-9+/]{86}==$/.test(info.files[0].sha512)
          )
            throw Error("Unexpected release");
          set({ phase: "available", version: info.version });
        } else set({ phase: "current" });
      } else if (op === "download" && state.phase === "available") {
        set({ phase: "downloading", percent: 0 });
        // electron-updater checks SHA-512 against latest.yml before resolving.
        const files = await updater.downloadUpdate();
        if (!files?.length || state.phase !== "downloading")
          throw Error("Incomplete download");
        set({ phase: "ready", percent: 100 });
      } else if (op === "install" && state.phase === "ready") {
        set({ phase: "installing" });
        updater.quitAndInstall(false, true);
      }
    } catch {
      failed();
    } finally {
      busy = false;
    }
  }
  return {
    run,
    get state() {
      return state;
    },
  };
}
module.exports = updates;

const path = require("node:path"),
  { execFileSync } = require("node:child_process");
process.chdir(path.resolve(__dirname, ".."));
for (const name of ["Desktop", "Levels", "Panels", "StartKey", "Action"])
  execFileSync(
    path.join(
      process.env.SystemRoot,
      "Microsoft.NET",
      "Framework64",
      "v4.0.30319",
      "csc.exe",
    ),
    [
      "/nologo",
      ...(name === "Action"
        ? ["UIAutomationClient", "UIAutomationTypes", "WindowsBase"].map(
            (d) =>
              "/r:" +
              path.join(
                process.env.SystemRoot,
                "Microsoft.NET",
                "Framework64",
                "v4.0.30319",
                "WPF",
                d + ".dll",
              ),
          )
        : []),
      "/platform:x64",
      "/optimize+",
      "/r:System.Web.Extensions.dll",
      "/r:System.Drawing.dll",
      "/r:System.Windows.Forms.dll",
      "/r:Accessibility.dll",
      "/r:Microsoft.CSharp.dll",
      "/out:native\\" + name + ".exe",
      "native\\" + name + ".cs",
      ...(name === "Levels" ? ["native\\Mixer.cs"] : []),
    ],
    { stdio: "inherit" },
  );

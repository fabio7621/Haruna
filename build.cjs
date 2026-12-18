const fs = require("fs"),
  read = (f) => fs.readFileSync(f, "utf8"),
  b64 = (f) => fs.readFileSync(f).toString("base64");
(async () => {
  process.chdir("src");
  const js = require("esbuild").buildSync({
    entryPoints: ["app.js"],
    bundle: true,
    write: false,
    minify: true,
    target: "es2020",
  }).outputFiles[0].text;
  let css = ["style", "arcade", "cabinet", "players", "card-flip", "keyboard", "steering"]
      .map(name => read(name + ".css")).join("\n"),
    html = read("index.html"),
    fonts = "",
    license = read("../node_modules/three/LICENSE");
  for (let [name, face] of Object.entries({
    race: "racing-sans-one-latin-400-normal",
    tech: "orbitron-latin-900-normal",
    bar: "barlow-condensed-latin-700-normal",
  })) {
    let path = "../node_modules/@fontsource/" + face.split("-latin")[0];
    fonts +=
      "@font-face{font-family:" +
      name +
      ";src:url(data:font/woff2;base64," +
      b64(path + "/files/" + face + ".woff2") +
      ")}";
    license += "\n" + read(path + "/LICENSE");
  }
  let tc = "../node_modules/@fontsource/noto-sans-tc/",
    chars = [
      ...new Set(
        html + fs.readdirSync(".")
          .filter(f => f.endsWith(".js") && f !== "test.js" && !f.endsWith(".test.js"))
          .map(read).join(""),
      ),
    ].filter((x) => x.charCodeAt(0) > 0x3000);
  for (let block of read(tc + "800.css").match(/@font-face[^}]+}/g)) {
    let usable = block
      .match(/unicode-range: ([^;]+)/)[1]
      .split(",")
      .some((range) => {
        let [a, b = a] = range.trim().slice(2).split("-");
        return chars.some(
          (c) =>
            c.charCodeAt(0) >= parseInt(a, 16) &&
            c.charCodeAt(0) <= parseInt(b, 16),
        );
      });
    if (usable)
      fonts += block.replace(
        /src:[^;]+;/,
        "src:url(data:font/woff2;base64," +
          b64(tc + block.match(/url\(([^)]+woff2)/)[1]) +
          ");",
      );
  }
  license += "\n" + read(tc + "LICENSE");
  license += "\nGitHub Octicons (mark-github-24)\n" + read("octicons.LICENSE");
  html =
    html
      .replace("@track@", () => b64("redline.mp3"))
      .replace("@model@", () => b64("pre10_web.glb"))
      .replace("/*CSS*/", () => fonts + css)
      .replace(
        /@(drivers|reactions)@/g,
        (_, n) => "data:image/jpeg;base64," + b64(n + ".jpg"),
      )
      .replace("/*JS*/", () => js.replaceAll("</script", "<\\/script"))
      .replace(
        /@(hero|sky|title|ae86)@/g,
        (_, n) => "data:image/webp;base64," + b64(n + ".webp"),
      ) +
    "\n<!-- " +
    license.replaceAll("--", "—") +
    " -->";
  fs.writeFileSync("../Haruna.html", html);
})();

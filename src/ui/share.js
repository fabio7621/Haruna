// Encode once at race end. The button must call share() during the user gesture.
export async function prepareShare(canvas, filename, title, browser = globalThis) {
  const png = await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.size) resolve(blob);
      else reject(new Error("Could not encode the result PNG"));
    }, "image/png");
  });
  const { navigator, ClipboardItem } = browser;
  let payload;
  if (typeof navigator?.share === "function" && typeof navigator.canShare === "function") {
    try {
      const files = [new browser.File([png], filename, { type: "image/png" })];
      if (navigator.canShare({ files })) payload = { files, title };
    } catch {
      // File sharing can be restricted even when text sharing is available.
    }
  }
  let canCopy = false;
  try {
    canCopy = typeof ClipboardItem === "function" &&
      typeof navigator?.clipboard?.write === "function" &&
      ClipboardItem.supports?.("image/png") !== false;
  } catch {
    // A restricted context may block clipboard access.
  }
  return {
    png,
    canShare: !!payload,
    canCopy,
    async share() {
      if (!payload) throw new DOMException("File sharing unavailable", "NotSupportedError");
      return navigator.share(payload);
    },
    async copy() {
      if (!canCopy) throw new DOMException("Image copying unavailable", "NotSupportedError");
      return navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    },
    download() {
      const link = browser.document.createElement("a");
      const url = browser.URL.createObjectURL(png);
      try {
        link.href = url;
        link.download = filename;
        link.hidden = true;
        browser.document.body.append(link);
        link.click();
      } finally {
        link.remove();
        // Give the browser time to start reading the image before releasing it.
        browser.setTimeout(() => browser.URL.revokeObjectURL(url), 30000);
      }
    },
  };
}

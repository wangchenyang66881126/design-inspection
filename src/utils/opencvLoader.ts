/**
 * OpenCV.js 异步加载器
 * 从 CDN 动态加载 opencv.js，避免阻塞主线程和 SSR 问题
 */

let cvPromise: Promise<any> | null = null;

export function loadOpenCV(): Promise<any> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("OpenCV.js 需要浏览器环境"));
  }

  const win = window as any;

  if (win.cv && typeof win.cv.Mat === "function") {
    return Promise.resolve(win.cv);
  }

  if (cvPromise) return cvPromise;

  cvPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://docs.opencv.org/4.9.0/opencv.js";
    script.async = true;

    const timeoutId = setTimeout(() => {
      cvPromise = null;
      reject(new Error("OpenCV.js 加载超时（60s）"));
    }, 60000);

    script.onload = () => {
      const poll = () => {
        if (win.cv) {
          if (typeof win.cv.Mat === "function") {
            clearTimeout(timeoutId);
            resolve(win.cv);
          } else if (typeof win.cv.then === "function") {
            win.cv.then((readyCv: any) => {
              clearTimeout(timeoutId);
              win.cv = readyCv;
              resolve(readyCv);
            });
          } else {
            win.cv["onRuntimeInitialized"] = () => {
              clearTimeout(timeoutId);
              resolve(win.cv);
            };
          }
        } else {
          setTimeout(poll, 50);
        }
      };
      poll();
    };

    script.onerror = () => {
      clearTimeout(timeoutId);
      cvPromise = null;
      reject(new Error("OpenCV.js CDN 加载失败"));
    };

    document.head.appendChild(script);
  });

  return cvPromise;
}

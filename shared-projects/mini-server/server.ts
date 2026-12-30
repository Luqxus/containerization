let isReady = true;
const podName = process.env.POD_NAME ?? "local";

function log(
  level: "info" | "error",
  msg: string,
  extra: Record<string, unknown> = {},
) {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      level,
      pod: podName,
      msg,
      ...extra,
    }),
  );
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  async fetch(req) {
    const start = performance.now();
    const url = new URL(req.url);

    // Liveness probe: is the process alive?
    if (url.pathname === "/healthz") {
      return Response.json({ status: "ok", pod: podName });
    }

    // Readiness probe: should K8s send traffic here?
    if (url.pathname === "/readyz") {
      return isReady
        ? Response.json({ status: "ready", pod: podName })
        : Response.json({ status: "draining" }, { status: 503 });
    }

    // Simulate a crash to watch K8s restart the pod
    if (url.pathname === "/crash") {
      log("error", "Simulating fatal crash");
      process.exit(1);
    }

    const res = Response.json({
      message: "Hello from Kubernetes!",
      pod: podName,
      path: url.pathname,
    });

    log("info", "request", {
      method: req.method,
      path: url.pathname,
      status: res.status,
      durationMs: Number((performance.now() - start).toFixed(2)),
    });

    return res;
  },
});

log("info", "Server started", { port: server.port });

// Graceful shutdown when K8s sends SIGTERM
process.on("SIGTERM", () => {
  isReady = false;
  log("info", "SIGTERM received, draining connections");
  server.stop();
  process.exit(0);
});

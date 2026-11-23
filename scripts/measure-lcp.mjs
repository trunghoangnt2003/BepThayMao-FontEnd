import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
try {
  for (let run = 1; run <= 3; run++) {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 200000,
      uploadThroughput: 93750,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      globalThis.__measuredLcp = 0;
      new globalThis.PerformanceObserver((list) => {
        for (const entry of list.getEntries()) globalThis.__measuredLcp = entry.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    });
    const response = await page.goto(process.argv[2] ?? 'http://127.0.0.1:8080/dat-mon', {
      waitUntil: 'networkidle',
      timeout: 60000,
    });
    const lcpMs = Math.round(await page.evaluate(() => globalThis.__measuredLcp));
    process.stdout.write(
      JSON.stringify({
        run,
        status: response.status(),
        lcpMs,
        width: 375,
        latencyMs: 150,
        downloadBytesPerSecond: 200000,
        cpuSlowdown: 4,
      }) + '\n',
    );
    if (!response.ok() || lcpMs <= 0 || lcpMs > 2500) process.exitCode = 1;
    await context.close();
  }
} finally {
  await browser.close();
}

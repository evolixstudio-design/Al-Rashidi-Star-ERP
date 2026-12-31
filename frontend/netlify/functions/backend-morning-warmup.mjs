// 07:55 Kuwait gives Render five minutes to start before the first business-hours ping.
export const config = { schedule: '55 4 * * *' };

export default async function morningWarmup() {
  for (let pass = 1; pass <= 2; pass++) {
    try {
      const response = await fetch('https://al-rashidi-star-backend.onrender.com/api/users/public-owners', {
        method: 'GET', redirect: 'error', signal: AbortSignal.timeout(12_000),
      });
      await response.body?.cancel();
      console.info(`Morning warm-up ${pass}/2: HTTP ${response.status}`);
    } catch {
      // A cold start can outlast a ping. Always complete the second pass within Netlify's 30-second limit.
      console.warn(`Morning warm-up ${pass}/2: server is still starting or unreachable`);
    }
  }
  return new Response(null, { status: 204 });
}

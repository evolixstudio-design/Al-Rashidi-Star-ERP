export const config = { schedule: '*/10 5-17 * * *' };

export default async function keepAlive() {
  const kuwaitTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuwait', hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
  }).format(new Date());
  // The 17:00 UTC run is the final 20:00 Kuwait ping; later runs do no work.
  if (kuwaitTime < '08:00' || kuwaitTime > '20:00') return new Response(null, { status: 204 });

  const response = await fetch('https://al-rashidi-star-backend.onrender.com/api/users/public-owners', {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(25_000),
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error(`Backend keep-alive failed: HTTP ${response.status}`);
  console.info(`Backend keep-alive: HTTP ${response.status}`);
  return new Response(null, { status: 204 });
}

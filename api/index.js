export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const code = url.pathname.replace(/^\/+/, "").trim();

    if (!/^\d{6}$/.test(code)) {
      return new Response(
        JSON.stringify({
          error: "Please provide a 6-digit fund code, e.g. /110020"
        }),
        {
          status: 400,
          headers: {
            "Content-Type": "application/json;charset=UTF-8",
            "Access-Control-Allow-Origin": "*"
          }
        }
      );
    }

    const cache = caches.default;
    const cacheKey = new Request(request.url, request);
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const eastmoneyURL =
      `https://fund.eastmoney.com/pingzhongdata/${code}.js?v=${Date.now()}`;

    let text = "";

    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch(eastmoneyURL, {
          headers: {
            "User-Agent": "Mozilla/5.0"
          }
        });

        if (r.ok) {
          text = await r.text();
          break;
        }
      } catch (e) {}

      await new Promise(r => setTimeout(r, 500));
    }

    if (!text) {
      return new Response(
        JSON.stringify({ error: "Failed to fetch Eastmoney data." }),
        {
          status: 502,
          headers: {
            "Content-Type": "application/json;charset=UTF-8",
            "Access-Control-Allow-Origin": "*"
          }
        }
      );
    }

    const match = text.match(
      /Data_netWorthTrend\s*=\s*(\[[\s\S]*?\]);/
    );

    if (!match) {
      return new Response(
        JSON.stringify({ error: "Cannot parse fund data." }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json;charset=UTF-8",
            "Access-Control-Allow-Origin": "*"
          }
        }
      );
    }

    const raw = JSON.parse(match[1]);

    const data = raw.map(item => ({
      date: new Date(item.x).toISOString().slice(0, 10),
      nav: Number(item.y)
    }));

    const response = new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        "Cache-Control": "public,max-age=43200",
        "Access-Control-Allow-Origin": "*"
      }
    });

    ctx.waitUntil(cache.put(cacheKey, response.clone()));

    return response;
  }
};

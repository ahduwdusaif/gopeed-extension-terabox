/*
 * Gopeed TeraBox public-share resolver (prototype)
 * Uses TeraBox's public share page/list flow. It does not bypass VIP limits,
 * CAPTCHAs, access controls, or account restrictions.
 */

const APP_ID = "250528";
const PAGE_SIZE = 100;
const MAX_DEPTH = 12;

function logError(message) {
  try { gopeed.logger.error("[TeraBox] " + message); } catch (_) {}
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&#34;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"');
}

function extractShortUrl(inputUrl, finalUrl) {
  const candidates = [finalUrl || "", inputUrl || ""];
  for (let i = 0; i < candidates.length; i++) {
    const value = candidates[i];
    let match = value.match(/[?&]surl=([A-Za-z0-9_-]+)/i);
    if (match) return match[1];
    match = value.match(/\/s\/1([A-Za-z0-9_-]+)/i);
    if (match) return match[1];
  }
  return null;
}

function extractJsToken(html) {
  const text = decodeHtml(html);
  const patterns = [
    /window\.jsToken\s*=\s*["']([^"']+)["']/i,
    /"jsToken"\s*:\s*"([^"\\]+)"/i,
    /jsToken%22%3A%22([^%"]+)/i,
    /jsToken\s*[:=]\s*["']([A-Fa-f0-9]{32,})["']/i
  ];
  for (let i = 0; i < patterns.length; i++) {
    const match = text.match(patterns[i]);
    if (match && match[1]) return match[1];
  }
  return null;
}

function makeHeaders(referer, cookie) {
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Referer": referer,
    "Origin": "https://www.terabox.com"
  };
  if (cookie) headers.Cookie = cookie;
  return headers;
}

async function getJson(url, headers) {
  const response = await fetch(url, { method: "GET", headers: headers });
  const body = await response.text();
  let data;
  try { data = JSON.parse(body); }
  catch (_) { throw new Error("TeraBox 返回的不是 JSON，可能需要登录、验证码或页面结构已改变。"); }
  return data;
}

function listUrl(shorturl, jsToken, dir, page) {
  const params = [
    "app_id=" + encodeURIComponent(APP_ID),
    "web=1",
    "channel=dubox",
    "clienttype=0",
    "jsToken=" + encodeURIComponent(jsToken),
    "shorturl=" + encodeURIComponent(shorturl),
    "order=name",
    "desc=0",
    "num=" + PAGE_SIZE,
    "page=" + (page || 1)
  ];
  if (dir) params.push("dir=" + encodeURIComponent(dir));
  else params.push("root=1");
  return "https://www.terabox.com/share/list?" + params.join("&");
}

async function getFolder(shorturl, jsToken, referer, dir, depth, output) {
  if (depth > MAX_DEPTH) throw new Error("文件夹嵌套层级过深，已停止解析以避免无限递归。");
  let page = 1;
  let keepGoing = true;
  while (keepGoing) {
    const data = await getJson(listUrl(shorturl, jsToken, dir, page), makeHeaders(referer, ""));
    if (!data || Number(data.errno) !== 0) {
      const reason = data && (data.errmsg || data.show_msg || data.errno);
      throw new Error("TeraBox 文件列表解析失败：" + (reason || "未知错误") + "。分享可能失效、需要提取码或触发验证。");
    }
   gopeed.logger.info("[TeraBox] First file: " + JSON.stringify(entries[0]));
    for (let i = 0; i < entries.length; i++) {
      const item = entries[i];
      const isDir = String(item.isdir) === "1";
      if (isDir) {
        if (item.path) await getFolder(shorturl, jsToken, referer, item.path, depth + 1, output);
        continue;
      }
      if (!item.dlink || !item.server_filename) continue;
      output.push({
        name: item.server_filename,
        size: Number(item.size || 0),
        req: {
          url: item.dlink,
          method: "GET",
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
            "Referer": referer
          }
        }
      });
    }
    keepGoing = !!data.has_more && entries.length > 0;
    page += 1;
    if (page > 100) throw new Error("目录分页数量异常，已停止解析。");
  }
}

gopeed.events.onResolve(async (ctx) => {
  const inputUrl = ctx.req.url;
  if (!/terabox|1024tera/i.test(inputUrl)) return;

  try {
    const pageResponse = await fetch(inputUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      }
    });
    const html = await pageResponse.text();
    const shorturl = extractShortUrl(inputUrl, pageResponse.url || inputUrl);
    const jsToken = extractJsToken(html);

    if (!shorturl) throw new Error("无法从分享链接中识别分享 ID。");
    if (!jsToken) throw new Error("未能从分享页面提取 jsToken。TeraBox 可能已更改页面结构，或要求额外验证。");

    const files = [];
    await getFolder(shorturl, jsToken, pageResponse.url || inputUrl, "", 0, files);
    if (!files.length) throw new Error("没有解析到可下载文件；分享可能为空、失效或需要提取码。");

    ctx.res = { name: "TeraBox Share", files: files };
    try { gopeed.logger.info("[TeraBox] Resolved " + files.length + " file(s)."); } catch (_) {}
  } catch (error) {
    logError(error && error.message ? error.message : String(error));
    throw error;
  }
});

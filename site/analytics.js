// SPDX-License-Identifier: MIT
(() => {
  "use strict";
  const id = document.currentScript?.dataset.ga4Id;
  const base = "https://takeshiue.github.io/peellib/";
  if (!id || !location.href.startsWith(base) || window.top !== window ||
      navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;

  const setting = "peellib.analytics.v1";
  const entry = "peellib.landing.v1";
  const isEntry = url => url === base || url === base + "index.html";
  const current = location.origin + location.pathname;
  const campaign = ["utm_source", "utm_medium", "utm_campaign", "utm_content"];
  const cleanTags = search => {
    const tags = new URLSearchParams();
    const input = new URLSearchParams(search);
    for (const key of campaign) {
      const value = input.get(key);
      if (value && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value)) tags.set(key, value);
    }
    return tags;
  };
  const externalOrigin = value => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && url.origin !== location.origin ? url.origin + "/" : "";
    } catch { return ""; }
  };

  let choice;
  let referrer = externalOrigin(document.referrer);
  let tags = cleanTags(location.search);
  try {
    choice = localStorage.getItem(setting);
    // The redirect loses attribution. Hand off only the origin and safe campaign labels in this tab.
    const previous = sessionStorage.getItem(entry);
    sessionStorage.removeItem(entry);
    if (isEntry(current)) {
      if (choice !== "no" && (referrer || tags.size)) {
        sessionStorage.setItem(entry, JSON.stringify({ time: Date.now(), referrer, tags: tags.toString() }));
      }
      return;
    }
    if (previous && /^\/peellib\/docs\/pages-preview(-en)?\.html$/.test(location.pathname) &&
        isEntry(document.referrer.split(/[?#]/)[0])) {
      const handoff = JSON.parse(previous);
      const age = Date.now() - handoff.time;
      if (age >= 0 && age < 30000) {
        referrer = externalOrigin(handoff.referrer);
        tags = cleanTags(handoff.tags);
      }
    }
  } catch { return; }
  if (!/^\/peellib\/docs\/[a-z0-9-]+\.html$/.test(location.pathname) ||
      document.getElementById("peellib-analytics")) return;

  const page = new URL(current);
  if (new URLSearchParams(location.search).get("lang") === "en") tags.set("lang", "en");
  page.search = tags.toString();
  const disable = "ga-disable-" + id;
  let loaded = false;
  function start() {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag("consent", "default", {
      analytics_storage: "granted", ad_storage: "denied",
      ad_user_data: "denied", ad_personalization: "denied",
    });
    // The linked destination sends its first view on initialization. Set the sanitized URLs first.
    gtag("set", {
      page_location: page.href, page_referrer: referrer, send_page_view: true,
      allow_google_signals: false, allow_ad_personalization_signals: false,
      cookie_domain: "none", cookie_prefix: "peellib", cookie_path: "/peellib/",
      cookie_expires: 7776000, cookie_update: false, cookie_flags: "SameSite=Lax;Secure",
    });
    gtag("js", new Date());
    const tag = document.createElement("script");
    tag.async = true;
    tag.referrerPolicy = "no-referrer";
    tag.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    document.head.append(tag);
  }
  function stop() {
    window[disable] = true;
    for (const pair of document.cookie.split(";")) {
      const name = pair.trim().split("=")[0];
      if (/^peellib_ga(?:_[A-Z0-9]+)?$/.test(name)) {
        document.cookie = name + "=; Max-Age=0; Path=/peellib/; Secure; SameSite=Lax";
      }
    }
  }

  const ja = document.documentElement.lang === "ja";
  const host = document.createElement("aside");
  host.id = "peellib-analytics";
  const ui = host.attachShadow({ mode: "open" });
  ui.innerHTML = `
    <style>
      :host {display:block;grid-column:1/-1;color:#263737;font:14px/1.55 system-ui,sans-serif}
      section {background:#fffdf6;border-block:1px solid #d7d8ce;padding:12px 5%;display:flex;
        flex-wrap:wrap;gap:10px 20px;align-items:center;justify-content:center}
      p {flex:1 1 26em;max-width:58em;margin:0} a,button {color:#184d50}
      button {cursor:pointer;font:inherit;border:1px solid #879f9c;border-radius:6px;
        min-height:40px;background:white;padding:6px 14px}
      button:focus-visible,a:focus-visible {outline:3px solid #b34e18;outline-offset:2px}
      div {display:flex;gap:8px} #manage {display:block;margin:10px auto;font-size:13px}
      [hidden] {display:none!important}
    </style>
    <section>
      <p>${ja
        ? "訪問数と流入元を調べるため、Cookie を使って閲覧ページ、参照元のサイト、端末情報を Google アナリティクスに送信してもよいですか？ ページ下部でいつでも変更できます。"
        : "May we use cookies to measure visits and referrals? Google Analytics receives the page viewed, referring site and device information. You can change this at the bottom of the page."}
        <a target="_blank" rel="noopener noreferrer" href="https://policies.google.com/technologies/partner-sites?hl=${ja ? "ja" : "en"}">${ja ? "Google のデータ利用" : "How Google uses data"}</a>
      </p>
      <div><button id="no">${ja ? "許可しない" : "Decline"}</button>
      <button id="yes">${ja ? "許可する" : "Allow"}</button></div>
    </section>
    <button id="manage">${ja ? "アクセス解析の設定" : "Analytics settings"}</button>`;
  const panel = ui.querySelector("section");
  const manage = ui.getElementById("manage");
  function display(open) {
    panel.hidden = !open;
    manage.hidden = open;
    if (!host.isConnected) {
      if (open) document.body.prepend(host);
      else document.body.append(host);
    } else if (!open) document.body.append(host);
  }
  function select(value) {
    if (value === "no") stop();
    try { localStorage.setItem(setting, value); }
    catch { host.remove(); return; }
    if (value === "yes") {
      if (window[disable]) { location.reload(); return; }
      start();
    }
    display(false);
  }
  manage.onclick = () => { display(true); ui.getElementById("no").focus(); };
  ui.getElementById("yes").onclick = () => select("yes");
  ui.getElementById("no").onclick = () => select("no");
  window.addEventListener("storage", event => {
    if ((event.key === setting || event.key === null) && event.newValue !== "yes") stop();
  });
  display(choice !== "yes" && choice !== "no");
  if (choice === "yes") start();
})();
